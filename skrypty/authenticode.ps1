param(
    [Parameter(Mandatory)]
    [ValidateSet('Certyfikat', 'Plik', 'Pakiet')]
    [string]$Tryb,
    [string]$Sciezka,
    [switch]$Microsoft,
    [switch]$SprawdzInstalacje
)

$ErrorActionPreference = 'Stop'
if (($Microsoft -and $Tryb -ne 'Plik') -or ($SprawdzInstalacje -and $Tryb -ne 'Pakiet')) {
    throw 'Wybrana opcja nie pasuje do trybu kontroli Authenticode.'
}
$odcisk = $env:WINDOWS_AUTHENTICODE_CERT_SHA256
if (-not $Microsoft -and $odcisk -notmatch '^[a-f0-9]{64}$') {
    throw 'Ustaw odcisk SHA-256 oczekiwanego certyfikatu w WINDOWS_AUTHENTICODE_CERT_SHA256.'
}

if ($Tryb -eq 'Certyfikat') {
    $teraz = Get-Date
    $certyfikat = @(Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object {
        $_.HasPrivateKey -and $_.NotBefore -le $teraz -and $_.NotAfter -gt $teraz -and
            $_.GetCertHashString('SHA256') -eq $odcisk
    })
    if ($certyfikat.Count -ne 1) { throw 'Brak jednoznacznego, aktualnego certyfikatu z kluczem w CurrentUser\My.' }
    # SignTool używa /sha1 do wyboru certyfikatu. Podpis i znacznik używają SHA-256.
    $certyfikat[0].Thumbprint
    exit
}

$katalogSdk = Join-Path (Get-ItemPropertyValue 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows Kits\Installed Roots' KitsRoot10) 'bin'
$narzedzie = Get-ChildItem -LiteralPath $katalogSdk -Directory |
    Where-Object Name -Match '^\d+\.\d+\.\d+\.\d+$' |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'x64/signtool.exe' } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
if (-not $narzedzie) { throw 'Nie znaleziono SignTool x64 w Windows SDK.' }

function Sprawdz-Podpis($plik, [switch]$Microsoft) {
    $podpis = Get-AuthenticodeSignature -LiteralPath $plik
    if ($podpis.Status -ne 'Valid' -or $podpis.SignatureType -ne 'Authenticode' -or -not $podpis.TimeStamperCertificate) {
        throw "Brak prawidłowego podpisu Authenticode ze znacznikiem czasu: $plik ($($podpis.Status))."
    }

    if ($Microsoft) {
        if ($podpis.SignerCertificate.GetNameInfo('SimpleName', $false) -cne 'Microsoft Corporation') {
            throw "Nieoczekiwany wydawca pliku Microsoft: $plik."
        }
        # WebView2 może zawierać dodatkowy podpis dla innego programu zaufania.
        $opcje = @('/pa', '/tw')
    } else {
        if ($podpis.SignerCertificate.GetCertHashString('SHA256') -ne $odcisk) {
            throw "Niezgodny certyfikat wydawcy: $plik ($($podpis.SignerCertificate.Subject))."
        }
        $opcje = @('/pa', '/all', '/tw')
    }

    $wynik = & $narzedzie verify @opcje $plik 2>&1
    $kod = $LASTEXITCODE
    $podpisy = @($wynik | Select-String '^\s*\d+\s+\S+\s+\S+\s*$' |
        Where-Object Line -Match '^\s*\d+\s+sha256\s+RFC3161\s*$')
    if ($kod -ne 0 -or $podpisy.Count -ne 1 -or $podpisy[0].Line -notmatch '^\s*0\s+') {
        throw ("SignTool odrzucił podpis lub format znacznika czasu: $plik.`n" + ($wynik -join "`n"))
    }
    if (-not $Microsoft -and @($wynik | Select-String '^\s*\d+\s+').Count -ne 1) {
        throw "Oczekiwano jednego podpisu Authenticode: $plik."
    }
    Write-Host "Zweryfikowano Authenticode: $plik ($($podpis.SignerCertificate.Subject))."
}

$Sciezka = (Get-Item -LiteralPath $Sciezka).FullName
Sprawdz-Podpis $Sciezka -Microsoft:$Microsoft
if ($Tryb -eq 'Plik') { exit }

$archiwizer = Join-Path $env:ProgramFiles '7-Zip/7z.exe'
if (-not (Test-Path -LiteralPath $archiwizer -PathType Leaf)) { throw 'Wymagany jest 7-Zip.' }
$katalogRozpakowany = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) "pomagier-nsis-$([guid]::NewGuid())")
try {
    $dane = & $archiwizer x -y "-o$($katalogRozpakowany.FullName)" $Sciezka 2>&1
    if ($LASTEXITCODE -ne 0) { throw ($dane -join "`n") }

    $pliki = @(Get-ChildItem -LiteralPath $katalogRozpakowany.FullName -Recurse -File -Include '*.exe', '*.msi', '*.dll')
    foreach ($nazwa in @('ultimate-pomagier.exe', 'System.dll', 'nsDialogs.dll', 'nsis_tauri_utils.dll', 'StartMenu.dll', 'MicrosoftEdgeWebView2RuntimeInstaller.exe')) {
        if ($nazwa -notin $pliki.Name) { throw "Brak komponentu instalatora: $nazwa." }
    }
    foreach ($plik in $pliki) {
        $webview = $plik.FullName -eq (Join-Path $katalogRozpakowany.FullName '$TEMP/MicrosoftEdgeWebView2RuntimeInstaller.exe')
        Sprawdz-Podpis $plik.FullName -Microsoft:$webview
    }
} finally {
    Remove-Item -LiteralPath $katalogRozpakowany.FullName -Recurse -Force
}

if ($SprawdzInstalacje) {
    if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
        throw 'Cicha instalacja jest przeznaczona dla efemerycznego runnera GitHub Actions.'
    }
    $katalogInstalacji = Join-Path $env:RUNNER_TEMP "pomagier-instalacja-$([guid]::NewGuid())"
    # NSIS traktuje /D jako ostatni argument i obsługuje w nim spacje bez cudzysłowów.
    $proces = Start-Process -FilePath $Sciezka -ArgumentList "/S /D=$katalogInstalacji" -WorkingDirectory $env:RUNNER_TEMP -WindowStyle Hidden -PassThru -Wait
    if ($proces.ExitCode -ne 0) { throw "Instalator NSIS zakończył się kodem $($proces.ExitCode)." }
    foreach ($nazwa in @('ultimate-pomagier.exe', 'uninstall.exe')) {
        Sprawdz-Podpis (Join-Path $katalogInstalacji $nazwa)
    }
}
