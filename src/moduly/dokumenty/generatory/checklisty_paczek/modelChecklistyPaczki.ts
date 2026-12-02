import { WERSJA_SCHEMATU_SWOBODNYCH_BLOKOW, normalizujBlokiSwobodneDokumentu, type BlokSwobodnyDokumentu } from '../../../../wspolne/dokumenty/modelSwobodnychBlokow'
import { normalizujUstawieniaEtykiety, type UstawieniaEtykiety } from './ustawieniaEtykietyPaczki'
import type { DyspozycjeMaterialowe, DyspozycjaMaterialowa, RodzajDyspozycjiMaterialowej } from '../../../zamkniete/szczegoly_organizacyjne/typy'

export type StatusGotowosciPozycji = 'NIEGOTOWE' | 'W_TOKU_LUB_PROBLEM' | 'CZESCIOWO_GOTOWE' | 'GOTOWE'
export type StatusChecklistyPaczki = 'KOPIA_ROBOCZA' | 'GOTOWA_DO_WYDRUKU' | 'WYDRUKOWANA' | 'KOMPLETNA' | 'ZARCHIWIZOWANA'
export type StatusOperacyjnyPaczki = 'ROBOCZA' | 'W_PRZYGOTOWANIU' | 'GOTOWA' | 'WYSŁANA'
export type TypRegulyIlosci = 'STALA' | 'UCZESTNICY' | 'UCZESTNICY_RAZY_MNOZNIK' | 'UCZESTNICY_PLUS_DODATEK' | 'NA_KAZDY_DZIEN' | 'RECZNA' | 'WYLACZONA'
export type TypZalacznikaChecklisty = 'SKAN_PODPISANEJ_CHECKLISTY' | 'ZDJECIE_PACZKI' | 'INSTRUKCJA' | 'INNY'
export type TrybPrePostTestow = 'BRAK' | 'PRE' | 'POST' | 'PRE_I_POST'

export type RegulaIlosci = {
  typ: TypRegulyIlosci
  wartoscStala?: number
  mnoznik?: number
  wartoscReczna?: number
}

export type DodatkowyEgzemplarz = {
  wartosc: number
  opis: string
}

export type KategoriaChecklisty = {
  id: string
  nazwa: string
  kolejnosc: number
}

export type PozycjaChecklisty = {
  id: string
  paczkaId: string
  kategoriaId: string
  nazwa: string
  kolejnosc: number
  statusGotowosci: StatusGotowosciPozycji
  czyWymagana: boolean
  czyOpcjonalna: boolean
  czyNieDotyczy: boolean
  czyOnline: boolean
  regulaIlosci: RegulaIlosci
  trybPrePost: TrybPrePostTestow | null
  dodatkoweEgzemplarze: DodatkowyEgzemplarz[]
  nadpisanieReczne: number | null
  iloscPrzygotowana: number | null
  wzorKlienta: string
  uwagiDrukowane: string
  notatkiWewnetrzne: string
  importDyspozycji?: {
    rodzaj: RodzajDyspozycjiMaterialowej
    dyspozycja: DyspozycjaMaterialowa
    grupaId: string
    szczegolyOrganizacyjneId: string
    ostatnieWartosciAutomatyczne: PolaDyspozycjiChecklisty
    propozycjaIlosci: number | null
    czyIloscWymagaPotwierdzenia: boolean
    czyKonfliktReczny: boolean
  }
}

export type PolaDyspozycjiChecklisty = Pick<PozycjaChecklisty, 'czyWymagana' | 'czyOpcjonalna' | 'czyNieDotyczy' | 'czyOnline' | 'regulaIlosci' | 'uwagiDrukowane'>

export type PorownanieDyspozycjiChecklisty = {
  pozycjaId: string
  paczkaId: string
  przed: PolaDyspozycjiChecklisty
  proponowane: PolaDyspozycjiChecklisty
  po: PolaDyspozycjiChecklisty
  czyKonfliktReczny: boolean
}

export type ParametryLogistycznePaczki = {
  przewoznik: string
  numerPrzesylki: string
  waga: string
  wysokosc: string
  dataWyslania: string
}

export type PaczkaChecklisty = {
  id: string
  nazwa: string
  kolejnosc: number
  statusOperacyjny: StatusOperacyjnyPaczki
  /** Liczba kompletów wysyłanych w paczce; null oznacza liczbę uczestników szkolenia. */
  liczbaKompletow: number | null
  parametryLogistyczne: ParametryLogistycznePaczki
}

export type SzablonChecklistyPaczki = {
  przeznaczenie?: 'etykieta'
  ustawieniaEtykiety?: UstawieniaEtykiety
  id: string
  nazwa: string
  utworzono: string
  paczki: PaczkaChecklisty[]
  kategorie: KategoriaChecklisty[]
  pozycje: Array<Omit<PozycjaChecklisty, 'id' | 'paczkaId' | 'statusGotowosci' | 'iloscPrzygotowana'> & { paczkaId: string }>
}

export type DaneOdbiorcyChecklisty = {
  nazwaFirmy: string
  imieNazwisko: string
  ulica: string
  nrBudynku: string
  nrLokalu: string
  kodPocztowy: string
  miasto: string
  kraj: string
  telefon: string
  email: string
  zrodloPropozycji: string | null
}

export type WariantMaterialow = {
  id: string
  nazwa: string
  liczbaUczestnikow: number
  uczestnicyId: string[]
  logotypy: Array<{ nazwa: string; podglad: string }>
  finansowanie: string
}

export type UwagaZeSzczegolow = {
  etykieta: string
  tresc: string
}

export type MigawkaZrodlaChecklisty = {
  dyspozycjeMaterialowe?: DyspozycjeMaterialowe
  zrodloImportuMaila?: string
  szczegolyOrganizacyjneId: string
  grupaId: string
  nazwaGrupy: string
  odciskDanych: string
  tytulSzkolenia: string
  klient: string
  opiekunId: string
  trenerzy: string[]
  terminy: string[]
  miejsce: string
  uczestnicy: Array<{ id: string | null; nazwaPelna: string }>
  liczbaUczestnikow: number
  logotypy: Array<{ nazwa: string; podglad: string }>
  finansowanie: string
  uwagiZeSzczegolow: UwagaZeSzczegolow[]
  odbiorca: DaneOdbiorcyChecklisty
}

export type WersjaWydrukuChecklisty = {
  wersja: number
  identyfikator: string
  odciskTresci: string
  utworzono: string
  autorId: string | null
}

export type ZalacznikChecklisty = {
  id: string
  nazwa: string
  typ: TypZalacznikaChecklisty
  dane: string
  typMime: string
  dodano: string
  autorId: string | null
  wersjaWydruku: number | null
  weryfikacjaPaczki?: { paczkaId: string; etap: 'PO_SKOMPLETOWANIU'; odcisk: string }
}

