import type { DaneMagazynowe, LokalizacjaMapy, OdwolanieDoProduktu } from '../modele/zakupy'
import { normalizujLokalizacjeMapy } from './mapaMagazynu'
import { normalizujDaneMagazynowe } from './przypisaniaMagazynowe'

// Jedna pozycja pobrania: produkt (ilościowy) z konkretnej lokalizacji i w konkretnej ilości.
export type PozycjaPobrania = OdwolanieDoProduktu & { lokalizacjaId: string; ilosc: number }

export type ProduktDoPobrania = {
  klucz: string
  produktId: string
  wariantProduktuId?: string
  nazwa: string
  jednostkaMiary: string
  miejsca: { stanId: string; lokalizacjaId: string; adres: string; ilosc: number }[]
}

const kluczPozycji = (pozycja: OdwolanieDoProduktu & { lokalizacjaId: string }) => JSON.stringify([pozycja.produktId, pozycja.wariantProduktuId, pozycja.lokalizacjaId])

// Lista do szybkiego wyboru: tylko aktywne produkty ilościowe, które mają dodatni zapas w aktywnych lokalizacjach.
export function zbudujListeDoPobrania(dane: DaneMagazynowe, lokalizacje: LokalizacjaMapy[], fraza = ''): ProduktDoPobrania[] {
  const lokalizacjePoId = new Map(lokalizacje.map((lokalizacja) => [lokalizacja.id, lokalizacja]))
  const szukane = fraza.trim().toLocaleLowerCase('pl')
  const wynik = new Map<string, ProduktDoPobrania>()
  for (const stan of dane.stanyWLokalizacjach) {
    const produkt = dane.produkty.find((obecny) => obecny.id === stan.produktId)
    const wariant = stan.wariantProduktuId ? dane.wariantyProduktow.find((obecny) => obecny.id === stan.wariantProduktuId) : undefined
    const lokalizacja = lokalizacjePoId.get(stan.lokalizacjaId)
    if (!produkt?.czyAktywny || produkt.sposobEwidencji !== 'ILOSCIOWY' || stan.ilosc <= 0 || !lokalizacja?.czyAktywna || (stan.wariantProduktuId && !wariant?.czyAktywny)) continue
    const nazwa = wariant ? `${produkt.nazwa} — ${wariant.nazwa}` : produkt.nazwa
    const adres = lokalizacja.pelnyKod || lokalizacja.nazwa
    if (szukane && !`${nazwa} ${adres} ${lokalizacja.nazwa}`.toLocaleLowerCase('pl').includes(szukane)) continue
    const klucz = JSON.stringify([stan.produktId, stan.wariantProduktuId])
    const obecny = wynik.get(klucz) ?? { klucz, produktId: stan.produktId, wariantProduktuId: stan.wariantProduktuId, nazwa, jednostkaMiary: produkt.jednostkaMiary, miejsca: [] }
    obecny.miejsca.push({ stanId: stan.id, lokalizacjaId: stan.lokalizacjaId, adres, ilosc: stan.ilosc })
    wynik.set(klucz, obecny)
  }
  return [...wynik.values()].sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'))
}

// Atomowe pobranie wielu pozycji: albo wszystkie przejdą, albo nic się nie zmienia (wyjątek).
// Każda pozycja tworzy ruch WYDANIE i zmniejsza stan w lokalizacji źródłowej; nie usuwa rekordów.
export function pobierzZMagazynu(dane: DaneMagazynowe, lokalizacje: LokalizacjaMapy[], pozycje: PozycjaPobrania[], uzytkownikId: string, teraz = new Date()): DaneMagazynowe {
  normalizujLokalizacjeMapy(lokalizacje, 2)
  normalizujDaneMagazynowe(dane, lokalizacje)
  if (!uzytkownikId) throw new Error('Brak wykonawcy operacji.')
  if (!pozycje.length) throw new Error('Dodaj przynajmniej jedną pozycję do pobrania.')
  const sumy = new Map<string, PozycjaPobrania>()
  for (const pozycja of pozycje) {
    if (!Number.isFinite(pozycja.ilosc) || pozycja.ilosc <= 0) throw new Error('Ilość każdej pozycji musi być dodatnia.')
    const klucz = kluczPozycji(pozycja)
    const obecna = sumy.get(klucz)
    sumy.set(klucz, obecna ? { ...obecna, ilosc: obecna.ilosc + pozycja.ilosc } : { ...pozycja })
  }
  const stany = dane.stanyWLokalizacjach.map((stan) => ({ ...stan }))
  const ruchy = [...dane.ruchyMagazynowe]
  const wykonano = teraz.toISOString()
  for (const pozycja of sumy.values()) {
    const lokalizacja = lokalizacje.find((obecna) => obecna.id === pozycja.lokalizacjaId)
    const produkt = dane.produkty.find((obecny) => obecny.id === pozycja.produktId)
    if (!lokalizacja?.czyAktywna) throw new Error('Wybierz aktywną lokalizację, z której pobierasz.')
    if (!produkt?.czyAktywny || produkt.sposobEwidencji !== 'ILOSCIOWY') throw new Error('Pobranie dotyczy tylko aktywnych produktów ilościowych.')
    const stan = stany.find((obecny) => obecny.produktId === pozycja.produktId && obecny.wariantProduktuId === pozycja.wariantProduktuId && obecny.egzemplarzProduktuId === undefined && obecny.lokalizacjaId === pozycja.lokalizacjaId)
    if (!stan || stan.ilosc < pozycja.ilosc) throw new Error(`Brak wystarczającego zapasu: ${produkt.nazwa}.`)
    stan.ilosc -= pozycja.ilosc
    ruchy.push({ id: crypto.randomUUID(), rodzaj: 'WYDANIE', produktId: pozycja.produktId, wariantProduktuId: pozycja.wariantProduktuId, lokalizacjaZrodlowaId: pozycja.lokalizacjaId, ilosc: pozycja.ilosc, wykonano, wykonanePrzezId: uzytkownikId })
  }
  return normalizujDaneMagazynowe({ ...dane, stanyWLokalizacjach: stany, ruchyMagazynowe: ruchy }, lokalizacje)
}
