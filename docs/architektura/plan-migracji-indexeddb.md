# Plan migracji danych trwałych z `localStorage` do IndexedDB

Data: 2026-12-10. Punkt bazowy: gałąź `codex/p05a1-import-e4` (`90dc4f3`). Dokument jest planem. Nie zmienia kodu ani danych.

## 1. Po co migracja

- **Limit miejsca.** `localStorage` ma limit rzędu kilku MB na origin. Rejestr dokumentów już go dotyka. Gdy zapis zgłasza `QuotaExceededError`, `rejestrDokumentow.ts` zapisuje rejestr ponownie w postaci gzip+base64 (format `wersja: 4`, `serializacjaRejestruDokumentow.ts`). To obejście, a nie rozwiązanie. Obrazy dokumentów (`ultimate-pomagier.dokumenty.zasoby-obrazow.v1`) też leżą w `localStorage` jako tekst.
- **Kopie lokalne konkurują o to samo miejsce.** Kopie `ultimatePomagier.backup.lokalny.v1.*` i kopia bezpieczeństwa rejestru zajmują ten sam limit co dane, które chronią.
- **Brak wspólnej transakcji.** Zdjęcia paczek są w IndexedDB, a reszta w `localStorage`. Odtwarzanie E4 musi więc koordynować dwa magazyny bez wspólnej transakcji, co opisuje `docs/audyty/odbior-p05a-2026-12-04.md`, pkt 3. Wspólny magazyn IndexedDB pozwoli zapisać odtworzenie w jednej transakcji.
- **Wydajność.** Każdy odczyt parsuje cały JSON synchronicznie w wątku UI. Plan nie usuwa tego od razu (pkt 3), ale przygotowuje grunt pod zapis strukturalny.

## 2. Stan wyjściowy potwierdzony w kodzie

| Obszar | Fakt |
|---|---|
| Skala | 43 pliki w `src/`, około 200 wywołań: `getItem` 95, `setItem` 75, `removeItem` 24, `key`/`length` po 2. |
| Charakter API | Wszystkie odczyty są synchroniczne, także w inicjalizatorach `useState` i w renderze. |
| Synchronizacja okien | 8 miejsc nasłuchuje zdarzenia `storage`, między innymi pulpit, monitor wysyłek, checklisty, użytkownicy i Szczegóły. |
| Start | `main.tsx` uruchamia aplikację asynchronicznie przed `createRoot`. Jest tam miejsce na wczytanie magazynu. |
| IndexedDB | Tylko baza `ultimatePomagier.zdjeciaPaczek`, magazyn `zdjecia` (`zdjeciaPaczek.ts`). |
| Kopie | `backupDanych.ts` przegląda klucze `localStorage` według białej listy sekcji. E4 dokłada zdjęcia z IndexedDB. |
| Desktop | `daneDesktop.ts` przenosi klucze między profilami kont przez Tauri (`przygotuj_migracje_danych`, `migracja_danych_konta`). Strona Rust operuje na mapie `klucz → tekst`. |
| Testy | 71 plików w `testy/` podstawia własny `globalThis.localStorage`. |
| Legacy | Dwa repozytoria dokumentów działają równolegle (`docs/audyty/audyt-magazynow-danych.md`). Ta migracja ich **nie** konsoliduje. |

## 3. Decyzja architektoniczna

### Wybrane: synchroniczna fasada z pamięcią w RAM nad IndexedDB

Powstaje jeden moduł `src/wspolne/dane/magazynTrwaly.ts` z API zgodnym z używanym podzbiorem `Storage`: `getItem`, `setItem`, `removeItem`, `key`, `length`. Dochodzi do tego `nasluchujZmian(klucz?, funkcja)` zamiast zdarzenia `storage`.

