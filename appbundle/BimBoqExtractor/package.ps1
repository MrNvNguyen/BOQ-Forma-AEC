param(
  [string]$Configuration = "Release",
  [string]$RevitPath = "C:\Program Files\Autodesk\Revit 2025",
  [string]$Output = ".\artifacts\BimBoqExtractor.bundle.zip"
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$publishDir = Join-Path $projectRoot "bin\bundle"
$bundleRoot = Join-Path $publishDir "BimBoqExtractor.bundle"
$contentsDir = Join-Path $bundleRoot "Contents"

dotnet publish (Join-Path $projectRoot "BimBoqExtractor.csproj") `
  -c $Configuration `
  -p:RevitPath=$RevitPath `
  -o $contentsDir

Copy-Item (Join-Path $projectRoot "BimBoqExtractor.addin") $contentsDir -Force
Copy-Item (Join-Path $projectRoot "PackageContents.xml") $bundleRoot -Force

$bridge = Get-ChildItem $contentsDir -Filter "DesignAutomationBridge.dll" -Recurse | Select-Object -First 1
if (-not $bridge) {
  throw "DesignAutomationBridge.dll is missing from the bundle output."
}

$outputPath = [System.IO.Path]::GetFullPath((Join-Path $projectRoot $Output))
$outputDir = Split-Path -Parent $outputPath
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
if (Test-Path $outputPath) { Remove-Item $outputPath -Force }
Compress-Archive -Path $bundleRoot -DestinationPath $outputPath -CompressionLevel Optimal
Write-Host "Created $outputPath"
