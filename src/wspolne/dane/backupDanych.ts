import { informacjeOWersji } from '../../aplikacja/wersjaAplikacji'
import {
  kluczRejestruDokumentow,
  pobierzStanRejestruDokumentowBezZapisu,
  type StanRejestruDokumentow,
} from '../dokumenty/rejestrDokumentow'
import { KLUCZ_ZASOBOW_OBRAZOW_DOKUMENTU } from '../dokumenty/zasobyObrazowDokumentu'
import { odczytajZapisRejestru, skompresujRejestr } from '../dokumenty/serializacjaRejestruDokumentow'

export type KategoriaBackupu = 'DOKUMENTY' | 'SZCZEGOLY_ORGANIZACYJNE' | 'PROGRAMY' | 'PULPIT_I_ZADANIA' | 'KARTOTEKI' | 'USTAWIENIA' | 'WSZYSTKO'
export type RodzajKopiiLokalnej = 'AUTOMATYCZNA' | 'PRZED_OPERACJA'

export const wersjaFormatuBackupu = 1
export const kluczOstatniegoPelnegoBackupu = 'ultimatePomagier.backup.ostatniPelny.v1'
const prefiksKopiiLokalnej = 'ultimatePomagier.backup.lokalny.v1.'
const kluczIndeksuKopiiLokalnych = `${prefiksKopiiLokalnej}indeks`
const kluczPrzerwanegoOdtwarzania = `${prefiksKopiiLokalnej}odtwarzanie`
export const kluczOdtworzeniaE4 = 'ultimatePomagier.backup.odtwarzanieE4.v1'
export const kluczBackupuRejestruProgramow = 'ultimatePomagier.backup.programy.rejestr.v1'

export type ManifestBackupu = {
  wersjaFormatu: number
  utworzono: string
  wersjaAplikacji: string
  sekcje: Record<string, string[]>
  liczbaRekordow: Record<string, number>
  schematy: Record<string, string | number | null>
  sumaKontrolna: string
}

export type BackupDanych = { manifest: ManifestBackupu; dane: Record<string, string> }
export type WynikWalidacjiBackupu = { poprawny: boolean; backup: BackupDanych | null; blad: string | null }
export type InformacjaOKopiiLokalnej = { klucz: string; data: string; rodzaj: RodzajKopiiLokalnej; manifest: ManifestBackupu | null; poprawna: boolean }

