import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { formatujRaport, inwentarzKluczy, rozpoznajKlucz, zbudujRaport, zmierzPlik } from '../skrypty/pomiarMagazynuDanych.mjs'
import { serializujBackup, serializujPlikBackupu, sha256Kopii, utworzBackup } from '../src/wspolne/dane/backupDanych.ts'
import { skompresujRejestr } from '../src/wspolne/dokumenty/serializacjaRejestruDokumentow.ts'

const magazyn = new Map()
globalThis.localStorage = {
  getItem: (klucz) => magazyn.get(klucz) ?? null,
  setItem: (klucz, wartosc) => magazyn.set(klucz, String(wartosc)),
  removeItem: (klucz) => magazyn.delete(klucz),
  clear: () => magazyn.clear(),
  key: (indeks) => [...magazyn.keys()][indeks] ?? null,
  get length() { return magazyn.size },
}

const rejestr = JSON.stringify({ wersja: 3, dokumenty: [{ id: 'dok-1', typ: 'LISTA_OBECNOSCI', tytul: 'x'.repeat(2000) }], kopieRobocze: [], autosave: [], historia: [], migracje: [] })

function ustawProfil() {
  magazyn.clear()
  magazyn.set('ultimatePomagier.rejestrDokumentow.v1', skompresujRejestr(rejestr))
  magazyn.set('ultimate-pomagier.kartoteki.klienci', JSON.stringify([{ id: 'klient-1', nazwa: 'Klient' }]))
  magazyn.set('ultimatePomagier.menuDrzewo.v1.uzytkownik-tajny-1', '{}')
  magazyn.set('ultimatePomagier.menuDrzewo.v1.uzytkownik-tajny-2', '{}')
  magazyn.set('ultimatePomagier.sesjaUzytkownika.v1', JSON.stringify({ id: 'sesja' }))
}

test('klasyfikacja: dokładny klucz ma pierwszeństwo przed wzorcem, nieznany klucz aplikacji też jest migrowany', () => {
  assert.equal(rozpoznajKlucz('ultimatePomagier.backup.lokalny.v1.indeks').wzorzec, 'ultimatePomagier.backup.lokalny.v1.indeks')
  assert.equal(rozpoznajKlucz('ultimatePomagier.backup.lokalny.v1.2026-12-01T10:00:00.000Z').wzorzec, 'ultimatePomagier.backup.lokalny.v1.*')
  assert.deepEqual(rozpoznajKlucz('ultimatePomagier.cosNowego.v9'), { wzorzec: 'ultimatePomagier.cosNowego.v9', obszar: 'Nieznane', status: 'NIEZNANY', grupa: 'MIGROWANY' })
  assert.equal(rozpoznajKlucz('ultimatePomagier.magazyn.v1').grupa, 'ZNACZNIK')
  assert.deepEqual(rozpoznajKlucz('obcy-klucz-dev'), { wzorzec: '(klucz spoza aplikacji)', obszar: 'Nieznane', status: 'NIEZNANY', grupa: 'POZA_APLIKACJA' })
})

test('raport z pliku kopii v2 mierzy rozmiary, rozpakowuje rejestr i ukrywa identyfikatory użytkowników', async () => {
  ustawProfil()
  const raport = await zmierzPlik(await serializujPlikBackupu(utworzBackup()))
  assert.equal(raport.zrodlo, 'kopia danych')
  assert.equal(raport.pelnyProfil, false)
  const pozycjaRejestru = raport.pozycje.find((pozycja) => pozycja.wzorzec === 'ultimatePomagier.rejestrDokumentow.v1')
  assert.ok(pozycjaRejestru.znakiRozpakowane > pozycjaRejestru.znaki, 'skompresowany rejestr ma większy rozmiar po rozpakowaniu')
  const menu = raport.pozycje.find((pozycja) => pozycja.wzorzec === 'ultimatePomagier.menuDrzewo.v1.*')
  assert.equal(menu.liczbaKluczy, 2)
  const tekst = formatujRaport(raport) + JSON.stringify(raport)
  assert.equal(tekst.includes('uzytkownik-tajny'), false)
  assert.equal(tekst.includes('Klient'), false, 'raport nie zawiera wartości')
  assert.equal(raport.pozycje.some((pozycja) => pozycja.wzorzec === 'ultimatePomagier.sesjaUzytkownika.v1'), false, 'kopia nie obejmuje sesji')
  assert.deepEqual(raport.nieznane, [])
})

