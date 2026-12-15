// Etap 0 migracji do IndexedDB: pomiar rozmiaru danych profilu bez zmiany aplikacji.
// Raport zawiera wyłącznie nazwy kluczy (z ukrytymi identyfikatorami użytkowników) i rozmiary, nigdy wartości.
//
// Uruchomienie:
//   node --import ./testy/rejestrujLoaderTs.mjs skrypty/pomiarMagazynuDanych.mjs <plik> [--json]
// <plik> to kopia z Ustawień → Dane (zwykła v1/v2 albo migracyjna E4) lub wynik skryptu konsoli
// skrypty/pomiarMagazynuKonsola.js. Plan: docs/architektura/plan-migracji-indexeddb.md.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const kluczZnacznikaMagazynu = 'ultimatePomagier.magazyn.v1'
const prefiksyAplikacji = ['ultimatePomagier.', 'ultimate-pomagier', 'szczegolyOrganizacyjne.']

// Inwentarz kluczy znalezionych w src/ (stan 2026-12-15). `wzorzec` z `*` ukrywa część zmienną, np. ID użytkownika.
// status: AKTYWNY — kod zapisuje klucz; HISTORYCZNY — tylko odczyt starszych danych lub wpis na liście kopii; BEZ_ZAPISU — kod czyta, nikt nie zapisuje.
export const inwentarzKluczy = [
  ['ultimatePomagier.rejestrDokumentow.v1', 'Dokumenty', 'AKTYWNY', 'wspolne/dokumenty/rejestrDokumentow.ts'],
  ['ultimatePomagier.rejestrDokumentow.kopia-bezpieczenstwa', 'Dokumenty', 'AKTYWNY', 'wspolne/dokumenty/rejestrDokumentow.ts'],
  ['ultimatePomagier.dokumenty.wspolne.v1', 'Dokumenty', 'AKTYWNY', 'wspolne/dokumenty/repozytoriumDokumentow.ts'],
  ['ultimatePomagier.dokumenty.historiaEksportow.v1', 'Dokumenty', 'AKTYWNY', 'wspolne/dokumenty/wersjonowanieDokumentow.ts'],
  ['ultimate-pomagier.dokumenty.zasoby-obrazow.v1', 'Dokumenty', 'AKTYWNY', 'wspolne/dokumenty/zasobyObrazowDokumentu.ts'],
  ['ultimate-pomagier.log-wymuszen-eksportu', 'Dokumenty', 'AKTYWNY', 'generatory/programy_szkolen/WidokProgramowSzkolen.tsx'],
  ['ultimate-pomagier.listy-obecnosci.szkic', 'Dokumenty', 'AKTYWNY', 'generatory/listy_obecnosci/WidokListObecnosci.tsx'],
  ['ultimate-pomagier.listy-obecnosci.szkic.dokumentId', 'Dokumenty', 'AKTYWNY', 'generatory/listy_obecnosci/WidokListObecnosci.tsx'],
  ['ultimate-pomagier.ankiety.szkic', 'Dokumenty', 'AKTYWNY', 'generatory/ankiety/WidokAnkiet.tsx'],
  ['ultimate-pomagier.ankiety.szkic.dokumentId', 'Dokumenty', 'AKTYWNY', 'generatory/ankiety/WidokAnkiet.tsx'],
  ['ultimate-pomagier.karta-na-drzwi.szkic', 'Dokumenty', 'AKTYWNY', 'generatory/karta_na_drzwi/WidokKartNaDrzwi.tsx'],
  ['ultimate-pomagier.karta-na-drzwi.szkic.dokumentId', 'Dokumenty', 'AKTYWNY', 'generatory/karta_na_drzwi/WidokKartNaDrzwi.tsx'],
  ['ultimate-pomagier.karta-na-drzwi.dokumentId', 'Dokumenty', 'HISTORYCZNY', 'generatory/karta_na_drzwi/WidokKartNaDrzwi.tsx'],
  ['ultimate-pomagier.karta-na-drzwi.szablony', 'Dokumenty', 'AKTYWNY', 'generatory/karta_na_drzwi/WidokKartNaDrzwi.tsx'],
  ['ultimate-pomagier.dyplomy.generator-pawla', 'Dokumenty', 'AKTYWNY', 'generatory/dyplomy/WidokDyplomow.tsx'],
  ['ultimate-pomagier.dyplomy.generator-pawla.dokumentId', 'Dokumenty', 'AKTYWNY', 'generatory/dyplomy/WidokDyplomow.tsx'],
  ['ultimate-pomagier.checklisty-paczek.szablony', 'Dokumenty', 'AKTYWNY', 'generatory/checklisty_paczek/szablonyChecklistPaczek.ts'],
  ['ultimatePomagier.kopieRobocze', 'Dokumenty', 'HISTORYCZNY', 'wspolne/dokumenty/migracjaStarszychDokumentow.ts'],
  ['ultimatePomagier.szczegolyOrganizacyjne.aktualnaWersja', 'Szczegóły organizacyjne', 'AKTYWNY', 'szczegoly_organizacyjne/uslugi/magazynWersjiRoboczych.ts'],
  ['ultimatePomagier.szczegolyOrganizacyjne.autosave', 'Szczegóły organizacyjne', 'AKTYWNY', 'szczegoly_organizacyjne/uslugi/magazynWersjiRoboczych.ts'],
  ['ultimatePomagier.szczegolyOrganizacyjne.autosave.*', 'Szczegóły organizacyjne', 'AKTYWNY', 'szczegoly_organizacyjne/uslugi/magazynWersjiRoboczych.ts'],
  ['ultimatePomagier.szczegolyOrganizacyjne.instancjaFormularza', 'Szczegóły organizacyjne', 'AKTYWNY', 'szczegoly_organizacyjne/uslugi/magazynWersjiRoboczych.ts'],
  ['ultimatePomagier.szczegolyOrganizacyjne.opublikowane', 'Szczegóły organizacyjne', 'HISTORYCZNY', 'wspolne/dokumenty/migracjaStarszychDokumentow.ts'],
  ['ultimatePomagier.szczegolyOrganizacyjne.historia', 'Szczegóły organizacyjne', 'HISTORYCZNY', 'wspolne/dokumenty/migracjaStarszychDokumentow.ts'],
  ['ultimatePomagier.szczegolyOrganizacyjne.kopieRobocze', 'Szczegóły organizacyjne', 'HISTORYCZNY', 'wspolne/dokumenty/migracjaStarszychDokumentow.ts'],
  ['ultimate-pomagier-3.5-szczegoly-organizacyjne', 'Szczegóły organizacyjne', 'HISTORYCZNY', 'wspolne/dane/backupDanych.ts (lista kopii)'],
  ['ultimate-pomagier-program-szkolenia-roboczy', 'Programy szkoleń', 'AKTYWNY', 'generatory/programy_szkolen/magazynKopiiRoboczychProgramu.ts'],
  ['ultimatePomagier.programySzkolen.autosave.v1', 'Programy szkoleń', 'AKTYWNY', 'generatory/programy_szkolen/magazynKopiiRoboczychProgramu.ts'],
  ['ultimatePomagier.programySzkolen.aktywnaKopiaRobocza', 'Programy szkoleń', 'AKTYWNY', 'generatory/programy_szkolen/magazynKopiiRoboczychProgramu.ts'],
  ['ultimatePomagier.pulpit.v1', 'Pulpit i zadania', 'AKTYWNY', 'zamkniete/pulpit/uslugi/magazynPulpitu.ts'],
  ['ultimate-pomagier.kartoteki.trenerzy', 'Kartoteki', 'AKTYWNY', 'kartoteki/trenerzyKartoteki.ts'],
  ['ultimate-pomagier.kartoteki.klienci', 'Kartoteki', 'AKTYWNY', 'kartoteki/klienciKartoteki.ts'],
  ['ultimate-pomagier.kartoteki.lokalizacje', 'Kartoteki', 'AKTYWNY', 'kartoteki/lokalizacje/magazynLokalizacji.ts'],
  ['ultimate-pomagier.kartoteki.szablony-dokumentow', 'Kartoteki', 'AKTYWNY', 'kartoteki/szablony_dokumentow/magazynSzablonowDokumentow.ts'],
  ['ultimatePomagier.zakupy.lokalizacje.v1', 'Magazyn i zakupy', 'AKTYWNY', 'moduly/zakupy/uslugi/magazynLokalizacji.ts'],
  ['ultimatePomagier.uzytkownicy.v1', 'Konta i sesja', 'AKTYWNY', 'kartoteki/uzytkownicy/magazynUzytkownikow.ts'],
  ['ultimatePomagier.uzytkownicy.kopiaPrzedZmiana.v2', 'Konta i sesja', 'AKTYWNY', 'kartoteki/uzytkownicy/magazynUzytkownikow.ts'],
  ['ultimatePomagier.uzytkownicy.kopiaPrzedMigracja.v2', 'Konta i sesja', 'AKTYWNY', 'kartoteki/uzytkownicy/magazynUzytkownikow.ts'],
  ['ultimatePomagier.uzytkownicy.uszkodzona.*', 'Konta i sesja', 'AKTYWNY', 'kartoteki/uzytkownicy/magazynUzytkownikow.ts'],
  ['ultimatePomagier.sesjaUzytkownika.v1', 'Konta i sesja', 'AKTYWNY', 'aplikacja/logowanie/sesjaUzytkownika.ts'],
  ['ultimatePomagier.zapamietanyLogin.v1', 'Konta i sesja', 'AKTYWNY', 'aplikacja/logowanie/uwierzytelnianie.ts'],
  ['ultimate-pomagier.zalogowany-uzytkownik', 'Konta i sesja', 'BEZ_ZAPISU', 'replikator_dokumentow, szablony_dokumentow'],
  ['ultimate-pomagier.aktywna-rola', 'Konta i sesja', 'BEZ_ZAPISU', 'replikator_dokumentow/WidokReplikatoraDokumentow.tsx'],
  ['ultimatePomagier.ustawieniaAplikacji.v1', 'Ustawienia i interfejs', 'AKTYWNY', 'aplikacja/ustawienia/magazynUstawienAplikacji.ts'],
  ['ultimatePomagier.menuPrzypiete', 'Ustawienia i interfejs', 'AKTYWNY', 'aplikacja/menu/preferencjeMenu.ts'],
  ['ultimatePomagier.menuWysuwanieZKrawedzi', 'Ustawienia i interfejs', 'AKTYWNY', 'aplikacja/menu/preferencjeMenu.ts'],
  ['ultimatePomagier.menuDrzewo.v1', 'Ustawienia i interfejs', 'HISTORYCZNY', 'wspolne/dane/backupDanych.ts (lista kopii)'],
  ['ultimatePomagier.menuDrzewo.v1.*', 'Ustawienia i interfejs', 'AKTYWNY', 'aplikacja/menu/preferencjeMenu.ts'],
  ['ultimatePomagier.panelJakosciPrzypiety', 'Ustawienia i interfejs', 'AKTYWNY', 'szczegoly_organizacyjne/widoki/WidokNowychSzczegolowOrganizacyjnych.tsx'],
  ['ultimatePomagier.panelJakosciWysuwanieZKrawedzi', 'Ustawienia i interfejs', 'AKTYWNY', 'szczegoly_organizacyjne/widoki/WidokNowychSzczegolowOrganizacyjnych.tsx'],
  ['ultimatePomagier.panelJakosci.szerokosc', 'Ustawienia i interfejs', 'AKTYWNY', 'wspolne/komponenty/RegulacjaSzerokosci.tsx'],
  ['ultimatePomagier.panel.*.szerokosc', 'Ustawienia i interfejs', 'AKTYWNY', 'wspolne/komponenty/RegulacjaSzerokosci.tsx'],
  ['ultimate-pomagier.panel-generatora.*.przypiety', 'Ustawienia i interfejs', 'AKTYWNY', 'moduly/dokumenty/wspolne/UkladGeneratoraDokumentu.tsx'],
  ['ultimate-pomagier.panel-generatora.*.wysuwanie', 'Ustawienia i interfejs', 'AKTYWNY', 'moduly/dokumenty/wspolne/UkladGeneratoraDokumentu.tsx'],
  ['ultimate-pomagier.dyplomy.panel-ustawien-przypiety', 'Ustawienia i interfejs', 'AKTYWNY', 'generatory/dyplomy/WidokDyplomow.tsx'],
  ['ultimate-pomagier.dyplomy.panel-ustawien-wysuwanie', 'Ustawienia i interfejs', 'AKTYWNY', 'generatory/dyplomy/WidokDyplomow.tsx'],
  ['ultimate-pomagier-aktywny-widok', 'Ustawienia i interfejs', 'AKTYWNY', 'aplikacja/layout/UkladAplikacji.tsx'],
  ['ultimatePomagier.prezentacje.kolor.v1.*', 'Ustawienia i interfejs', 'AKTYWNY', 'poprawiacz_prezentacji/modele/preferencjePodgladu.ts'],
  ['ultimatePomagier.prezentacje.orientacjaOkladki.v1.*', 'Ustawienia i interfejs', 'AKTYWNY', 'poprawiacz_prezentacji/modele/preferencjePodgladu.ts'],
  ['ultimatePomagier.podpowiedzTrwalosci.v1', 'Ustawienia i interfejs', 'AKTYWNY', 'wspolne/dane/trwaloscDanychPrzegladarki.ts'],
  ['ultimate-pomagier.aktualizacja.odlozona-wersja', 'Ustawienia i interfejs', 'AKTYWNY', 'aplikacja/desktop/powiadomienieOAktualizacji.ts'],
  ['ultimatePomagier.wyszukiwanie.v1.*', 'Ustawienia i interfejs', 'AKTYWNY', 'aplikacja/wyszukiwanie/mechanizmWyszukiwania.ts'],
  ['ultimatePomagier.backup.ostatniPelny.v1', 'Kopie i operacje', 'AKTYWNY', 'wspolne/dane/backupDanych.ts'],
  ['ultimatePomagier.backup.lokalny.v1.indeks', 'Kopie i operacje', 'AKTYWNY', 'wspolne/dane/backupDanych.ts'],
  ['ultimatePomagier.backup.lokalny.v1.odtwarzanie', 'Kopie i operacje', 'AKTYWNY', 'wspolne/dane/backupDanych.ts'],
  ['ultimatePomagier.backup.lokalny.v1.*', 'Kopie i operacje', 'AKTYWNY', 'wspolne/dane/backupDanych.ts'],
  ['ultimatePomagier.backup.odtwarzanieE4.v1', 'Kopie i operacje', 'AKTYWNY', 'wspolne/dane/odtwarzanieKopiiE4.ts'],
  ['ultimatePomagier.migracjaDokumentow.kopia.*', 'Kopie i operacje', 'HISTORYCZNY', 'wspolne/dane/backupDanych.ts (starsze kopie)'],
].map(([wzorzec, obszar, status, wlasciciel]) => ({ wzorzec, obszar, status, wlasciciel }))

