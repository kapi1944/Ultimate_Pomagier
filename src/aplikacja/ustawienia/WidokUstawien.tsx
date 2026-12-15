import { useEffect, useState } from 'react'
import UstawieniaHarmonogramu from './UstawieniaHarmonogramu'
import PolaOsiCzasu from '../../moduly/zamkniete/pulpit/PolaOsiCzasu'
import { normalizujOsCzasu } from '../../moduly/zamkniete/pulpit/logika/czasDnia'
import { walidujHarmonogramPracy } from '../../moduly/zamkniete/pulpit/logika/harmonogramPracy'
import PanelWersji from '../desktop/PanelWersji'
import { pobierzZadanaZakladke } from './zadanieZakladkiUstawien'
import { informacjeOWersji } from '../wersjaAplikacji'
import { useKontekstUzytkownika } from '../logowanie/useKontekstUzytkownika'
import { pobierzIdRozwijalnychPozycji } from '../menu/pozycjeMenu'
import {
  pobierzPreferencjePowloki,
  zapiszPreferencjePowloki,
  pobierzPreferencjeDrzewaMenu,
  zapiszPreferencjeDrzewaMenu,
  zglosZmianePreferencjiMenu,
  zdarzenieZmianyPreferencjiMenu,
  type TrybWidokuMenu,
} from '../menu/preferencjeMenu'
import {
  domyslneUstawieniaAplikacji,
  paletyInterfejsu,
  type PaletaInterfejsu,
  type UstawieniaAplikacji,
} from './modelUstawienAplikacji'
import {
  eksportujUstawieniaAplikacji,
  importujUstawieniaAplikacji,
  pobierzUstawieniaAplikacji,
  zastosujUstawieniaAplikacji,
  zapiszUstawieniaAplikacji,
  walidujUstawieniaOsi,
} from './magazynUstawienAplikacji'
import { czyNalezyPrzypomniecOPelnymBackupu, kluczOstatniegoPelnegoBackupu, odczytajKopieLokalna, pobierzListeKopiiLokalnych, przywrocBackup, przywrocKopieLokalna, serializujPlikBackupu, sprawdzPlikBackupu, utworzBackup, type BackupDanych, type KategoriaBackupu } from '../../wspolne/dane/backupDanych'
import { sprawdzBackupMigracjiE4, utworzBackupMigracjiE4 } from '../../wspolne/dane/backupMigracjiE4'
import { czyMoznaOdtworzycE4, czyMoznaWycofacE4, odtworzKopieE4, wycofajOdtworzenieE4 } from '../../wspolne/dane/odtwarzanieKopiiE4'
import { analizujMigracjeStarszychDokumentow, wykonajMigracjeStarszychDokumentow, type RaportMigracjiStarszychDokumentow } from '../../wspolne/dokumenty/migracjaStarszychDokumentow'
import { pobierzStanRejestruDokumentow } from '../../wspolne/dokumenty/rejestrDokumentow'
import './widokUstawien.css'
import { pobierzBladSkalowania, pobierzSkaleInterfejsu, zdarzenieZmianySkaliInterfejsu } from './skalaInterfejsu'
import { GaleriaKomponentow } from '../../wspolne/komponenty/GaleriaKomponentow'
import { OknoDialogowe, Przycisk } from '../../wspolne/komponenty/ElementyInterfejsu'

const kluczPrzypieciaPaneluJakosci = 'ultimatePomagier.panelJakosciPrzypiety'
const kluczWysuwaniaPaneluJakosci = 'ultimatePomagier.panelJakosciWysuwanieZKrawedzi'
const zdarzenieZmianyPreferencjiPaneluJakosci = 'ultimatePomagier:zmianaPreferencjiPaneluJakosci'

type ZakladkaUstawien =
  | 'OGOLNE'
  | 'WYGLAD'
  | 'NAWIGACJA'
  | 'PULPIT'
  | 'ZADANIA'
  | 'DOSTEPNOSC'
  | 'DANE'
  | 'WERSJE'

const etykietyPalet: Record<PaletaInterfejsu, string> = {
  EMERALD_DARK: 'Emerald Dark',
  SOFT_GREY: 'Soft Grey',
  DARK_GRAY: 'Dark Gray',
  DOMYSLNA: 'Domyślna',
  CRM: 'CRM',
  DDP: 'DDP',
  SEMPER: 'SEMPER',
  EVENTIS: 'Eventis',
  ARKUSZE_GOOGLE: 'Arkusze Google',
}

function pobierzBoolean(klucz: string, wartoscDomyslna: boolean) {
  try {
    const wartosc = localStorage.getItem(klucz)
    return wartosc === null ? wartoscDomyslna : wartosc === 'true'
  } catch {
    return wartoscDomyslna
  }
}

function pobierzPlikJson(nazwa: string, zawartosc: string) {
  const plik = new Blob([zawartosc], { type: 'application/json' })
  const adres = URL.createObjectURL(plik)
  const lacze = document.createElement('a')
  lacze.href = adres
  lacze.download = nazwa
  lacze.click()
  URL.revokeObjectURL(adres)
}

function pobierzStatusMigracji() {
  try { return pobierzStanRejestruDokumentow().migracje[0]?.stan ?? 'NIE WYKONANO' } catch { return 'BŁĄD REJESTRU' }
}