const kluczeDokumentow = [
  'ultimatePomagier.rejestrDokumentow.v1', 'ultimatePomagier.dokumenty.wspolne.v1', 'ultimatePomagier.dokumenty.historiaEksportow.v1', 'ultimatePomagier.kopieRobocze',
  'ultimate-pomagier.listy-obecnosci.szkic', 'ultimate-pomagier.listy-obecnosci.szkic.dokumentId', 'ultimate-pomagier.ankiety.szkic', 'ultimate-pomagier.ankiety.szkic.dokumentId',
  'ultimate-pomagier.karta-na-drzwi.szkic', 'ultimate-pomagier.karta-na-drzwi.szkic.dokumentId', 'ultimate-pomagier.dyplomy.generator-pawla', 'ultimate-pomagier.dyplomy.generator-pawla.dokumentId',
  'ultimate-pomagier.log-wymuszen-eksportu',
  KLUCZ_ZASOBOW_OBRAZOW_DOKUMENTU,
]
const kluczeSzczegolow = ['ultimatePomagier.szczegolyOrganizacyjne.aktualnaWersja', 'ultimatePomagier.szczegolyOrganizacyjne.opublikowane', 'ultimatePomagier.szczegolyOrganizacyjne.autosave', 'ultimatePomagier.szczegolyOrganizacyjne.historia', 'ultimatePomagier.szczegolyOrganizacyjne.kopieRobocze']
const kluczeProgramow = ['ultimate-pomagier-program-szkolenia-roboczy', 'ultimatePomagier.programySzkolen.autosave.v1', 'ultimatePomagier.programySzkolen.aktywnaKopiaRobocza']
const kluczePulpitu = ['ultimatePomagier.pulpit.v1']
const kluczeKartotek = ['ultimate-pomagier.kartoteki.trenerzy', 'ultimate-pomagier.kartoteki.klienci', 'ultimate-pomagier.kartoteki.lokalizacje', 'ultimate-pomagier.kartoteki.szablony-dokumentow']
const kluczeUstawien = ['ultimatePomagier.ustawieniaAplikacji.v1', 'ultimatePomagier.menuPrzypiete', 'ultimatePomagier.menuWysuwanieZKrawedzi', 'ultimatePomagier.panelJakosciPrzypiety', 'ultimatePomagier.panelJakosciWysuwanieZKrawedzi', 'ultimate-pomagier.dyplomy.panel-ustawien-przypiety', 'ultimate-pomagier.dyplomy.panel-ustawien-wysuwanie', 'ultimate-pomagier-aktywny-widok']
const sekcjePelnegoBackupu = ['DOKUMENTY', 'SZCZEGOLY_ORGANIZACYJNE', 'PROGRAMY', 'PULPIT_I_ZADANIA', 'KARTOTEKI', 'USTAWIENIA'] as const
const sekcjaPozostalychDanychProfilu = 'POZOSTALE_DANE_PROFILU'
const kluczePozostalychDanych = new Set([
  'ultimatePomagier.zakupy.lokalizacje.v1', 'ultimate-pomagier.checklisty-paczek.szablony',
  'ultimate-pomagier.karta-na-drzwi.szablony', 'ultimate-pomagier.karta-na-drzwi.dokumentId',
  'ultimatePomagier.szczegolyOrganizacyjne.instancjaFormularza', 'ultimate-pomagier-3.5-szczegoly-organizacyjne',
  'ultimatePomagier.panelJakosci.szerokosc', 'ultimatePomagier.menuDrzewo.v1',
])
const kluczeSekcji = { DOKUMENTY: kluczeDokumentow, SZCZEGOLY_ORGANIZACYJNE: kluczeSzczegolow, PROGRAMY: kluczeProgramow, PULPIT_I_ZADANIA: kluczePulpitu, KARTOTEKI: kluczeKartotek, USTAWIENIA: kluczeUstawien }

function rozpoznajSekcje(klucz: string): string | undefined {
  if (klucz === kluczBackupuRejestruProgramow) return 'PROGRAMY'
  for (const kategoria of sekcjePelnegoBackupu) if (kluczeSekcji[kategoria].includes(klucz)) return kategoria
  if (/^ultimatePomagier\.menuDrzewo\.v1\.[\w.%~-]+$/.test(klucz)) return 'USTAWIENIA'
  if (kluczePozostalychDanych.has(klucz)
    || /^ultimatePomagier\.(?:prezentacje\.kolor|wyszukiwanie)\.v1\.[\w.%~-]+$/.test(klucz)
    || /^ultimatePomagier\.(?:szczegolyOrganizacyjne\.autosave\.[\w.%~-]+|panel\.[\w-]+\.szerokosc)$/.test(klucz)
    || /^ultimate-pomagier\.panel-generatora\.(?:ankiety|checklisty-paczek|karta_na_drzwi|listy-obecnosci|programy-szkolen)\.(?:przypiety|wysuwanie)$/.test(klucz)) return sekcjaPozostalychDanychProfilu
  return undefined
}

export function czyDozwolonyKluczKopii(klucz: string) {
  return klucz !== kluczBackupuRejestruProgramow && rozpoznajSekcje(klucz) !== undefined
}

// Starsze wersje dopisywały kopie techniczne, dane logowania i kartotekę DEMO.
function sekcjaStarszegoKlucza(klucz: string): string | undefined {
  if (klucz === 'ultimatePomagier.uzytkownicy.v1') return 'KARTOTEKI'
  if (/^ultimatePomagier\.migracjaDokumentow\.kopia\.[\w.-]+$/.test(klucz)) return 'USTAWIENIA'
  if (klucz === 'ultimatePomagier.zapamietanyLogin.v1' || klucz === 'ultimatePomagier.rejestrDokumentow.kopia-bezpieczenstwa'
    || /^ultimatePomagier\.uzytkownicy\.(?:kopiaPrzed(?:Migracja|Zmiana)\.v2|uszkodzona\.[\w-]+)$/.test(klucz)) return sekcjaPozostalychDanychProfilu
  return undefined
}

export function czyHistorycznyKluczPomijanyZKopii(klucz: string) {
  return sekcjaStarszegoKlucza(klucz) !== undefined
}