function wyrazenieWzorca(wzorzec) {
  return new RegExp(`^${wzorzec.split('*').map((czesc) => czesc.replace(/[.+?^${}()|[\]\\-]/g, '\\$&')).join('.+')}$`)
}
const wyrazeniaInwentarza = inwentarzKluczy.map((pozycja) => ({ ...pozycja, wyrazenie: wyrazenieWzorca(pozycja.wzorzec) }))

/** Dokładny klucz ma pierwszeństwo przed wzorcem z `*` (np. `backup.lokalny.v1.indeks` przed `backup.lokalny.v1.*`). */
export function rozpoznajKlucz(klucz) {
  const dokladna = wyrazeniaInwentarza.find((pozycja) => pozycja.wzorzec === klucz)
  const pozycja = dokladna ?? wyrazeniaInwentarza.find((kandydat) => kandydat.wzorzec.includes('*') && kandydat.wyrazenie.test(klucz))
  const czyAplikacji = prefiksyAplikacji.some((prefiks) => klucz.startsWith(prefiks))
  // Decyzja D1: migrujemy każdy klucz z prefiksem aplikacji, także nieznany. W localStorage zostaje tylko znacznik.
  const grupa = klucz === kluczZnacznikaMagazynu ? 'ZNACZNIK' : czyAplikacji ? 'MIGROWANY' : 'POZA_APLIKACJA'
  if (pozycja) return { wzorzec: pozycja.wzorzec, obszar: pozycja.obszar, status: pozycja.status, grupa }
  return { wzorzec: czyAplikacji ? klucz : '(klucz spoza aplikacji)', obszar: 'Nieznane', status: 'NIEZNANY', grupa }
}

