# BIM BOQ Extractor — Revit 2025 AppBundle

This headless Revit add-in reads a Revit 2025 document through the official
Revit DB API, applies a list of QS rules, and writes `result.json` for the web
application.

## Build requirements

- Windows x64 with Revit 2025 installed (the build references `RevitAPI.dll`).
- .NET 8 SDK.
- PowerShell 7 or Windows PowerShell 5.1.

Build and package:

```powershell
.\package.ps1 -RevitPath "C:\Program Files\Autodesk\Revit 2025"
```

The archive is created under `artifacts/`. Upload it as APS AppBundle
`BimBoqExtractor`, create alias `prod`, then publish the activity from
`activity.template.json` after replacing `YOUR_APS_NICKNAME`.

The bridge package is fixed at `2025.0.1`, the corrected Revit 2025 release.
Do not copy `RevitAPI.dll` into the AppBundle; the Revit 2025 engine supplies it.