function unikalne(wartosci: string[]) { return [...new Set(wartosci)] }
function wszystkieKluczeStorage() { const klucze: string[] = []; for (let indeks = 0; indeks < localStorage.length; indeks += 1) { const klucz = localStorage.key(indeks); if (klucz) klucze.push(klucz) } return klucze }
function nazwaSekcji(kategoria: KategoriaBackupu) { return kategoria === 'WSZYSTKO' ? 'Wszystko' : kategoria }

export function pobierzKluczeKategorii(kategoria: KategoriaBackupu): string[] {
  const stale = kategoria === 'WSZYSTKO' ? Object.values(kluczeSekcji).flat() : kluczeSekcji[kategoria]
  return unikalne([...stale, ...wszystkieKluczeStorage().filter((klucz) => czyDozwolonyKluczKopii(klucz)
    && (kategoria === 'WSZYSTKO' || rozpoznajSekcje(klucz) === kategoria))])
}

function stabilnyTekst(dane: Record<string, string>) { return Object.keys(dane).sort().map((klucz) => `${klucz.length}:${klucz}${dane[klucz].length}:${dane[klucz]}`).join('|') }
function sumaKontrolna(dane: Record<string, string>) { let suma = 2166136261; for (const znak of stabilnyTekst(dane)) { suma ^= znak.charCodeAt(0); suma = Math.imul(suma, 16777619) } return (suma >>> 0).toString(16).padStart(8, '0') }
function liczbaRekordow(wartosc: string, czyRejestr = false) { try { const odczyt = czyRejestr ? odczytajZapisRejestru(wartosc) : JSON.parse(wartosc) as unknown; if (Array.isArray(odczyt)) return odczyt.length; if (odczyt && typeof odczyt === 'object' && Array.isArray((odczyt as { dokumenty?: unknown[] }).dokumenty)) return (odczyt as { dokumenty: unknown[] }).dokumenty.length; return 1 } catch { return 1 } }

function czyDaneHistoriiDotyczaProgramu(dane: unknown) {
  return Boolean(dane && typeof dane === 'object' && (dane as { generatorId?: unknown }).generatorId === 'programy_szkolen')
}

function utworzStanRejestruTylkoProgramow(stan: StanRejestruDokumentow): StanRejestruDokumentow {
  const idProgramow = new Set(stan.dokumenty.filter((dokument) => dokument.typ === 'PROGRAM_SZKOLENIA').map((dokument) => dokument.id))

  return {
    wersja: 3,
    dokumenty: stan.dokumenty.filter((dokument) => dokument.typ === 'PROGRAM_SZKOLENIA'),
    kopieRobocze: stan.kopieRobocze.filter((kopia) => kopia.dokumentNadrzednyId !== null && idProgramow.has(kopia.dokumentNadrzednyId)),
    autosave: stan.autosave.filter((autosave) => autosave.generatorId === 'programy_szkolen'),
    historia: stan.historia.filter((wpis) => (wpis.dokumentId !== null && idProgramow.has(wpis.dokumentId)) || czyDaneHistoriiDotyczaProgramu(wpis.dane)),
    migracje: [],
  }
}

function scalStanRejestruProgramow(aktualny: StanRejestruDokumentow, zBackupu: StanRejestruDokumentow): StanRejestruDokumentow {
  const idProgramow = new Set(zBackupu.dokumenty.map((dokument) => dokument.id))
  const idKopiiProgramow = new Set(zBackupu.kopieRobocze.map((kopia) => kopia.id))
  const idAutosaveProgramow = new Set(zBackupu.autosave.map((zapis) => zapis.id))
  const idHistoriiProgramow = new Set(zBackupu.historia.map((wpis) => wpis.id))

  return {
    ...aktualny,
    dokumenty: [...aktualny.dokumenty.filter((dokument) => !idProgramow.has(dokument.id)), ...zBackupu.dokumenty],
    kopieRobocze: [...aktualny.kopieRobocze.filter((kopia) => !idKopiiProgramow.has(kopia.id)), ...zBackupu.kopieRobocze],
    autosave: [...aktualny.autosave.filter((autosave) => !idAutosaveProgramow.has(autosave.id)), ...zBackupu.autosave],
    historia: [...aktualny.historia.filter((wpis) => !idHistoriiProgramow.has(wpis.id)), ...zBackupu.historia],
  }
}

