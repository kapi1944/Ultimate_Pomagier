# Ultimate Pomagier 4.0.0 — Windows

Obowiązujący wariant dystrybucji Windows z budżetem 0 zł opisuje [procedura Microsoft Store i MSIX](dystrybucja-windows-msix.md). Poniższe materiały o certyfikatach zachowują opcjonalną ścieżkę Authenticode. Do bieżących wydań GitHub nie włączaj `WINDOWS_AUTHENTICODE_REQUIRED`. Podpis Tauri nadal służy do weryfikacji aktualizacji NSIS.

## Zakres i wynik rozpoznania

Tauri 2 opakowuje ten sam statyczny build React/TypeScript/Vite z `dist/`. Nie dodaje serwera, Node.js, Git, telemetrii ani nowego magazynu domenowego. Dotychczasowe `npm run dev`, `npm run build` i katalog `launcher/` pozostają dostępne. Zmiana obejmuje powłokę, pakietowanie, ręczne aktualizacje i CI; nie stanowi pełnego audytu aplikacji.

Sprawdzono konfigurację Vite, launcher developerski, istniejący CI, źródła zasobów/runtime oraz bieżący rejestr i backupy. Fonty PDF, logotypy i worker PDF są lokalnymi zasobami builda. Operacyjne funkcje nie wymagają serwera; istniejący odnośnik do Google Drive wymaga internetu. Pobieranie plików Blob, drukowanie i otwieranie zewnętrznych stron wymagają osobnej akceptacji w WebView2.

Historyczny `docs/audyty/audyt-magazynow-danych.md` opisuje starszy stan; bieżący `rejestrDokumentow.ts` ma już schemat 3, historię i autosave. `backupDanych.ts` ma manifest, walidację i przywracanie z kopią przed operacją. Nadal istnieją klucze legacy i inne magazyny modułów. Powłoka nie konsoliduje ich ani nie zmienia ich migracji.

## Instalator i uruchomienie

- Docelowy plik: `Ultimate_Pomagier_4.0_Setup.exe` (wersja aplikacji 4.0.0).
- Windows x64, zalecany aktualny Windows 10/11. Inne architektury nie są pakietowane.
- NSIS `currentUser`: instalacja w `%LOCALAPPDATA%\Ultimate Pomagier`, bez żądania uprawnień administratora przez instalator aplikacji.
- Jedyny język instalatora: polski, w tym 27 dodatkowych komunikatów Tauri z `src-tauri/nsis/polski.nsh`. Standardowy szablon Tauri dodaje skrót menu Start oraz zaznaczone opcje skrótu pulpitu i uruchomienia na ekranie końcowym. Użytkownik może je odznaczyć.
- WebView2 Evergreen jest dołączony jako instalator offline. Instalator sprawdza runtime i instaluje go, gdy jest potrzebny. Polityki firmowe mogą zablokować instalację runtime; wymaga to testu na zarządzanym komputerze.
- Nie ma autostartu przy logowaniu do Windows. Uruchomienie po instalacji jest opcją instalatora.
- Plugin single-instance przenosi fokus do istniejącego okna, ograniczając równoczesne zapisy dwóch procesów.
- Ikony powstały z `public/logo-ultimate-pomagier.png` przez `tauri icon --fit contain`; zachowano pełną kompozycję.

## Budowanie

Wymagania wyłącznie na komputerze budującym: Node.js 24, npm, Rust stable MSVC, Visual Studio Build Tools z C++ i Windows SDK. `Cargo.lock` i `package-lock.json` utrwalają zależności; build używa `--locked`.

```powershell
npm ci
npm test
npm run lint
npm run build
npm run test:launcher
npm run test:desktop
npm run desktop:build
```

Pakiet testowy powstaje w `wydanie-desktop/testowe/Ultimate_Pomagier_4.0_Setup.exe`, obok sumy SHA-256. Aktualizacje są w nim wyłączone. Nie jest podpisanym wydaniem aktualizacyjnym. Wynik natywnego bundlera jest także w `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`.

`npm run desktop:dev` używa Vite na `localhost:1420` ze strictPort, osobnego identyfikatora `pl.ultimatepomagier.desktop.dev` i osobnego profilu WebView2. Nie zmienia domyślnego portu launchera przeglądarkowego. Plik `src-tauri/tauri.dev.conf.json` służy tylko developmentowi, nigdy wydaniu.

Workflow `.github/workflows/desktop-windows.yml` buduje na `windows-2022`. Push i PR przygotowują pakiet testowy z wyłączonymi aktualizacjami. Ręczne uruchomienie na tagu z `podpisane=true` przygotowuje pakiet wybranego kanału z podpisem aktualizatora Tauri. Nazwa artefaktu CI wskazuje `testowy`, `Tauri-bez-Authenticode` lub `Authenticode-Tauri`. Artefakt zawiera instalator i sumę SHA-256 oraz wygasa po 30 dniach. Publikacja jest osobnym workflow zatwierdzającym szkic.

