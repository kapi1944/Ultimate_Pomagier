param([switch]$Wyczysc)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'Przygotowanie CKA jest przeznaczone dla efemerycznego runnera GitHub Actions.'
}

$katalog = Join-Path $env:RUNNER_TEMP 'esigner-cka'
$archiwum = Join-Path $katalog 'cka.zip'
$instalacja = Join-Path $katalog 'instalacja'
$klucz = Join-Path $instalacja 'master.key'
$narzedzie = Join-Path $instalacja 'eSignerCKATool.exe'
if ($Wyczysc) {
    if (Test-Path -LiteralPath $klucz -PathType Leaf) {
        try {
            & $narzedzie unload *> $null
            if ($LASTEXITCODE -ne 0) { throw 'Nie udało się wyładować certyfikatu CKA.' }
        } finally {
            Remove-Item -LiteralPath $klucz -Force
        }
    }
    exit
}
if (-not $env:ESIGNER_USER -or -not $env:ESIGNER_PASSWORD -or -not $env:ESIGNER_TOTP_SECRET) {
    throw 'Brak danych dostępowych eSigner.'
}
$uzytkownik = $env:ESIGNER_USER
$haslo = $env:ESIGNER_PASSWORD
$sekretTotp = $env:ESIGNER_TOTP_SECRET
$env:ESIGNER_USER = $null
$env:ESIGNER_PASSWORD = $null
$env:ESIGNER_TOTP_SECRET = $null
New-Item -ItemType Directory -Path $instalacja | Out-Null
Invoke-WebRequest -Uri 'https://github.com/SSLcom/eSignerCKA/releases/download/v1.1.2/SSL.COM-eSigner-CKA_1.1.2.zip' -OutFile $archiwum
if ((Get-FileHash -LiteralPath $archiwum -Algorithm SHA256).Hash -ne '071CA52986795E7A00DFBD87CC5818D03AF74DAAC32DFE32AFD4171B676C4D13') {
    throw 'Niezgodna suma pakietu CKA.'
}
Expand-Archive -LiteralPath $archiwum -DestinationPath $katalog
$instalatory = @(Get-ChildItem -LiteralPath $katalog -Recurse -File -Filter 'SSL.COM eSigner CKA_*_build_*.exe')
if ($instalatory.Count -ne 1) { throw 'Nie rozpoznano struktury zatwierdzonej paczki CKA.' }
$podpis = Get-AuthenticodeSignature -LiteralPath $instalatory[0].FullName
if ($podpis.Status -ne 'Valid' -or $podpis.SignerCertificate.GetNameInfo('SimpleName', $false) -cne 'SSL Corp') {
    throw 'Instalator CKA nie ma prawidłowego podpisu SSL Corp.'
}
$proces = Start-Process -FilePath $instalatory[0].FullName -ArgumentList "/CURRENTUSER /VERYSILENT /SUPPRESSMSGBOXES /DIR=`"$instalacja`"" -WindowStyle Hidden -PassThru -Wait
if ($proces.ExitCode -ne 0) { throw "Instalator CKA zakończył się kodem $($proces.ExitCode)." }

# Uwierzytelnienie działa w obrębie konta runnera. Wyjście klienta może zawierać dane dostępu.
foreach ($plik in @('RegisterKSP.exe', 'eSignerCSP.Config.exe')) {
    & (Join-Path $instalacja $plik) *> $null
    if ($LASTEXITCODE -ne 0) { throw "Rejestracja eSigner CKA nie powiodła się ($plik)." }
}
& $narzedzie config -mode product -user $uzytkownik -pass $haslo -totp $sekretTotp -key $klucz -r *> $null
if ($LASTEXITCODE -ne 0) { throw 'Konfiguracja eSigner CKA nie powiodła się.' }
foreach ($polecenie in @('unload', 'load')) {
    & $narzedzie $polecenie *> $null
    if ($LASTEXITCODE -ne 0) { throw "eSigner CKA odrzucił polecenie $polecenie." }
}