/**
 * @param {Array<{ klucz: string, znaki: number, znakiRozpakowane?: number }>} wpisy znaki = długość klucza + długość wartości (jednostki UTF-16, jak liczy localStorage)
 * @param {{ zrodlo: string, zdjecia?: { liczba: number, bajty: number } | null, szacunek?: { uzycie?: number, limit?: number } | null, pelnyProfil: boolean, ostrzezenia?: string[] }} kontekst
 */
export function zbudujRaport(wpisy, kontekst) {
  const grupy = new Map()
  for (const wpis of wpisy) {
    const opis = rozpoznajKlucz(wpis.klucz)
    const klucz = `${opis.obszar}\u0000${opis.wzorzec}`
    const grupa = grupy.get(klucz) ?? { ...opis, liczbaKluczy: 0, znaki: 0, znakiRozpakowane: 0 }
    grupa.liczbaKluczy += 1
    grupa.znaki += wpis.znaki
    grupa.znakiRozpakowane += wpis.znakiRozpakowane ?? wpis.znaki
    grupy.set(klucz, grupa)
  }
  const pozycje = [...grupy.values()].sort((a, b) => b.znaki - a.znaki)
  const suma = (filtr) => pozycje.filter(filtr).reduce((wynik, pozycja) => wynik + pozycja.znaki, 0)
  const znakiRazem = suma(() => true)
  return {
    zrodlo: kontekst.zrodlo,
    pelnyProfil: kontekst.pelnyProfil,
    liczbaKluczy: wpisy.length,
    znakiRazem,
    bajtyUtf16Razem: znakiRazem * 2,
    znakiMigrowane: suma((pozycja) => pozycja.grupa === 'MIGROWANY'),
    zdjecia: kontekst.zdjecia ?? null,
    szacunek: kontekst.szacunek ?? null,
    pozycje,
    ostrzezenia: kontekst.ostrzezenia ?? [],
    nieznane: pozycje.filter((pozycja) => pozycja.status === 'NIEZNANY' && pozycja.grupa === 'MIGROWANY').map((pozycja) => pozycja.wzorzec),
  }
}

