# Ultimate Pomagier — projekt materiałów do Microsoft Partner Center

**Do akceptacji właściciela.** Materiały dotyczą aplikacji Windows dla zespołów obsługujących szkolenia. Przed zgłoszeniem wymagają zatwierdzonego zakresu funkcji, danych wydawcy, praw do zasobów oraz akceptacji treści prywatności. Teksty poniżej można przenieść do formularza po uzupełnieniu tych braków.

## Dane od właściciela

| Pole | Co przekazać |
| --- | --- |
| Typ konta | Potwierdzony typ konta wydawcy w Partner Center. Dla użycia firmowego przyjęto roboczo konto Company zgodnie z dotychczasową procedurą projektu. |
| Zarezerwowana nazwa aplikacji | Dokładna nazwa z rezerwacji i przyjęta nazwa w ofercie. Projekt używa „Ultimate Pomagier”. |
| Package Identity Name | Wartość z tożsamości przypisanej do zarezerwowanego produktu, do `MSIX_NAZWA`. |
| Publisher | Pełna wartość identyfikatora wydawcy, łącznie z prefiksem `CN=`, do `MSIX_WYDAWCA`. |
| Publisher Display Name | Nazwa wyświetlana wydawcy z Partner Center, do `MSIX_NAZWA_WYDAWCY`. |
| Właściciel oferty | Zatwierdzona nazwa podmiotu, kontakt wsparcia i prywatności, zatwierdzony adres polityki prywatności i wymagane dane dla obsługiwanych rynków. |
| Zakres pilota | Lista zaproszonych w Private audience, zatwierdzony zakres funkcji i sposób przekazania syntetycznych instrukcji lub poświadczeń testerom. |

