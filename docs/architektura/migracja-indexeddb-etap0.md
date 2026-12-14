# Migracja do IndexedDB — etap 0: inwentarz, pomiar i decyzje

Data: 2026-12-10. Plan całości: [plan-migracji-indexeddb.md](plan-migracji-indexeddb.md). Etap nie zmienia kodu w `src/` ani danych użytkownika.

## 1. Co dostarcza etap

| Element | Plik | Rola |
|---|---|---|
| Inwentarz kluczy | `skrypty/pomiarMagazynuDanych.mjs` (`inwentarzKluczy`) | Jedyne źródło listy kluczy na potrzeby migracji: obszar, status, plik właściciela. |
| Pomiar z pliku | `skrypty/pomiarMagazynuDanych.mjs` | Raport rozmiarów z kopii z Ustawień (v1, v2, E4) albo z wyniku skryptu konsoli. Plik kopii sprawdzają istniejące walidatory aplikacji. |
| Pomiar w przeglądarce | `skrypty/pomiarMagazynuKonsola.js` | Zbiera nazwy i długości wszystkich kluczy `localStorage`, rozmiar zdjęć paczek i `navigator.storage.estimate()`. Działa tylko w trybie odczytu. |
| Strażnik inwentarza | `testy/pomiarMagazynuDanych.test.mjs` | Test nie przejdzie, jeśli w `src/` pojawi się stały klucz storage spoza inwentarza. Jest częścią `npm test`. |

Raport nigdy nie zawiera wartości. Zmienną część kluczy, na przykład ID użytkownika w `menuDrzewo.v1.*`, zastępuje `*`.

## 2. Jak wykonać pomiar

### Profil Windows (aplikacja desktop)

Wydania desktop nie mają DevTools, więc pomiar idzie przez plik kopii:

1. W aplikacji wybierz Ustawienia → Dane → **Pobierz kopię migracyjną E4**. Kopia obejmuje też zdjęcia paczek. Jeśli tej opcji nie ma, wybierz **Utwórz kopię teraz**.
2. W katalogu repozytorium uruchom:

   ```powershell
   node --import ./testy/rejestrujLoaderTs.mjs skrypty/pomiarMagazynuDanych.mjs "C:\ścieżka\do\kopii.json"
   ```

   Dodaj `--json`, jeśli raport ma trafić do dalszej analizy.

Kopia celowo pomija sesję, bazę kont i klucze spoza listy kopii. Te klucze są zwykle małe, ale suma z kopii jest **dolnym oszacowaniem** zajętości `localStorage`. Raport zaznacza to w pierwszej linii.

### Wersja web lub dev

1. Na stronie Pomagiera otwórz DevTools → Console i wklej całą treść `skrypty/pomiarMagazynuKonsola.js`.
2. Przeglądarka pobierze plik `pomiar-magazynu-RRRR-MM-DD.json`.
3. Przetwórz go tym samym poleceniem co kopię.

### Limit `localStorage` w WebView2

Limit zależy od hosta przeglądarki. Pomiar w przeglądarce podglądu Claude (Chromium 156 w Electron) wykazał 52 428 800 znaków, czyli 100 MiB w UTF-16. Ta wartość **nie jest reprezentatywna** dla WebView2. Limit WebView2 trzeba zmierzyć w buildzie `npm run desktop:dev`. Ma on DevTools i osobny profil (`pl.ultimatepomagier.desktop.dev`), więc nie dotyka danych produkcyjnych. Sondę binarną, czyli zapis tymczasowego klucza do błędu `QuotaExceededError` i jego usunięcie, uruchamiaj wyłącznie w takim profilu testowym.

## 3. Inwentarz — podsumowanie

66 pozycji (klucze i wzorce), po scaleniu z `main` (`3016683`, wydanie 4.2.0):

| Obszar | Aktywne | Historyczne | Bez zapisu |
|---|---:|---:|---:|
| Dokumenty | 16 | 2 | — |
| Szczegóły organizacyjne | 4 | 4 | — |
| Programy szkoleń | 3 | — | — |
| Pulpit i zadania | 1 | — | — |
| Kartoteki | 4 | — | — |
| Magazyn i zakupy | 1 | — | — |
| Konta i sesja | 6 | — | 2 |
| Ustawienia i interfejs | 16 | 1 | — |
| Kopie i operacje | 5 | 1 | — |