## Logowanie i demonstracja

Usługa tożsamości nie jest podłączona: produkcyjne logowanie zwraca `NIEDOSTEPNE` i nie otwiera sesji. Kontrakt `UslugaTozsamosci` wymaga uwierzytelnienia, weryfikacji sesji i wylogowania po stronie prawidłowej usługi. Jej wdrożenie pozostaje blokerem pracy produkcyjnej.

`npm run dev:demo` udostępnia jawnie oznaczoną demonstrację wyłącznie w serwerze deweloperskim na interfejsie lokalnym. Wymagane są jednocześnie `DEV`, tryb `demonstracyjny` i jawna flaga demo. Statyczny build demonstracyjny (również istniejąca komenda `build:demo`) jest odrzucany. Zwykły build oraz instalator nie przyjmują demonstracyjnej sesji z localStorage. Nie używaj demonstracji do przechowywania rzeczywistych danych firmy.

Odciski SHA-256 źródeł `src/` i panelu logowania trafiają do wspólnego `wersja.json`, wraz z wersją, commitem i oznaczeniem zmienionych źródeł. Kontrola Tauri porównuje te same metadane z frontendem przed przygotowaniem artefaktu. Vite pomija obserwację `src-tauri/target/` i `wydanie-desktop/`, żeby równoległa kompilacja Rust i zapis instalatora nie blokowały serwera deweloperskiego na Windows.

## Podpisane aktualizacje Windows

Workflow Windows buduje i testuje artefakty. Wspólny workflow dystrybucji przekazuje przez `workflow_call` `podpisane=true`, kanał `stabilny`, opis zmian i wyłącznie sekrety Tauri. Przygotowuje szkic Windows/Android/WEB. Workflow `publikacja-wydania` uruchamia się ręcznie z `main` z parametrem `tag_wydania`. Po sprawdzeniu trzech platform, podpisu, zgodności metadanych i rosnącej wersji publikuje istniejący szkic przez chronione środowisko `wydania-produkcyjne`, a następnie aktualizuje `windows-stabilny.json` w technicznym prerelease `windows-aktualizacje`.

Klucze Tauri przekazuje się przez istniejące sekrety i zmienną publicznego klucza; nie wolno zastępować użytej wcześniej pary. Wersja X.Y.Z musi być wyższa niż wszystkie poprzednie wydania obu kanałów. Pierwsza instalacja z wyłączonym updaterem wymaga ręcznej instalacji podpisanego pakietu bez usuwania danych. Samo przygotowanie szkicu nie potwierdza odbioru instalacji ani zachowania danych.

Panel pozwala wybrać kanał stabilny lub testowy, obejrzeć opis, pobrać podpisany pakiet i osobno zatwierdzić instalację po zapisaniu formularzy i kopii danych. Wersja, kanał, commit i zgodność danych są sprawdzane przed pobieraniem. Kanał testowy jest obsługiwany przez build i klienta; centralny proces publikacji produkcyjnej obsługuje wyłącznie stabilne wspólne wydania. Nie ma niezależnego publikatora produkcyjnego Windows.

Migracja URL repozytorium wymaga potwierdzenia kompatybilności istniejących instalacji. Do tego czasu zachowujemy dotychczasowy endpoint i identyfikator pl.ultimatepomagier.desktop. Nie wolno uznawać samego przekierowania GitHub za test aktualizacji.

## Dane i granice aktualizacji

Identyfikator produkcyjny `pl.ultimatepomagier.desktop`, etykieta okna `main` i `useHttpsScheme: true` są trwałym kontraktem. Origin desktopowy Windows to `https://tauri.localhost`, a domyślny profil WebView2 znajduje się pod `%LOCALAPPDATA%\pl.ultimatepomagier.desktop`. Profil jest oddzielony od Edge/Chrome i od instalacji plików EXE. Nie wolno zmieniać tożsamości, schematu URL ani katalogu profilu w kolejnych wydaniach bez osobnej migracji.

Instalator zastępuje pliki aplikacji. Kod pakietowania i aktualizacji nie czyści localStorage, dokumentów, draftów, konfiguracji, historii ani profilu. Standardowy NSIS Tauri używa `/UPDATE` i pomija usuwanie danych podczas aktualizacji. Zwykłe odinstalowanie ma osobną, domyślnie niezaznaczoną opcję usunięcia danych — nie należy jej wybierać, jeśli dane mają pozostać.

Dane przeglądarkowe nie są automatycznie widoczne w desktopie. Nie skanujemy profili Chrome/Edge i nie kopiujemy LevelDB. Istniejący eksport/import w Ustawieniach → Dane pozostaje jedyną ścieżką ręcznego przeniesienia, po sprawdzeniu manifestu i treści na kopii testowej. Testy restore nie dowodzą jeszcze akceptacji przeniesienia między rzeczywistą przeglądarką a WebView2.

