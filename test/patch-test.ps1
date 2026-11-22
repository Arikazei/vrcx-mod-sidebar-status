# Prueft patches.json gegen die installierte VRCX-Version - mit derselben .NET-Regex wie der Launcher.
param([string]$Vrcx = 'P:\VRCX')
$ErrorActionPreference = 'Stop'
$patches = Get-Content -Raw (Join-Path $PSScriptRoot '..\patches.json') | ConvertFrom-Json
$assets = Join-Path $Vrcx 'html\assets'
foreach ($p in $patches) {
    $src = $null; $file = $null
    foreach ($f in Get-ChildItem $assets -Filter *.js) {
        $bak = $f.FullName + '.vrcxmods.bak'
        $t = if (Test-Path $bak) { [IO.File]::ReadAllText($bak) } else { [IO.File]::ReadAllText($f.FullName) }
        if ($t.Contains($p.contains)) { $src = $t; $file = $f.Name; break }
    }
    if (-not $src) { "[$($p.id)] keine Datei mit Anker"; continue }
    $rx = [regex]::new($p.find)
    $ms = $rx.Matches($src)
    "[$($p.id)] $file - Treffer: $($ms.Count)"
    if ($ms.Count -ne 1) { continue }
    $m = $ms[0]
    'Gruppen: online=' + $m.Groups['online'].Value + ' rows=' + $m.Groups['rows'].Value + ' toggle=' + $m.Groups['toggle'].Value + ' friend=' + $m.Groups['friend'].Value
    $out = $rx.Replace($src, $p.replace, 1)
    $i = $out.IndexOf('__vrcxModsHooks')
    'Ergebnis: ...' + $out.Substring($i - 120, 260) + '...'
    'Laenge vorher/nachher: ' + $src.Length + ' / ' + $out.Length
    $tmp = Join-Path $env:TEMP 'vrcxmods-patched.mjs'
    [IO.File]::WriteAllText($tmp, $out)
    $chk = node --check $tmp 2>&1
    if ($LASTEXITCODE -eq 0) { 'Syntax OK' } else { 'SYNTAXFEHLER: ' + $chk }
}