export type WpisAudytuChecklisty = {
  id: string
  paczkaId?: string
  typ: 'UTWORZENIE' | 'EDYCJA' | 'ZMIANA_ILOSCI' | 'NADPISANIE_RECZNE' | 'ZMIANA_STATUSU' | 'WYDRUK' | 'NOWA_WERSJA' | 'PROSBA_O_AKCEPTACJE' | 'ODPOWIEDZ_AKCEPTACJI' | 'DODANIE_ZALACZNIKA' | 'ARCHIWIZACJA' | 'PONOWNE_OTWARCIE' | 'ZMIANA_PARAMETROW_PACZKI'
  data: string
  uzytkownikId: string | null
  opis: string
  zmianyDyspozycji?: PorownanieDyspozycjiChecklisty[]
  zrodloDyspozycji?: Pick<MigawkaZrodlaChecklisty, 'szczegolyOrganizacyjneId' | 'grupaId' | 'odciskDanych' | 'dyspozycjeMaterialowe' | 'zrodloImportuMaila'>
  potwierdzeniePaczki?: { zdjecieId: string; odcisk: string }
  wydrukEtykiety?: { odcisk: string; wersja: number; format: string; tryb: 'termiczny' | 'kolorowy'; czyProbaQr: boolean; czyPotwierdzony?: boolean; rodzaj?: 'szkoleniowa' | 'uniwersalna' }
}

export type ProsbaOWeryfikacje = {
  id: string
  odUzytkownikaId: string
  doUzytkownikaId: string
  utworzono: string
  status: 'OCZEKUJE' | 'ZAAKCEPTOWANA' | 'ODRZUCONA'
  odpowiedz: string
}

export type DaneSzkoleniaChecklisty = {
  tytulSzkolenia: string
  miejsce: string
  terminy: string[]
  organizator: string
  trenerzy: string[]
  nazwaGrupy: string
  liczbaUczestnikow: number
}

export function pobierzDaneSzkoleniaChecklisty(dane: Pick<DaneChecklistyPaczki, 'daneSzkolenia' | 'migawkaZrodla'>): DaneSzkoleniaChecklisty {
  const zrodlo = dane.migawkaZrodla
  return { tytulSzkolenia: zrodlo?.tytulSzkolenia ?? '', miejsce: zrodlo?.miejsce ?? '', terminy: zrodlo?.terminy ?? [], organizator: '', trenerzy: zrodlo?.trenerzy ?? [], nazwaGrupy: zrodlo?.nazwaGrupy ?? '', liczbaUczestnikow: zrodlo?.liczbaUczestnikow ?? 0, ...dane.daneSzkolenia }
}

export function czyMoznaEksportowacCheckliste(dane: DaneChecklistyPaczki) {
  return dane.statusChecklisty !== 'ZARCHIWIZOWANA'
}

export type DaneChecklistyPaczki = {
  daneSzkolenia?: DaneSzkoleniaChecklisty
  identyfikator: string
  numerDzienny: number
  statusChecklisty: StatusChecklistyPaczki
  szczegolyOrganizacyjneId: string | null
  grupaId: string | null
  migawkaZrodla: MigawkaZrodlaChecklisty | null
  czyDaneZrodloweNowsze: boolean
  klient: string
  czyKlientNadpisany: boolean
  opiekunId: string
  wysylaczId: string | null
  pilna: boolean
  paczki: PaczkaChecklisty[]
  kategorie: KategoriaChecklisty[]
  pozycje: PozycjaChecklisty[]
  wariantyMaterialow: WariantMaterialow[]
  daneOdbiorcy: DaneOdbiorcyChecklisty
  przewoznik: string
  numerPrzesylki: string
  waga: string
  wysokosc: string
  dataWyslania: string
  osobaPakujaca: string
  wersjeWydruku: WersjaWydrukuChecklisty[]
  zalaczniki: ZalacznikChecklisty[]
  ustawieniaEtykiety?: UstawieniaEtykiety
  korektyEtykiet?: Record<string, { kod?: string; uwagi?: string; pozycje?: Record<string, { nazwa?: string; ilosc?: number; czyUkryta?: boolean }> }>
  historia: WpisAudytuChecklisty[]
  prosbyOWeryfikacje: ProsbaOWeryfikacje[]
  blokiSwobodne: BlokSwobodnyDokumentu[]
  wersjaSchematuBlokow: typeof WERSJA_SCHEMATU_SWOBODNYCH_BLOKOW
  /** Wersja katalogu domyślnych pozycji; brak oznacza zapis sprzed usunięcia pozycji „Prezentacje”. */
  wersjaKataloguPozycji?: number
}

/** 2: „Prezentacje” usunięte z katalogu — są drukowane i oprawiane jako podręczniki. */
export const WERSJA_KATALOGU_POZYCJI_CHECKLISTY = 2

export function utworzBlokiSzablonuChecklistyPaczki(): BlokSwobodnyDokumentu[] {
  const podstawa = (id: string, nazwa: string, xMm: number, yMm: number, szerokoscMm: number, wysokoscMm: number) => ({ id, nazwa, rola: 'element_staly_szablonu' as const, pochodzenie: 'szablon' as const, zablokowany: false, xMm, yMm, szerokoscMm, wysokoscMm, przypisanieDoStrony: { rodzaj: 'pierwsza' as const }, widoczny: true, indeksWarstwy: 8 })
  return [
    { ...podstawa('checklista-tytul', 'Tytuł checklisty', 38, 4, 130, 10), typ: 'tekst' as const, dane: { zrodlo: { rodzaj: 'statyczne' as const, tekst: 'SZKOLENIE ZAMKNIĘTE - CHECKLISTA' }, rozmiarCzcionkiPt: 14, gruboscCzcionki: 700 as const, rodzinaCzcionki: 'Arial', wyrownanie: 'srodek' as const, interlinia: 1.1, kolor: '#172033', marginesWewnetrznyMm: 1 } },
    { ...podstawa('checklista-logo', 'Logo organizatora', 172, 3, 28, 12), rola: 'logo' as const, typ: 'obraz' as const, dane: { zrodlo: { rodzaj: 'adres' as const, adres: '/logo-semper.png' }, tekstAlternatywny: 'Logo organizatora', zachowajProporcje: true, trybDopasowania: 'contain' as const } },
  ]
}

const nazwyKategoriiDomyslnych = ['Materiały', 'Teczki', 'Pakiet CRM', 'Gadżety', 'Inne']