- **Start.** Przed renderem jeden odczyt `getAll` z IndexedDB wypełnia mapę w pamięci.
- **Odczyt.** Jest synchroniczny, z mapy. Wywołujący kod nie zmienia kontraktu.
- **Zapis.** Mapa zmienia się od razu. Kolejka łączy zapisy tego samego klucza i zapisuje je w IndexedDB w jednej transakcji na takt pętli zdarzeń. Potwierdzenie zapisu daje `oncomplete`.
- **Błąd zapisu.** Wpis zostaje w kolejce jako „niepotwierdzony”. Użytkownik widzi komunikat, a zapis jest ponawiany. Danych w pamięci nie wolno odrzucić.
- **Zamknięcie.** Kolejka opróżnia się na `pagehide` i `visibilitychange`. Okno Tauri czeka na opróżnienie w `onCloseRequested`.
- **Wiele okien i kart.** Okna Tauri `main` i `obszar` oraz karty przeglądarki mają osobne mapy. Po zapisie `BroadcastChannel` rozsyła `{klucz, wersja}`, a odbiorca odświeża klucz z IndexedDB i wywołuje `nasluchujZmian`. Semantyka „ostatni zapis wygrywa per klucz” jest taka sama jak dziś w `localStorage`.
- **Wartości.** W pierwszej wersji wartości pozostają tekstami, identycznymi z dzisiejszymi. Migracja kopiuje więc dane bajt w bajt i nie zmienia żadnego formatu domenowego.

### Odrzucone

- **Asynchroniczne repozytoria w całej aplikacji.** Wymagałyby przebudowy około 200 miejsc, w tym inicjalizacji stanu komponentów. Ryzyko regresji jest zbyt duże jak na zysk. Można do tego wrócić per moduł po etapie 6.
- **Nowa zależność produkcyjna (Dexie, `idb`).** Potrzebny jest jeden magazyn klucz–wartość, a wzorzec już istnieje w `zdjeciaPaczek.ts`. Do testów Node wystarczy `fake-indexeddb` jako `devDependency`.
- **Migracja tylko dużych kluczy.** Dwa źródła prawdy wymagałyby rozstrzygania dla każdego klucza osobno i utrudniłyby kopie oraz E4. Przenosimy cały zakres białej listy.

### Układ bazy

Baza `ultimatePomagier.dane`, wersja 1:

- `wpisy`: klucz = dotychczasowy klucz `localStorage`, wartość `{ wartosc: string, zmieniono: string, wersja: number }`;
- `meta`: stan migracji, odciski SHA-256 skopiowanych kluczy, wersja schematu.

Zdjęcia paczek zostają na razie w osobnej bazie. Ich przeniesienie do `ultimatePomagier.dane` jest opcją w etapie 6.

### Zasada źródła prawdy

W `localStorage` zostaje tylko mały znacznik `ultimatePomagier.magazyn.v1 = "indexeddb"`.

- Brak znacznika oznacza, że źródłem prawdy jest `localStorage` i trzeba wykonać migrację.
- Znacznik oraz `meta.stan = UKONCZONA` oznaczają, że źródłem prawdy jest IndexedDB.
- Znacznik bez kompletnej bazy, na przykład po wyczyszczeniu danych witryny, zatrzymuje start i pokazuje ekran odzyskiwania. **Nigdy nie wracamy po cichu do nieaktualnego `localStorage`.**

## 4. Etapy

Każdy etap jest osobnym PR z własnymi testami. Etapy 1 i 2 nie zmieniają danych użytkownika.

### Etap 0 — pomiar i decyzje (bez zmian w kodzie produkcyjnym)

- Diagnostyka lokalna, bez telemetrii, w Ustawieniach → Dane albo jako skrypt konsoli: rozmiar każdego klucza, suma, rozmiar bazy zdjęć i `navigator.storage.estimate()`.
- Pomiar na realnych profilach: Windows/WebView2, web i Android, jeśli jest używany.
- Biała lista: każdy klucz ze `src/` przypisany do jednej z grup „migrowany”, „zostaje w `localStorage`” (tylko znacznik) albo „historyczny”. Lista wynika z `rozpoznajSekcje`/`sekcjaStarszegoKlucza` w `backupDanych.ts` oraz kluczy sesji i kont.
- Decyzje z pkt 6.

**Odbiór:** tabela kluczy z rozmiarami i grupą, zatwierdzone decyzje. Narzędzia i inwentarz: [migracja-indexeddb-etap0.md](migracja-indexeddb-etap0.md).

### Etap 1 — fasada nad `localStorage` (refaktor bez zmiany zachowania)

