using System.Text.Json;

namespace BimBoqExtractor;

internal static class ResultWriter
{
    public static void Write(string path, ExtractionResult result)
    {
        var target = Path.GetFullPath(path);
        File.WriteAllText(target, JsonSerializer.Serialize(result, JsonOptions.Default));
        Console.WriteLine($"BOQ result written to {target}");
    }
}
