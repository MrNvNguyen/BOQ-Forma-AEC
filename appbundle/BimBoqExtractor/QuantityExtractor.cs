using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Autodesk.Revit.DB;

namespace BimBoqExtractor;

public sealed class QuantityExtractor
{
    private const int WarningLimit = 500;
    private readonly Document _document;
    private readonly List<ExtractionWarning> _warnings = [];
    private readonly HashSet<long> _eligibleElementIds = [];
    private readonly HashSet<long> _matchedElementIds = [];

    public QuantityExtractor(Document document)
    {
        _document = document ?? throw new ArgumentNullException(nameof(document));
    }

    public ExtractionResult Run(JobConfiguration configuration)
    {
        if (configuration.Rules.Count == 0)
        {
            throw new InvalidOperationException("No enabled QS rules were supplied.");
        }

        var traces = new List<ElementTrace>();
        var aggregates = new Dictionary<string, BoqRow>(StringComparer.OrdinalIgnoreCase);
        var rulesByCategory = configuration.Rules
            .Where(rule => rule.Enabled)
            .OrderBy(rule => rule.Priority)
            .GroupBy(rule => rule.Category, StringComparer.OrdinalIgnoreCase);

        foreach (var categoryRules in rulesByCategory)
        {
            if (!TryResolveCategory(categoryRules.Key, out var category))
            {
                AddWarning(
                    "CATEGORY_NOT_FOUND",
                    $"Cannot resolve Revit category '{categoryRules.Key}'.",
                    null,
                    string.Join(",", categoryRules.Select(rule => rule.Id)));
                continue;
            }

            var rules = categoryRules.ToList();
            var elements = new FilteredElementCollector(_document)
                .OfCategory(category)
                .WhereElementIsNotElementType();

            foreach (var element in elements)
            {
                var elementId = element.Id.Value;
                _eligibleElementIds.Add(elementId);
                var type = _document.GetElement(element.GetTypeId()) as ElementType;
                var familyName = type?.FamilyName ?? string.Empty;
                var typeName = type?.Name ?? element.Name ?? string.Empty;
                var applicableRules = SelectApplicableRules(
                    element,
                    type,
                    familyName,
                    typeName,
                    rules);

                foreach (var rule in applicableRules)
                {
                    if (!TryGetQuantity(element, type, rule, out var quantity, out var rawValue))
                    {
                        AddWarning(
                            "QUANTITY_UNAVAILABLE",
                            $"Parameter '{rule.ParameterName}' is unavailable or invalid.",
                            elementId,
                            rule.Id);
                        continue;
                    }

                    if (double.IsNaN(quantity) || double.IsInfinity(quantity) || quantity <= 0)
                    {
                        AddWarning(
                            "NON_POSITIVE_QUANTITY",
                            $"Computed quantity is not positive for work code '{rule.WorkCode}'.",
                            elementId,
                            rule.Id);
                        continue;
                    }

                    _matchedElementIds.Add(elementId);
                    var level = GetLevelName(element);
                    var zone = GetStringParameter(element, "BIM_ZONE") ?? "Không xác định";
                    var categoryName = element.Category?.Name ?? categoryRules.Key;
                    var rounded = Math.Round(quantity * rule.Factor, 6, MidpointRounding.AwayFromZero);
                    var key = string.Join("|", rule.WorkCode, rule.NormCode, rule.SystemCode, level, zone, typeName, rule.Unit);

                    if (!aggregates.TryGetValue(key, out var row))
                    {
                        row = new BoqRow
                        {
                            Key = key,
                            WorkCode = rule.WorkCode,
                            NormCode = rule.NormCode,
                            WorkName = rule.WorkName,
                            Discipline = rule.Discipline,
                            Unit = rule.Unit,
                            Level = level,
                            Zone = zone,
                            ElementType = typeName,
                            SourceCategory = categoryName,
                            SystemCode = rule.SystemCode ?? string.Empty,
                            SystemName = rule.SystemName ?? string.Empty,
                            RuleId = rule.Id,
                            NeedsReview = RequiresReview(rule),
                        };
                        aggregates.Add(key, row);
                    }

                    row.Quantity = Math.Round(row.Quantity + rounded, 6);
                    row.ElementCount += 1;
                    traces.Add(new ElementTrace
                    {
                        ElementId = elementId,
                        UniqueId = element.UniqueId,
                        Category = categoryName,
                        SystemCode = rule.SystemCode ?? string.Empty,
                        SystemName = rule.SystemName ?? string.Empty,
                        Family = familyName,
                        Type = typeName,
                        Level = level,
                        Zone = zone,
                        WorkCode = rule.WorkCode,
                        NormCode = rule.NormCode,
                        Unit = rule.Unit,
                        Quantity = rounded,
                        SourceParameter = rule.ParameterName,
                        RawInternalValue = rawValue,
                        Materials = GetMaterialNames(element),
                    });
                }
            }
        }

        var rows = aggregates.Values
            .OrderBy(row => row.Discipline)
            .ThenBy(row => row.WorkCode)
            .ThenBy(row => row.Level)
            .ThenBy(row => row.ElementType)
            .ThenBy(row => row.Zone)
            .ToList();
        var eligibleCount = _eligibleElementIds.Count;
        var matchedCount = _matchedElementIds.Count;

        return new ExtractionResult
        {
            JobId = configuration.JobId,
            RuleSet = configuration.RuleSet,
            SourceModel = _document.Title,
            RevitVersion = _document.Application.VersionNumber,
            BoqRows = rows,
            ElementTraces = traces,
            Warnings = _warnings,
            Summary = new ExtractionSummary
            {
                ElementCount = eligibleCount,
                MatchedElementCount = matchedCount,
                BoqRowCount = rows.Count,
                WarningCount = _warnings.Count,
                MappingRate = eligibleCount == 0
                    ? 0
                    : Math.Round(matchedCount * 100d / eligibleCount, 2),
            },
        };
    }