- `magazynTrwaly.ts` z backendem `localStorage` i backendem pamięciowym do testów.
- Zamiana wszystkich bezpośrednich wywołań `localStorage` w `src/` na fasadę, moduł po module.
- Zamiana 8 nasłuchów `storage` na `nasluchujZmian`. Fasada w tym etapie tłumaczy natywne zdarzenie `storage`.
- Reguła ESLint (`no-restricted-globals` / `no-restricted-properties`) blokuje `localStorage` poza adapterem.
- Testy: wspólny helper backendu pamięciowego zamiast 71 lokalnych atrap, wprowadzany stopniowo. Stare atrapy nadal działają, bo backend `localStorage` korzysta z `globalThis.localStorage`.

**Odbiór:** `npm test`, `npm run lint`, `npm run build` i testy przeglądarkowe bez zmian wyników. `grep localStorage src/` daje tylko adapter i znacznik.

### Etap 2 — backend IndexedDB (wyłączony flagą)

- Hydratacja, kolejka zapisu, potwierdzenia, ponawianie, opróżnianie przy zamknięciu, `BroadcastChannel` i `navigator.locks` dla operacji wielokluczowych.
- Kolejność startu w `main.tsx`: najpierw hydratacja, potem `odzyskajPrzerwaneOdtwarzanie`, odzyskiwanie E4 i `przygotujDaneDesktop`. Obecnie te kroki czytają `localStorage` przed czymkolwiek innym.
- Komunikat o niepotwierdzonym zapisie w istniejącej warstwie powiadomień.
- Trwałe przechowywanie w wersji web: istniejące `poprosOTrwaleDane()` z `trwaloscDanychPrzegladarki.ts` (bez drugiego mechanizmu). W WebView2 zachowanie trzeba sprawdzić w pilocie.
- Testy Node z `fake-indexeddb`: zapis, odczyt, łączenie zapisów, błąd transakcji i ponowienie, dwa okna (dwie instancje fasady na jednej bazie).
- Test przeglądarkowy: zapis, przeładowanie i odczyt, a do tego dwie karty.

**Odbiór:** flaga domyślnie wyłączona, pełny zestaw testów zielony przy obu ustawieniach flagi.

### Etap 3 — jednorazowa migracja przy starcie

Procedura działa pod blokadą `navigator.locks` (`pomagier-migracja-magazynu`), przed renderem:

1. Jeśli jest znacznik i `UKONCZONA`, następuje tylko hydratacja.
2. Odczyt kluczy z białej listy z `localStorage` i SHA-256 każdej wartości.
3. Jedna transakcja `readwrite`: wyczyszczenie `wpisy` (pozostałości po przerwanej próbie), zapis wszystkich wpisów i `meta = { stan: SKOPIOWANA, odciski }`.
4. Ponowny odczyt i porównanie odcisków. Rozbieżność oznacza przerwanie: `localStorage` nadal jest źródłem prawdy, a użytkownik widzi komunikat.
5. `meta.stan = UKONCZONA`, a następnie zapis znacznika w `localStorage`.
6. **Oryginały zostają w `localStorage` nietknięte**, jako kopia na okres karencji (decyzja D3). Nie potrzeba więc dodatkowej kopii, która przekroczyłaby limit.

Przerwanie na dowolnym kroku przed punktem 5 powoduje powtórzenie całej procedury od zera. Migracja jest idempotentna i nie łączy rekordów, tylko kopiuje je klucz po kluczu.

Testy regresyjne:

- pusty profil;
- profil z rejestrem skompresowanym (`wersja: 4`);
- oba repozytoria dokumentów;
- uszkodzony JSON w jednym kluczu (kopiowany bez parsowania, więc nie blokuje migracji);
- przerwanie po każdym kroku;
- dwa okna startujące jednocześnie;
- znacznik bez bazy;
- dane powyżej 5 MB po migracji;
- kontrola, że po migracji żaden zapis nie trafia do `localStorage`.

### Etap 4 — kopie, E4 i konta desktop na nowym magazynie