export function utworzBackup(kategorie: KategoriaBackupu[] = ['WSZYSTKO'], czyPotwierdzonyPrzezUzytkownika = false): BackupDanych {
  const czyPelny = kategorie.includes('WSZYSTKO')
  const wybrane = czyPelny ? sekcjePelnegoBackupu : unikalne(kategorie) as KategoriaBackupu[]
  const dane: Record<string, string> = {}
  const sekcje: Record<string, string[]> = {}
  const liczba: Record<string, number> = {}
  wybrane.forEach((kategoria) => {
    const klucze = pobierzKluczeKategorii(kategoria).filter((klucz) => localStorage.getItem(klucz) !== null)
    sekcje[nazwaSekcji(kategoria)] = klucze
    liczba[nazwaSekcji(kategoria)] = klucze.reduce((suma, klucz) => suma + liczbaRekordow(localStorage.getItem(klucz)!, klucz === kluczRejestruDokumentow), 0)
    klucze.forEach((klucz) => { dane[klucz] = localStorage.getItem(klucz)! })
    if (!czyPelny && kategoria === 'PROGRAMY' && localStorage.getItem(kluczRejestruDokumentow) !== null) {
      const rejestrProgramow = utworzStanRejestruTylkoProgramow(pobierzStanRejestruDokumentowBezZapisu())
      dane[kluczBackupuRejestruProgramow] = JSON.stringify(rejestrProgramow)
      sekcje[nazwaSekcji(kategoria)].push(kluczBackupuRejestruProgramow)
      liczba[nazwaSekcji(kategoria)] += rejestrProgramow.dokumenty.length
    }
  })
  if (czyPelny) {
    const pozostaleKlucze = pobierzKluczeKategorii('WSZYSTKO').filter((klucz) => !Object.hasOwn(dane, klucz) && localStorage.getItem(klucz) !== null)
    pozostaleKlucze.forEach((klucz) => { dane[klucz] = localStorage.getItem(klucz)! })
    if (pozostaleKlucze.length) {
      sekcje[sekcjaPozostalychDanychProfilu] = pozostaleKlucze
      liczba[sekcjaPozostalychDanychProfilu] = pozostaleKlucze.reduce((suma, klucz) => suma + liczbaRekordow(dane[klucz]), 0)
    }
  }
  const backup: BackupDanych = { manifest: { wersjaFormatu: wersjaFormatuBackupu, utworzono: new Date().toISOString(), wersjaAplikacji: informacjeOWersji.wersja, sekcje, liczbaRekordow: liczba, schematy: { rejestrDokumentow: 3, backup: wersjaFormatuBackupu }, sumaKontrolna: sumaKontrolna(dane) }, dane }
  if (czyPelny && czyPotwierdzonyPrzezUzytkownika) localStorage.setItem(kluczOstatniegoPelnegoBackupu, backup.manifest.utworzono)
  return backup
}

export function serializujBackup(backup: BackupDanych) { return JSON.stringify(backup) }
function czyRekord(wartosc: unknown): wartosc is Record<string, unknown> {
  return typeof wartosc === 'object' && wartosc !== null && !Array.isArray(wartosc)
}

const bladKopii = (blad: string): WynikWalidacjiBackupu => ({ poprawny: false, backup: null, blad })