Wersja P04 ma `Test.UltimatePomagier` i `CN=Test Ultimate Pomagier`. Do docelowego workflow zostaną użyte dane przypisane do rezerwacji po odbiorze i decyzji właściciela. [Dotychczasowa procedura i odnośniki Microsoft](dystrybucja-windows-msix.md#konto-koszty-i-warunki-store)

## Opis krótki

Obsługa szkoleń, dokumentów i kompletowania paczek w jednej aplikacji.

## Opis pełny

Ultimate Pomagier wspiera codzienną obsługę szkoleń. Pozwala przygotować Szczegóły organizacyjne i użyć ich w dokumentach, takich jak program szkolenia, lista obecności, ankieta, karta na drzwi, dyplom i checklista paczki. Zespół może zapisać szkic, wrócić do dokumentu i wygenerować plik do wydruku lub dalszej pracy.

W Checklistach paczek można śledzić kompletowanie, zapisywać historię i dołączać zdjęcia. Kartoteki oraz moduły zadań i magazynu pomagają utrzymać porządek w danych używanych na stanowisku. Poprawiacz Prezentacji obsługuje pracę z plikami PPTX i może korzystać z lokalnego programu do renderowania PDF.

Wersja Windows używa lokalnych profili i kont aplikacji. Dane w osobnych profilach lub instalacjach nie są automatycznie synchronizowane. Eksport do PDF lub DOCX zależy od wybranego generatora. Aplikacja jest przeznaczona do pracy w języku polskim.

## Wymagania i zależności

- Windows 11 x64 od kompilacji 22000 oraz Microsoft Edge WebView2 Evergreen. Potwierdzić zachowanie kandydata na czystym obrazie z WebView2 i bez niego. Nie deklarować w ofercie instalacji runtime przez pakiet MSIX przed tą próbą.
- PowerPoint z obsługą automatyzacji COM jest używany do renderowania PDF w Poprawiaczu Prezentacji, gdy jest dostępny. Wariant Store respektuje politykę uruchamiania PowerShell. LibreOffice jest wykrywanym fallbackiem. Office i LibreOffice są zależnościami opcjonalnymi tego przepływu. Pozostałe funkcje aplikacji korzystają z wbudowanych mechanizmów generowania i eksportu odpowiednich formatów.
- Zakres wymagań sieciowych, urządzeń drukujących i integracji zależnych od stanowiska właściciel potwierdza na zatwierdzonym pakiecie. Konto aplikacji jest inicjalizowane lokalnie. Materiały certyfikacyjne przygotować na danych syntetycznych. Scenariusz PowerPoint wymaga dostępnej instalacji Office.

## Instrukcje dla testerów Microsoft

1. Uruchom aplikację jako zwykły użytkownik Windows. Na ekranie **Pierwsza konfiguracja konta lokalnego** wpisz syntetyczne imię i nazwisko, login oraz dwukrotnie hasło testowe, co najmniej osiem znaków bez spacji. Wybierz **Utwórz konto lokalne**. Pierwsze konto otrzyma rolę Architekt. Na przygotowanym stanowisku z istniejącym kontem użyj wyłącznie zatwierdzonych danych testowych z pola dla certyfikacji.
2. Utwórz syntetyczne szkolenie oraz dokument. Otwórz podgląd, zapisz wersję roboczą i wyeksportuj dokument PDF. W generatorze obsługującym DOCX zapisz również DOCX i otwórz oba pliki. W razie potrzeby wydrukuj dokument na drukarce PDF.
3. Otwórz Checklisty paczek, skompletuj przykładową paczkę i załącz syntetyczne zdjęcie. Zapisz, zamknij aplikację i sprawdź po restarcie, czy dokument oraz zdjęcie otwierają się w tym samym profilu.
4. Dla Poprawiacza Prezentacji użyj dołączonego syntetycznego PPTX. Zapisz poprawiony PPTX. Jeśli dostępny jest PowerPoint albo LibreOffice, zweryfikuj render PDF. Na stanowisku bez nich sprawdź komunikat i opcję wczytania ręcznie przygotowanego PDF.
5. W panelu wersji odczytaj komunikat o aktualizacjach przez Microsoft Store. Zachowaj wynik i wersję aplikacji. Dane dostępu, gotowe pliki i zakres funkcji podlegają zatwierdzeniu przez właściciela przed przesłaniem formularza.

## Uzasadnienie `runFullTrust`

Aplikacja używa klasycznej powłoki Windows napisanej w Tauri. Osadzony interfejs uruchamia się w WebView2, a kod natywny obsługuje lokalną bazę kont SQLite, operacje na plikach wybranych przez użytkownika, systemowe okna zapisu, drukowanie oraz opcjonalne renderowanie prezentacji przez lokalnie dostępny PowerPoint lub LibreOffice. Proces działa z prawami zalogowanego użytkownika. Normalne użycie nie wymaga uprawnień administratora. To uprawnienie jest potrzebne do uruchomienia istniejącego procesu Win32 i wykonania tych operacji.

## Projekt polityki prywatności

**Podmiot odpowiedzialny i kontakt** — `[zatwierdzona nazwa podmiotu]`, `[adres kontaktu w sprawie prywatności]`. Właściciel uzupełnia także datę obowiązywania i docelowy adres publikacji polityki.

Aplikacja umożliwia przechowywanie w profilu danych wprowadzonych przez użytkowników, w tym informacji o szkoleniach, uczestnikach, klientach i trenerach, dokumentów, załączników i zdjęć paczek. Dane służą prowadzeniu pracy związanej ze szkoleniami oraz przygotowaniu i przechowywaniu dokumentów. W wersji Windows konta i uprawnienia są przechowywane w lokalnej bazie, a dane operacyjne są oddzielone według profilu. Użytkownik może zapisać dokument lub kopię danych w wybranym miejscu. Kopie mogą zawierać dane osobowe i materiały operacyjne.

Właściciel potwierdza i opisuje przed publikacją cele i podstawy prawne, rzeczywiste role w przetwarzaniu, odbiorców, okres przechowywania, transfery, prawa osób i sposób zgłoszeń. Potwierdza także faktyczne połączenia sieciowe zatwierdzonej wersji, ewentualne użycie usług Microsoft/Office/LibreOffice, zakres diagnostyki i zasady postępowania z kopiami oraz ręcznie wysyłanymi plikami. Powyższy opis techniczny nie rozstrzyga tych kwestii za właściciela.

## Zrzuty do przygotowania

- Ekran główny z syntetycznym szkoleniem i podstawową nawigacją.
- Szczegóły organizacyjne szkolenia z syntetycznym klientem i grupą.
- Generator z widoczną edycją i podglądem dokumentu.
- Checklista paczki z syntetycznym zdjęciem bez etykiety, adresu i numeru przesyłki.
- Poprawiacz Prezentacji z syntetyczną planszą, jeżeli funkcja pozostaje w zatwierdzonej ofercie.

Użyj docelowego kandydata, zatwierdzonego brandingu i polskiego interfejsu. Sprawdź wymagane formaty i wymiary w formularzu przed przygotowaniem finalnych plików. Usuń z ujęć dane organizacji, obsługi, historii systemowej, testowe poświadczenia i ścieżki profilu.

## Ustawienie Private audience

1. Właściciel rezerwuje nazwę i potwierdza konto wydawcy. Wybiera zatwierdzoną wersję aplikacji i przygotowuje ograniczoną grupę zaproszonych z obsługiwanymi kontami Microsoft. Dla kont służbowych Entra ID potwierdza inną drogę, jeśli grupa prywatna ich nie obsługuje.
2. W ustawieniach widoczności MSIX wybiera **Private audience** i wskazuje grupę, zanim udostępni ofertę. Potwierdza ustawienia rynku i ręczne zwolnienie wersji po certyfikacji według aktualnego formularza.
3. Po akceptacji właściciel sprawdza widoczność na koncie z listy i na koncie kontrolnym spoza listy. Ścieżkę przejścia do publicznej oferty traktuje jako osobną decyzję. [Procedura pilota i dokumentacja Microsoft](dystrybucja-windows-msix.md)
