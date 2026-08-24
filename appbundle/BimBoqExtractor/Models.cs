using System.Text.Json;
using System.Text.Json.Serialization;

namespace BimBoqExtractor;

public sealed class JobConfiguration
{
    public string JobId { get; set; } = string.Empty;
    public string RuleSet { get; set; } = "tt38-2026-v1";
    public string RevitVersion { get; set; } = "2025";
    public List<QsRule> Rules { get; set; } = [];

    public static JobConfiguration Load(string path)
    {
        if (!File.Exists(path))
        {
            throw new FileNotFoundException("The QS job configuration is missing.", path);
        }

        return JsonSerializer.Deserialize<JobConfiguration>(
                   File.ReadAllText(path),
                   JsonOptions.Default)
               ?? throw new InvalidDataException("The QS job configuration is invalid.");
    }
}

public sealed class QsRule
{
    public string Id { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string? FamilyPattern { get; set; }
    public string? TypePattern { get; set; }
    public string? SystemCode { get; set; }
    public string? SystemName { get; set; }
    public string? MatchParameterNames { get; set; }
    public string? MatchParameterValues { get; set; }
    public string ParameterName { get; set; } = string.Empty;
    public string WorkCode { get; set; } = string.Empty;
    public string? NormCode { get; set; }
    public string WorkName { get; set; } = string.Empty;
    public string Discipline { get; set; } = string.Empty;
    public string Formula { get; set; } = "value";
    public string Unit { get; set; } = string.Empty;
    public double Factor { get; set; } = 1;
    public int Priority { get; set; } = 100;
    public bool Enabled { get; set; } = true;
}

public sealed class ExtractionResult
{
    public string SchemaVersion { get; set; } = "1.0";
    public string JobId { get; set; } = string.Empty;
    public string RuleSet { get; set; } = string.Empty;
    public string SourceModel { get; set; } = string.Empty;
    public string RevitVersion { get; set; } = string.Empty;
    public DateTimeOffset ExtractedAt { get; set; } = DateTimeOffset.UtcNow;
    public ExtractionSummary Summary { get; set; } = new();
    public List<BoqRow> BoqRows { get; set; } = [];
    public List<ElementTrace> ElementTraces { get; set; } = [];
    public List<ExtractionWarning> Warnings { get; set; } = [];
}

public sealed class ExtractionSummary
{
    public int ElementCount { get; set; }
    public int MatchedElementCount { get; set; }
    public int BoqRowCount { get; set; }
    public int WarningCount { get; set; }
    public double MappingRate { get; set; }
}

public sealed class BoqRow
{
    public string Key { get; set; } = string.Empty;
    public string WorkCode { get; set; } = string.Empty;
    public string? NormCode { get; set; }
    public string WorkName { get; set; } = string.Empty;
    public string Discipline { get; set; } = string.Empty;
    public string Unit { get; set; } = string.Empty;
    public double Quantity { get; set; }
    public int ElementCount { get; set; }
    public string Level { get; set; } = string.Empty;
    public string Zone { get; set; } = string.Empty;
    public string ElementType { get; set; } = string.Empty;
    public string SourceCategory { get; set; } = string.Empty;
    public string SystemCode { get; set; } = string.Empty;
    public string SystemName { get; set; } = string.Empty;
    public string RuleId { get; set; } = string.Empty;
    public bool NeedsReview { get; set; }
}

public sealed class ElementTrace
{
    public long ElementId { get; set; }
    public string UniqueId { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string SystemCode { get; set; } = string.Empty;
    public string SystemName { get; set; } = string.Empty;
    public string Family { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public string Level { get; set; } = string.Empty;
    public string Zone { get; set; } = string.Empty;
    public string WorkCode { get; set; } = string.Empty;
    public string? NormCode { get; set; }
    public string Unit { get; set; } = string.Empty;
    public double Quantity { get; set; }
    public string SourceParameter { get; set; } = string.Empty;
    public double? RawInternalValue { get; set; }
    public List<string> Materials { get; set; } = [];
}

public sealed class ExtractionWarning
{
    public string Code { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public long? ElementId { get; set; }
    public string? RuleId { get; set; }
}

internal static class JsonOptions
{
    public static readonly JsonSerializerOptions Default = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };
}