Zachowanie profilu nie gwarantuje zapisania zmian pozostających wyłącznie w pamięci formularza. Instalacja jest jawna i przypomina o zapisie oraz backupie. Ochrona nie obejmuje awarii dysku, ręcznego kasowania profilu ani niezgodnej przyszłej migracji domenowej.

## Akceptacja przed dystrybucją operacyjną

Wymagane na standardowym koncie Windows i danych testowych:

- świeża instalacja bez Node/Git, język polski, oba skróty, opcja uruchomienia, brak UAC dla aplikacji;
- instalacja WebView2 na maszynie bez runtime, także bez sieci i przy firmowych politykach;
- uruchomienie, ponowne uruchomienie, single-instance, import pliku, fonty, druk/PDF/DOCX i zapis pobieranych plików;
- dokumenty, historia, drafty i konfiguracja przed oraz po aktualizacji rzeczywistym podpisanym kolejnym wydaniem;
- odrzucenie uszkodzonej paczki, podpisu innym kluczem i brakującego podpisu; błąd sieci, „Później”, ponowna próba, restart po instalacji;
- oddzielenie profilu przeglądarki, desktop development i desktop production; kontrolowany import istniejącego backupu.

`npm run test:desktop` obejmuje wersje, oba kanały, deklarację zgodności, blokadę po błędzie podpisu, konfigurację Tauri oraz blokady publikacji. `npm run test:aktualizacje:przegladarka` uruchamia rzeczywisty interfejs React w Edge z atrapą IPC Tauri; wymaga dostępnego `playwright` (lub `POMAGIER_PLAYWRIGHT` wskazującego zewnętrzny pakiet). Sprawdza wykrycie wydania, brak aktualizacji, oba kanały, niezgodne dane, opis zmian, postęp, blokadę instalacji po błędzie podpisu, ponowne pobranie, odmowę zgody, błąd instalatora, błąd sieci i niezmienność testowego localStorage. Atrapa IPC nie wykonuje kryptografii, instalacji NSIS ani restartu. Odbiór dwóch rzeczywistych podpisanych wydań, brakującego/błędnego podpisu i zachowania kont SQLite/DPAPI oraz profilu WebView2 pozostaje wymagany przed pracą operacyjną.

Pozostałe ograniczenia poza zakresem powłoki: manifest backupu nadal używa historycznej etykiety `ultimate-pomagier-3.5` (nie jest źródłem wersji desktopowej), Vite ostrzega o dużym głównym bundle, a npm podczas instalacji zależności zgłosił 36 podatności (28 moderate, 8 high). Nie przeprowadzano audytu ani aktualizacji całego drzewa zależności.

