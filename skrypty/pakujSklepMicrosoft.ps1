param(
    [Parameter(Mandatory)][string]$PlikAplikacji,
    [Parameter(Mandatory)][string]$KatalogWyjsciowy,
    [switch]$PartnerCenter
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$repozytorium = Split-Path -Parent $PSScriptRoot
$wersja = (Get-Content -LiteralPath (Join-Path $repozytorium 'package.json') -Raw | ConvertFrom-Json).version
if ($wersja -cnotmatch '^\d+\.\d+\.\d+$' -or ($wersja.Split('.') | Where-Object { [long]$_ -gt 65535 })) {
    throw 'MSIX wymaga wersji X.Y.Z z polami od 0 do 65535.'
}
$szablon = Join-Path $repozytorium 'src-tauri/AppxManifest.xml'
$ikona = Join-Path $repozytorium 'src-tauri/icons/128x128.png'

[xml]$manifest = Get-Content -LiteralPath $szablon -Raw -Encoding UTF8
$manifest.Package.Identity.Version = "$wersja.0"
if ($PartnerCenter) {
    if ($env:MSIX_NAZWA -cnotmatch '^[A-Za-z0-9][A-Za-z0-9.-]{2,49}$' -or $env:MSIX_NAZWA -like 'Test.*' -or
        $env:MSIX_WYDAWCA -cnotmatch '^CN=' -or $env:MSIX_WYDAWCA -like 'CN=Test *' -or
        [string]::IsNullOrWhiteSpace($env:MSIX_NAZWA_WYDAWCY)) {
        throw 'Uzupełnij MSIX_NAZWA, MSIX_WYDAWCA i MSIX_NAZWA_WYDAWCY wartościami z Partner Center.'
    }
    $manifest.Package.Identity.Name = $env:MSIX_NAZWA
    $manifest.Package.Identity.Publisher = $env:MSIX_WYDAWCA
    $manifest.Package.Properties.PublisherDisplayName = $env:MSIX_NAZWA_WYDAWCY
}

$katalogSdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits/10/bin'
$narzedziePakowania = Get-ChildItem -LiteralPath $katalogSdk -Directory | Where-Object Name -Match '^\d+\.\d+\.\d+\.\d+$' |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'x64/makeappx.exe' } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
if (-not $narzedziePakowania) { throw 'Nie znaleziono MakeAppx x64 w Windows SDK.' }
if ([IO.Path]::GetFileName($PlikAplikacji) -cne $manifest.Package.Applications.Application.Executable -or
    -not (Test-Path -LiteralPath $PlikAplikacji -PathType Leaf)) { throw 'Wskaż EXE z kompilacji dla Store bez bundlera Tauri.' }

$KatalogWyjsciowy = [IO.Path]::GetFullPath($KatalogWyjsciowy)
$wariant = if ($PartnerCenter) { 'partner-center' } else { 'testowy' }
$nazwaPakietu = "Ultimate-Pomagier-$wersja-x64-$wariant.msix"
$wynik = Join-Path $KatalogWyjsciowy $nazwaPakietu
if (Test-Path -LiteralPath $wynik) { throw "Pakiet już istnieje: $wynik" }
$katalogTymczasowy = Join-Path ([IO.Path]::GetTempPath()) ('pomagier-msix-' + [guid]::NewGuid().ToString('N'))
try {
    $zawartosc = Join-Path $katalogTymczasowy 'pakiet'
    $zasoby = Join-Path $zawartosc 'Assets'
    New-Item -ItemType Directory -Path $zasoby | Out-Null
    $manifest.Save((Join-Path $zawartosc 'AppxManifest.xml'))
    Copy-Item -LiteralPath $PlikAplikacji -Destination $zawartosc
    Add-Type -AssemblyName System.Drawing
    $obraz = [System.Drawing.Image]::FromFile($ikona)
    try {
        foreach ($rozmiar in @(50, 150, 44)) {
            $nazwa = if ($rozmiar -eq 50) { 'StoreLogo.png' } else { "Square${rozmiar}x${rozmiar}Logo.png" }
            $grafika = [System.Drawing.Bitmap]::new($obraz, $rozmiar, $rozmiar)
            try { $grafika.Save((Join-Path $zasoby $nazwa), [System.Drawing.Imaging.ImageFormat]::Png) }
            finally { $grafika.Dispose() }
        }
    } finally { $obraz.Dispose() }

    $pakiet = Join-Path $katalogTymczasowy $nazwaPakietu
    & $narzedziePakowania pack /d $zawartosc /p $pakiet
    if ($LASTEXITCODE -ne 0) { throw 'MakeAppx odrzucił pakiet.' }
    $kontrola = Join-Path $katalogTymczasowy 'kontrola'
    & $narzedziePakowania unpack /p $pakiet /d $kontrola
    if ($LASTEXITCODE -ne 0) { throw 'Nie udało się rozpakować pakietu do kontroli.' }
    foreach ($plik in @('AppxManifest.xml', $manifest.Package.Applications.Application.Executable)) {
        if ((Get-FileHash -LiteralPath (Join-Path $zawartosc $plik)).Hash -cne (Get-FileHash -LiteralPath (Join-Path $kontrola $plik)).Hash) {
            throw "Pakiet zmienia zawartość pliku $plik."
        }
    }
    New-Item -ItemType Directory -Path $KatalogWyjsciowy -Force | Out-Null
    [IO.File]::Copy($pakiet, $wynik)
    Get-FileHash -LiteralPath $wynik -Algorithm SHA256
} finally {
    $katalogTemp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\', '/')
    if ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($katalogTymczasowy)) -eq $katalogTemp -and
        (Test-Path -LiteralPath $katalogTymczasowy -PathType Container)) {
        Remove-Item -LiteralPath $katalogTymczasowy -Recurse -Force
    }
}