    private bool TryGetQuantity(
        Element element,
        ElementType? type,
        QsRule rule,
        out double quantity,
        out double? rawValue)
    {
        quantity = 0;
        rawValue = null;

        if (rule.Formula.Equals("count", StringComparison.OrdinalIgnoreCase) ||
            IsCountUnit(rule.Unit))
        {
            quantity = 1;
            return true;
        }

        if (rule.Formula.Equals("rebar_weight_ton", StringComparison.OrdinalIgnoreCase))
        {
            var volumeParameter = FindParameter(element, type, "REBAR_VOLUME");
            if (volumeParameter?.StorageType != StorageType.Double) return false;
            rawValue = volumeParameter.AsDouble();
            var cubicMeters = UnitUtils.ConvertFromInternalUnits(
                rawValue.Value,
                UnitTypeId.CubicMeters);
            quantity = cubicMeters * 7.85;
            return true;
        }

        var parameter = FindParameter(element, type, rule.ParameterName);
        if (parameter is null || !parameter.HasValue) return false;

        switch (parameter.StorageType)
        {
            case StorageType.Double:
                rawValue = parameter.AsDouble();
                quantity = ConvertFromInternalUnits(rawValue.Value, rule.Unit);
                return true;
            case StorageType.Integer:
                quantity = parameter.AsInteger();
                return true;
            default:
                return double.TryParse(parameter.AsValueString(), out quantity);
        }
    }

    private static Parameter? FindParameter(
        Element element,
        ElementType? type,
        string parameterName)
    {
        if (Enum.TryParse(parameterName, true, out BuiltInParameter builtInParameter))
        {
            return element.get_Parameter(builtInParameter) ?? type?.get_Parameter(builtInParameter);
        }

        return element.LookupParameter(parameterName) ?? type?.LookupParameter(parameterName);
    }

    private List<QsRule> SelectApplicableRules(
        Element element,
        ElementType? type,
        string familyName,
        string typeName,
        IReadOnlyCollection<QsRule> rules)
    {
        var familyAndTypeMatches = rules
            .Where(rule =>
                MatchesPattern(familyName, rule.FamilyPattern) &&
                MatchesPattern(typeName, rule.TypePattern))
            .ToList();
        var bestSystemRules = new Dictionary<
            string,
            (QsRule Rule, int Score)>(StringComparer.OrdinalIgnoreCase);

        foreach (var rule in familyAndTypeMatches.Where(HasParameterCondition))
        {
            var score = GetParameterMatchScore(element, type, rule);
            if (score <= 0) continue;
            var key = RuleShadowKey(rule);
            if (!bestSystemRules.TryGetValue(key, out var current) ||
                score > current.Score ||
                score == current.Score && rule.Priority < current.Rule.Priority)
            {
                bestSystemRules[key] = (rule, score);
            }
        }

        var shadowedKeys = bestSystemRules.Keys.ToHashSet(StringComparer.OrdinalIgnoreCase);
        return familyAndTypeMatches
            .Where(rule =>
                !HasParameterCondition(rule) &&
                !shadowedKeys.Contains(RuleShadowKey(rule)))
            .Concat(bestSystemRules.Values.Select(value => value.Rule))
            .OrderBy(rule => rule.Priority)
            .ToList();
    }