- `utworzBackup`, kopie lokalne, `odzyskajPrzerwaneOdtwarzanie` i `daneDesktop.ts` korzystają z fasady. Kopie lokalne przestają konkurować o limit `localStorage`.
- Odtwarzanie E4: dane i ich stan operacji w jednej bazie. Ocenić, czy przenieść zdjęcia do `ultimatePomagier.dane`, żeby całe odtworzenie było jedną transakcją. Jeśli tak, potrzebna jest migracja bazy zdjęć z weryfikacją odcisków.
- Format plików kopii (v2 z SHA-256) i format E4 pozostają bez zmian. Pliki sprzed migracji muszą się dać odtworzyć.
- Testy: `backupMigracjaRestore`, `backupMigracjiE4.przegladarka`, `importKopiiE4.przegladarka` na nowym backendzie oraz kopia sprzed migracji odtworzona po migracji.

### Etap 5 — pilot i włączenie

- Flaga włączona na profilu testowym Windows (MSIX) i w wersji web testowej. Odbiór według `docs/odbior-msix-windows11.md` (P05B-05 już sprawdza izolację IndexedDB między profilami).
- Scenariusz z realną kopią profilu: aktualizacja, migracja, praca, restart, kopia i odtworzenie na czystym profilu.
- Po odbiorze włączenie domyślne i notatka w dokumentacji aktualizacji (kopia przed aktualizacją jest obowiązkowa).

### Etap 6 — porządki (osobne zadania, każde z jawną zgodą)

- Usunięcie oryginałów z `localStorage` po okresie karencji, z potwierdzeniem w Ustawieniach i kopią plikową.
- Kompresja rejestru przestaje być potrzebna do zapisu. **Odczyt formatu `wersja: 4` zostaje na stałe** dla starych kopii.
- Obrazy dokumentów jako `Blob` zamiast base64. Opcjonalnie zapis strukturalny zamiast tekstów JSON dla największych kluczy.
- Konsolidacja dwóch repozytoriów dokumentów pozostaje osobnym zadaniem według `audyt-magazynow-danych.md`.

## 5. Ryzyka i zabezpieczenia

| Ryzyko | Zabezpieczenie |
|---|---|
| Utrata zapisu przy nagłym zamknięciu (zapis w tle) | Zapis w następnym takcie, opróżnianie na `pagehide` i przy zamknięciu okna Tauri, rozważenie `durability: 'strict'` dla transakcji, test zabicia procesu w pilocie. |
| Rozjazd okien | `BroadcastChannel` + odświeżenie z bazy, `navigator.locks` dla operacji wielokluczowych, test dwóch instancji. |
| Wyczyszczenie danych witryny / eksmisja | Znacznik wymusza ekran odzyskiwania, `storage.persist()`, kopie plikowe. |
| Cofnięcie do starszej wersji aplikacji | Starsza wersja widziałaby nieaktualne oryginały w `localStorage`. Polityka bez downgrade po migracji (D2). |
| Konflikt z otwartymi PR #26/#27 (E4) | Etap 1 zaczynamy po ich scaleniu, bo dotyka tych samych plików. |
| Testy oparte na atrapach `localStorage` | Backend `localStorage` w etapie 1 zachowuje zgodność, a migracja helperów następuje stopniowo. |
| Rozszerzenie dwóch równoległych mechanizmów | Migracja kopiuje klucze bez zmiany semantyki i nie dotyka logiki obu repozytoriów dokumentów. |

## 6. Decyzje

Przyjęte 2026-12-10 zgodnie z rekomendacjami. Doprecyzowanie D1 i stan etapu 0: [migracja-indexeddb-etap0.md](migracja-indexeddb-etap0.md).

- **D1. Zakres.** Rekomendacja: wszystkie klucze z białej listy, a w `localStorage` tylko znacznik.
- **D2. Downgrade.** Rekomendacja: po migracji brak wsparcia dla starszych wersji. Aktualizator desktop i tak działa tylko w przód. Wdrożeń web nie cofamy poniżej wersji z migracją.
- **D3. Karencja oryginałów.** Rekomendacja: dwa wydania albo 30 dni, potem etap 6 z potwierdzeniem.
- **D4. Zdjęcia paczek.** Do wspólnej bazy w etapie 4 czy później. Rekomendacja: w etapie 4, jeśli odtwarzanie E4 ma być jedną transakcją.
- **D5. Start.** Rekomendacja: etap 0 od razu, a etap 1 po scaleniu PR #26 i #27.
