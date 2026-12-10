import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizujLokalizacjeMapy } from '../src/moduly/zakupy/logika/mapaMagazynu'
import { czyStanyZgodneZRuchami, pusteDaneMagazynowe, przypiszProduktDoLokalizacji } from '../src/moduly/zakupy/logika/przypisaniaMagazynowe'
import { pobierzZMagazynu, zbudujListeDoPobrania } from '../src/moduly/zakupy/logika/pobraniaMagazynowe'
import { kluczLokalizacjiMagazynowych, pobierzLokalizacjeMagazynowe, zapiszLokalizacjeMagazynowe } from '../src/moduly/zakupy/uslugi/magazynLokalizacji'
import { zapiszPobranieZMagazynu } from '../src/moduly/zakupy/uslugi/pobraniaMagazynowe'
import { daneStartoweUzytkownikow } from '../src/kartoteki/uzytkownicy/daneUzytkownikow'

const pracownik = daneStartoweUzytkownikow.find((osoba) => osoba.id === 'pracownik-tomasz-czekaj')!
const lokalizacje = normalizujLokalizacjeMapy([
  { id: 'mag', kod: 'MAG', nazwa: 'Magazyn', czyAktywna: true },
  { id: 'a', kod: 'A', nazwa: 'Półka A', nadrzednaLokalizacjaId: 'mag', czyAktywna: true },
  { id: 'b', kod: 'B', nazwa: 'Półka B', nadrzednaLokalizacjaId: 'mag', czyAktywna: true },
  { id: 'off', kod: 'OFF', nazwa: 'Nieaktywna', nadrzednaLokalizacjaId: 'mag', czyAktywna: false },
], 2)
const produkt = { id: 'papier', nazwa: 'Papier A4', rodzaj: 'MATERIAL_ZUZYWALNY' as const, sposobEwidencji: 'ILOSCIOWY' as const, jednostkaMiary: 'ryza', czyAktywny: true }
function zapas() {
  let dane = { ...pusteDaneMagazynowe(), produkty: [produkt] }
  dane = przypiszProduktDoLokalizacji(dane, lokalizacje, { produktId: 'papier', lokalizacjaId: 'a', ilosc: 10 }, 'u1')
  return przypiszProduktDoLokalizacji(dane, lokalizacje, { produktId: 'papier', lokalizacjaId: 'b', ilosc: 4 }, 'u1')
}

test('pobranie zmniejsza stan, dopisuje ruch WYDANIE i nie modyfikuje danych wejściowych', () => {
  const dane = zapas()
  const kopia = structuredClone(dane)
  const wynik = pobierzZMagazynu(dane, lokalizacje, [{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 3 }], 'u1')
  assert.deepEqual(dane, kopia)
  assert.equal(wynik.stanyWLokalizacjach.find((stan) => stan.lokalizacjaId === 'a')?.ilosc, 7)
  const ruch = wynik.ruchyMagazynowe.at(-1)!
  assert.deepEqual([ruch.rodzaj, ruch.lokalizacjaZrodlowaId, ruch.lokalizacjaDocelowaId, ruch.ilosc], ['WYDANIE', 'a', undefined, 3])
  assert.ok(czyStanyZgodneZRuchami(dane, wynik))
})

test('pobranie jest atomowe: błąd w jednej pozycji nie zmienia niczego; duplikaty są sumowane', () => {
  const dane = zapas()
  assert.throws(() => pobierzZMagazynu(dane, lokalizacje, [{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 2 }, { produktId: 'papier', lokalizacjaId: 'b', ilosc: 5 }], 'u1'), /zapasu/)
  assert.throws(() => pobierzZMagazynu(dane, lokalizacje, [{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 6 }, { produktId: 'papier', lokalizacjaId: 'a', ilosc: 5 }], 'u1'), /zapasu/)
  for (const ilosc of [0, -1, NaN, Infinity]) assert.throws(() => pobierzZMagazynu(dane, lokalizacje, [{ produktId: 'papier', lokalizacjaId: 'a', ilosc }], 'u1'))
  assert.throws(() => pobierzZMagazynu(dane, lokalizacje, [], 'u1'))
  assert.throws(() => pobierzZMagazynu(dane, lokalizacje, [{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 1 }], ''))
  const wynik = pobierzZMagazynu(dane, lokalizacje, [{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 2 }, { produktId: 'papier', lokalizacjaId: 'a', ilosc: 3 }], 'u1')
  assert.equal(wynik.ruchyMagazynowe.length, dane.ruchyMagazynowe.length + 1)
  assert.equal(wynik.stanyWLokalizacjach.find((stan) => stan.lokalizacjaId === 'a')?.ilosc, 5)
})

test('lista do pobrania pomija zerowe stany, nieaktywne lokalizacje i produkty oraz filtruje frazą', () => {
  const dane = zapas()
  const zZerem = { ...dane, stanyWLokalizacjach: [...dane.stanyWLokalizacjach, { id: 'z', produktId: 'papier', lokalizacjaId: 'off', ilosc: 5 }] }
  assert.deepEqual(zbudujListeDoPobrania(zZerem, lokalizacje)[0].miejsca.map((miejsce) => miejsce.lokalizacjaId).sort(), ['a', 'b'])
  assert.equal(zbudujListeDoPobrania(dane, lokalizacje, 'koperta').length, 0)
  assert.equal(zbudujListeDoPobrania(dane, lokalizacje, ' PAPIER ').length, 1)
  assert.equal(zbudujListeDoPobrania({ ...dane, produkty: [{ ...produkt, czyAktywny: false }] }, lokalizacje).length, 0)
})

test('zapis: pobranie trwale zmienia magazyn; zmiana stanu bez ruchu jest odrzucana', () => {
  const poprzedni = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const pamiec = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => pamiec.get(k) ?? null, setItem: (k: string, w: string) => { pamiec.set(k, w) } } })
  try {
    pamiec.set(kluczLokalizacjiMagazynowych, JSON.stringify({ wersja: 2, lokalizacje, daneMagazynowe: zapas() }))
    const wynik = zapiszPobranieZMagazynu([{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 4 }], pracownik)
    assert.equal(wynik.blad, null)
    const odczyt = pobierzLokalizacjeMagazynowe()
    assert.equal(odczyt.daneMagazynowe.stanyWLokalizacjach.find((stan) => stan.lokalizacjaId === 'a')?.ilosc, 6)
    assert.equal(odczyt.daneMagazynowe.ruchyMagazynowe.at(-1)?.rodzaj, 'WYDANIE')
    assert.ok(zapiszPobranieZMagazynu([{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 99 }], pracownik).blad)
    assert.ok(zapiszPobranieZMagazynu([{ produktId: 'papier', lokalizacjaId: 'a', ilosc: 1 }], null).blad)
    const migawka = pamiec.get(kluczLokalizacjiMagazynowych)
    // Ręczna zmiana ilości bez ruchu (np. błąd nowego procesu) nie może przejść przez serwis zapisu.
    const podmienione = { ...odczyt.daneMagazynowe, stanyWLokalizacjach: odczyt.daneMagazynowe.stanyWLokalizacjach.map((stan) => ({ ...stan, ilosc: stan.ilosc + 100 })) }
    assert.match(zapiszLokalizacjeMagazynowe(odczyt.lokalizacje, odczyt.zapisBazowy, pracownik, podmienione).blad ?? '', /pokrycia w ruchach/)
    assert.equal(pamiec.get(kluczLokalizacjiMagazynowych), migawka)
  } finally {
    if (poprzedni) Object.defineProperty(globalThis, 'localStorage', poprzedni); else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