test('raport z kopii migracyjnej E4 liczy zdjęcia paczek', async () => {
  ustawProfil()
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
  const zdjecie = { klucz: ['dok-1', 'paczka-1', 'zdjecie-1'], odcisk: 'odcisk', typ: 'image/png', rozmiar: png.length, sha256: await sha256Kopii(png.buffer.slice(png.byteOffset, png.byteOffset + png.length)), dane: png.toString('base64') }
  const zawartosc = JSON.stringify({ kopia: serializujBackup(utworzBackup()), pozostaleKlucze: {}, zdjecia: [zdjecie] })
  const plik = JSON.stringify({ manifest: { wersja: 1, algorytm: 'SHA-256', sha256: await sha256Kopii(new TextEncoder().encode(zawartosc).buffer), liczbaZdjec: 1 }, zawartosc })
  const raport = await zmierzPlik(plik)
  assert.equal(raport.zrodlo, 'kopia migracyjna E4')
  assert.deepEqual(raport.zdjecia, { liczba: 1, bajty: png.length })
})

test('raport ze skryptu konsoli obejmuje pełny profil, szacunek przeglądarki i ostrzeżenia', async () => {
  const pomiar = { rodzaj: 'pomiar-magazynu-konsola', wpisy: [{ klucz: 'ultimatePomagier.sesjaUzytkownika.v1', znaki: 60 }, { klucz: 'vite-dev', znaki: 10 }], zdjecia: null, szacunek: { uzycie: 2048, limit: 4096 }, ostrzezenia: ['test'] }
  const raport = await zmierzPlik(JSON.stringify(pomiar))
  assert.equal(raport.pelnyProfil, true)
  assert.equal(raport.znakiRazem, 70)
  assert.equal(raport.znakiMigrowane, 60)
  assert.match(formatujRaport(raport), /Uwaga: test/)
})

test('uszkodzony plik kopii jest odrzucony przez walidator aplikacji', async () => {
  await assert.rejects(zmierzPlik(JSON.stringify({ wersjaFormatu: 2, algorytm: 'SHA-256', sha256: 'zly', zawartosc: '{}' })), /suma kontrolna/i)
})

test('raport pustego profilu nie dzieli przez zero', () => {
  assert.match(formatujRaport(zbudujRaport([], { zrodlo: 'test', pelnyProfil: true })), /Kluczy: 0/)
})

// Strażnik inwentarza: nowy klucz storage w src/ musi trafić do inwentarza przed etapem 3 migracji.
test('inwentarz obejmuje każdy stały klucz storage aplikacji z src/', () => {
  const nieKlucze = new Set([
    'ultimatePomagier.zdjeciaPaczek', // nazwa bazy IndexedDB
    'ultimate-pomagier-ustawienia-', 'ultimate-pomagier-kopia-', 'ultimate-pomagier-kopia-lokalna-', 'ultimate-pomagier-migracja-e4-', // nazwy pobieranych plików
    'ultimatePomagier.backup.programy.rejestr.v1', // klucz wyłącznie wewnątrz pliku kopii
  ])
  const pliki = []
  const przejdz = (katalog) => readdirSync(katalog).forEach((nazwa) => {
    const sciezka = join(katalog, nazwa)
    if (statSync(sciezka).isDirectory()) przejdz(sciezka)
    else if (/\.(ts|tsx)$/.test(nazwa)) pliki.push(sciezka)
  })
  przejdz('src')
  const brakujace = new Set()
  for (const plik of pliki) {
    for (const [, literal] of readFileSync(plik, 'utf8').matchAll(/['"`]((?:ultimatePomagier\.|ultimate-pomagier)[\w.~-]*)(?=['"`]|\$\{)/g)) {
      if (nieKlucze.has(literal)) continue
      const znany = literal.endsWith('.') || literal.endsWith('-')
        ? inwentarzKluczy.some(({ wzorzec }) => wzorzec.startsWith(literal) && wzorzec.includes('*'))
        : rozpoznajKlucz(literal).status !== 'NIEZNANY'
      if (!znany) brakujace.add(`${literal} (${plik})`)
    }
  }
  assert.deepEqual([...brakujace], [])
})