    private int GetParameterMatchScore(
        Element element,
        ElementType? type,
        QsRule rule)
    {
        var names = SplitRuleValues(rule.MatchParameterNames);
        var values = SplitRuleValues(rule.MatchParameterValues);
        var score = 0;
        foreach (var name in names)
        {
            var actual = NormalizeText(GetParameterText(element, type, name));
            if (string.IsNullOrWhiteSpace(actual)) continue;
            foreach (var value in values)
            {
                var expected = NormalizeText(value);
                if (string.IsNullOrWhiteSpace(expected)) continue;
                if (actual.Equals(expected, StringComparison.Ordinal))
                {
                    score = Math.Max(score, 2_000 + expected.Length);
                }
                else if (expected.Length >= 4 && actual.Contains(expected, StringComparison.Ordinal))
                {
                    score = Math.Max(score, 1_000 + expected.Length);
                }
            }
        }
        return score;
    }

    private string GetParameterText(
        Element element,
        ElementType? type,
        string parameterName)
    {
        var parameter = FindParameter(element, type, parameterName);
        if (parameter is null || !parameter.HasValue) return string.Empty;
        return parameter.StorageType switch
        {
            StorageType.String => parameter.AsString()?.Trim() ?? string.Empty,
            StorageType.ElementId =>
                _document.GetElement(parameter.AsElementId())?.Name?.Trim() ??
                parameter.AsValueString()?.Trim() ??
                string.Empty,
            _ => parameter.AsValueString()?.Trim() ?? string.Empty,
        };
    }

    private static bool HasParameterCondition(QsRule rule)
    {
        return SplitRuleValues(rule.MatchParameterNames).Count > 0 &&
               SplitRuleValues(rule.MatchParameterValues).Count > 0;
    }

    private static string RuleShadowKey(QsRule rule)
    {
        return string.Join("|", rule.Category, rule.ParameterName, rule.Formula, rule.Unit);
    }

