import { useEffect, useState } from 'react'
import PanelAktualizacji from '../desktop/PanelAktualizacji'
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
} from './magazynUstawienAplikacji'
import { czyNalezyPrzypomniecOPelnymBackupu, odczytajKopieLokalna, pobierzListeKopiiLokalnych, przywrocBackup, przywrocKopieLokalna, serializujBackup, sprawdzBackup, utworzBackup, type BackupDanych, type KategoriaBackupu } from '../../wspolne/dane/backupDanych'
import { analizujMigracjeStarszychDokumentow, wykonajMigracjeStarszychDokumentow, type RaportMigracjiStarszychDokumentow } from '../../wspolne/dokumenty/migracjaStarszychDokumentow'
import { pobierzStanRejestruDokumentow } from '../../wspolne/dokumenty/rejestrDokumentow'
import './widokUstawien.css'
import { GaleriaKomponentow } from '../../wspolne/komponenty/GaleriaKomponentow'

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

  const [aktywnaZakladka, ustawAktywnaZakladke] = useState<ZakladkaUstawien>('OGOLNE')
  const [zapisaneUstawienia, ustawZapisaneUstawienia] = useState(pobierzUstawieniaAplikacji)
  const [roboczeUstawienia, ustawRoboczeUstawienia] = useState(pobierzUstawieniaAplikacji)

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

  const czyMozeEdytowacSystemowe =
    zalogowanyUzytkownik?.rola === 'ADMINISTRATOR'
    || zalogowanyUzytkownik?.rola === 'ARCHITEKT'

  const czySaNiezapisaneZmiany =
    JSON.stringify(zapisaneUstawienia) !== JSON.stringify(roboczeUstawienia)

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
    ustawRoboczeUstawienia((obecne) => ({
      ...obecne,
      pulpit: { ...obecne.pulpit, [pole]: wartosc },
    }))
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

  function eksportujDaneLokalne(kategoria: KategoriaBackupu = 'WSZYSTKO') {
    const czyPelny = kategoria === 'WSZYSTKO'
    const backup = utworzBackup([kategoria], czyPelny)
    pobierzPlikJson(
      'ultimate-pomagier-kopia-' + new Date().toISOString().slice(0, 10) + '.json',
      serializujBackup(backup),
    )
    if (czyPelny) ustawCzyPrzypomniecBackup(false)
    ustawKomunikat(`Przygotowano kopię danych: ${kategoria === 'WSZYSTKO' ? 'wszystko' : kategoria.toLowerCase()}.`)
  }

  async function wczytajBackup(plik: File | undefined) {
    if (!plik) return
    const wynik = sprawdzBackup(await plik.text())
    if (!wynik.poprawny || !wynik.backup) { ustawBackupDoPrzywrocenia(null); ustawKomunikat(wynik.blad ?? 'Niepoprawny backup.'); return }
    ustawBackupDoPrzywrocenia(wynik.backup)
    ustawKomunikat('Backup został sprawdzony. Zapoznaj się z podsumowaniem i potwierdź przywracanie.')
  }

  function potwierdzPrzywrocenie() {
    if (!backupDoPrzywrocenia || !window.confirm('Przywrócić wskazany backup? Najpierw powstanie kopia aktualnego stanu.')) return
    try { const wynik = przywrocBackup(backupDoPrzywrocenia, [kategoriaPrzywrocenia]); ustawBackupDoPrzywrocenia(null); ustawKopieLokalne(pobierzListeKopiiLokalnych()); ustawKomunikat(`Przywrócono ${wynik.przywroconeKlucze.length} kluczy danych.`) } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Przywracanie nie powiodło się.') }
  }

  function przywrocLokalnaKopie(klucz: string) {
    if (!window.confirm('Przywrócić tę lokalną kopię? Najpierw powstanie kopia aktualnego stanu.')) return
    try { const wynik = przywrocKopieLokalna(klucz); ustawKopieLokalne(pobierzListeKopiiLokalnych()); ustawKomunikat(`Przywrócono ${wynik.przywroconeKlucze.length} kluczy z lokalnej kopii.`) } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Przywracanie lokalnej kopii nie powiodło się.') }
  }

  function pobierzLokalnaKopie(klucz: string) {
    try { const backup = odczytajKopieLokalna(klucz); pobierzPlikJson(`ultimate-pomagier-kopia-lokalna-${backup.manifest.utworzono.slice(0, 10)}.json`, serializujBackup(backup)) } catch (blad) { ustawKomunikat(blad instanceof Error ? blad.message : 'Nie udało się pobrać lokalnej kopii.') }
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

      {aktywnaZakladka === 'OGOLNE' && <>
        <PanelAktualizacji />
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
              Szerokość menu (220–360 px)
              <input
                max="360"
                min="220"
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

            <label className="ustawienia__pole">
              Początek dnia
              <input type="time" value={roboczeUstawienia.pulpit.poczatekDnia} onChange={(zdarzenie) => zmienPulpit('poczatekDnia', zdarzenie.target.value)} />
            </label>

            <label className="ustawienia__pole">
              Koniec dnia
              <input type="time" value={roboczeUstawienia.pulpit.koniecDnia} onChange={(zdarzenie) => zmienPulpit('koniecDnia', zdarzenie.target.value)} />
            </label>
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