Statusy:

- **AKTYWNY**: kod zapisuje klucz.
- **HISTORYCZNY**: klucz jest tylko odczytywany przy migracji starszych danych albo figuruje wyłącznie na liście kopii. Dotyczy to `ultimatePomagier.kopieRobocze`, `szczegolyOrganizacyjne.{opublikowane,historia,kopieRobocze}`, `karta-na-drzwi.dokumentId`, `ultimate-pomagier-3.5-szczegoly-organizacyjne`, `menuDrzewo.v1` bez sufiksu i `migracjaDokumentow.kopia.*`.
- **BEZ_ZAPISU**: kod czyta klucz, którego nic w `src/` nie zapisuje. Dotyczy to `ultimate-pomagier.zalogowany-uzytkownik` (Replikator, Szablony dokumentów) i `ultimate-pomagier.aktywna-rola` (Replikator). Prawdopodobnie to pozostałość po starszym modelu sesji. Migracja ich nie zmienia, a wyjaśnienie wymaga osobnego zadania.

Ustalenia istotne dla kolejnych etapów:

- **Klucze o największym potencjale wzrostu:** rejestr dokumentów (zapisywany skompresowany przy braku miejsca), `dokumenty.zasoby-obrazow.v1` (obrazy jako tekst), lokalne kopie `backup.lokalny.v1.*` i kopia bezpieczeństwa rejestru. Pomiar ma potwierdzić ich udział.
- **Klucze stanu operacji:** `backup.lokalny.v1.odtwarzanie` i `backup.odtwarzanieE4.v1` oznaczają przerwane odtwarzanie. Migracja w etapie 3 może ruszyć dopiero po dokończeniu lub wycofaniu takiej operacji przez istniejące mechanizmy startu.
- **Klucze z ID użytkownika:** `menuDrzewo.v1.*`, `wyszukiwanie.v1.*` i `prezentacje.kolor.v1.*` przechodzą do IndexedDB bez zmiany nazw.
- **Nazwy, które nie są kluczami:** `ultimatePomagier.zdjeciaPaczek` (baza IndexedDB), prefiksy nazw pobieranych plików oraz `backup.programy.rejestr.v1` (klucz tylko wewnątrz pliku kopii). Strażnik inwentarza je pomija.

## 4. Decyzje przyjęte 2026-12-10

- **D1. Zakres.** Migrujemy każdy klucz z prefiksem aplikacji (`ultimatePomagier.`, `ultimate-pomagier`, `szczegolyOrganizacyjne.`), także historyczne i nieznane, bez zmiany wartości. Klucze spoza tych prefiksów zostają w `localStorage`. W `localStorage` dochodzi tylko znacznik `ultimatePomagier.magazyn.v1`. Nieznane klucze aplikacji z pomiarów trzeba przypisać w inwentarzu przed etapem 3.
- **D2. Downgrade.** Po migracji starsze wersje nie są wspierane. Wdrożeń web nie cofamy poniżej wersji z migracją.
- **D3. Karencja.** Oryginały zostają w `localStorage` przez dwa wydania lub 30 dni. Ich usunięcie to etap 6, z potwierdzeniem.
- **D4. Zdjęcia paczek.** Przenosimy je do wspólnej bazy w etapie 4, żeby odtwarzanie E4 było jedną transakcją.
- **D5. Kolejność.** Etap 1 rusza po scaleniu PR #26 i #27.

## 5. Wyniki pomiarów

Do uzupełnienia po pomiarze realnych profili. Wpisuj tylko liczby, bez nazw klientów ani dokumentów.

| Data | Profil / urządzenie | Źródło | `localStorage` razem | Rejestr zapisany / rozpakowany | Zdjęcia paczek | Największe klucze | Nieznane klucze |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

## 6. Kryteria zakończenia etapu 0

- Co najmniej jeden pomiar realnego profilu Windows oraz profilu web, jeśli wersja web jest używana produkcyjnie.
- Zmierzony limit `localStorage` w WebView2 (`desktop:dev`).
- Brak nieznanych kluczy aplikacji w pomiarach albo przypisanie ich w inwentarzu.
- Decyzje D1–D5 zapisane (sekcja 4).