export function sprawdzBackup(tekst: string): WynikWalidacjiBackupu {
  let odczyt: unknown
  try { odczyt = JSON.parse(tekst) as unknown } catch { return bladKopii('Plik backupu nie jest poprawnym JSON-em.') }
  if (!czyRekord(odczyt) || !czyRekord(odczyt.manifest) || !czyRekord(odczyt.dane)) return bladKopii('Backup nie ma poprawnego manifestu lub danych.')
  const { manifest, dane } = odczyt
  if (manifest.wersjaFormatu !== wersjaFormatuBackupu) return bladKopii('Wersja formatu backupu nie jest obsługiwana.')
  const { sekcje, liczbaRekordow: liczniki, schematy } = manifest
  if (typeof manifest.utworzono !== 'string' || !Number.isFinite(Date.parse(manifest.utworzono)) || typeof manifest.wersjaAplikacji !== 'string' || !manifest.wersjaAplikacji.trim()
    || !czyRekord(sekcje) || !czyRekord(liczniki) || !czyRekord(schematy)
    || Object.values(schematy).some((wartosc) => wartosc !== null && typeof wartosc !== 'string' && !Number.isSafeInteger(wartosc))
    || !Object.keys(sekcje).length || Object.keys(sekcje).length !== Object.keys(liczniki).length) return bladKopii('Manifest kopii ma nieprawidłową strukturę.')
  if (Object.values(dane).some((wartosc) => typeof wartosc !== 'string')) return bladKopii('Backup zawiera niepoprawne dane.')

  const przypisane = new Set<string>()
  for (const [sekcja, klucze] of Object.entries(sekcje)) {
    const liczba = liczniki[sekcja]
    if ((!Object.hasOwn(kluczeSekcji, sekcja) && sekcja !== sekcjaPozostalychDanychProfilu) || !Array.isArray(klucze)
      || !Object.hasOwn(liczniki, sekcja) || typeof liczba !== 'number' || !Number.isSafeInteger(liczba) || liczba < 0 || (!klucze.length && liczba !== 0)) {
      return bladKopii('Manifest kopii ma nieprawidłową sekcję lub licznik.')
    }
    for (const klucz of klucze) {
      if (typeof klucz !== 'string' || !Object.hasOwn(dane, klucz) || przypisane.has(klucz)
        || (rozpoznajSekcje(klucz) ?? sekcjaStarszegoKlucza(klucz)) !== sekcja) return bladKopii('Manifest kopii zawiera niepoprawne powiązanie klucza z sekcją.')
      przypisane.add(klucz)
    }
  }
  if (przypisane.size !== Object.keys(dane).length) return bladKopii('Manifest kopii pomija dane archiwum.')
  const backup = odczyt as BackupDanych
  if (manifest.sumaKontrolna !== sumaKontrolna(backup.dane)) return bladKopii('Suma kontrolna backupu jest niepoprawna.')
  return { poprawny: true, backup, blad: null }
}

export async function sha256Kopii(dane: ArrayBuffer) {
  if (!globalThis.crypto?.subtle) throw new Error('Kopia wymaga bezpiecznego kontekstu z obsługą SHA-256.')
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', dane)), (bajt) => bajt.toString(16).padStart(2, '0')).join('')
}

export async function serializujPlikBackupu(backup: BackupDanych) {
  const dane = Object.fromEntries(Object.entries(backup.dane).filter(([klucz]) => rozpoznajSekcje(klucz) !== undefined))
  const sekcje = Object.fromEntries(Object.entries(backup.manifest.sekcje).map(([sekcja, klucze]) => [sekcja, klucze.filter((klucz) => Object.hasOwn(dane, klucz))]))
  const liczniki = Object.fromEntries(Object.entries(sekcje).map(([sekcja, klucze]) => [sekcja, klucze.reduce((suma, klucz) => suma + liczbaRekordow(dane[klucz], klucz === kluczRejestruDokumentow), 0)]))
  const zawartosc = serializujBackup({ manifest: { ...backup.manifest, sekcje, liczbaRekordow: liczniki, sumaKontrolna: sumaKontrolna(dane) }, dane })
  return JSON.stringify({ wersjaFormatu: 2, algorytm: 'SHA-256', sha256: await sha256Kopii(new TextEncoder().encode(zawartosc).buffer), zawartosc })
}

export async function sprawdzPlikBackupu(tekst: string) {
  try {
    const odczyt: unknown = JSON.parse(tekst)
    if (!czyRekord(odczyt) || !Object.hasOwn(odczyt, 'wersjaFormatu')) return sprawdzBackup(tekst)
    const { wersjaFormatu, algorytm, sha256, zawartosc } = odczyt
    if (wersjaFormatu !== 2 || algorytm !== 'SHA-256' || typeof zawartosc !== 'string'
      || sha256 !== await sha256Kopii(new TextEncoder().encode(zawartosc).buffer)) return bladKopii('Format lub suma kontrolna kopii v2 jest niepoprawna.')
    return sprawdzBackup(zawartosc)
  } catch (blad) {
    return bladKopii(blad instanceof SyntaxError ? 'Plik backupu nie jest poprawnym JSON-em.' : 'Nie udało się zweryfikować kopii.')
  }
}