Źródła mechanik Tauri: [instalatory Windows](https://v2.tauri.app/distribute/windows-installer/), [podpisane aktualizacje](https://v2.tauri.app/plugin/updater/), [referencja konfiguracji](https://v2.tauri.app/reference/config/). Konkretną konfigurację i zachowanie opisane powyżej należy oceniać razem z kodem tego repozytorium i wynikami testów.

## Lista plików etapu 4.0.0

```text
.github/workflows/ci.yml
.github/workflows/desktop-windows.yml
.gitignore
docs/desktop-windows.md
eslint.config.js
package-lock.json
package.json
skrypty/budujDesktop.mjs
src-tauri/Cargo.lock
src-tauri/Cargo.toml
src-tauri/build.rs
src-tauri/capabilities/desktop.json
src-tauri/icons/128x128.png
src-tauri/icons/icon.ico
src-tauri/nsis/polski.nsh
src-tauri/src/main.rs
src-tauri/tauri.conf.json
src-tauri/tauri.dev.conf.json
src/aplikacja/desktop/PanelAktualizacji.tsx
src/aplikacja/desktop/aktualizacjeDesktop.ts
src/aplikacja/ustawienia/WidokUstawien.tsx
testy/aktualizacjeDesktop.test.ts
testy/pakietowanieDesktop.test.mjs
```

## Wyniki lokalne — 2026-10-22

- `npm test`, `npm run lint`, `npm run build`: PASS.
- `npm run test:launcher`: PASS (testy Node oraz skrypt PowerShell).
- `npm run test:desktop`: PASS, 5 testów konfiguracji i 3 testy aktualizacji.
- `cargo fmt --manifest-path src-tauri/Cargo.toml --check`: PASS.
- `npm run desktop:build`: PASS, rzeczywisty build Rust MSVC i NSIS. Na tym stanowisku użyto Rust 1.99.1 w ignorowanym `.desktop-tools/`, bez zmiany systemowego PATH.
- Kontrola artefaktu: poprawny nagłówek PE, aplikacja x64, zgodna suma SHA-256. W wygenerowanym skrypcie NSIS potwierdzono `currentUser`, poziom `user`, polski język i własne tłumaczenia, skróty, uruchomienie po instalacji i warunek pomijający usuwanie profilu podczas `/UPDATE`. To kontrola artefaktu i skryptu, a nie wykonana aktualizacja zainstalowanej aplikacji.

Plik: `wydanie-desktop/testowe/Ultimate_Pomagier_4.0_Setup.exe`, **223 256 460 bajtów** (około 213 MiB).

SHA-256: `d0cbdeb9d850bd2fc52db064fdceb61616c3fa1654ba4339cbc1c7dbe7a1dcea`.

Status Authenticode: `NotSigned`. Pakiet testowy ma wyłączone aktualizacje; nie utworzono klucza produkcyjnego ani podpisanej paczki aktualizacyjnej. Nie wykonano instalacji na koncie współpracownika, akceptacji interfejsu WebView2 ani rzeczywistej aktualizacji między dwoma podpisanymi wydaniami. CI przygotowano, ale nie uruchomiono zdalnie. Nie wykonano push ani publikacji.

**Gotowość: pakiet do testów instalacyjnych. Dystrybucja operacyjna wymaga konfiguracji kluczy i wykonania opisanej akceptacji Windows, w tym zachowania danych po aktualizacji.**

## Wyniki lokalne etapu aktualizacji — 2026-10-25

- `npm test`, `npm run lint`, `npm run build`: PASS. Zarejestrowano nowy panel opisu zmian w obowiązującym manifeście widoków V4. Build zgłasza istniejące ostrzeżenia o wielkości paczki i mieszanym imporcie API Tauri.
- `npm run test:desktop`: PASS, 15 testów, w tym oba kanały, zgodność danych, blokady podpisanego wydania i publikacji. Testy metadanych oraz pakietowania nie wymagają już stałej wersji `4.0.0`, więc nie blokują następnego numeru wydania.
- `npm run test:dystrybucja`: PASS, 13 testów istniejącego rejestru i dystrybucji.
- `npm run test:aktualizacje:przegladarka`: PASS, rzeczywisty Edge i React z atrapą IPC Tauri. Dane testowego localStorage pozostały identyczne; nie jest to próba migracji zainstalowanej aplikacji.
- Natywne testy `offline_tests` z lokalnie zainstalowanego źródła `tauri-plugin-updater 2.14.0`: PASS, 10 testów. Uruchomiono `cargo test --manifest-path .desktop-tools/cargo/registry/src/index.crates.io-1949cf8c6b5b557f/tauri-plugin-updater-2.14.0/Cargo.toml --locked --lib offline_tests` z lokalnym Rust i CARGO_HOME. Testy używają publicznych wektorów testowych pluginu, sprawdzają rzeczywistą kryptografię: zmianę bajtów paczki, niepoprawny podpis/klucz, podpis bez wersji oraz niezgodność wersji z podpisem. Log: `.desktop-tools/testy-podpisu-tauri.log`. Pierwsza próba offline wymagała brakujących zależności testowych; ponowienie z pobraniem zależności i `--locked` przeszło. Nie modyfikowano źródeł pluginu ani nie generowano kluczy produkcyjnych.
- `actionlint` dla zmienionego workflow i wywołującego `dystrybucja.yml`: PASS. `git diff --check`: PASS.
- Brak sekretów, zmiennej klucza i wydań GitHub uniemożliwia odbiór publikacji na rzeczywistych artefaktach. Nie uruchomiono zdalnego Actions, podpisanego builda produkcyjnego, instalacji aktualizacji, restartu ani kontroli danych WebView2/SQLite/DPAPI po aktualizacji. Nie deklarujemy tych etapów jako zaliczonych.
- Praca na `main`, bez commita, push, tagowania, publikacji i tworzenia worktree. Zastaną zmianę w `src/kartoteki/uzytkownicy/widokUzytkownikow.css` pozostawiono poza zakresem.

## Konsolidacja publikacji — 2026-10-28

Obowiazujacy proces: desktop-windows.yml tylko buduje i testuje; dystrybucja.yml przygotowuje wspolny szkic trzech platform; publikacja-wydania.yml osobno zatwierdza publikacje i aktualizuje manifest stabilnego kanalu. Wczesniejszy opis publikuj=true oraz samodzielnej publikacji Windows jest nieaktualny. Testowy kanal pozostaje dostepny w buildzie i panelu; nie otrzymuje niezaleznego publikatora produkcyjnego. Migracja nazwy repozytorium wymaga potwierdzonej zgodnosci starych instalacji; w tym etapie nie publikujemy wydania.

## Authenticode i zaufanie wydawcy Windows

### Audyt oficjalnych wydań z 1 grudnia 2026

| Oficjalny plik | Authenticode | SHA-256 instalatora |
| --- | --- | --- |
| Ultimate Pomagier 4.1.2, NSIS x64 per użytkownik | `NotSigned`, SignTool kod 1 | `d93780475ca8daf1571a6cd2791c1814f7dbff5e26570bc978995574554c20a4` |
| Ogarniacz 1.2.3, Inno Setup x64 per użytkownik | `NotSigned`, SignTool kod 1 | `ffdabfbc7ddc5f318e3bea350c535d8b46d9585cc88cc5e1b5961e44d8dd4853` |

Sumy z pobranych plików zgadzają się z plikami `.sha256` i digestami GitHub. Suma Ogarniacza zgadza się też z jego `SHA256SUMS.txt`. W Pomagierze zweryfikowano odrębny podpis Tauri przy użyciu publicznego klucza aktualizatora z repozytorium, w tym podpisaną wersję 4.1.2 i zgodność z oboma manifestami. Ogarniacz wykrywa wersję Windows i otwiera oficjalne pobieranie w przeglądarce. Używa własnych metadanych i sum SHA-256.

W paczce Pomagiera brak podpisu `ultimate-pomagier.exe` i bibliotek NSIS `System.dll`, `nsDialogs.dll`, `nsis_tauri_utils.dll` oraz `StartMenu.dll`. Dołączony offline `MicrosoftEdgeWebView2RuntimeInstaller.exe` ma ważny podpis Microsoft Corporation i znacznik RFC 3161. Główny podpis przechodzi SignTool. Wydanie Windows wykorzystuje NSIS. Plugin Tauri wewnątrz aplikacji uruchamia ten sam finalny instalator NSIS, który pobiera użytkownik. Skrót menu Start wskazuje główny EXE. Katalog `launcher/` zawiera lokalny Launcher CMD/PowerShell do Vite spoza instalatora. `launch.ps1` ma status `NotSigned`, a format CMD nie ma obsługi Authenticode. `src-tauri/konta/` należy do osobnego narzędzia kont. Do kontroli produkcji należy również deinstalator NSIS oraz nowe komponenty paczki.

W Ogarniaczu rozpakowano wydanie Inno Setup 6.7.0 i potwierdzono `NotSigned` dla `Ogarniacz.Desktop.exe` i osadzonej `Ogarniacz.Desktop.dll`. W pakiecie .NET pozostałe 443 biblioteki zarządzane mają ważny podpis firmy Microsoft z oznaczeniem czasu. Siedem wpisów natywnych DLL, w tym dwie kopie WebView2Loader, ma ważny podpis firmy Microsoft z oznaczeniem czasu i przechodzi SignTool. Podpisy własnych plików, instalatora oraz wewnętrznych kopii uruchamianych przez Inno wymagają integracji w repozytorium Ogarniacza. Użyte ekstraktory nie udostępniły deinstalatorów obu aktualnych wersji. Ich kontrolę przewidziano po instalacji.

Metadane NSIS wywodzą producenta z `pl.ultimatepomagier.desktop`. Inno Setup ustawia `AppPublisher=Ogarniacz`. Pole producenta w metadanych instalatora i nazwa zweryfikowanego podpisującego w Windows pochodzą z różnych źródeł. Po podpisaniu Windows pokaże podmiot z certyfikatu, w wariancie IV może to być imię i nazwisko właściciela.

Blokadę Pomagiera 4.1.2 przez SAC potwierdzono w dzienniku Code Integrity. Zdarzenie 3077 z 1 grudnia 2026 wskazuje regułę `VerifiedAndReputableDesktop` i identyczny SHA-256 jak oficjalny instalator. Powiązane zdarzenie 3089 wskazuje zero podpisów. Dziennik zawiera również blokadę `Ogarniacz.Desktop.exe` z innym skrótem niż EXE z oficjalnej wersji 1.2.3. Podpisu nie ma także jej instalator, ale dziennik nie potwierdził blokady tego konkretnego pliku. Zachowanie SmartScreen dla tych plików pozostaje niepotwierdzone. Nowy poprawnie podpisany plik może początkowo wywołać ostrzeżenie reputacyjne. [Smart App Control](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/overview) · [Reputacja SmartScreen](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)

### Wybór certyfikatu

| Wariant | Dostępność i weryfikacja dla właściciela z Polski | Cena katalogowa |
| --- | --- | --- |
| SSL.com IV i eSigner | Weryfikacja tożsamości osoby dokumentem urzędowym. Klucz w chmurowym HSM, automatyzacja przez CKA lub CodeSignTool. Przed zakupem potwierdź akceptowany polski dokument i dostępność automatyzacji dla wybranego planu IV. | 129 USD/rok za IV i od 15 USD/mies. za eSigner według cennika, orientacyjnie 309 USD za 12 miesięcy przy tej stawce przed podatkami. [IV](https://www.ssl.com/products/software-integrity/code-signing/iv/) · [eSigner](https://www.ssl.com/products/software-integrity/signing-service/) |
| Certum Standard | Dostępny bez firmy. Dane osoby fizycznej mogą znaleźć się w certyfikacie. Certum wymaga weryfikacji tożsamości, np. dokumentu ze zdjęciem i potwierdzenia wizerunku. Wariant chmurowy opisuje logowanie SimplySign Desktop kodem z aplikacji mobilnej. Automatyzację bezobsługową trzeba uzgodnić z Certum przed zakupem. | Od 1 081,17 PLN brutto w chmurze lub 884,37 PLN brutto za zestaw kartowy. [Chmura](https://sklep.certum.pl/standard-code-signing-w-chmurze.html) · [Karta](https://sklep.certum.pl/standard-code-signing.html) · [Weryfikacja](https://pomoc.certum.pl/pl/proces-weryfikacji-certyfikatu-code-signing/) |
| OV i EV | OV służy do weryfikacji organizacji. Standardowy EV wymaga dodatkowego sprawdzenia podmiotu i reprezentacji. SSL.com reklamuje także osobny EV Sole Proprietor, lecz instrukcja walidacji wymienia weryfikację działalności i poświadczone dokumenty. Kwalifikację polskiej osoby bez działalności trzeba potwierdzić u wystawcy. EV i OV budują reputację SmartScreen stopniowo. | SSL.com od 129 USD/rok za OV, 349 USD za EV lub 359 USD za EV Sole Proprietor, plus metoda przechowywania klucza. Certum EV w chmurze od 1 966,77 PLN brutto. [Cennik SSL.com](https://www.ssl.com/products/software-integrity/signing-service/) · [Weryfikacja EV](https://www.ssl.com/guide/sole-proprietor-ev-application/) · [Certum EV](https://sklep.certum.pl/kup-certyfikat-code-signing) |
| Azure Artifact Signing | Public Trust dla osób fizycznych obejmuje USA i Kanadę. Polska kwalifikuje się geograficznie w ścieżce organizacyjnej z weryfikacją podmiotu. W ścieżce indywidualnej sprawdza się dokument i zgodność danych konta rozliczeniowego. Usługa ma OIDC GitHub Actions. | Basic 9,99 USD/mies. z 5 000 podpisów, Premium 99,99 USD/mies. z 100 000 podpisów. [Kwalifikacja](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) · [Cennik](https://learn.microsoft.com/azure/artifact-signing/how-to-change-sku) · [OIDC](https://github.com/Azure/artifact-signing-action/blob/main/docs/OIDC.md) |
| Microsoft Store | Indywidualne konto z dokumentem i selfie do zastosowań objętych warunkami programu. Polska jest rynkiem MSIX. Microsoft podpisuje zgłoszony MSIX po certyfikacji. Windows EXE/MSI dostarczony przez wydawcę wymaga własnego podpisu Authenticode. MSIX to oddzielny kanał z osobnym odbiorem zgodności danych i aktualizacji. | Rejestracja i podpis Store MSIX bez opłaty w aktualnym procesie. [Partner Center](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/partner-center-developer-account) · [Rynki dystrybucji](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/market-selection) · [Podpisywanie w Store](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options) |
| SignPath Foundation lub Certum Open Source | SignPath wymaga kwalifikowanego publicznego projektu OSS z licencją OSI, spełnienia warunków oraz akceptacji. Certum OSS weryfikuje tożsamość osoby fizycznej i ogranicza zastosowanie do OSS. Oba sprawdzane repozytoria nie deklarują licencji OSS dla całej aplikacji. | SignPath bez opłaty po przyjęciu. Certum OSS od 244,77 PLN brutto. [Warunki SignPath](https://signpath.org/terms) · [Certum OSS](https://sklep.certum.pl/kup-certyfikat-code-signing) |
| Certyfikat samopodpisany | Do testów w odizolowanym środowisku laboratoryjnym. Nie potwierdza publicznego zaufania SAC ani reputacji SmartScreen. | 0 PLN. [Opcje podpisu Microsoft](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options) |

Opcjonalna infrastruktura Authenticode została przygotowana dla certyfikatu RSA SSL.com IV i eSigner pod jedną tożsamością właściciela, z osobnymi chronionymi środowiskami wydań obu repozytoriów. Certum Standard to alternatywa z potwierdzoną obsługą osoby fizycznej w Polsce. Udokumentowany CKA dla eSigner używa danych konta i TOTP, więc pipeline używa sekretów środowiska GitHub. OIDC jest dostępne w Azure po spełnieniu wymagań Public Trust. [Integracja eSigner](https://www.ssl.com/how-to/integrating-esigner-with-ci-cd-pipelines-a-complete-setup-and-configuration-guide/) · [Wymagania certyfikatów Windows](https://learn.microsoft.com/en-us/security/trusted-root/program-requirements)

### Aktywacja w Pomagierze

1. Po uzyskaniu certyfikatu utwórz środowisko GitHub `podpisywanie-windows`. Przed dodaniem sekretów ustaw wymaganą akceptację zaufanej osoby i ogranicz wdrożenia do zatwierdzonych tagów wydania. Job sprawdza, czy wybrany tag pochodzi z `main`, przed instalacją zależności. Skonfiguruj `ESIGNER_USER`, `ESIGNER_PASSWORD` i `ESIGNER_TOTP_SECRET` wyłącznie w tym środowisku. Krok CKA przekazuje dane klientowi w czasie konfiguracji na efemerycznym runnerze. Klucz Authenticode pozostaje w HSM.
2. Zachowaj istniejący klucz aktualizatora i ustawienie `TAURI_UPDATER_PUBLIC_KEY` na poziomie repozytorium. Klucz i hasło Tauri można ograniczyć do środowiska podpisującego po potwierdzeniu, że żaden aktywny build nie korzysta z sekretów repozytorium poza nim. Odczyt konfiguracji GitHub potwierdził obecność sekretów Tauri i chronionego środowiska `wydania-produkcyjne`.
3. Ustaw na poziomie repozytorium `WINDOWS_AUTHENTICODE_CERT_SHA256` na 64 znaki hex odcisku publicznego certyfikatu wydawcy potwierdzonego u dostawcy. Po odnowieniu albo rotacji zaktualizuj odcisk oraz dane eSigner, jeżeli dostawca je zmienił. Zbuduj nowego kandydata i przeprowadź jego odbiór z nowym certyfikatem. Zmiana odcisku unieważnia poprzednią kontrolę szkicu. Dotychczas opublikowane pliki zachowują swoje podpisy i znaczniki czasu. Pusta flaga zachowuje tryb Tauri, a artefakt CI wskazuje brak Authenticode.
4. CKA 1.1.2 jest pobierany z konkretnego wydania. Skrypt sprawdza przypięty SHA-256 archiwum i podpis instalatora CKA. Tauri wybiera certyfikat z magazynu użytkownika runnera i podpisuje aplikację, komponenty NSIS, deinstalator i finalny Setup przez SignTool. Podpis pliku i żądanie znacznika RFC 3161 używają SHA-256. Kontrola rozpakowuje Setup i sprawdza rzeczywiście dołączone binaria, w tym niezależnie podpisany WebView2. Tauri generuje `.sig` po podpisaniu Setup. Dopiero kopia tego samego pliku dostaje sumę i metadane dystrybucji.
5. Po wdrożeniu workflow z `main` zmień reguły `wydania-produkcyjne`, aby pozwalały wyłącznie na gałąź `main` i nadal wymagały akceptacji. To odcina historyczne wersje workflow publikacji zapisane na tagach. Przed ustawieniem `WINDOWS_AUTHENTICODE_REQUIRED=true` potwierdź te reguły, ochronę `main` i ograniczenie ręcznej edycji Releases. GitHub pozwala uprawnionym osobom edytować szkic. Wstrzymaj inne zmiany szkicu od rozpoczęcia weryfikacji do publikacji, ponieważ API GitHub nie zapewnia atomowego porównania jego stanu przy publikowaniu.
6. Włączona kontrola odrzuca brakujące i dodatkowe załączniki. Etap z prawem odczytu sprawdza łańcuch, odcisk wydawcy, RFC 3161, podpis Tauri, wersję i sumę instalatora. Wykonuje też cichą instalację w osobnym katalogu efemerycznego runnera i sprawdza podpisy zainstalowanego EXE oraz deinstalatora. Etap z prawem publikacji ponownie sprawdza odcisk szkicu oraz odcisk certyfikatu i publikuje po identyfikatorze sprawdzonego wydania. W workflow podaj `tag_wydania` oraz `odebrany_windows_sha256` z odbioru na czystym Windows 11. Jeżeli istnieje `windows-stabilny.json`, zaznacz `odswiez_kanal_windows`, aby przenieść dotychczasowych klientów na nowe wydanie. [Podpisywanie komponentów NSIS w Tauri](https://github.com/tauri-apps/tauri/pull/15422) · [Aktualizator Tauri](https://v2.tauri.app/plugin/updater/)

### Zastosowanie tego samego podpisu w Ogarniaczu

W repozytorium Ogarniacza przygotuj CKA w jego chronionym jobie Windows. W MSBuild podpisz `Ogarniacz.Desktop.dll` po `PrepareForBundle` i przed `GenerateSingleFileBundle`. Sprawdź dołączone natywne biblioteki i zachowaj ważne podpisy Microsoft. Po `dotnet publish` podpisz finalny `Ogarniacz.Desktop.exe`. Użyj `SignTool` w Inno Setup wraz z `SignedUninstaller=yes`, aby podpisać Setup, wewnętrzne kopie uruchamiane przez Inno oraz `unins000.exe`. Po kompilacji Inno i kontroli Setup oblicz `.sha256`, `windows.json` oraz wpisy `SHA256SUMS.txt`. Przebieg wznawiający wydanie ma ponownie sprawdzić przywrócony instalator przed publikacją. Zachowaj identyfikator Inno `{5C14B35A-38BC-461F-8798-507EA25A4496}` i profil `%LOCALAPPDATA%\Ogarniacz\Desktop\WebView2`. Integracja tego repozytorium jest osobnym wdrożeniem. [Podpisywanie komponentów przed pakowaniem .NET](https://learn.microsoft.com/en-US/dotnet/core/deploying/single-file) · [Inno Setup SignTool](https://jrsoftware.org/inno-setup/documentation/topic_setup_signtool.htm)

### Odbiór na czystym Windows 11

1. Przygotuj odizolowane stanowisko Windows 11 x64 z aktualizacjami i Smart App Control w trybie **Włączony**. Zapisz wersję systemu, stan zabezpieczeń i czas próby. Pobierz plik z kanału testowego przez przeglądarkę, zachowując znacznik pobrania z Internetu. Zweryfikuj SHA-256, podpis i wydawcę we właściwościach pliku oraz w `Get-AuthenticodeSignature` i `signtool verify /pa /all /tw`. Dla dołączonego WebView2 sprawdź główny podpis Microsoft poleceniem `signtool verify /pa /tw`.
2. Zainstaluj podpisanego kandydata z konta użytkownika, w tym scenariusz bez WebView2, jeśli pozwala na to czysty obraz. Uruchom aplikację z menu Start i skrótu pulpitu. Skanuj zainstalowane EXE, DLL i deinstalator. W Ogarniaczu sprawdź też natywne biblioteki wypakowane przez jednoplikowy pakiet .NET. Zapisz tożsamość wydawcy wyświetlaną przez Windows oraz ewentualny komunikat SmartScreen.
3. Na osobnym obrazie z poprzednią wersją i syntetycznymi danymi sprawdź ręczną instalację na istniejącej wersji. Osobno sprawdź Pomagiera przez wbudowane pobranie i instalację aktualizacji Tauri z kontrolowanego źródła odbiorowego oraz Ogarniacza przez polecenie sprawdzania aktualizacji i pobranie w przeglądarce. Porównaj stan przed i po, w tym konfigurację, dokumenty i kopie robocze Pomagiera oraz dane i profil WebView2 Ogarniacza. Użyj także testów Launchera Vite jako osobnego przepływu developerskiego. Uruchom funkcję renderującą prezentacje w Pomagierze z lokalnym PowerPointem, ponieważ obecna ścieżka rozpakowuje osadzony skrypt PowerShell, którego kontrola PE nie obejmuje.
4. Sprawdź próbę z błędną sumą, obcym certyfikatem, brakiem znacznika czasu albo naruszeniem podpisu Tauri w ramach izolowanego odbioru. Oczekiwany wynik to odmowa publikacji lub instalacji przez właściwy mechanizm. Przy blokadzie zanotuj pełny komunikat, plik i skrót. W dzienniku `Microsoft-Windows-CodeIntegrity/Operational` porównaj zdarzenie 3077 i powiązane dane podpisu 3089. Na SAC w trybie oceny zdarzenie 3076 oznacza wykrytą próbę, którą tryb wymuszania mógłby zablokować. Zabezpieczenia pozostają włączone przez cały test. [Odbiór Smart App Control](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/test-your-app-with-smart-app-control)
5. Warunkiem odbioru jest instalacja, uruchomienie i aktualizacja obu aplikacji bez blokady w sprawdzanych konfiguracjach, zachowanie danych, prawidłowy wydawca oraz zielona kontrola finalnych plików. Otwarty komunikat reputacyjny SmartScreen zapisz jako osobny wynik i wyjaśnij przed publikacją. Po akceptacji przygotuj nowe tagi poprawkowe wyższe od ostatnich użytych wersji, np. `v4.1.3` i `v1.2.4`, jeśli nadal są wolne. Opublikowane instalatory, sumy i tagi wersji zachowują historyczną postać. Aktualizacja wskaźnika stabilnego kanału Pomagiera w technicznym prerelease `windows-aktualizacje` jest potrzebna do dotarcia nowego wydania do istniejących klientów i następuje dopiero po akceptacji.

Gdy poprzednia wersja jest blokowana przy uruchomieniu, sprawdź ręczną aktualizację podpisanym Setup na obrazie z już istniejącym profilem. Pełny przebieg aktualizatora Tauri sprawdź na drugim obrazie, na którym poprzedni dopuszczony build kandydujący używa tego samego klucza Tauri i testowanego profilu. Zapisz oba wyniki oddzielnie.

### Wykonane testy

Przeszły `npm test`, `npm run test:desktop`, `npm run test:dystrybucja`, `npm run test:launcher` z dostępem do lokalnego Vite, `npm run lint`, `npm run build`, `cargo fmt --check`, kontrola składni PowerShell, `actionlint` i `git diff --check`. Na plikach z audytu sprawdzono przyjęcie poprawnego Authenticode oraz odmowę przy braku podpisu, obcym odcisku, usuniętym znaczniku i zmodyfikowanych bajtach. Regresja z podpisem wygenerowanym przez CLI Tauri sprawdza poprawny plik, błędną wersję, błędny plik sumy i zmianę instalatora z przeliczoną sumą.

Lokalny `npm run desktop:build` zatrzymał się na błędzie Windows 4551 podczas wykonywania generatorów kompilacji Rust. Zabezpieczenia pozostały aktywne. Podpis produkcyjny, zdalny przebieg CKA, kompletna instalacja i aktualizacja na czystym Windows 11 pozostają do odbioru po wydaniu certyfikatu.