function formatujRozmiar(bajty) {
  if (bajty < 1024) return `${bajty} B`
  if (bajty < 1024 * 1024) return `${(bajty / 1024).toFixed(1)} KiB`
  return `${(bajty / 1024 / 1024).toFixed(2)} MiB`
}

export function formatujRaport(raport) {
  const procent = (znaki) => raport.znakiRazem ? `${((znaki / raport.znakiRazem) * 100).toFixed(1)}%` : '0%'
  const wiersze = raport.pozycje.map((pozycja) => [
    pozycja.obszar, pozycja.wzorzec, String(pozycja.liczbaKluczy), formatujRozmiar(pozycja.znaki * 2),
    pozycja.znakiRozpakowane !== pozycja.znaki ? formatujRozmiar(pozycja.znakiRozpakowane * 2) : '', procent(pozycja.znaki), pozycja.status, pozycja.grupa,
  ])
  const naglowek = ['Obszar', 'Klucz / wzorzec', 'Kluczy', 'Rozmiar UTF-16', 'Po rozpakowaniu', 'Udział', 'Status', 'Migracja']
  const szerokosci = naglowek.map((tekst, kolumna) => Math.max(tekst.length, ...wiersze.map((wiersz) => wiersz[kolumna].length)))
  const linia = (wiersz) => wiersz.map((tekst, kolumna) => tekst.padEnd(szerokosci[kolumna])).join('  ').trimEnd()
  const wynik = [
    `Źródło: ${raport.zrodlo}${raport.pelnyProfil ? '' : ' (kopia: bez sesji, kont i kluczy spoza listy kopii)'}`,
    `Kluczy: ${raport.liczbaKluczy}, razem ${formatujRozmiar(raport.bajtyUtf16Razem)} w localStorage (${raport.znakiRazem} znaków), do migracji ${formatujRozmiar(raport.znakiMigrowane * 2)}`,
  ]
  if (raport.zdjecia) wynik.push(`Zdjęcia paczek (IndexedDB): ${raport.zdjecia.liczba}, ${formatujRozmiar(raport.zdjecia.bajty)}`)
  if (raport.szacunek?.uzycie !== undefined) wynik.push(`navigator.storage.estimate(): użycie ${formatujRozmiar(raport.szacunek.uzycie)}${raport.szacunek.limit ? `, limit ${formatujRozmiar(raport.szacunek.limit)}` : ''}`)
  wynik.push('', linia(naglowek), linia(szerokosci.map((szerokosc) => '-'.repeat(szerokosc))), ...wiersze.map(linia))
  if (raport.ostrzezenia.length) wynik.push('', ...raport.ostrzezenia.map((tekst) => `Uwaga: ${tekst}`))
  if (raport.nieznane.length) wynik.push('', `Klucze aplikacji spoza inwentarza (do przypisania przed etapem 3): ${raport.nieznane.join(', ')}`)
  return wynik.join('\n')
}