function pobierzIndeksKopii() { try { const wartosc = JSON.parse(localStorage.getItem(kluczIndeksuKopiiLokalnych) ?? '[]') as unknown; return Array.isArray(wartosc) ? wartosc.filter((pozycja): pozycja is { klucz: string; data: string; rodzaj: RodzajKopiiLokalnej } => Boolean(pozycja && typeof pozycja === 'object' && typeof (pozycja as { klucz?: unknown }).klucz === 'string' && typeof (pozycja as { data?: unknown }).data === 'string' && ((pozycja as { rodzaj?: unknown }).rodzaj === 'AUTOMATYCZNA' || (pozycja as { rodzaj?: unknown }).rodzaj === 'PRZED_OPERACJA'))).slice(0, 3) : [] } catch { return [] } }
function zapiszIndeksKopii(indeks: Array<{ klucz: string; data: string; rodzaj: RodzajKopiiLokalnej }>) { localStorage.setItem(kluczIndeksuKopiiLokalnych, JSON.stringify(indeks)) }

export function sprawdzKopieLokalna(klucz: string): WynikWalidacjiBackupu {
  if (!pobierzIndeksKopii().some((pozycja) => pozycja.klucz === klucz)) return { poprawny: false, backup: null, blad: 'Lokalna kopia nie istnieje w indeksie.' }
  return odczytajZapisKopiiLokalnej(klucz).wynik
}

function odczytajZapisKopiiLokalnej(klucz: string) {
  const tekst = localStorage.getItem(klucz) ?? ''
  try {
    const zapis: unknown = JSON.parse(tekst)
    if (!czyRekord(zapis) || !Object.hasOwn(zapis, 'nieobecne')) return { wynik: sprawdzBackup(tekst), nieobecne: null }
    const { backup, nieobecne } = zapis
    const wynik = sprawdzBackup(JSON.stringify(backup))
    const dane = wynik.backup?.dane
    if (!dane || !Array.isArray(nieobecne) || new Set(nieobecne).size !== nieobecne.length
      || nieobecne.some((brak) => typeof brak !== 'string' || !czyDozwolonyKluczKopii(brak) || Object.hasOwn(dane, brak))) {
      return { wynik: bladKopii('Lokalna kopia ma nieprawidłowy zakres wycofania.'), nieobecne: null }
    }
    return { wynik, nieobecne: nieobecne as string[] }
  } catch {
    return { wynik: bladKopii('Lokalna kopia jest uszkodzona.'), nieobecne: null }
  }
}

export function odczytajKopieLokalna(klucz: string): BackupDanych {
  const wynik = sprawdzKopieLokalna(klucz)
  if (!wynik.poprawny || !wynik.backup) throw new Error(wynik.blad ?? 'Lokalna kopia jest niepoprawna.')
  return wynik.backup
}

export function pobierzListeKopiiLokalnych(): InformacjaOKopiiLokalnej[] {
  return pobierzIndeksKopii().map((pozycja) => {
    const wynik = sprawdzKopieLokalna(pozycja.klucz)
    return { ...pozycja, manifest: wynik.backup?.manifest ?? null, poprawna: wynik.poprawny }
  })
}

export function utworzKopieLokalnaPrzedOperacja(rodzaj: RodzajKopiiLokalnej, kategorie: KategoriaBackupu[] = ['WSZYSTKO']) {
  if (localStorage.getItem(kluczPrzerwanegoOdtwarzania) !== null) throw new Error('Najpierw odzyskaj przerwane odtwarzanie.')
  return zapiszKopieLokalna(rodzaj, utworzBackup(kategorie))
}

