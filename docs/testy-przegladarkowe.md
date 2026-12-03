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

## Warstwy

| Warstwa | Co | Kiedy | Gdzie |
|---|---|---|---|
| 1. Szybki wymagany | 8 plików: `paneleBoczne`, `importMailaSzczegolow`, `ochronaSzczegolow`, `wydajnoscSzczegolow`, `podgladSzczegolow`, `checklistyPaczek`, `backupMigracjiE4`, `kontekstUzytkownika` (+ `npm test`, `test:desktop`, `test:dystrybucja`, lint, build) | każdy PR i push na `main` | `.github/workflows/ci.yml` |
| 2. Szerszy regresyjny | wszystkie pozostałe `*.przegladarka.test.mjs` poza natywnymi (ok. 24 plików) | ręcznie, raz w tygodniu i po zmianie workflow; przed większą zmianą w danym module | `.github/workflows/e2e-rozszerzone.yml` |
| 3. Natywne Windows | `test:konta:desktop`, `test:konta:demo`, `test:launcher`, build Tauri/MSIX, `odbior-natywny.yml` | na wydania i zmiany w `src-tauri/`, kontach desktop i dystrybucji | workflowy Windows |
| 4. Usługa kont | `test:reset-hasel:przegladarka` (wymaga zbudowanej usługi testowej Rust) | przed zmianami w resetowaniu haseł i kontach | lokalnie / Windows |
| 5. Specjalne środowisko | `prezentacje`: test automatycznego renderu wymaga zainstalowanego PowerPointa (w innych środowiskach jest pomijany); `dyplomyCzcionka`: wymaga czcionki Segoe Print (tylko Windows) | ręcznie na Windows | lokalnie |

Zasada: nowy plik `*.przegladarka.test.mjs` trafia automatycznie do warstwy 2; do warstwy 1 przenosi się go świadomie (edycja `ci.yml`), bo wydłuża każdy PR.

## CI

GitHub Actions uruchamia warstwę 1 na `ubuntu-latest`, którego obraz zawiera Google Chrome. Brak przeglądarki lub zależności powoduje błąd testu, a nie jego pominięcie. Środowisko musi zezwalać Chrome na dostęp do localhost. W środowisku ograniczonym sieciowo pakiety należy dostarczyć przez dozwolony rejestr lub lokalną pamięć npm; nie wyłączać zabezpieczeń przeglądarki.

Uwaga lokalna: równoległe kompilacje (np. Rust/Tauri) potrafią zająć cały procesor i dać fałszywe niepowodzenia z limitem czasu. W razie wątpliwości powtórz plik osobno lub sprawdź wynik w CI.
