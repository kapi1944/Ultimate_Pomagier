# Testy przeglądarkowe

Wymagania: Node.js 24, `npm ci` i zainstalowany Google Chrome. Testy używają pakietu `playwright` z pliku blokady oraz kanału `chrome`; nie wymagają pobierania przeglądarek Playwright.

## Uruchamianie

`npm run test:e2e` uruchamia lokalne serwery Vite (tryb demonstracyjny i produkcyjny frontend deweloperski), przekazuje ich adresy przez `POMAGIER_ADRES` i `POMAGIER_ADRES_PRODUKCYJNY` i wykonuje przez `node --test` wyłącznie dwa domyślne pliki: `importMailaSzczegolow` i `ochronaSzczegolow`. **Samo polecenie bez argumentów nie jest dowodem zaliczenia wszystkich testów E2E.**

Inne pliki wskazuje się jawnie: `npm run test:e2e -- --test-concurrency=1 testy/wybrany.przegladarka.test.mjs`.

Jeżeli istnieje build produkcyjny (`npm run build`), runner uruchamia dodatkowo `vite preview` katalogu `dist` i przekazuje adres w `POMAGIER_ADRES_PODGLADU_PRODUKCJI` (korzysta z niego `wersjaProduktu`).

Zmienne środowiskowe przeglądarki:

| Zmienna | Znaczenie |
|---|---|
| `POMAGIER_CHROME` | ścieżka do pliku wykonywalnego Chrome (testy, które ją obsługują) |
| `POMAGIER_PRZEGLADARKA` | **nazwa kanału** Playwright (`chrome`, `msedge`), używana przez `aktualizacjeDesktop` i `dystrybucja` |

Dane przeglądarki powstają w odizolowanych kontekstach testowych. Testy zakładają domyślną skalę interfejsu 85%; testy geometrii ustawiają jawnie skalę 100%.

## Zestawy testowe

| Zestaw | Pliki lub polecenia | Kiedy |
|---|---|---|
| Szybkie CI | 97 plików wybieranych przez `pretest`, `test`, wywoływane przez nie skrypty npm i krok magazynu danych oraz bramy E4 w [CI](../.github/workflows/ci.yml). Dodatkowo 8 plików E2E wymienionych poniżej, lint i build. | PR i push na `main` |
| Rozszerzone E2E | 28 plików wymienionych poniżej. [E2E rozszerzone](../.github/workflows/e2e-rozszerzone.yml) wybiera wszystkie `*.przegladarka.test.mjs` poza szybkim CI i dwoma testami ręcznymi. | Poniedziałek 03:17 UTC, PR zmieniający workflow lub ręcznie z zakładki Actions przez **Run workflow** |
| Kontrakty desktop i dystrybucja | `test:desktop` uruchamia `aktualizacjeDesktop.test.ts`, `pakietowanieDesktop.test.mjs`, `publikacjaAktualizacjiWindows.test.mjs` i `wersjaAplikacji.test.mjs`. `test:dystrybucja` uruchamia `dystrybucja.test.mjs`, `platformyNatywne.test.ts` i `rejestrWydan.test.ts`. | CI oraz odpowiednie workflow instalatora i dystrybucji |
| Natywne Windows | `launcher.test.mjs` i `launcher.test.ps1` przez `test:launcher` w [Instalatorze Windows](../.github/workflows/desktop-windows.yml). `kontaDesktop.natywne.test.mjs` i `kontaDesktop.demo.test.mjs` lokalnie przez `test:konta:desktop` i `test:konta:demo`. | Instalator na PR i push na `main`. Konta WebView2 ręcznie przy zmianach kont lub powłoki Windows. |
| Odbiór dystrybucji na urządzeniu | `aktualizacjaWindows.natywna.test.mjs` i `aktualizacjaAndroid.natywna.py` w [Odbiorze natywnym](../.github/workflows/odbior-natywny.yml). | Ręcznie z artefaktami wersji bazowej i odbieranej |
| Testy ręczne | `dyplomyCzcionka.przegladarka.test.mjs` uruchamia się przez runner E2E na Windows z Segoe Print. `test:reset-hasel:przegladarka` uruchamia `resetowanieHasel.przegladarka.test.mjs` i wymaga zbudowanego `dist` oraz toolchainu Rust. `resetowanieHasel.test.ts` uruchamia `test:reset-hasel`. | Przy zmianach typografii lub resetowania haseł |
| Testy ręczne Programu | `drukProgramu.test.ts` i `wcieciaProgramu.test.ts` uruchamia się przez `node --import ./testy/rejestrujLoaderTs.mjs --test` ze wskazanymi plikami. | Przy zmianach druku lub wcięć Programu |

### Pliki E2E

Nazwy w tabeli mają wspólną końcówkę `.przegladarka.test.mjs` i znajdują się w `testy/`.

| Zestaw | Nazwy plików |
|---|---|
| Szybkie CI (8) | `backupMigracjiE4`, `checklistyPaczek`, `importMailaSzczegolow`, `kontekstUzytkownika`, `ochronaSzczegolow`, `paneleBoczne`, `podgladSzczegolow`, `wydajnoscSzczegolow` |
| Rozszerzone E2E (28) | `aktualizacjeDesktop`, `bezpieczenstwoEdytora`, `dokumentyMonitora`, `dyplomy`, `dystrybucja`, `harmonogramPracy`, `hierarchiaMagazynu`, `importListyOcr`, `importMailaDyplomow`, `kalendarzPracy`, `kartyNaDrzwi`, `koloryRutyn`, `konta`, `menuBoczne`, `monitorWysylek`, `osCzasuPulpitu`, `pakietyPdf`, `prezentacje`, `publikacjaBezUmowy`, `reorganizacjaPulpitu`, `rutyny`, `skalaInterfejsu`, `sortowanieUzytkownikow`, `ustawieniaProgramu`, `wcieciaProgramu`, `wersjaProduktu`, `wyszukiwanieGlobalne`, `zapotrzebowaniaZakupowe` |
| Ręczne (2) | `dyplomyCzcionka`, `resetowanieHasel` |

Automatyczny render PowerPoint w pliku `prezentacje` jest pomijany bez zainstalowanego PowerPointa. Pełny przebieg tego pliku można wykonać ręcznie na Windows z PowerPointem.

Nowy plik `*.przegladarka.test.mjs` automatycznie trafia do rozszerzonego E2E. Przy przeniesieniu go do szybkiego CI dopisz plik w `ci.yml` i dopisz jego nazwę do wykluczeń w `e2e-rozszerzone.yml`.

## CI

GitHub Actions uruchamia oba zestawy E2E na `ubuntu-latest` z Google Chrome. Wynik kroku zawiera listę plików oraz liczniki zaliczonych, niezaliczonych i pominiętych testów. Nowszy rozszerzony przebieg dla tego samego refu anuluje starszy. Rozszerzony zestaw pomija pliki szybkiego CI, a standardowe runnery publicznego repozytorium działają poza przydziałem rozliczanym przez GitHub. [Rozliczanie GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

Środowisko musi zezwalać Chrome na dostęp do localhost. Brak Chrome lub zależności kończy krok błędem. W środowisku ograniczonym sieciowo pakiety można dostarczyć przez dozwolony rejestr lub lokalną pamięć npm.

Uwaga lokalna: równoległe kompilacje (np. Rust/Tauri) potrafią zająć cały procesor i dać fałszywe niepowodzenia z limitem czasu. W razie wątpliwości powtórz plik osobno lub sprawdź wynik w CI.