function utworzId(prefiks: string) {
  return `${prefiks}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function dodatkiDoSumy(dodatki: DodatkowyEgzemplarz[]) {
  return dodatki.reduce((suma, dodatek) => suma + Math.max(0, dodatek.wartosc || 0), 0)
}

function odbiorcaDomyslny(): DaneOdbiorcyChecklisty {
  return { nazwaFirmy: '', imieNazwisko: '', ulica: '', nrBudynku: '', nrLokalu: '', kodPocztowy: '', miasto: '', kraj: 'Polska', telefon: '', email: '', zrodloPropozycji: null }
}

export function utworzKategorieDomyslne(): KategoriaChecklisty[] {
  return nazwyKategoriiDomyslnych.map((nazwa, kolejnosc) => ({ id: `kategoria-${kolejnosc + 1}`, nazwa, kolejnosc }))
}

export function utworzNowaKategorieChecklisty(kategorie: KategoriaChecklisty[], nazwa: string): KategoriaChecklisty | null {
  const nazwaPoPrzycieciu = nazwa.trim()
  if (!nazwaPoPrzycieciu || kategorie.some((kategoria) => kategoria.nazwa.localeCompare(nazwaPoPrzycieciu, 'pl', { sensitivity: 'accent' }) === 0)) return null
  return { id: utworzId('kategoria'), nazwa: nazwaPoPrzycieciu, kolejnosc: Math.max(-1, ...kategorie.map((kategoria) => kategoria.kolejnosc)) + 1 }
}

export function utworzNowaPozycjeChecklisty(kategoriaId: string, nazwa: string, pozycje: PozycjaChecklisty[], paczkaId = 'paczka-glowna'): PozycjaChecklisty | null {
  const nazwaPoPrzycieciu = nazwa.trim()
  if (!kategoriaId || !nazwaPoPrzycieciu) return null
  return {
    id: utworzId('pozycja'),
    paczkaId,
    kategoriaId,
    nazwa: nazwaPoPrzycieciu,
    kolejnosc: Math.max(-1, ...pozycje.filter((pozycja) => pozycja.kategoriaId === kategoriaId).map((pozycja) => pozycja.kolejnosc)) + 1,
    statusGotowosci: 'NIEGOTOWE',
    czyWymagana: true,
    czyOpcjonalna: false,
    czyNieDotyczy: false,
    czyOnline: false,
    regulaIlosci: { typ: 'UCZESTNICY' },
    trybPrePost: null,
    dodatkoweEgzemplarze: [],
    nadpisanieReczne: null,
    iloscPrzygotowana: null,
    wzorKlienta: '',
    uwagiDrukowane: '',
    notatkiWewnetrzne: '',
  }
}

export function utworzPozycjeDomyslne(kategorie: KategoriaChecklisty[], wariantOnline: boolean): PozycjaChecklisty[] {
  const kategoria = (nazwa: string) => kategorie.find((pozycja) => pozycja.nazwa === nazwa)?.id ?? kategorie[0].id
  const utworz = (nazwa: string, nazwaKategorii: string, regulaIlosci: RegulaIlosci, kolejnosc: number, opcje: Partial<PozycjaChecklisty> = {}): PozycjaChecklisty => ({
    id: utworzId('pozycja'),
    paczkaId: 'paczka-glowna',
    kategoriaId: kategoria(nazwaKategorii),
    nazwa,
    kolejnosc,
    statusGotowosci: 'NIEGOTOWE',
    czyWymagana: true,
    czyOpcjonalna: false,
    czyNieDotyczy: false,
    czyOnline: false,
    regulaIlosci,
    trybPrePost: null,
    dodatkoweEgzemplarze: [],
    nadpisanieReczne: null,
    iloscPrzygotowana: null,
    wzorKlienta: '',
    uwagiDrukowane: '',
    notatkiWewnetrzne: '',
    ...opcje,
  })

  return [
    utworz('Podręczniki / materiały szkoleniowe', 'Materiały', { typ: 'UCZESTNICY' }, 0, { czyOnline: wariantOnline }),
    utworz('Materiały dodatkowe', 'Materiały', { typ: 'UCZESTNICY' }, 1, { czyOnline: wariantOnline }),
    utworz('Pre/Post-testy', 'Materiały', { typ: 'UCZESTNICY' }, 2, { czyWymagana: false, trybPrePost: 'BRAK' }),
    utworz('Teczki', 'Teczki', { typ: 'UCZESTNICY' }, 0),
    utworz('Programy', 'Teczki', { typ: 'UCZESTNICY' }, 1),
    utworz('Lista obecności', 'Pakiet CRM', { typ: 'STALA', wartoscStala: 1 }, 0),
    utworz('Ankiety', 'Pakiet CRM', { typ: 'UCZESTNICY' }, 1),
    utworz('Certyfikaty / Dyplomy', 'Pakiet CRM', { typ: 'UCZESTNICY' }, 2),
    utworz('Karta na drzwi', 'Pakiet CRM', { typ: 'STALA', wartoscStala: 2 }, 3),
    utworz('Długopisy', 'Gadżety', { typ: 'UCZESTNICY_PLUS_DODATEK' }, 0),
    utworz('Torby', 'Gadżety', { typ: 'UCZESTNICY' }, 1),
  ]
}

export function czyPozycjaZaleznaOdUczestnikow(pozycja: PozycjaChecklisty) {
  return pozycja.trybPrePost !== null || ['UCZESTNICY', 'UCZESTNICY_RAZY_MNOZNIK', 'UCZESTNICY_PLUS_DODATEK'].includes(pozycja.regulaIlosci.typ)
}

export function czyPozycjaJestAktywna(pozycja: PozycjaChecklisty) {
  return !pozycja.czyNieDotyczy && pozycja.trybPrePost !== 'BRAK'
}

export function normalizujLiczbeKompletow(wartosc: unknown): number | null {
  return typeof wartosc === 'number' && Number.isFinite(wartosc) && wartosc >= 0 ? Math.round(wartosc) : null
}

/** Liczba kompletów paczki zastępuje liczbę uczestników w regułach ilości zależnych od uczestników. */
export function pobierzLiczbeKompletowPaczki(dane: Pick<DaneChecklistyPaczki, 'paczki' | 'daneSzkolenia' | 'migawkaZrodla'>, paczkaId: string, liczbaUczestnikow = pobierzDaneSzkoleniaChecklisty(dane).liczbaUczestnikow) {
  return dane.paczki.find((paczka) => paczka.id === paczkaId)?.liczbaKompletow ?? liczbaUczestnikow
}

export function obliczIloscPodstawowa(pozycja: PozycjaChecklisty, liczbaUczestnikow: number, liczbaDni: number) {
  const uczestnicy = Math.max(0, liczbaUczestnikow)
  const dni = Math.max(0, liczbaDni)
  if (pozycja.trybPrePost === 'BRAK') return 0
  if (pozycja.trybPrePost === 'PRE' || pozycja.trybPrePost === 'POST') return uczestnicy
  if (pozycja.trybPrePost === 'PRE_I_POST') return uczestnicy * 2

  switch (pozycja.regulaIlosci.typ) {
    case 'STALA': return Math.max(0, pozycja.regulaIlosci.wartoscStala ?? 0)
    case 'UCZESTNICY':
    case 'UCZESTNICY_PLUS_DODATEK': return uczestnicy
    case 'UCZESTNICY_RAZY_MNOZNIK': return uczestnicy * Math.max(1, pozycja.regulaIlosci.mnoznik ?? 1)
    case 'NA_KAZDY_DZIEN': return dni
    case 'RECZNA': return Math.max(0, pozycja.regulaIlosci.wartoscReczna ?? 0)
    case 'WYLACZONA': return 0
  }
}

export function obliczIloscAutomatyczna(pozycja: PozycjaChecklisty, liczbaUczestnikow: number, liczbaDni: number) {
  const podstawa = obliczIloscPodstawowa(pozycja, liczbaUczestnikow, liczbaDni)
  return podstawa + (czyPozycjaZaleznaOdUczestnikow(pozycja) ? dodatkiDoSumy(pozycja.dodatkoweEgzemplarze) : 0)
}

export function pobierzIloscPozycji(pozycja: PozycjaChecklisty, liczbaUczestnikow: number, liczbaDni: number) {
  const automatyczna = obliczIloscAutomatyczna(pozycja, liczbaUczestnikow, liczbaDni)
  return { automatyczna, koncowa: pozycja.nadpisanieReczne ?? automatyczna, czyNadpisanaRecznie: pozycja.nadpisanieReczne !== null }
}

export function formatujIloscPozycji(pozycja: PozycjaChecklisty, liczbaUczestnikow: number, liczbaDni: number) {
  if (pozycja.czyOnline) return 'Online'
  if (pozycja.trybPrePost === 'BRAK') return '—'
  const ilosc = pobierzIloscPozycji(pozycja, liczbaUczestnikow, liczbaDni)
  if (ilosc.czyNadpisanaRecznie) return String(ilosc.koncowa)
  const podstawa = obliczIloscPodstawowa(pozycja, liczbaUczestnikow, liczbaDni)
  const opisPodstawy = pozycja.trybPrePost === 'PRE_I_POST'
    ? `2x ${Math.max(0, liczbaUczestnikow)}`
    : pozycja.regulaIlosci.typ === 'UCZESTNICY_RAZY_MNOZNIK' && (pozycja.regulaIlosci.mnoznik ?? 1) > 1
      ? `${pozycja.regulaIlosci.mnoznik}x ${Math.max(0, liczbaUczestnikow)}`
      : String(podstawa)
  const dodatki = pozycja.dodatkoweEgzemplarze.filter((dodatek) => dodatek.wartosc > 0)
  return dodatki.length ? `${opisPodstawy} + ${dodatki.map((dodatek) => `${dodatek.wartosc} ${dodatek.opis}`.trim()).join(', ')}` : opisPodstawy
}

export type KluczKoloruKategorii = 'materialy' | 'teczki' | 'pakiet-crm' | 'gadzety' | 'inne' | 'niestandardowa'

/** Jedno mapowanie nazwy kategorii na kolor, wspólne dla wydruku checklisty i etykiety w trybie kolorowym. */
export function pobierzKluczKoloruKategorii(nazwa: string): KluczKoloruKategorii {
  switch (nazwa.trim().toLocaleLowerCase('pl').replace(/\s+/g, ' ')) {
    case 'materiały': return 'materialy'
    case 'teczki':
    case 'program':
    case 'teczki / program': return 'teczki'
    case 'pakiet crm': return 'pakiet-crm'
    case 'gadżety': return 'gadzety'
    case 'inne': return 'inne'
    default: return 'niestandardowa'
  }
}

export function formatujDateDoWydruku(wartosc: string) {
  const dopasowanie = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wartosc)
  return dopasowanie ? `${dopasowanie[3]}.${dopasowanie[2]}.${dopasowanie[1]}` : wartosc
}

export function formatujTerminyZPrzerwami(wartosci: string[]) {
  const daty = [...new Set(wartosci.filter(Boolean))]
    .map((wartosc) => new Date(`${wartosc}T00:00:00`))
    .filter((data) => !Number.isNaN(data.getTime()))
    .sort((pierwsza, druga) => pierwsza.getTime() - druga.getTime())
  const grupy: Date[][] = []

  daty.forEach((data) => {
    const ostatniaGrupa = grupy.at(-1)
    const poprzednia = ostatniaGrupa?.at(-1)
    if (poprzednia && ostatniaGrupa && data.getTime() - poprzednia.getTime() === 86400000) ostatniaGrupa.push(data)
    else grupy.push([data])
  })

  const dataTekst = (data: Date) => `${String(data.getDate()).padStart(2, '0')}.${String(data.getMonth() + 1).padStart(2, '0')}.${data.getFullYear()}`
  return grupy.map((grupa) => {
    if (grupa.length === 1) return dataTekst(grupa[0])
    const pierwsza = grupa[0]
    const ostatnia = grupa.at(-1)!
    if (pierwsza.getFullYear() === ostatnia.getFullYear() && pierwsza.getMonth() === ostatnia.getMonth()) return `${String(pierwsza.getDate()).padStart(2, '0')}–${dataTekst(ostatnia)}`
    if (pierwsza.getFullYear() === ostatnia.getFullYear()) return `${String(pierwsza.getDate()).padStart(2, '0')}.${String(pierwsza.getMonth() + 1).padStart(2, '0')}–${dataTekst(ostatnia)}`
    return `${dataTekst(pierwsza)}–${dataTekst(ostatnia)}`
  }).join(', ')
}

export function zastosujWariantMaterialowOnline(dane: DaneChecklistyPaczki): DaneChecklistyPaczki {
  return {
    ...dane,
    pozycje: dane.pozycje.map((pozycja) => {
      const nazwa = pozycja.nazwa.toLocaleLowerCase('pl')
      const czyMaterialOnline = nazwa.includes('podręczniki') || nazwa.includes('materiały dodatkowe')
      const czyDokumentDoDruku = nazwa.includes('lista obecności') || nazwa.includes('ankiety') || nazwa.includes('certyfikaty')
      return czyMaterialOnline ? { ...pozycja, czyOnline: true } : czyDokumentDoDruku ? { ...pozycja, czyOnline: false } : pozycja
    }),
  }
}

export function przeniesPozycjeWObrebieKategorii(dane: DaneChecklistyPaczki, pozycjaId: string, przesuniecie: -1 | 1): DaneChecklistyPaczki {
  const pozycja = dane.pozycje.find((obecna) => obecna.id === pozycjaId)
  if (!pozycja) return dane
  const wKategorii = dane.pozycje.filter((obecna) => obecna.kategoriaId === pozycja.kategoriaId && obecna.paczkaId === pozycja.paczkaId).sort((pierwsza, druga) => pierwsza.kolejnosc - druga.kolejnosc)
  const indeks = wKategorii.findIndex((obecna) => obecna.id === pozycjaId)
  const cel = indeks + przesuniecie
  if (cel < 0 || cel >= wKategorii.length) return dane
  const druga = wKategorii[cel]
  return { ...dane, pozycje: dane.pozycje.map((obecna) => obecna.id === pozycja.id ? { ...obecna, kolejnosc: druga.kolejnosc } : obecna.id === druga.id ? { ...obecna, kolejnosc: pozycja.kolejnosc } : obecna) }
}

export function utworzDomyslneDaneChecklisty(opcje: { identyfikator: string; numerDzienny: number; migawka?: MigawkaZrodlaChecklisty | null; wariantOnline?: boolean; uzytkownikId?: string | null }): DaneChecklistyPaczki {
  const migawka = opcje.migawka ?? null
  const kategorie = utworzKategorieDomyslne()
  const teraz = new Date().toISOString()
  return {
    identyfikator: opcje.identyfikator,
    numerDzienny: opcje.numerDzienny,
    statusChecklisty: 'KOPIA_ROBOCZA',
    szczegolyOrganizacyjneId: migawka?.szczegolyOrganizacyjneId ?? null,
    grupaId: migawka?.grupaId ?? null,
    migawkaZrodla: migawka,
    czyDaneZrodloweNowsze: false,
    klient: migawka?.klient ?? '',
    czyKlientNadpisany: false,
    opiekunId: migawka?.opiekunId ?? '',
    wysylaczId: null,
    pilna: false,
    paczki: [{ id: 'paczka-glowna', nazwa: 'Paczka 1', kolejnosc: 0, statusOperacyjny: 'ROBOCZA', liczbaKompletow: null, parametryLogistyczne: utworzParametryLogistycznePaczki() }],
    kategorie,
    pozycje: utworzPozycjeDomyslne(kategorie, Boolean(opcje.wariantOnline)),
    wariantyMaterialow: [],
    daneOdbiorcy: migawka?.odbiorca ?? odbiorcaDomyslny(),
    przewoznik: '',
    numerPrzesylki: '',
    waga: '',
    wysokosc: '',
    dataWyslania: '',
    osobaPakujaca: '',
    wersjeWydruku: [],
    zalaczniki: [],
    historia: [{ id: utworzId('audyt'), typ: 'UTWORZENIE', data: teraz, uzytkownikId: opcje.uzytkownikId ?? null, opis: 'Utworzono checklistę paczki.' }],
    prosbyOWeryfikacje: [],
    blokiSwobodne: utworzBlokiSzablonuChecklistyPaczki(),
    wersjaSchematuBlokow: WERSJA_SCHEMATU_SWOBODNYCH_BLOKOW,
    wersjaKataloguPozycji: WERSJA_KATALOGU_POZYCJI_CHECKLISTY,
  }
}

/** Migracja katalogu: usuwa wyłącznie nietkniętą domyślną pozycję „Prezentacje” z niewydrukowanej checklisty. */
function czyNietknietaPozycjaPrezentacji(dane: DaneChecklistyPaczki, pozycja: PozycjaChecklisty) {
  return ['KOPIA_ROBOCZA', 'GOTOWA_DO_WYDRUKU'].includes(dane.statusChecklisty)
    && pozycja.nazwa.trim() === 'Prezentacje'
    && dane.kategorie.find((kategoria) => kategoria.id === pozycja.kategoriaId)?.nazwa === 'Materiały'
    && pozycja.statusGotowosci === 'NIEGOTOWE' && pozycja.iloscPrzygotowana == null && pozycja.nadpisanieReczne == null
    && !pozycja.importDyspozycji && !pozycja.dodatkoweEgzemplarze?.length
    && !pozycja.uwagiDrukowane?.trim() && !pozycja.notatkiWewnetrzne?.trim() && !pozycja.wzorKlienta?.trim()
}

export function normalizujDaneChecklisty(dane: DaneChecklistyPaczki): DaneChecklistyPaczki {
  const migawka = dane.migawkaZrodla ? {
    ...dane.migawkaZrodla,
    nazwaGrupy: dane.migawkaZrodla.nazwaGrupy ?? dane.migawkaZrodla.grupaId,
    uwagiZeSzczegolow: dane.migawkaZrodla.uwagiZeSzczegolow ?? [],
    logotypy: dane.migawkaZrodla.logotypy ?? [],
  } : null
  const bloki = normalizujBlokiSwobodneDokumentu(dane.blokiSwobodne)
  const starszePaczki = Array.isArray(dane.paczki) && dane.paczki.length
    ? dane.paczki
    : [{ id: 'paczka-glowna', nazwa: 'Paczka 1', kolejnosc: 0, statusOperacyjny: 'ROBOCZA' as const, liczbaKompletow: null, parametryLogistyczne: utworzParametryLogistycznePaczki({ przewoznik: dane.przewoznik, numerPrzesylki: dane.numerPrzesylki, waga: dane.waga, wysokosc: dane.wysokosc, dataWyslania: dane.dataWyslania }) }]
  const paczki = starszePaczki.map((paczka, indeks) => ({
    id: paczka.id || `paczka-${indeks + 1}`,
    nazwa: paczka.nazwa?.trim() || `Paczka ${indeks + 1}`,
    kolejnosc: Number.isFinite(paczka.kolejnosc) ? paczka.kolejnosc : indeks,
    statusOperacyjny: ['ROBOCZA', 'W_PRZYGOTOWANIU', 'GOTOWA', 'WYSŁANA'].includes(paczka.statusOperacyjny) ? paczka.statusOperacyjny : 'ROBOCZA' as StatusOperacyjnyPaczki,
    liczbaKompletow: normalizujLiczbeKompletow(paczka.liczbaKompletow),
    parametryLogistyczne: utworzParametryLogistycznePaczki(paczka.parametryLogistyczne),
  }))
  const domyslnaPaczkaId = paczki[0].id
  const czyMigracjaKatalogu = (dane.wersjaKataloguPozycji ?? 1) < WERSJA_KATALOGU_POZYCJI_CHECKLISTY
  const pozycjeZrodlowe = czyMigracjaKatalogu ? dane.pozycje.filter((pozycja) => !czyNietknietaPozycjaPrezentacji(dane, pozycja)) : dane.pozycje
  return uniewaznijGotowoscPaczek({
    ...dane,
    migawkaZrodla: migawka,
    szczegolyOrganizacyjneId: dane.szczegolyOrganizacyjneId ?? null,
    grupaId: dane.grupaId ?? null,
    daneSzkolenia: pobierzDaneSzkoleniaChecklisty({ ...dane, migawkaZrodla: migawka }),
    paczki,
    pozycje: pozycjeZrodlowe.map((pozycja) => ({
      ...pozycja,
      paczkaId: pozycja.paczkaId && paczki.some((paczka) => paczka.id === pozycja.paczkaId) ? pozycja.paczkaId : domyslnaPaczkaId,
      trybPrePost: pozycja.trybPrePost ?? (pozycja.nazwa.toLocaleLowerCase('pl').includes('pre-test') ? 'PRE_I_POST' : null),
      wzorKlienta: pozycja.wzorKlienta ?? '',
      dodatkoweEgzemplarze: pozycja.dodatkoweEgzemplarze ?? [],
      nadpisanieReczne: pozycja.nadpisanieReczne ?? null,
      iloscPrzygotowana: typeof pozycja.iloscPrzygotowana === 'number' && Number.isFinite(pozycja.iloscPrzygotowana)
        ? Math.max(0, Math.round(pozycja.iloscPrzygotowana))
        : null,
      uwagiDrukowane: pozycja.uwagiDrukowane ?? '',
      notatkiWewnetrzne: pozycja.notatkiWewnetrzne ?? '',
    })),
    wariantyMaterialow: dane.wariantyMaterialow ?? [],
    historia: dane.historia ?? [],
    wersjeWydruku: dane.wersjeWydruku ?? [],
    zalaczniki: dane.zalaczniki ?? [],
    prosbyOWeryfikacje: dane.prosbyOWeryfikacje ?? [],
    ustawieniaEtykiety: normalizujUstawieniaEtykiety(dane.ustawieniaEtykiety),
    daneOdbiorcy: { ...odbiorcaDomyslny(), ...dane.daneOdbiorcy },
    dataWyslania: dane.dataWyslania ?? '',
    osobaPakujaca: dane.osobaPakujaca ?? '',
    przewoznik: dane.przewoznik ?? '',
    numerPrzesylki: dane.numerPrzesylki ?? '',
    waga: dane.waga ?? '',
    wysokosc: dane.wysokosc ?? '',
    blokiSwobodne: bloki.length ? bloki : utworzBlokiSzablonuChecklistyPaczki(),
    wersjaSchematuBlokow: WERSJA_SCHEMATU_SWOBODNYCH_BLOKOW,
    wersjaKataloguPozycji: Math.max(dane.wersjaKataloguPozycji ?? 1, WERSJA_KATALOGU_POZYCJI_CHECKLISTY),
  })
}

export function czyDaneOdbiorcySaKompletne(dane: DaneOdbiorcyChecklisty) {
  return [dane.imieNazwisko || dane.nazwaFirmy, dane.ulica, dane.nrBudynku, dane.kodPocztowy, dane.miasto, dane.kraj].every((wartosc) => wartosc.trim().length > 0)
}

export function czyMoznaFinalizowacCheckliste(dane: DaneChecklistyPaczki, paczkaId?: string) {
  const liczbaUczestnikow = pobierzDaneSzkoleniaChecklisty(dane).liczbaUczestnikow
  const liczbaDni = new Set(pobierzDaneSzkoleniaChecklisty(dane).terminy).size
  const brakujacePozycje = dane.pozycje.filter((pozycja) => {
    if (paczkaId && pozycja.paczkaId !== paczkaId) return false
    if (pozycja.importDyspozycji?.czyKonfliktReczny || pozycja.importDyspozycji?.dyspozycja.status === 'niepewne') return true
    if (!pozycja.czyWymagana || pozycja.czyOpcjonalna || !czyPozycjaJestAktywna(pozycja) || pozycja.czyOnline) return false
    const wymaganaIlosc = pobierzIloscPozycji(pozycja, pobierzLiczbeKompletowPaczki(dane, pozycja.paczkaId, liczbaUczestnikow), liczbaDni).koncowa
    const czyBrakujeIlosci = pozycja.iloscPrzygotowana !== null && pozycja.iloscPrzygotowana < wymaganaIlosc
    return pozycja.statusGotowosci !== 'GOTOWE' || czyBrakujeIlosci || pozycja.importDyspozycji?.czyIloscWymagaPotwierdzenia || pozycja.importDyspozycji?.czyKonfliktReczny
  })
  return { czyMozna: (!paczkaId || dane.paczki.some((paczka) => paczka.id === paczkaId)) && !brakujacePozycje.length && czyDaneOdbiorcySaKompletne(dane.daneOdbiorcy), brakujacePozycje, czyBrakujeDanychWysylkowych: !czyDaneOdbiorcySaKompletne(dane.daneOdbiorcy) }
}

export function pobierzStanKompletowaniaPozycji(dane: DaneChecklistyPaczki, pozycja: PozycjaChecklisty) {
  const szkolenie = pobierzDaneSzkoleniaChecklisty(dane)
  const wymaganaIlosc = pobierzIloscPozycji(pozycja, pobierzLiczbeKompletowPaczki(dane, pozycja.paczkaId, szkolenie.liczbaUczestnikow), new Set(szkolenie.terminy).size).koncowa
  const czyDoPakowania = czyPozycjaJestAktywna(pozycja) && !pozycja.czyOnline
  const czyBezOstrzezen = !czyMoznaFinalizowacCheckliste({ ...dane, pozycje: [{ ...pozycja, statusGotowosci: 'GOTOWE' }] }).brakujacePozycje.length
  return {
    wymaganaIlosc,
    brakujacaIlosc: czyDoPakowania ? Math.max(0, wymaganaIlosc - (pozycja.iloscPrzygotowana ?? 0)) : 0,
    czyDoPakowania,
    czyMoznaPotwierdzic: czyDoPakowania && pozycja.iloscPrzygotowana !== null && pozycja.iloscPrzygotowana >= wymaganaIlosc && czyBezOstrzezen,
    czyGotowa: czyDoPakowania && pozycja.statusGotowosci === 'GOTOWE' && czyBezOstrzezen,
  }
}

export function pobierzPostepKompletowaniaPaczki(dane: DaneChecklistyPaczki, paczkaId: string) {
  const finalizacja = czyMoznaFinalizowacCheckliste(dane, paczkaId)
  const brakujace = new Set(finalizacja.brakujacePozycje.map((pozycja) => pozycja.id))
  const wymagane = dane.pozycje.filter((pozycja) => pozycja.paczkaId === paczkaId && pozycja.czyWymagana && !pozycja.czyOpcjonalna && !pozycja.czyOnline && czyPozycjaJestAktywna(pozycja))
  const liczbaGotowych = wymagane.filter((pozycja) => !brakujace.has(pozycja.id)).length
  return { ...finalizacja, liczbaGotowych, liczbaWymaganych: wymagane.length, procent: wymagane.length ? Math.round(100 * liczbaGotowych / wymagane.length) : 100 }
}

export function pobierzOdciskKompletu(dane: DaneChecklistyPaczki, paczkaId: string) {
  const szkolenie = pobierzDaneSzkoleniaChecklisty(dane)
  const wymagane = dane.pozycje.filter((pozycja) => pozycja.paczkaId === paczkaId && pozycja.czyWymagana
    && !pozycja.czyOpcjonalna && !pozycja.czyOnline && czyPozycjaJestAktywna(pozycja))
  return JSON.stringify([dane.szczegolyOrganizacyjneId, dane.grupaId, szkolenie.liczbaUczestnikow,
    wymagane.map((pozycja) => [pozycja.id, pozycja.nazwa, pozycja.wzorKlienta, pozycja.trybPrePost,
      pozycja.uwagiDrukowane, pobierzIloscPozycji(pozycja, pobierzLiczbeKompletowPaczki(dane, paczkaId, szkolenie.liczbaUczestnikow), new Set(szkolenie.terminy).size).koncowa,
      pozycja.iloscPrzygotowana, pozycja.statusGotowosci]).sort((pierwsza, druga) => String(pierwsza[0]).localeCompare(String(druga[0])))])
}

export function czyIlosciPaczkiPotwierdzone(dane: DaneChecklistyPaczki, paczkaId: string) {
  return czyMoznaFinalizowacCheckliste(dane, paczkaId).czyMozna && dane.pozycje.every((pozycja) =>
    pozycja.paczkaId !== paczkaId || !pozycja.czyWymagana || pozycja.czyOpcjonalna || pozycja.czyOnline
    || !czyPozycjaJestAktywna(pozycja) || pobierzStanKompletowaniaPozycji(dane, pozycja).czyMoznaPotwierdzic)
}

export function pobierzZdjecieKompletu(dane: DaneChecklistyPaczki, paczkaId: string, odcisk = pobierzOdciskKompletu(dane, paczkaId)) {
  const potwierdzenia = dane.historia.filter((wpis) => wpis.paczkaId === paczkaId && wpis.potwierdzeniePaczki)
  const ostatnieZdjecie = potwierdzenia.at(-1)?.potwierdzeniePaczki?.zdjecieId
  const indeksPoprzedniegoZdjecia = dane.zalaczniki.findIndex((zdjecie) => zdjecie.id === ostatnieZdjecie)
  const wykorzystane = new Set(potwierdzenia.map((wpis) => wpis.potwierdzeniePaczki?.zdjecieId))
  return dane.zalaczniki.findLast((zalacznik, indeks) => indeks > indeksPoprzedniegoZdjecia && !wykorzystane.has(zalacznik.id) && zalacznik.typ === 'ZDJECIE_PACZKI'
    && zalacznik.weryfikacjaPaczki?.paczkaId === paczkaId && zalacznik.weryfikacjaPaczki?.etap === 'PO_SKOMPLETOWANIU'
    && zalacznik.weryfikacjaPaczki.odcisk === odcisk && zalacznik.dane === '')
}

export function uniewaznijGotowoscPaczek(dane: DaneChecklistyPaczki): DaneChecklistyPaczki {
  return { ...dane, paczki: dane.paczki.map((paczka) => {
    if (paczka.statusOperacyjny !== 'GOTOWA') return paczka
    const wpis = dane.historia.findLast((obecny) => obecny.paczkaId === paczka.id && obecny.potwierdzeniePaczki)
    const potwierdzenie = wpis?.potwierdzeniePaczki
    const aktualne = wpis?.uzytkownikId && potwierdzenie && potwierdzenie.odcisk === pobierzOdciskKompletu(dane, paczka.id)
      && dane.zalaczniki.some((zdjecie) => zdjecie.id === potwierdzenie.zdjecieId && zdjecie.typ === 'ZDJECIE_PACZKI'
        && zdjecie.weryfikacjaPaczki?.paczkaId === paczka.id && zdjecie.weryfikacjaPaczki?.etap === 'PO_SKOMPLETOWANIU'
        && zdjecie.weryfikacjaPaczki.odcisk === potwierdzenie.odcisk && zdjecie.dane === '')
      && czyIlosciPaczkiPotwierdzone(dane, paczka.id)
    return aktualne ? paczka : { ...paczka, statusOperacyjny: 'W_PRZYGOTOWANIU' }
  }) }
}

function czyMoznaKompletowacPaczke(dane: DaneChecklistyPaczki, paczkaId: string) {
  const paczka = dane.paczki.find((obecna) => obecna.id === paczkaId)
  return dane.statusChecklisty !== 'ZARCHIWIZOWANA' && Boolean(paczka && paczka.statusOperacyjny !== 'WYSŁANA')
}

function zastosujZmianeKompletowania(dane: DaneChecklistyPaczki, pozycja: PozycjaChecklisty): DaneChecklistyPaczki {
  const zmienione = { ...dane, pozycje: dane.pozycje.map((obecna) => obecna.id === pozycja.id ? pozycja : obecna) }
  return uniewaznijGotowoscPaczek({ ...zmienione, paczki: zmienione.paczki.map((paczka) => paczka.id === pozycja.paczkaId
    && paczka.statusOperacyjny === 'ROBOCZA' ? { ...paczka, statusOperacyjny: 'W_PRZYGOTOWANIU' } : paczka) })
}

export function zmienIloscPrzygotowanaPozycji(dane: DaneChecklistyPaczki, pozycjaId: string, ilosc: number | null): DaneChecklistyPaczki {
  const pozycja = dane.pozycje.find((obecna) => obecna.id === pozycjaId)
  if (!pozycja || !czyMoznaKompletowacPaczke(dane, pozycja.paczkaId) || !pobierzStanKompletowaniaPozycji(dane, pozycja).czyDoPakowania || (ilosc !== null && !Number.isFinite(ilosc))) return dane
  const iloscPrzygotowana = ilosc === null ? null : Math.max(0, Math.round(ilosc))
  const stan = pobierzStanKompletowaniaPozycji(dane, pozycja)
  const statusGotowosci = pozycja.statusGotowosci === 'GOTOWE' && iloscPrzygotowana !== null && iloscPrzygotowana >= stan.wymaganaIlosc
    ? 'GOTOWE' : iloscPrzygotowana ? 'CZESCIOWO_GOTOWE' : 'NIEGOTOWE'
  return zastosujZmianeKompletowania(dane, { ...pozycja, iloscPrzygotowana, statusGotowosci })
}

export function ustawPotwierdzenieKompletuPozycji(dane: DaneChecklistyPaczki, pozycjaId: string, czyGotowa: boolean): DaneChecklistyPaczki {
  const pozycja = dane.pozycje.find((obecna) => obecna.id === pozycjaId)
  if (!pozycja || !czyMoznaKompletowacPaczke(dane, pozycja.paczkaId) || (czyGotowa && !pobierzStanKompletowaniaPozycji(dane, pozycja).czyMoznaPotwierdzic)) return dane
  return zastosujZmianeKompletowania(dane, { ...pozycja, statusGotowosci: czyGotowa ? 'GOTOWE' : pozycja.iloscPrzygotowana ? 'CZESCIOWO_GOTOWE' : 'NIEGOTOWE' })
}

export function ustawStatusOperacyjnyPaczki(dane: DaneChecklistyPaczki, paczkaId: string, status: StatusOperacyjnyPaczki): DaneChecklistyPaczki {
  if (dane.statusChecklisty === 'ZARCHIWIZOWANA' || !dane.paczki.some((paczka) => paczka.id === paczkaId)
    || status === 'GOTOWA') return dane
  return { ...dane, paczki: dane.paczki.map((paczka) => paczka.id === paczkaId ? { ...paczka, statusOperacyjny: status } : paczka) }
}

export function pobierzEtykieteStatusuGotowosci(status: StatusGotowosciPozycji) {
  return { NIEGOTOWE: 'Niegotowe', W_TOKU_LUB_PROBLEM: 'W toku / problem', CZESCIOWO_GOTOWE: 'Częściowo gotowe', GOTOWE: 'Gotowe' }[status]
}

function utworzParametryLogistycznePaczki(zrodlo?: Partial<ParametryLogistycznePaczki>): ParametryLogistycznePaczki {
  return { przewoznik: '', numerPrzesylki: '', waga: '', wysokosc: '', dataWyslania: '', ...zrodlo }
}

export function utworzNowaPaczkeChecklisty(paczki: PaczkaChecklisty[], nazwa?: string): PaczkaChecklisty {
  const kolejnosc = Math.max(-1, ...paczki.map((paczka) => paczka.kolejnosc)) + 1
  return { id: utworzId('paczka'), nazwa: nazwa?.trim() || `Paczka ${kolejnosc + 1}`, kolejnosc, statusOperacyjny: 'ROBOCZA', liczbaKompletow: null, parametryLogistyczne: utworzParametryLogistycznePaczki() }
}

export function duplikujPaczkeChecklisty(dane: DaneChecklistyPaczki, paczkaId: string): DaneChecklistyPaczki {
  const zrodlo = dane.paczki.find((paczka) => paczka.id === paczkaId)
  if (!zrodlo) return dane
  const paczka = { ...utworzNowaPaczkeChecklisty(dane.paczki, `${zrodlo.nazwa} — kopia`), liczbaKompletow: zrodlo.liczbaKompletow ?? null }
  const pozycje = dane.pozycje.filter((pozycja) => pozycja.paczkaId === paczkaId).map((pozycja) => ({ ...pozycja, id: utworzId('pozycja'), paczkaId: paczka.id, statusGotowosci: 'NIEGOTOWE' as const, iloscPrzygotowana: null, dodatkoweEgzemplarze: pozycja.dodatkoweEgzemplarze.map((dodatek) => ({ ...dodatek })), regulaIlosci: { ...pozycja.regulaIlosci } }))
  return { ...dane, paczki: [...dane.paczki, paczka], pozycje: [...dane.pozycje, ...pozycje] }
}

export function przeniesKategorieChecklisty(dane: DaneChecklistyPaczki, kategoriaId: string, przesuniecie: -1 | 1): DaneChecklistyPaczki {
  const kategorie = [...dane.kategorie].sort((pierwsza, druga) => pierwsza.kolejnosc - druga.kolejnosc)
  const indeks = kategorie.findIndex((kategoria) => kategoria.id === kategoriaId)
  const cel = indeks + przesuniecie
  if (indeks < 0 || cel < 0 || cel >= kategorie.length) return dane
  const pierwsza = kategorie[indeks]
  const druga = kategorie[cel]
  return { ...dane, kategorie: dane.kategorie.map((kategoria) => kategoria.id === pierwsza.id ? { ...kategoria, kolejnosc: druga.kolejnosc } : kategoria.id === druga.id ? { ...kategoria, kolejnosc: pierwsza.kolejnosc } : kategoria) }
}

export function utworzSzablonChecklistyPaczki(dane: DaneChecklistyPaczki, nazwa: string): SzablonChecklistyPaczki | null {
  const nazwaPoPrzycieciu = nazwa.trim()
  if (!nazwaPoPrzycieciu) return null
  return {
    id: utworzId('szablon-checklisty'),
    nazwa: nazwaPoPrzycieciu,
    utworzono: new Date().toISOString(),
    paczki: dane.paczki.map((paczka) => ({ ...paczka, statusOperacyjny: 'ROBOCZA', liczbaKompletow: null, parametryLogistyczne: utworzParametryLogistycznePaczki() })),
    kategorie: dane.kategorie.map((kategoria) => ({ ...kategoria })),
    pozycje: dane.pozycje.map((pozycja) => ({ paczkaId: pozycja.paczkaId, kategoriaId: pozycja.kategoriaId, nazwa: pozycja.nazwa, kolejnosc: pozycja.kolejnosc, czyWymagana: pozycja.czyWymagana, czyOpcjonalna: pozycja.czyOpcjonalna, czyNieDotyczy: pozycja.czyNieDotyczy, czyOnline: pozycja.czyOnline, regulaIlosci: { ...pozycja.regulaIlosci }, trybPrePost: pozycja.trybPrePost, dodatkoweEgzemplarze: pozycja.dodatkoweEgzemplarze.map((dodatek) => ({ ...dodatek })), nadpisanieReczne: pozycja.nadpisanieReczne, wzorKlienta: pozycja.wzorKlienta, uwagiDrukowane: pozycja.uwagiDrukowane, notatkiWewnetrzne: pozycja.notatkiWewnetrzne })),
  }
}

export function zastosujSzablonChecklistyPaczki(dane: DaneChecklistyPaczki, szablon: SzablonChecklistyPaczki): DaneChecklistyPaczki {
  const mapowaniePaczek = new Map(szablon.paczki.map((paczka) => [paczka.id, utworzId('paczka')]))
  const mapowanieKategorii = new Map(szablon.kategorie.map((kategoria) => [kategoria.id, utworzId('kategoria')]))
  return {
    ...dane,
    paczki: szablon.paczki.map((paczka) => ({ ...paczka, id: mapowaniePaczek.get(paczka.id)!, statusOperacyjny: 'ROBOCZA', liczbaKompletow: null, parametryLogistyczne: utworzParametryLogistycznePaczki() })),
    kategorie: szablon.kategorie.map((kategoria) => ({ ...kategoria, id: mapowanieKategorii.get(kategoria.id)! })),
    pozycje: szablon.pozycje.map((pozycja) => ({ ...pozycja, id: utworzId('pozycja'), paczkaId: mapowaniePaczek.get(pozycja.paczkaId) ?? mapowaniePaczek.values().next().value!, kategoriaId: mapowanieKategorii.get(pozycja.kategoriaId) ?? mapowanieKategorii.values().next().value!, statusGotowosci: 'NIEGOTOWE' as const, iloscPrzygotowana: null, dodatkoweEgzemplarze: pozycja.dodatkoweEgzemplarze.map((dodatek) => ({ ...dodatek })), regulaIlosci: { ...pozycja.regulaIlosci } })),
  }
}
