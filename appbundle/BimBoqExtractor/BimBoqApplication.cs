using Autodesk.Revit.ApplicationServices;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using DesignAutomationFramework;

namespace BimBoqExtractor;

[Transaction(TransactionMode.Manual)]
[Regeneration(RegenerationOption.Manual)]
public sealed class BimBoqApplication : IExternalDBApplication
{
    public ExternalDBApplicationResult OnStartup(ControlledApplication application)
    {
        DesignAutomationBridge.DesignAutomationReadyEvent += OnDesignAutomationReady;
        Console.WriteLine("BIM BOQ Extractor registered for Revit 2025.");
        return ExternalDBApplicationResult.Succeeded;
    }

    public ExternalDBApplicationResult OnShutdown(ControlledApplication application)
    {
        DesignAutomationBridge.DesignAutomationReadyEvent -= OnDesignAutomationReady;
        return ExternalDBApplicationResult.Succeeded;
    }

    private static void OnDesignAutomationReady(
        object? sender,
        DesignAutomationReadyEventArgs args)
    {
        try
        {
            var data = args.DesignAutomationData
                ?? throw new InvalidOperationException("Automation data is unavailable.");
            var document = data.RevitDoc
                ?? throw new InvalidOperationException("Revit document could not be opened.");

            Console.WriteLine($"Extracting quantities from: {data.FilePath}");
            var extractor = new QuantityExtractor(document);
            var result = extractor.Run(JobConfiguration.Load("job.json"));
            ResultWriter.Write("result.json", result);
            args.Succeeded = true;
            Console.WriteLine(
                $"BIM BOQ extraction complete: {result.Summary.ElementCount} elements, " +
                $"{result.BoqRows.Count} BOQ rows.");
        }
        catch (Exception exception)
        {
            Console.Error.WriteLine(exception);
            args.Succeeded = false;
        }
    }
}