async function zaladujModulyAplikacji() {
  const korzen = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const modul = (sciezka) => import(pathToFileURL(join(korzen, sciezka)).href)
  const [backup, e4, serializacja] = await Promise.all([
    modul('src/wspolne/dane/backupDanych.ts'), modul('src/wspolne/dane/backupMigracjiE4.ts'), modul('src/wspolne/dokumenty/serializacjaRejestruDokumentow.ts'),
  ])
  return { sprawdzPlikBackupu: backup.sprawdzPlikBackupu, odczytajBackupMigracjiE4: e4.odczytajBackupMigracjiE4, odczytajZapisRejestru: serializacja.odczytajZapisRejestru }
}

/** Plik kopii jest weryfikowany istniejącymi walidatorami aplikacji; pomiar nie ma własnego parsera formatu kopii. */
export async function zmierzPlik(tekst) {
  const odczyt = JSON.parse(tekst)
  if (odczyt?.rodzaj === 'pomiar-magazynu-konsola' && Array.isArray(odczyt.wpisy)) {
    return zbudujRaport(odczyt.wpisy, { zrodlo: 'skrypt konsoli', zdjecia: odczyt.zdjecia ?? null, szacunek: odczyt.szacunek ?? null, pelnyProfil: true, ostrzezenia: Array.isArray(odczyt.ostrzezenia) ? odczyt.ostrzezenia : [] })
  }
  const aplikacja = await zaladujModulyAplikacji()
  let dane
  let zdjecia = null
  let zrodlo
  const ostrzezenia = []
  if (odczyt?.manifest?.wersja === 1 && typeof odczyt.zawartosc === 'string') {
    const kopia = await aplikacja.odczytajBackupMigracjiE4(tekst)
    dane = kopia.daneProfilu
    zdjecia = { liczba: kopia.zdjecia.length, bajty: kopia.zdjecia.reduce((suma, zdjecie) => suma + zdjecie.plik.size, 0) }
    zrodlo = 'kopia migracyjna E4'
  } else {
    const wynik = await aplikacja.sprawdzPlikBackupu(tekst)
    if (!wynik.poprawny || !wynik.backup) throw new Error(wynik.blad ?? 'Niepoprawny plik kopii.')
    dane = wynik.backup.dane
    zrodlo = 'kopia danych'
  }
  const wpisy = Object.entries(dane).map(([klucz, wartosc]) => {
    const wpis = { klucz, znaki: klucz.length + wartosc.length }
    if (klucz === 'ultimatePomagier.rejestrDokumentow.v1') {
      try { wpis.znakiRozpakowane = klucz.length + JSON.stringify(aplikacja.odczytajZapisRejestru(wartosc)).length } catch (blad) {
        ostrzezenia.push(`Rejestr dokumentów jest nieczytelny, zmierzono postać zapisaną: ${blad instanceof Error ? blad.message : String(blad)}`)
      }
    }
    return wpis
  })
  return zbudujRaport(wpisy, { zrodlo, zdjecia, pelnyProfil: false, ostrzezenia })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [plik, ...opcje] = process.argv.slice(2)
  if (!plik) {
    console.error('Użycie: node --import ./testy/rejestrujLoaderTs.mjs skrypty/pomiarMagazynuDanych.mjs <plik-kopii-lub-pomiaru> [--json]')
    process.exit(2)
  }
  try {
    const raport = await zmierzPlik(readFileSync(plik, 'utf8'))
    console.log(opcje.includes('--json') ? JSON.stringify(raport, null, 2) : formatujRaport(raport))
  } catch (blad) {
    console.error(`Nie udało się zmierzyć pliku: ${blad instanceof Error ? blad.message : String(blad)}`)
    process.exit(1)
  }
}