    private static List<string> SplitRuleValues(string? value)
    {
        return (value ?? string.Empty)
            .Split(['|', ';', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(item => !string.IsNullOrWhiteSpace(item))
            .ToList();
    }

    private static string NormalizeText(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var builder = new StringBuilder();
        foreach (var character in value.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }
            if (char.IsLetterOrDigit(character)) builder.Append(char.ToLowerInvariant(character));
        }
        return builder.ToString();
    }

    private static double ConvertFromInternalUnits(double value, string unit)
    {
        var normalized = unit.Trim().ToLowerInvariant();
        return normalized switch
        {
            "m" => UnitUtils.ConvertFromInternalUnits(value, UnitTypeId.Meters),
            "m²" or "m2" => UnitUtils.ConvertFromInternalUnits(value, UnitTypeId.SquareMeters),
            "m³" or "m3" => UnitUtils.ConvertFromInternalUnits(value, UnitTypeId.CubicMeters),
            "mm" => UnitUtils.ConvertFromInternalUnits(value, UnitTypeId.Millimeters),
            "kg" => UnitUtils.ConvertFromInternalUnits(value, UnitTypeId.Kilograms),
            _ => value,
        };
    }

    private static bool TryResolveCategory(string value, out BuiltInCategory category)
    {
        if (Enum.TryParse(value, true, out category)) return true;

        var compact = Regex.Replace(value, "[^a-zA-Z0-9]", string.Empty);
        var aliases = new Dictionary<string, BuiltInCategory>(StringComparer.OrdinalIgnoreCase)
        {
            ["Walls"] = BuiltInCategory.OST_Walls,
            ["Floors"] = BuiltInCategory.OST_Floors,
            ["StructuralFoundations"] = BuiltInCategory.OST_StructuralFoundation,
            ["StructuralColumns"] = BuiltInCategory.OST_StructuralColumns,
            ["StructuralFraming"] = BuiltInCategory.OST_StructuralFraming,
            ["StructuralRebar"] = BuiltInCategory.OST_Rebar,
            ["Ducts"] = BuiltInCategory.OST_DuctCurves,
            ["DuctFittings"] = BuiltInCategory.OST_DuctFitting,
            ["DuctAccessories"] = BuiltInCategory.OST_DuctAccessory,
            ["AirTerminals"] = BuiltInCategory.OST_DuctTerminal,
            ["Pipes"] = BuiltInCategory.OST_PipeCurves,
            ["PipeFittings"] = BuiltInCategory.OST_PipeFitting,
            ["PipeAccessories"] = BuiltInCategory.OST_PipeAccessory,
            ["CableTrays"] = BuiltInCategory.OST_CableTray,
            ["CableTrayFittings"] = BuiltInCategory.OST_CableTrayFitting,
            ["Conduits"] = BuiltInCategory.OST_Conduit,
            ["ConduitFittings"] = BuiltInCategory.OST_ConduitFitting,
            ["MechanicalEquipment"] = BuiltInCategory.OST_MechanicalEquipment,
            ["ElectricalEquipment"] = BuiltInCategory.OST_ElectricalEquipment,
            ["ElectricalFixtures"] = BuiltInCategory.OST_ElectricalFixtures,
            ["PlumbingFixtures"] = BuiltInCategory.OST_PlumbingFixtures,
            ["Doors"] = BuiltInCategory.OST_Doors,
            ["Windows"] = BuiltInCategory.OST_Windows,
        };
        return aliases.TryGetValue(compact, out category);
    }

    private string GetLevelName(Element element)
    {
        if (element.LevelId != ElementId.InvalidElementId &&
            _document.GetElement(element.LevelId) is Level level)
        {
            return level.Name;
        }

        foreach (var parameterName in new[]
                 {
                     "FAMILY_LEVEL_PARAM",
                     "INSTANCE_REFERENCE_LEVEL_PARAM",
                     "SCHEDULE_LEVEL_PARAM",
                 })
        {
            var parameter = FindParameter(element, null, parameterName);
            if (parameter?.StorageType != StorageType.ElementId) continue;
            if (_document.GetElement(parameter.AsElementId()) is Level parameterLevel)
            {
                return parameterLevel.Name;
            }
        }

        return "Không xác định";
    }

    private static string? GetStringParameter(Element element, string parameterName)
    {
        var parameter = element.LookupParameter(parameterName);
        if (parameter is null || !parameter.HasValue) return null;
        return parameter.StorageType == StorageType.String
            ? parameter.AsString()?.Trim()
            : parameter.AsValueString()?.Trim();
    }

    private List<string> GetMaterialNames(Element element)
    {
        try
        {
            return element.GetMaterialIds(false)
                .Select(id => _document.GetElement(id)?.Name)
                .Where(name => !string.IsNullOrWhiteSpace(name))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Cast<string>()
                .OrderBy(name => name)
                .ToList();
        }
        catch
        {
            return [];
        }
    }

    private static bool MatchesPattern(string value, string? wildcard)
    {
        if (string.IsNullOrWhiteSpace(wildcard) || wildcard == "*") return true;
        var expression = "^" + Regex.Escape(wildcard)
            .Replace("\\*", ".*")
            .Replace("\\?", ".") + "$";
        return Regex.IsMatch(value, expression, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    }

    private static bool IsCountUnit(string unit)
    {
        return unit.Trim().ToLowerInvariant() is "cái" or "bo" or "bộ" or "ea" or "pcs";
    }

    private static bool RequiresReview(QsRule rule)
    {
        var supportedFormula = rule.Formula.Equals("value", StringComparison.OrdinalIgnoreCase) ||
                               rule.Formula.Equals("count", StringComparison.OrdinalIgnoreCase) ||
                               rule.Formula.Equals("rebar_weight_ton", StringComparison.OrdinalIgnoreCase);
        return string.IsNullOrWhiteSpace(rule.NormCode) || !supportedFormula;
    }

    private void AddWarning(string code, string message, long? elementId, string? ruleId)
    {
        Console.WriteLine($"WARNING {code}: {message} Element={elementId} Rule={ruleId}");
        if (_warnings.Count >= WarningLimit) return;
        _warnings.Add(new ExtractionWarning
        {
            Code = code,
            Message = message,
            ElementId = elementId,
            RuleId = ruleId,
        });
    }
}