export default function WidokUstawien() {
  const { zalogowanyUzytkownik } = useKontekstUzytkownika()
  const uzytkownikId = zalogowanyUzytkownik?.id ?? 'anonim'
  const preferencje = pobierzPreferencjeDrzewaMenu(uzytkownikId)

  const [aktywnaZakladka, ustawAktywnaZakladke] = useState<ZakladkaUstawien>(() => pobierzZadanaZakladke<ZakladkaUstawien>(['WERSJE']) ?? 'OGOLNE')
  const [zapisaneUstawienia, ustawZapisaneUstawienia] = useState(pobierzUstawieniaAplikacji)
  const [roboczeUstawienia, ustawRoboczeUstawienia] = useState(() => {
    const ustawienia = pobierzUstawieniaAplikacji()
    ustawienia.wyglad.skalaInterfejsu = pobierzSkaleInterfejsu()
    return ustawienia
  })
  const [bladSkalowania, ustawBladSkalowania] = useState(pobierzBladSkalowania)

  const [czyPrzypiete, ustawCzyPrzypiete] = useState(() => pobierzPreferencjePowloki(uzytkownikId).przypiete)
  const [czyWysuwanie, ustawCzyWysuwanie] = useState(() => pobierzPreferencjePowloki(uzytkownikId).wysuwanie)
  useEffect(() => {
    function odswiezMenu() {
      const powloka = pobierzPreferencjePowloki(uzytkownikId)
      ustawCzyPrzypiete(powloka.przypiete)
      ustawCzyWysuwanie(powloka.wysuwanie)
    }
    window.addEventListener(zdarzenieZmianyPreferencjiMenu, odswiezMenu)
    return () => window.removeEventListener(zdarzenieZmianyPreferencjiMenu, odswiezMenu)
  }, [uzytkownikId])
  const [czyPanelJakosciPrzypiety, ustawCzyPanelJakosciPrzypiety] = useState(() => pobierzBoolean(kluczPrzypieciaPaneluJakosci, true))
  const [czyWysuwaniePaneluJakosci, ustawCzyWysuwaniePaneluJakosci] = useState(() => pobierzBoolean(kluczWysuwaniaPaneluJakosci, true))
  const [trybMenu, ustawTrybMenu] = useState<TrybWidokuMenu>(preferencje.tryb)
  const [komunikat, ustawKomunikat] = useState('')
  const [backupDoPrzywrocenia, ustawBackupDoPrzywrocenia] = useState<BackupDanych | null>(null)
  const [kategoriaPrzywrocenia, ustawKategoriePrzywrocenia] = useState<KategoriaBackupu>('WSZYSTKO')
  const [raportMigracji, ustawRaportMigracji] = useState<RaportMigracjiStarszychDokumentow | null>(null)
  const [statusMigracji, ustawStatusMigracji] = useState(pobierzStatusMigracji)
  const [czyPrzypomniecBackup, ustawCzyPrzypomniecBackup] = useState(czyNalezyPrzypomniecOPelnymBackupu)
  const [kopieLokalne, ustawKopieLokalne] = useState(pobierzListeKopiiLokalnych)
  const [kopiaE4DoOdtworzenia, ustawKopieE4DoOdtworzenia] = useState<{ tekst: string; kompletna: boolean } | null>(null)
  const [czyTrwaOperacjaE4, ustawCzyTrwaOperacjaE4] = useState(false)
  const [potwierdzenieE4, ustawPotwierdzenieE4] = useState<'ODTWORZENIE' | 'WYCOFANIE' | null>(null)
  const czyMoznaImportowacE4 = czyMoznaOdtworzycE4(zalogowanyUzytkownik)

  const czyMozeEdytowacSystemowe =
    zalogowanyUzytkownik?.rola === 'ADMINISTRATOR'
    || zalogowanyUzytkownik?.rola === 'ARCHITEKT'

  const czySaNiezapisaneZmiany =
    JSON.stringify(zapisaneUstawienia) !== JSON.stringify(roboczeUstawienia)

  useEffect(() => {
    function odswiezSkale() {
      const skala = pobierzSkaleInterfejsu()
      ustawRoboczeUstawienia((obecne) => obecne.wyglad.skalaInterfejsu === skala ? obecne : {
        ...obecne, wyglad: { ...obecne.wyglad, skalaInterfejsu: skala },
      })
      ustawBladSkalowania(pobierzBladSkalowania())
    }
    window.addEventListener(zdarzenieZmianySkaliInterfejsu, odswiezSkale)
    return () => window.removeEventListener(zdarzenieZmianySkaliInterfejsu, odswiezSkale)
  }, [])

  useEffect(() => {
    zastosujUstawieniaAplikacji(roboczeUstawienia)
  }, [roboczeUstawienia])

  useEffect(() => {
    return () => zastosujUstawieniaAplikacji(pobierzUstawieniaAplikacji())
  }, [])

  function zmienWyglad<K extends keyof UstawieniaAplikacji['wyglad']>(
    pole: K,
    wartosc: UstawieniaAplikacji['wyglad'][K],
  ) {
    ustawRoboczeUstawienia((obecne) => ({
      ...obecne,
      wyglad: { ...obecne.wyglad, [pole]: wartosc },
    }))
  }

  function zmienNawigacje<K extends keyof UstawieniaAplikacji['nawigacja']>(
    pole: K,
    wartosc: UstawieniaAplikacji['nawigacja'][K],
  ) {
    ustawRoboczeUstawienia((obecne) => ({
      ...obecne,
      nawigacja: {
        ...obecne.nawigacja,
        [pole]: wartosc,
      },
    }))
  }

  function zmienZadania<
    K extends keyof Omit<UstawieniaAplikacji['zadania'], 'domyslnePrzypomnienia'>
  >(
    pole: K,
    wartosc: UstawieniaAplikacji['zadania'][K],
  ) {
    ustawRoboczeUstawienia((obecne) => ({
      ...obecne,
      zadania: {
        ...obecne.zadania,
        [pole]: wartosc,
      },
    }))
  }

  function zmienPulpit<
    K extends keyof Omit<UstawieniaAplikacji['pulpit'], 'deadline' | 'widoczneKafelki'>
  >(
    pole: K,
    wartosc: UstawieniaAplikacji['pulpit'][K],
  ) {
    const pulpit = { ...roboczeUstawienia.pulpit, [pole]: wartosc }
    if (pole === 'poczatekDnia' || pole === 'koniecDnia') {
      const praca = { poczatek: pulpit.poczatekDnia, koniec: pulpit.koniecDnia }
      const os = normalizujOsCzasu(pulpit.osCzasu, praca)
      if (JSON.stringify(os) !== JSON.stringify(pulpit.osCzasu)) ustawKomunikat('Rozszerzono zakres osi, aby obejmował nowe godziny pracy.')
      pulpit.osCzasu = os
      pulpit.osieUzytkownikow = Object.fromEntries(Object.entries(pulpit.osieUzytkownikow).map(([id, os]) => [id, normalizujOsCzasu(os, praca)]))
    }
    ustawRoboczeUstawienia({ ...roboczeUstawienia, pulpit })
  }

  function zmienDeadline<K extends keyof UstawieniaAplikacji['pulpit']['deadline']>(
    pole: K,
    wartosc: UstawieniaAplikacji['pulpit']['deadline'][K],
  ) {
    ustawRoboczeUstawienia((obecne) => ({
      ...obecne,
      pulpit: {
        ...obecne.pulpit,
        deadline: { ...obecne.pulpit.deadline, [pole]: wartosc },
      },
    }))
  }

  function zmienPrzypiecie(wartosc: boolean) {
    if (zapiszPreferencjePowloki(uzytkownikId, { przypiete: wartosc })) {
      ustawCzyPrzypiete(wartosc)
      ustawKomunikat('Zapisano przypięcie menu dla tego użytkownika.')
    } else ustawKomunikat('Nie udało się zapisać przypięcia menu.')
  }

  function zmienWysuwanie(wartosc: boolean) {
    if (zapiszPreferencjePowloki(uzytkownikId, { wysuwanie: wartosc })) {
      ustawCzyWysuwanie(wartosc)
      ustawKomunikat('Zapisano rozwijanie menu dla tego użytkownika.')
    } else ustawKomunikat('Nie udało się zapisać rozwijania menu.')
  }

  function zapiszPreferencjePaneluJakosci(klucz: string, wartosc: boolean) {
    localStorage.setItem(klucz, String(wartosc))
    window.dispatchEvent(new Event(zdarzenieZmianyPreferencjiPaneluJakosci))
    ustawKomunikat('Zapisano ustawienia prawego panelu.')
  }

  function zmienPrzypieciePaneluJakosci(wartosc: boolean) {
    ustawCzyPanelJakosciPrzypiety(wartosc)
    zapiszPreferencjePaneluJakosci(kluczPrzypieciaPaneluJakosci, wartosc)
  }

  function zmienWysuwaniePaneluJakosci(wartosc: boolean) {
    ustawCzyWysuwaniePaneluJakosci(wartosc)
    zapiszPreferencjePaneluJakosci(kluczWysuwaniaPaneluJakosci, wartosc)
  }

  function zmienTrybMenu(wartosc: TrybWidokuMenu) {
    ustawTrybMenu(wartosc)
    zapiszPreferencjeDrzewaMenu(uzytkownikId, {
      tryb: wartosc,
      rozwiniete: wartosc === 'zwijane'
        ? {}
        : Object.fromEntries(pobierzIdRozwijalnychPozycji().map((id) => [id, true])),
    })
    zglosZmianePreferencjiMenu(uzytkownikId)
    ustawKomunikat('Zapisano domyślny widok drzewa menu.')
  }

  function resetujDrzewo() {
    zapiszPreferencjeDrzewaMenu(uzytkownikId, { tryb: 'zwijane', rozwiniete: {} })
    ustawTrybMenu('zwijane')
    zglosZmianePreferencjiMenu(uzytkownikId)
    ustawKomunikat('Zwinięto i zresetowano drzewo menu.')
  }

  function zapiszSystemowe() {
    if (!czyMozeEdytowacSystemowe) return
    const bledy = [...walidujHarmonogramPracy(roboczeUstawienia.pulpit.harmonogramPracy), ...walidujUstawieniaOsi(roboczeUstawienia.pulpit)]
    if (bledy.length) { ustawKomunikat(bledy.join(' ')); return }

    if (!zapiszUstawieniaAplikacji(roboczeUstawienia)) {
      ustawKomunikat('Nie udało się zapisać ustawień systemowych.')
      return
    }

    const zapisane = pobierzUstawieniaAplikacji()
    ustawZapisaneUstawienia(zapisane)
    ustawRoboczeUstawienia(zapisane)
    ustawKomunikat('Zapisano ustawienia systemowe.')
  }

  function resetujSekcje() {
    if (!czyMozeEdytowacSystemowe) return

    if (aktywnaZakladka === 'WYGLAD') {
      ustawRoboczeUstawienia((obecne) => ({
        ...obecne,
        wyglad: { ...domyslneUstawieniaAplikacji.wyglad },
      }))
    }

    if (aktywnaZakladka === 'NAWIGACJA') {
      ustawRoboczeUstawienia((obecne) => ({
        ...obecne,
        nawigacja: { ...domyslneUstawieniaAplikacji.nawigacja },
      }))
    }

    if (aktywnaZakladka === 'PULPIT') {
      ustawRoboczeUstawienia((obecne) => ({
        ...obecne,
        pulpit: {
          ...domyslneUstawieniaAplikacji.pulpit,
          widoczneKafelki: {
            ...domyslneUstawieniaAplikacji.pulpit.widoczneKafelki,
          },
          deadline: { ...domyslneUstawieniaAplikacji.pulpit.deadline },
        },
      }))
    }

    if (aktywnaZakladka === 'ZADANIA') {
      ustawRoboczeUstawienia((obecne) => ({
        ...obecne,
        zadania: {
          ...domyslneUstawieniaAplikacji.zadania,
          domyslnePrzypomnienia: {
            ...domyslneUstawieniaAplikacji.zadania.domyslnePrzypomnienia,
          },
        },
      }))
    }

    if (aktywnaZakladka === 'DOSTEPNOSC') {
      ustawRoboczeUstawienia((obecne) => ({
        ...obecne,
        dostepnosc: { ...domyslneUstawieniaAplikacji.dostepnosc },
      }))
    }

    ustawKomunikat('Przywrócono wartości domyślne bieżącej sekcji w podglądzie.')
  }

  function resetujWszystkieSystemowe() {
    if (!czyMozeEdytowacSystemowe) return

    ustawRoboczeUstawienia({
      ...domyslneUstawieniaAplikacji,
      wyglad: { ...domyslneUstawieniaAplikacji.wyglad },
      nawigacja: { ...domyslneUstawieniaAplikacji.nawigacja },
      pulpit: {
        ...domyslneUstawieniaAplikacji.pulpit,
        widoczneKafelki: {
          ...domyslneUstawieniaAplikacji.pulpit.widoczneKafelki,
        },
        deadline: { ...domyslneUstawieniaAplikacji.pulpit.deadline },
      },
      zadania: {
        ...domyslneUstawieniaAplikacji.zadania,
        domyslnePrzypomnienia: {
          ...domyslneUstawieniaAplikacji.zadania.domyslnePrzypomnienia,
        },
      },
      dostepnosc: { ...domyslneUstawieniaAplikacji.dostepnosc },
    })

    ustawKomunikat('Przywrócono wszystkie wartości domyślne w podglądzie. Zapisz, aby je utrwalić.')
  }

  function eksportujUstawieniaSystemowe() {
    pobierzPlikJson(
      'ultimate-pomagier-ustawienia-' + new Date().toISOString().slice(0, 10) + '.json',
      eksportujUstawieniaAplikacji(zapisaneUstawienia),
    )
    ustawKomunikat('Wyeksportowano ustawienia systemowe.')
  }

  async function importujUstawieniaSystemowe(plik: File | undefined) {
    if (!plik || !czyMozeEdytowacSystemowe) return

    const wynik = importujUstawieniaAplikacji(await plik.text())

    if (!wynik.ok) {
      ustawKomunikat(wynik.blad)
      return
    }

    ustawRoboczeUstawienia(wynik.ustawienia)
    ustawKomunikat('Wczytano ustawienia do podglądu. Użyj „Zapisz ustawienia”, aby je utrwalić.')
  }

  async function eksportujDaneLokalne(kategoria: KategoriaBackupu = 'WSZYSTKO') {
    try {
      const backup = utworzBackup([kategoria])
      pobierzPlikJson(`ultimate-pomagier-kopia-${backup.manifest.utworzono.slice(0, 10)}.json`, await serializujPlikBackupu(backup))
      if (kategoria === 'WSZYSTKO') {
        localStorage.setItem(kluczOstatniegoPelnegoBackupu, backup.manifest.utworzono)
        ustawCzyPrzypomniecBackup(false)
      }
      ustawKomunikat(`Przygotowano kopię danych: ${kategoria === 'WSZYSTKO' ? 'wszystko' : kategoria.toLowerCase()}.`)
    } catch (blad) {
      ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się utworzyć kopii.')
    }
  }

  async function przygotujKopieMigracyjnaE4() {
    ustawKomunikat('Odczytywanie danych i zdjęć paczek…')
    try {
      const kopia = await utworzBackupMigracjiE4()
      pobierzPlikJson(`ultimate-pomagier-migracja-e4-${new Date().toISOString().slice(0, 10)}.json`, kopia)
      ustawKomunikat('Przygotowano kopię migracyjną ze zdjęciami i sumami SHA-256.')
    } catch (blad) {
      ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się utworzyć kopii migracyjnej.')
    }
  }

  async function przeanalizujKopieMigracyjnaE4(plik: File | undefined) {
    if (!plik) return
    ustawKopieE4DoOdtworzenia(null)
    ustawCzyTrwaOperacjaE4(true)
    try {
      const tekst = await plik.text()
      const wynik = await sprawdzBackupMigracjiE4(tekst)
      if (czyMoznaImportowacE4) ustawKopieE4DoOdtworzenia({ tekst, kompletna: wynik.brakZdjec === 0 })
      ustawKomunikat(`Analiza kopii potwierdziła ${wynik.dokumenty} dokumentów, ${wynik.historia} wpisów historii i ${wynik.zdjecia} plików zdjęć. Brakujące lub niespójne powiązania zdjęć – ${wynik.brakZdjec}. Zdjęcia archiwalne lub bez powiązania – ${wynik.zdjeciaArchiwalneLubBezPowiazania}.`)
    } catch (blad) {
      ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się przeanalizować kopii migracyjnej.')
    } finally {
      ustawCzyTrwaOperacjaE4(false)
    }
  }

  async function potwierdzOdtworzenieE4() {
    ustawPotwierdzenieE4(null)
    if (!kopiaE4DoOdtworzenia?.kompletna) return
    ustawCzyTrwaOperacjaE4(true)
    try {
      const wynik = await odtworzKopieE4(kopiaE4DoOdtworzenia.tekst)
      ustawKopieE4DoOdtworzenia(null)
      ustawKopieLokalne(pobierzListeKopiiLokalnych())
      ustawKomunikat(`Odtworzono dane E4. Dokumenty w kopii: ${wynik.dokumenty}. Zdjęcia: ${wynik.zdjecia}.`)
    } catch (blad) {
      ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się odtworzyć kopii E4.')
    } finally {
      ustawCzyTrwaOperacjaE4(false)
    }
  }

  async function potwierdzWycofanieE4() {
    ustawPotwierdzenieE4(null)
    ustawCzyTrwaOperacjaE4(true)
    try {
      await wycofajOdtworzenieE4()
      ustawKopieLokalne(pobierzListeKopiiLokalnych())
      ustawKomunikat('Wycofano odtworzenie E4.')
    } catch (blad) {
      ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się wycofać odtworzenia E4.')
    } finally {
      ustawCzyTrwaOperacjaE4(false)
    }
  }

  async function wczytajBackup(plik: File | undefined) {
    if (!plik) return
    ustawBackupDoPrzywrocenia(null)
    try {
      const wynik = await sprawdzPlikBackupu(await plik.text())
      if (!wynik.backup) throw new Error(wynik.blad ?? 'Niepoprawny backup.')
      ustawBackupDoPrzywrocenia(wynik.backup)
      ustawKomunikat('Backup został sprawdzony. Zapoznaj się z podsumowaniem i potwierdź przywracanie.')
    } catch (blad) {
      ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się wczytać kopii.')
    }
  }

  function potwierdzPrzywrocenie() {
    if (!backupDoPrzywrocenia || !window.confirm('Przywrócić wskazany backup? Najpierw powstanie kopia aktualnego stanu.')) return
    try { const wynik = przywrocBackup(backupDoPrzywrocenia, [kategoriaPrzywrocenia]); ustawBackupDoPrzywrocenia(null); ustawKopieLokalne(pobierzListeKopiiLokalnych()); ustawKomunikat(`Przywrócono ${wynik.przywroconeKlucze.length} kluczy danych.`) } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Przywracanie nie powiodło się.') }
  }

  function przywrocLokalnaKopie(klucz: string) {
    if (!window.confirm('Przywrócić tę lokalną kopię? Najpierw powstanie kopia aktualnego stanu.')) return
    try { const wynik = przywrocKopieLokalna(klucz); ustawKopieLokalne(pobierzListeKopiiLokalnych()); ustawKomunikat(`Przywrócono ${wynik.przywroconeKlucze.length} kluczy z lokalnej kopii.`) } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Przywracanie lokalnej kopii nie powiodło się.') }
  }

  async function pobierzLokalnaKopie(klucz: string) {
    try { const backup = odczytajKopieLokalna(klucz); pobierzPlikJson(`ultimate-pomagier-kopia-lokalna-${backup.manifest.utworzono.slice(0, 10)}.json`, await serializujPlikBackupu(backup)) } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się pobrać lokalnej kopii.') }
  }

  function sprawdzMigracje() {
    try { const raport = analizujMigracjeStarszychDokumentow(); ustawRaportMigracji(raport); ustawKomunikat('Analiza danych do migracji jest gotowa. Nie zapisano żadnych danych.') } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Analiza migracji nie powiodła się.') }
  }

  function rozpocznijMigracje() {
    if (!raportMigracji || !window.confirm('Utworzyć backup i rozpocząć migrację starszych danych?')) return
    try { const raport = wykonajMigracjeStarszychDokumentow(); ustawRaportMigracji(raport); ustawStatusMigracji(pobierzStatusMigracji()); ustawKopieLokalne(pobierzListeKopiiLokalnych()); ustawKomunikat('Migracja została zweryfikowana i potwierdzona.') } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Migracja nie powiodła się.') }
  }

  return (
    <section className="widok ustawienia">
      <header className="ustawienia__naglowek">
        <div>
          <h1>Ustawienia</h1>
          <p>Preferencje użytkownika oraz centralna konfiguracja interfejsu Ultimate Pomagiera.</p>
        </div>
        {czySaNiezapisaneZmiany && <span className="ustawienia__niezapisane">Niezapisane zmiany</span>}
      </header>

      <nav aria-label="Kategorie ustawień" className="ustawienia__zakladki">
        {([
          ['OGOLNE', 'Ogólne'],
          ['WERSJE', 'Aktualizacje i wersje'],
          ['WYGLAD', 'Wygląd'],
          ['NAWIGACJA', 'Nawigacja'],
          ['PULPIT', 'Pulpit'],
          ['ZADANIA', 'Zadania'],
           ['DOSTEPNOSC', 'Dostępność'],
           ['DANE', 'Dane i kopie'],
        ] as Array<[ZakladkaUstawien, string]>).map(([id, etykieta]) => (
          <button
            aria-selected={aktywnaZakladka === id}
            className={aktywnaZakladka === id ? 'ustawienia__zakladka ustawienia__zakladka--aktywna' : 'ustawienia__zakladka'}
            key={id}
            onClick={() => ustawAktywnaZakladke(id)}
            role="tab"
            type="button"
          >
            {etykieta}
          </button>
        ))}
      </nav>

      {aktywnaZakladka === 'WERSJE' && <PanelWersji />}
      {aktywnaZakladka === 'OGOLNE' && <>
        <section className="ustawienia__karta" aria-label="Informacje o wydaniu">
          <h2>{informacjeOWersji.nazwaProduktu}</h2>
          <p>Wersja techniczna: {informacjeOWersji.wersja}</p>
          <p>Commit: <code>{informacjeOWersji.commit}</code>{informacjeOWersji.zmienioneZrodla ? ' (zmienione źródła)' : ''}</p>
        </section>
        <section className="ustawienia__karta">
          <h2>Menu boczne</h2>

          <label className="ustawienia__wiersz">
            <span><strong>Przypięte menu</strong><small>Menu pozostaje stale widoczne na szerokim ekranie.</small></span>
            <input checked={czyPrzypiete} onChange={(zdarzenie) => zmienPrzypiecie(zdarzenie.target.checked)} type="checkbox" />
          </label>

          <label className="ustawienia__wiersz">
            <span><strong>Rozwijanie menu kursorem</strong><small>Rozwija odpięty pasek ikon po najechaniu myszką. Klawiatura i dotyk pozostają dostępne.</small></span>
            <input checked={czyWysuwanie} onChange={(zdarzenie) => zmienWysuwanie(zdarzenie.target.checked)} type="checkbox" />
          </label>

          <label className="ustawienia__pole">
            Domyślny widok drzewa
            <select value={trybMenu} onChange={(zdarzenie) => zmienTrybMenu(zdarzenie.target.value as TrybWidokuMenu)}>
              <option value="zwijane">Zwijane</option>
              <option value="pelne">Pełne</option>
            </select>
          </label>

          <button type="button" onClick={resetujDrzewo}>Zresetuj rozwinięte sekcje</button>
        </section>

        <section className="ustawienia__karta">
          <h2>Prawy panel</h2>

          <label className="ustawienia__wiersz">
            <span><strong>Przypięty panel kontroli jakości</strong><small>Panel jest stale widoczny w generatorze szczegółów organizacyjnych.</small></span>
            <input checked={czyPanelJakosciPrzypiety} onChange={(zdarzenie) => zmienPrzypieciePaneluJakosci(zdarzenie.target.checked)} type="checkbox" />
          </label>

          <label className="ustawienia__wiersz">
            <span><strong>Wysuwanie z prawej krawędzi</strong><small>Gdy panel nie jest przypięty, otwiera się po najechaniu na prawą krawędź ekranu.</small></span>
            <input checked={czyWysuwaniePaneluJakosci} onChange={(zdarzenie) => zmienWysuwaniePaneluJakosci(zdarzenie.target.checked)} type="checkbox" />
          </label>
        </section>

        <section className="ustawienia__karta">
          <h2>Konfiguracja systemowa</h2>
          <p>Eksport obejmuje centralny model ustawień interfejsu, nawigacji, Pulpitu, zadań i dostępności.</p>

          <div className="ustawienia__akcje">
            <button type="button" onClick={eksportujUstawieniaSystemowe}>Eksportuj ustawienia JSON</button>

            <label className={czyMozeEdytowacSystemowe ? 'ustawienia__import' : 'ustawienia__import ustawienia__import--wylaczony'}>
              Importuj ustawienia JSON
              <input
                accept="application/json,.json"
                disabled={!czyMozeEdytowacSystemowe}
                onChange={(zdarzenie) => {
                  void importujUstawieniaSystemowe(zdarzenie.target.files?.[0])
                  zdarzenie.target.value = ''
                }}
                type="file"
              />
            </label>
          </div>

          {!czyMozeEdytowacSystemowe && <p className="ustawienia__informacja">Zmiana ustawień systemowych wymaga roli Administratora lub Architekta.</p>}
        </section>

      </>}

      {aktywnaZakladka === 'DANE' && <>
        <section className="ustawienia__karta">
          <h2>Kopia bezpieczeństwa</h2>
          <p>Pełna kopia obejmuje trwałe dane aplikacji. Dla bezpieczeństwa nie obejmuje aktywnej sesji logowania.</p>
          {czyPrzypomniecBackup && <p className="ustawienia__informacja">Od ostatniej pełnej kopii bezpieczeństwa minęło co najmniej 30 dni.</p>}
          <div className="ustawienia__akcje">
            <button type="button" onClick={() => eksportujDaneLokalne()}>Utwórz kopię teraz</button>
            {(['DOKUMENTY', 'SZCZEGOLY_ORGANIZACYJNE', 'PROGRAMY', 'PULPIT_I_ZADANIA', 'KARTOTEKI', 'USTAWIENIA'] as KategoriaBackupu[]).map((kategoria) => <button key={kategoria} type="button" onClick={() => eksportujDaneLokalne(kategoria)}>Eksportuj: {kategoria.replaceAll('_', ' ')}</button>)}
          </div>
          <p>Kopia migracyjna E4 zawiera dane z tego profilu oraz zdjęcia paczek. Analiza pliku odbywa się lokalnie.</p>
          <div className="ustawienia__akcje">
            <button disabled={czyTrwaOperacjaE4} type="button" onClick={() => { void przygotujKopieMigracyjnaE4() }}>Pobierz kopię migracyjną E4</button>
            <label className="ustawienia__import">Przeanalizuj kopię E4<input accept="application/json,.json" disabled={czyTrwaOperacjaE4} onChange={(zdarzenie) => { void przeanalizujKopieMigracyjnaE4(zdarzenie.target.files?.[0]); zdarzenie.target.value = '' }} type="file" /></label>
            {czyMoznaImportowacE4 && kopiaE4DoOdtworzenia && <button disabled={czyTrwaOperacjaE4 || !kopiaE4DoOdtworzenia.kompletna} type="button" onClick={() => ustawPotwierdzenieE4('ODTWORZENIE')}>Przywróć dane i zdjęcia z kopii E4</button>}
            {czyMoznaImportowacE4 && czyMoznaWycofacE4() && <button disabled={czyTrwaOperacjaE4} type="button" onClick={() => ustawPotwierdzenieE4('WYCOFANIE')}>Wycofaj ostatnie odtworzenie E4</button>}
          </div>
        </section>

        <section className="ustawienia__karta">
          <h2>Ostatnie lokalne kopie</h2>
          <p>Przechowywane są maksymalnie trzy zweryfikowane kopie automatyczne lub utworzone przed operacją.</p>
          {kopieLokalne.length === 0 && <p>Brak lokalnych kopii.</p>}
          {kopieLokalne.map((kopia) => <div className="ustawienia__informacja" key={kopia.klucz}><p>{new Date(kopia.data).toLocaleString('pl-PL')} · {kopia.rodzaj === 'AUTOMATYCZNA' ? 'automatyczna' : 'przed operacją'} · {kopia.poprawna ? `${Object.values(kopia.manifest?.liczbaRekordow ?? {}).reduce((suma, liczba) => suma + liczba, 0)} rekordów` : 'kopia uszkodzona'}</p><div className="ustawienia__akcje"><button disabled={!kopia.poprawna} type="button" onClick={() => przywrocLokalnaKopie(kopia.klucz)}>Przywróć</button><button disabled={!kopia.poprawna} type="button" onClick={() => pobierzLokalnaKopie(kopia.klucz)}>Pobierz jako plik</button></div></div>)}
        </section>

        <section className="ustawienia__karta">
          <h2>Przywracanie</h2>
          <p>Plik jest najpierw sprawdzany pod względem manifestu, wersji i sumy kontrolnej. Przed przywróceniem powstaje kopia aktualnego stanu.</p>
          <label className="ustawienia__import">Wybierz backup JSON<input accept="application/json,.json" onChange={(zdarzenie) => { void wczytajBackup(zdarzenie.target.files?.[0]); zdarzenie.target.value = '' }} type="file" /></label>
          {backupDoPrzywrocenia && <div className="ustawienia__informacja"><p>Backup z {new Date(backupDoPrzywrocenia.manifest.utworzono).toLocaleString('pl-PL')} zawiera {Object.values(backupDoPrzywrocenia.manifest.liczbaRekordow).reduce((suma, liczba) => suma + liczba, 0)} rekordów.</p><label className="ustawienia__pole">Zakres przywracania<select value={kategoriaPrzywrocenia} onChange={(zdarzenie) => ustawKategoriePrzywrocenia(zdarzenie.target.value as KategoriaBackupu)}><option value="WSZYSTKO">Wszystko</option>{(['DOKUMENTY', 'SZCZEGOLY_ORGANIZACYJNE', 'PROGRAMY', 'PULPIT_I_ZADANIA', 'KARTOTEKI', 'USTAWIENIA'] as KategoriaBackupu[]).map((kategoria) => <option key={kategoria} value={kategoria}>{kategoria.replaceAll('_', ' ')}</option>)}</select></label><button type="button" onClick={potwierdzPrzywrocenie}>Potwierdź przywracanie</button></div>}
        </section>

        <section className="ustawienia__karta">
          <h2>Migracja starszych danych</h2>
          <p>Migracja nie uruchamia się automatycznie. Status: {statusMigracji}. Analiza nie zapisuje danych; rozpoczęcie tworzy backup, zapisuje kandydat i odczytem weryfikuje wynik.</p>
          <button type="button" onClick={sprawdzMigracje}>Sprawdź dane do migracji</button>
          {raportMigracji && <div className="ustawienia__informacja"><p>Dokumenty: {raportMigracji.dokumenty}; historia: {raportMigracji.historia}; autosave: {raportMigracji.autosave}; konflikty: {raportMigracji.konflikty}; pominięte: {raportMigracji.pominiete}.</p>{raportMigracji.ostrzezenia.map((ostrzezenie) => <p key={ostrzezenie}>{ostrzezenie}</p>)} {!raportMigracji.wykonano && <button type="button" onClick={rozpocznijMigracje}>Utwórz backup i rozpocznij migrację</button>}</div>}
        </section>
      </>}

      {aktywnaZakladka === 'WYGLAD' && <>
        <fieldset className="ustawienia__globalne" disabled={!czyMozeEdytowacSystemowe}>
          <section className="ustawienia__karta">
            <h2>Paleta</h2>
            <div className="ustawienia__palety">
              {paletyInterfejsu.map((paleta) => (
                <button
                  className={roboczeUstawienia.wyglad.paleta === paleta ? 'ustawienia__paleta ustawienia__paleta--aktywna' : 'ustawienia__paleta'}
                  key={paleta}
                  onClick={() => zmienWyglad('paleta', paleta)}
                  type="button"
                >
                  {etykietyPalet[paleta]}
                </button>
              ))}
            </div>
          </section>

          <section className="ustawienia__karta ustawienia__siatka">
            <h2>Geometria i reakcje</h2>

            <section className="ustawienia__skala ustawienia__wiersz--pelny" aria-labelledby="naglowek-skali-interfejsu">
              <h3 id="naglowek-skali-interfejsu">Skala interfejsu</h3>
              <div className="ustawienia__akcje">
                <button type="button" aria-label="Zmniejsz skalę interfejsu" disabled={roboczeUstawienia.wyglad.skalaInterfejsu <= 70} onClick={() => zmienWyglad('skalaInterfejsu', roboczeUstawienia.wyglad.skalaInterfejsu - 5)}>–</button>
                <input aria-label="Skala interfejsu" aria-describedby="opis-skali-interfejsu" type="range" min="70" max="130" step="5" value={roboczeUstawienia.wyglad.skalaInterfejsu} onChange={(zdarzenie) => zmienWyglad('skalaInterfejsu', Number(zdarzenie.target.value))} />
                <button type="button" aria-label="Zwiększ skalę interfejsu" disabled={roboczeUstawienia.wyglad.skalaInterfejsu >= 130} onClick={() => zmienWyglad('skalaInterfejsu', roboczeUstawienia.wyglad.skalaInterfejsu + 5)}>+</button>
                <output aria-live="polite">{roboczeUstawienia.wyglad.skalaInterfejsu}%</output>
                <button type="button" onClick={() => zmienWyglad('skalaInterfejsu', 100)}>Przywróć 100%</button>
              </div>
              <p id="opis-skali-interfejsu">Ctrl + Plus / Minus: zmiana o 5%. Ctrl + 0: 100%. Podgląd na żywo; utrwal zmiany przyciskiem „Zapisz ustawienia”. Wyjście z ustawień odrzuca niezapisany podgląd.</p>
              {bladSkalowania && <p role="alert">{bladSkalowania}</p>}
            </section>

            <label className="ustawienia__pole">
              Gęstość interfejsu
              <select value={roboczeUstawienia.wyglad.gestosc} onChange={(zdarzenie) => zmienWyglad('gestosc', zdarzenie.target.value as UstawieniaAplikacji['wyglad']['gestosc'])}>
                <option value="KOMPAKTOWA">Kompaktowa</option>
                <option value="STANDARDOWA">Standardowa</option>
                <option value="PRZESTRONNA">Przestronna</option>
              </select>
            </label>

            <label className="ustawienia__pole">
              Promień kart (px)
              <input min="0" max="32" onChange={(zdarzenie) => zmienWyglad('promienKart', Number(zdarzenie.target.value))} type="number" value={roboczeUstawienia.wyglad.promienKart} />
            </label>

            <label className="ustawienia__pole">
              Promień pól (px)
              <input min="0" max="24" onChange={(zdarzenie) => zmienWyglad('promienPol', Number(zdarzenie.target.value))} type="number" value={roboczeUstawienia.wyglad.promienPol} />
            </label>

            <label className="ustawienia__pole">
              Skala hover ({`${roboczeUstawienia.wyglad.skalaHover >= 1 ? '+' : ''}${Math.round((roboczeUstawienia.wyglad.skalaHover - 1) * 1000) / 10}%`})
              <input min="-5" max="5" step="0.5" onChange={(zdarzenie) => zmienWyglad('skalaHover', 1 + Number(zdarzenie.target.value) / 100)} type="range" value={Math.round((roboczeUstawienia.wyglad.skalaHover - 1) * 1000) / 10} />
            </label>

            <label className="ustawienia__pole">
              Czas przejścia (ms)
              <input min="0" max="600" step="10" onChange={(zdarzenie) => zmienWyglad('czasPrzejsciaMs', Number(zdarzenie.target.value))} type="number" value={roboczeUstawienia.wyglad.czasPrzejsciaMs} />
            </label>
          </section>
        </fieldset>

        <PodgladUstawien pokazGalerie />
      </>}

      {aktywnaZakladka === 'NAWIGACJA' && <>
        <fieldset className="ustawienia__globalne" disabled={!czyMozeEdytowacSystemowe}>
          <section className="ustawienia__karta ustawienia__siatka">
            <h2>Menu boczne</h2>

            <label className="ustawienia__pole">
              Szerokość menu (190–420 px)
              <input
                max="420"
                min="190"
                onChange={(zdarzenie) =>
                  zmienNawigacje('szerokoscMenu', Number(zdarzenie.target.value))
                }
                step="10"
                type="number"
                value={roboczeUstawienia.nawigacja.szerokoscMenu}
              />
            </label>

            <label className="ustawienia__pole">
              Wielkość pozycji menu
              <select
                onChange={(zdarzenie) =>
                  zmienNawigacje(
                    'wysokoscPrzyciskuMenu',
                    zdarzenie.target.value as UstawieniaAplikacji['nawigacja']['wysokoscPrzyciskuMenu'],
                  )
                }
                value={roboczeUstawienia.nawigacja.wysokoscPrzyciskuMenu}
              >
                <option value="KOMPAKTOWA">Kompaktowa</option>
                <option value="STANDARDOWA">Standardowa</option>
                <option value="DUZA">Duża</option>
              </select>
            </label>
          </section>
        </fieldset>

        <PodgladUstawien />
      </>}

      {aktywnaZakladka === 'PULPIT' && <>
        <fieldset className="ustawienia__globalne" disabled={!czyMozeEdytowacSystemowe}>
          <section className="ustawienia__karta ustawienia__siatka">
            <h2>Godziny pracy</h2>

            <fieldset><legend>Dni pracy</legend>
              {(['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'] as const).map((nazwa, indeks) => {
                const dzien = (indeks + 1) % 7
                return <label key={dzien}>
                  <input type="checkbox" checked={roboczeUstawienia.pulpit.dniPracy.includes(dzien)} onChange={(zdarzenie) => zmienPulpit('dniPracy', zdarzenie.target.checked ? [...roboczeUstawienia.pulpit.dniPracy, dzien] : roboczeUstawienia.pulpit.dniPracy.filter((wybrany) => wybrany !== dzien))} />{nazwa}
                </label>
              })}
            </fieldset>

            <label className="ustawienia__pole">
              Początek dnia
              <input type="time" value={roboczeUstawienia.pulpit.poczatekDnia} onChange={(zdarzenie) => zmienPulpit('poczatekDnia', zdarzenie.target.value)} />
            </label>

            <label className="ustawienia__pole">
              Koniec dnia
              <input type="time" value={roboczeUstawienia.pulpit.koniecDnia} onChange={(zdarzenie) => zmienPulpit('koniecDnia', zdarzenie.target.value)} />
            </label>
          </section>

          <UstawieniaHarmonogramu wartosc={roboczeUstawienia.pulpit.harmonogramPracy} zmien={(wartosc) => zmienPulpit('harmonogramPracy', wartosc)} />
          <section className="ustawienia__karta" aria-label="Oś czasu">
            <h2>Oś czasu</h2>
            <p>Domyślna konfiguracja widoku. Każdy użytkownik może zapisać własny zakres przyciskiem „Dostosuj oś” na Pulpicie, bez zmiany godzin pracy.</p>
            <PolaOsiCzasu wartosc={roboczeUstawienia.pulpit.osCzasu} zmien={(os) => zmienPulpit('osCzasu', os)} praca={{ poczatek: roboczeUstawienia.pulpit.poczatekDnia, koniec: roboczeUstawienia.pulpit.koniecDnia }} />
          </section>
          <section className="ustawienia__karta">
            <h2>Widoczne kafelki</h2>

            {([
              ['doZrobienia', 'Do zrobienia'],
              ['pilne', 'Pilne'],
              ['paczki', 'Paczki'],
              ['blokady', 'Blokady'],
              ['zakupy', 'Zakupy'],
            ] as const).map(([id, etykieta]) => (
              <label className="ustawienia__wiersz" key={id}>
                <span>
                  <strong>{etykieta}</strong>
                  <small>Pokazuj kafelek w podsumowaniu Pulpitu.</small>
                </span>
                <input
                  checked={roboczeUstawienia.pulpit.widoczneKafelki[id]}
                  onChange={(zdarzenie) =>
                    ustawRoboczeUstawienia((obecne) => ({
                      ...obecne,
                      pulpit: {
                        ...obecne.pulpit,
                        widoczneKafelki: {
                          ...obecne.pulpit.widoczneKafelki,
                          [id]: zdarzenie.target.checked,
                        },
                      },
                    }))
                  }
                  type="checkbox"
                />
              </label>
            ))}
          </section>

          <section className="ustawienia__karta ustawienia__siatka">
            <h2>Marker deadline</h2>

            <label className="ustawienia__pole">
              Rozmiar rombu (18–48 px)
              <input min="18" max="48" type="number" value={roboczeUstawienia.pulpit.deadline.rozmiarRombu} onChange={(zdarzenie) => zmienDeadline('rozmiarRombu', Number(zdarzenie.target.value))} />
            </label>

            <label className="ustawienia__pole">
              Grubość obramowania (1–8 px)
              <input min="1" max="8" type="number" value={roboczeUstawienia.pulpit.deadline.gruboscObramowania} onChange={(zdarzenie) => zmienDeadline('gruboscObramowania', Number(zdarzenie.target.value))} />
            </label>

            <label className="ustawienia__pole">
              Kropka Zadaniodawcy (6–24 px)
              <input min="6" max="24" type="number" value={roboczeUstawienia.pulpit.deadline.rozmiarKropki} onChange={(zdarzenie) => zmienDeadline('rozmiarKropki', Number(zdarzenie.target.value))} />
            </label>

            <label className="ustawienia__pole">
              Poświata
              <select value={roboczeUstawienia.pulpit.deadline.poswiata} onChange={(zdarzenie) => zmienDeadline('poswiata', zdarzenie.target.value as UstawieniaAplikacji['pulpit']['deadline']['poswiata'])}>
                <option value="BRAK">Brak</option>
                <option value="SUBTELNA">Subtelna</option>
                <option value="STANDARDOWA">Standardowa</option>
                <option value="MOCNA">Mocna</option>
              </select>
            </label>

            <label className="ustawienia__wiersz ustawienia__wiersz--pelny">
              <span><strong>Płomień ASAP</strong><small>Pokazuje animowany płomień nad markerem zadania ASAP.</small></span>
              <input checked={roboczeUstawienia.pulpit.deadline.pokazPlomienAsap} onChange={(zdarzenie) => zmienDeadline('pokazPlomienAsap', zdarzenie.target.checked)} type="checkbox" />
            </label>
          </section>
        </fieldset>

        <PodgladUstawien />
      </>}

      {aktywnaZakladka === 'ZADANIA' && <>
        <fieldset className="ustawienia__globalne" disabled={!czyMozeEdytowacSystemowe}>
          <section className="ustawienia__karta ustawienia__siatka">
            <h2>Nowe zadania</h2>

            <label className="ustawienia__pole">
              Domyślny priorytet
              <select
                onChange={(zdarzenie) =>
                  zmienZadania(
                    'domyslnyPriorytet',
                    zdarzenie.target.value as UstawieniaAplikacji['zadania']['domyslnyPriorytet'],
                  )
                }
                value={roboczeUstawienia.zadania.domyslnyPriorytet}
              >
                <option value="ZWYKLE">Zwykłe</option>
                <option value="PILNE">Pilne</option>
                <option value="ASAP">ASAP</option>
              </select>
            </label>

            <label className="ustawienia__pole">
              Domyślna godzina
              <input
                onChange={(zdarzenie) =>
                  zmienZadania('domyslnaGodzina', zdarzenie.target.value)
                }
                type="time"
                value={roboczeUstawienia.zadania.domyslnaGodzina}
              />
            </label>
          </section>

          <section className="ustawienia__karta">
            <h2>Domyślne przypomnienia</h2>

            {([
              ['piecMinut', '5 minut przed'],
              ['pietnascieMinut', '15 minut przed'],
              ['godzina', '1 godzinę przed'],
              ['dzien', '1 dzień przed'],
            ] as const).map(([id, etykieta]) => (
              <label className="ustawienia__wiersz" key={id}>
                <span>
                  <strong>{etykieta}</strong>
                  <small>Dodaj automatycznie do nowego zadania.</small>
                </span>
                <input
                  checked={roboczeUstawienia.zadania.domyslnePrzypomnienia[id]}
                  onChange={(zdarzenie) =>
                    ustawRoboczeUstawienia((obecne) => ({
                      ...obecne,
                      zadania: {
                        ...obecne.zadania,
                        domyslnePrzypomnienia: {
                          ...obecne.zadania.domyslnePrzypomnienia,
                          [id]: zdarzenie.target.checked,
                        },
                      },
                    }))
                  }
                  type="checkbox"
                />
              </label>
            ))}
          </section>
        </fieldset>

        <PodgladUstawien />
      </>}

      {aktywnaZakladka === 'DOSTEPNOSC' && <>
        <fieldset className="ustawienia__globalne" disabled={!czyMozeEdytowacSystemowe}>
          <section className="ustawienia__karta">
            <h2>Ruch i animacje</h2>

            <label className="ustawienia__wiersz">
              <span><strong>Ogranicz animacje</strong><small>Wyłącza dekoracyjne animacje i skraca przejścia interfejsu.</small></span>
              <input
                checked={roboczeUstawienia.dostepnosc.ograniczAnimacje}
                onChange={(zdarzenie) => ustawRoboczeUstawienia((obecne) => ({
                  ...obecne,
                  dostepnosc: {
                    ...obecne.dostepnosc,
                    ograniczAnimacje: zdarzenie.target.checked,
                  },
                }))}
                type="checkbox"
              />
            </label>

            <p>Preferencja systemowa <code>prefers-reduced-motion</code> nadal ma pierwszeństwo.</p>
          </section>
        </fieldset>

        <PodgladUstawien />
      </>}

      {aktywnaZakladka !== 'OGOLNE' && aktywnaZakladka !== 'DANE' && <div className="ustawienia__pasek-zapisu">
        {!czyMozeEdytowacSystemowe && <span>Tylko Administrator lub Architekt może zmieniać ustawienia systemowe.</span>}

        <button disabled={!czyMozeEdytowacSystemowe} onClick={resetujSekcje} type="button">Przywróć tę sekcję</button>
        <button disabled={!czyMozeEdytowacSystemowe} onClick={resetujWszystkieSystemowe} type="button">Przywróć domyślne</button>
        <button className="ustawienia__zapisz" disabled={!czyMozeEdytowacSystemowe || !czySaNiezapisaneZmiany} onClick={zapiszSystemowe} type="button">Zapisz ustawienia</button>
      </div>}

      {komunikat && <p aria-live="polite" className="ustawienia__komunikat">{komunikat}</p>}
      <OknoDialogowe
        otwarty={potwierdzenieE4 !== null}
        zamknij={() => ustawPotwierdzenieE4(null)}
        tytul={potwierdzenieE4 === 'ODTWORZENIE' ? 'Przywrócić dane i zdjęcia z kopii E4?' : 'Wycofać ostatnie odtworzenie E4?'}
        etykietaZamkniecia="Anuluj"
        opisId="opis-potwierdzenia-e4"
      >
        {potwierdzenieE4 === 'ODTWORZENIE' ? <>
          <p id="opis-potwierdzenia-e4">Aplikacja zapisze kopię ochronną. Konflikt z danymi w profilu docelowym zatrzyma odtwarzanie.</p>
          <Przycisk onClick={() => { void potwierdzOdtworzenieE4() }}>Potwierdź odtwarzanie E4</Przycisk>
        </> : <>
          <p id="opis-potwierdzenia-e4">Operacja usunie dane i zdjęcia dodane podczas ostatniego importu E4.</p>
          <Przycisk onClick={() => { void potwierdzWycofanieE4() }}>Potwierdź wycofanie E4</Przycisk>
        </>}
      </OknoDialogowe>
    </section>
  )
}

function PodgladUstawien({ pokazGalerie = false }: { pokazGalerie?: boolean }) {
  return (
    <section className="ustawienia__karta">
      <h2>Podgląd na żywo</h2>
      {pokazGalerie && <GaleriaKomponentow />}

      <div className="ustawienia-podglad">
        <article className="ustawienia-podglad__karta">
          <strong>Przykładowa karta</strong>
          <span>Zmiany geometrii i palety są widoczne bez zapisywania.</span>
        </article>

        <label className="ustawienia__pole">
          Przykładowe pole
          <input defaultValue="Ultimate Pomagier" readOnly />
        </label>

        <button type="button">Test interakcji</button>

        <div className="ustawienia-podglad__deadline" aria-label="Podgląd markera deadline">
          <span className="ustawienia-podglad__romb"><span /></span>
          <small>obramowanie = Zadaniobiorca · kropka = Zadaniodawca</small>
        </div>
      </div>
    </section>
  )
}