function zapiszKopieLokalna(rodzaj: RodzajKopiiLokalnej, backup: BackupDanych, nieobecne?: string[]) {
  const klucz = `${prefiksKopiiLokalnej}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const zapis = nieobecne ? JSON.stringify({ backup, nieobecne }) : serializujBackup(backup)
  const indeks = [{ klucz, data: backup.manifest.utworzono, rodzaj }, ...pobierzIndeksKopii()]
  try {
    localStorage.setItem(klucz, zapis)
    if (localStorage.getItem(klucz) !== zapis || !odczytajZapisKopiiLokalnej(klucz).wynik.poprawny) throw new Error('Nie udało się zweryfikować lokalnej kopii bezpieczeństwa.')
    zapiszIndeksKopii(indeks.slice(0, 3))
  } catch (blad) {
    localStorage.removeItem(klucz)
    throw blad
  }
  indeks.slice(3).forEach((pozycja) => {
    if (czyIdKopiiLokalnej(pozycja.klucz)) localStorage.removeItem(pozycja.klucz)
  })
  return { klucz, backup }
}

export function pobierzDateOstatniegoPelnegoBackupu() { return localStorage.getItem(kluczOstatniegoPelnegoBackupu) }
export function czyNalezyPrzypomniecOPelnymBackupu(teraz = new Date()) { const data = pobierzDateOstatniegoPelnegoBackupu(); return !data || Number.isNaN(Date.parse(data)) || teraz.getTime() - Date.parse(data) >= 30 * 24 * 60 * 60 * 1000 }

function kluczeDoOdtworzenia(backup: BackupDanych, kategorie: KategoriaBackupu[]) { const nazwy = kategorie.includes('WSZYSTKO') ? Object.keys(backup.manifest.sekcje) : kategorie.map(nazwaSekcji); return unikalne(nazwy.flatMap((nazwa) => backup.manifest.sekcje[nazwa] ?? [])) }

function migawkaZakresu(zmiany: Map<string, string | null>) {
  const dane: Record<string, string> = {}
  const sekcje: Record<string, string[]> = {}
  const liczniki: Record<string, number> = {}
  const nieobecne: string[] = []
  for (const klucz of zmiany.keys()) {
    const sekcja = rozpoznajSekcje(klucz)!
    const wartosc = localStorage.getItem(klucz)
    sekcje[sekcja] ??= []
    liczniki[sekcja] ??= 0
    if (wartosc === null) { nieobecne.push(klucz); continue }
    dane[klucz] = wartosc
    sekcje[sekcja].push(klucz)
    liczniki[sekcja] += liczbaRekordow(wartosc, klucz === kluczRejestruDokumentow)
  }
  const manifest: ManifestBackupu = { wersjaFormatu: wersjaFormatuBackupu, utworzono: new Date().toISOString(), wersjaAplikacji: informacjeOWersji.wersja, sekcje, liczbaRekordow: liczniki, schematy: { rejestrDokumentow: 3, backup: wersjaFormatuBackupu }, sumaKontrolna: sumaKontrolna(dane) }
  return zapiszKopieLokalna('PRZED_OPERACJA', { manifest, dane }, nieobecne)
}

function czyIdKopiiLokalnej(klucz: string) {
  return klucz.startsWith(prefiksKopiiLokalnej) && /^\d+-[a-z0-9]+$/.test(klucz.slice(prefiksKopiiLokalnej.length))
}

function daneWycofania(klucz: string) {
  if (!czyIdKopiiLokalnej(klucz)) throw new Error('Nieprawidłowy identyfikator kopii ochronnej.')
  const { wynik, nieobecne } = odczytajZapisKopiiLokalnej(klucz)
  if (!wynik.backup || !nieobecne) throw new Error('Nie można odczytać kopii ochronnej przerwanego odtwarzania.')
  const zmiany = new Map<string, string | null>(Object.entries(wynik.backup.dane).filter(([zapisanyKlucz]) => czyDozwolonyKluczKopii(zapisanyKlucz)))
  for (const brak of nieobecne) zmiany.set(brak, null)
  return zmiany
}

function zastosujZmiany(zmiany: Map<string, string | null>) {
  for (const [klucz, wartosc] of zmiany) {
    if (wartosc === null) localStorage.removeItem(klucz)
    else localStorage.setItem(klucz, wartosc)
  }
  if ([...zmiany].some(([klucz, wartosc]) => localStorage.getItem(klucz) !== wartosc)) throw new Error('Nie potwierdzono zapisu wszystkich danych kopii.')
}

export function odzyskajPrzerwaneOdtwarzanie() {
  const klucz = localStorage.getItem(kluczPrzerwanegoOdtwarzania)
  if (klucz === null) return
  const zmiany = daneWycofania(klucz)
  for (const zapisanyKlucz of zmiany.keys()) localStorage.removeItem(zapisanyKlucz)
  zastosujZmiany(zmiany)
  localStorage.removeItem(kluczPrzerwanegoOdtwarzania)
}

function przywrocDaneProfilu(zmiany: Map<string, string | null>) {
  if (!zmiany.size) throw new Error('Kopia nie zawiera danych, które można przywrócić w wybranym zakresie.')
  if (localStorage.getItem(kluczPrzerwanegoOdtwarzania) !== null) throw new Error('Trzeba najpierw odzyskać przerwane odtwarzanie. Uruchom aplikację ponownie.')
  const kopiaPrzedRestore = migawkaZakresu(zmiany)
  localStorage.setItem(kluczPrzerwanegoOdtwarzania, kopiaPrzedRestore.klucz)
  try {
    zastosujZmiany(zmiany)
    localStorage.removeItem(kluczPrzerwanegoOdtwarzania)
  } catch (blad) {
    odzyskajPrzerwaneOdtwarzanie()
    throw blad
  }
  return { kopiaPrzedRestore, przywroconeKlucze: [...zmiany.keys()] }
}

export function przywrocBackup(backup: BackupDanych, kategorie: KategoriaBackupu[] = ['WSZYSTKO']) {
  const wynik = sprawdzBackup(serializujBackup(backup))
  if (!wynik.backup) throw new Error(wynik.blad ?? 'Niepoprawny backup.')
  const dane = wynik.backup.dane
  const klucze = kluczeDoOdtworzenia(wynik.backup, kategorie)
  const zmiany = new Map<string, string | null>(klucze.filter(czyDozwolonyKluczKopii).map((klucz) => [klucz, dane[klucz]]))
  if (klucze.includes(kluczBackupuRejestruProgramow) && !zmiany.has(kluczRejestruDokumentow)) {
    const stan: unknown = JSON.parse(dane[kluczBackupuRejestruProgramow])
    if (!czyRekord(stan) || !Array.isArray(stan.dokumenty) || !Array.isArray(stan.historia) || !Array.isArray(stan.autosave) || !Array.isArray(stan.kopieRobocze)
      || stan.dokumenty.some((dokument) => !czyRekord(dokument) || dokument.typ !== 'PROGRAM_SZKOLENIA' || typeof dokument.id !== 'string')) throw new Error('Kopia Programów zawiera nieprawidłowy rejestr.')
    const aktualny = pobierzStanRejestruDokumentowBezZapisu()
    const programy = stan as unknown as StanRejestruDokumentow
    const identyfikatory = new Set(programy.dokumenty.map(({ id }) => id))
    if (identyfikatory.size !== programy.dokumenty.length || aktualny.dokumenty.some(({ id, typ }) => typ !== 'PROGRAM_SZKOLENIA' && identyfikatory.has(id))
      || programy.kopieRobocze.some((kopia) => !kopia || typeof kopia.id !== 'string' || !identyfikatory.has(kopia.dokumentNadrzednyId ?? '') || aktualny.kopieRobocze.some((obecna) => obecna.id === kopia.id && !identyfikatory.has(obecna.dokumentNadrzednyId ?? '')))
      || programy.autosave.some((zapis) => zapis?.generatorId !== 'programy_szkolen' || typeof zapis.id !== 'string' || aktualny.autosave.some((obecny) => obecny.id === zapis.id && obecny.generatorId !== 'programy_szkolen'))
      || programy.historia.some((wpis) => !wpis || typeof wpis.id !== 'string' || (!identyfikatory.has(wpis.dokumentId ?? '') && !czyDaneHistoriiDotyczaProgramu(wpis.dane))
        || aktualny.historia.some((obecny) => obecny.id === wpis.id && !identyfikatory.has(obecny.dokumentId ?? '') && !czyDaneHistoriiDotyczaProgramu(obecny.dane)))) throw new Error('Kopia Programów wykracza poza sekcję lub zawiera kolizję ID.')
    zmiany.set(kluczRejestruDokumentow, skompresujRejestr(JSON.stringify(scalStanRejestruProgramow(aktualny, programy))))
  }
  return przywrocDaneProfilu(zmiany)
}

export function przywrocKopieLokalna(klucz: string, kategorie: KategoriaBackupu[] = ['WSZYSTKO']) {
  const backup = odczytajKopieLokalna(klucz)
  if (kategorie.includes('WSZYSTKO') && odczytajZapisKopiiLokalnej(klucz).nieobecne) return przywrocDaneProfilu(daneWycofania(klucz))
  return przywrocBackup(backup, kategorie)
}
