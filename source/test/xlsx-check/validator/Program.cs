// Validates every .xlsx file under the given folders (or the given files)
// with the Open XML SDK's OpenXmlValidator, against the Office 2016 file
// format. It checks rules an XSD can't (dependent attributes, relationship
// types, part references). Prints each error with its part, XPath and
// description, and exits with 1 when any file has an error, 2 when no file
// was found.

using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Validation;

const int MaxErrorsPerFile = 50;

if (args.Length == 0)
{
    Console.Error.WriteLine("usage: dotnet run -- <folder or .xlsx file>...");
    return 2;
}

var files = new List<string>();
foreach (var arg in args)
{
    if (Directory.Exists(arg))
    {
        files.AddRange(Directory.GetFiles(arg, "*.xlsx", SearchOption.AllDirectories));
    }
    else if (File.Exists(arg))
    {
        files.Add(arg);
    }
    else
    {
        Console.Error.WriteLine($"Not found: {arg}");
        return 2;
    }
}
files.Sort(StringComparer.Ordinal);
if (files.Count == 0)
{
    Console.Error.WriteLine("No .xlsx files found in " + string.Join(", ", args));
    return 2;
}

var validator = new OpenXmlValidator(FileFormatVersions.Office2016)
{
    MaxNumberOfErrors = MaxErrorsPerFile,
};
var failed = 0;
foreach (var file in files)
{
    // the errors point into the package: describe them while it is open
    var lines = new List<string>();
    try
    {
        using var document = SpreadsheetDocument.Open(file, false);
        foreach (var error in validator.Validate(document))
        {
            lines.Add($"  part:  {error.Part?.Uri}");
            lines.Add($"  path:  {error.Path?.XPath}");
            lines.Add($"  error: [{error.ErrorType} {error.Id}] {error.Description}");
        }
    }
    catch (Exception error)
    {
        failed++;
        Console.WriteLine($"FAIL {file}");
        Console.WriteLine($"  could not open the package: {error.GetType().Name}: {error.Message}");
        continue;
    }
    if (lines.Count == 0)
    {
        Console.WriteLine($"ok   {file}");
        continue;
    }
    failed++;
    var count = lines.Count / 3;
    Console.WriteLine($"FAIL {file} ({count}{(count >= MaxErrorsPerFile ? "+" : "")} errors)");
    lines.ForEach(Console.WriteLine);
}

Console.WriteLine($"{files.Count - failed} of {files.Count} files valid");
return failed == 0 ? 0 : 1;
