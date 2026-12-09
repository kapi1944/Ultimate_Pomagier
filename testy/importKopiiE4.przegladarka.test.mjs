import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'

const adres = process.env.POMAGIER_ADRES || 'http://127.0.0.1:5173'
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGOUWBDAwMDAxAAGAAxSAQw3k/N7AAAAAElFTkSuQmCC'
const sha256 = (bajty) => createHash('sha256').update(bajty).digest('hex')
const przyciskPrzywrocenia = 'Przywróć dane i zdjęcia z kopii E4'

async function otworzUstawieniaDanych(strona) {
  strona.setDefaultTimeout(75000)
  strona.setDefaultNavigationTimeout(75000)
  if (!strona.url().startsWith(adres)) await strona.goto(adres, { waitUntil: 'commit' })
  const demo = strona.getByRole('button', { name: 'Otwórz demonstrację Architekta', exact: true })
  const otworzMenu = strona.getByRole('button', { name: 'Otwórz menu', exact: true })
  const ustawienia = strona.getByRole('button', { name: 'USTAWIENIA', exact: true })
  const dane = strona.getByRole('tab', { name: 'Dane i kopie', exact: true })
  await demo.or(ustawienia).waitFor()
  if (await demo.isVisible()) await demo.click()
  await ustawienia.waitFor()
  if (await otworzMenu.isVisible()) await otworzMenu.click()
  await ustawienia.click()
  await dane.click()
}

async function wczytajPlik(strona, bajty) {
  await strona.getByLabel('Przeanalizuj kopię E4', { exact: true }).setInputFiles({ name: 'proba-e4.json', mimeType: 'application/json', buffer: bajty })
}

async function potwierdzOdtworzenie(strona) {
  await strona.getByRole('button', { name: przyciskPrzywrocenia }).click()
  await strona.getByRole('dialog').getByRole('button', { name: 'Potwierdź odtwarzanie E4', exact: true }).click()
}

test('eksport i odtworzenie E4 z UI zachowują zdjęcie po restarcie i pozwalają wycofać migrację', { timeout: 240000 }, async () => {
  const katalogTymczasowy = await realpath(tmpdir())
  const profil = await mkdtemp(join(katalogTymczasowy, 'pomagier-e4-ui-'))
  const sciezkaChrome = process.env.POMAGIER_CHROME
  const opcje = { channel: sciezkaChrome ? undefined : 'chrome', executablePath: sciezkaChrome, headless: true, viewport: { width: 1440, height: 1000 } }
  const przegladarka = await chromium.launch(opcje)
  let cel
  try {
    const zrodlo = await przegladarka.newPage()
    await otworzUstawieniaDanych(zrodlo)
    const id = await zrodlo.evaluate(async (base64) => {
      const { utworzRecznaChecklistePaczki, zapiszChecklistePaczki, dodajZdjeciePaczki } = await import('/src/moduly/dokumenty/generatory/checklisty_paczek/rejestrChecklistPaczek.ts')
      const dokument = utworzRecznaChecklistePaczki(null)
      const dane = dokument.daneDokumentu
      const paczka = dane.paczki[0]
      const pozycja = dane.pozycje.find((obecna) => obecna.czyWymagana && !obecna.czyOpcjonalna && !obecna.czyOnline)
      zapiszChecklistePaczki(dokument.id, {
        ...dane, paczki: [{ ...paczka, liczbaKompletow: 1 }],
        pozycje: [{ ...pozycja, paczkaId: paczka.id, nadpisanieReczne: 1, iloscPrzygotowana: 1, statusGotowosci: 'GOTOWE' }],
        daneOdbiorcy: { ...dane.daneOdbiorcy, nazwaFirmy: 'Syntetyczny odbiorca', ulica: 'Testowa', nrBudynku: '1', kodPocztowy: '00-000', miasto: 'Testowo', kraj: 'Polska' },
      }, null)
      const bajty = Uint8Array.from(atob(base64), (znak) => znak.charCodeAt(0))
      if (!await dodajZdjeciePaczki(dokument.id, paczka.id, new File([bajty], 'testowe.png', { type: 'image/png' }))) throw new Error('Nie utworzono zdjęcia testowego.')
      return dokument.id
    }, png)
    const pobranie = zrodlo.waitForEvent('download')
    await zrodlo.getByRole('button', { name: 'Pobierz kopię migracyjną E4', exact: true }).click()
    const plik = await readFile(await (await pobranie).path())
    const archiwum = JSON.parse(plik.toString())
    const zawartosc = JSON.parse(archiwum.zawartosc)
    assert.equal(zawartosc.zdjecia.length, 1)
    assert.equal(zawartosc.zdjecia[0].sha256, sha256(Buffer.from(png, 'base64')))
    assert.equal(plik.includes('ultimatePomagier.sesjaUzytkownika.v1'), false)
    const bezZdjec = JSON.stringify({ ...zawartosc, zdjecia: [] })
    const niepelna = Buffer.from(JSON.stringify({ manifest: { ...archiwum.manifest, liczbaZdjec: 0, sha256: sha256(bezZdjec) }, zawartosc: bezZdjec }))
    await przegladarka.close()

    cel = await chromium.launchPersistentContext(profil, opcje)
    let strona = cel.pages()[0]
    await otworzUstawieniaDanych(strona)
    await wczytajPlik(strona, Buffer.from(JSON.stringify({ ...archiwum, zawartosc: `${archiwum.zawartosc} ` })))
    await strona.getByText(/suma kontrolna kopii migracyjnej jest nieprawidłowa/i).waitFor()
    const zBlednymZdjeciem = JSON.stringify({ ...zawartosc, zdjecia: [{ ...zawartosc.zdjecia[0], sha256: '0'.repeat(64) }] })
    await wczytajPlik(strona, Buffer.from(JSON.stringify({ manifest: { ...archiwum.manifest, sha256: sha256(zBlednymZdjeciem) }, zawartosc: zBlednymZdjeciem })))
    await strona.getByText(/suma kontrolna jednego ze zdjęć jest nieprawidłowa/i).waitFor()
    await wczytajPlik(strona, niepelna)
    await strona.getByText(/Brakujące lub niespójne powiązania zdjęć – 1/).waitFor()
    assert.equal(await strona.getByRole('button', { name: przyciskPrzywrocenia }).isDisabled(), true)
    await wczytajPlik(strona, plik)
    await strona.getByText(/Brakujące lub niespójne powiązania zdjęć – 0/).waitFor()
    await potwierdzOdtworzenie(strona)
    await strona.getByText(/Odtworzono dane E4.*zdjęcia: 1/i).waitFor()
    await strona.getByText(/przed operacją.*rekordów/).first().waitFor()

    await cel.close()
    cel = await chromium.launchPersistentContext(profil, opcje)
    strona = cel.pages()[0]
    await otworzUstawieniaDanych(strona)
    await strona.goto(`${adres}/dokumenty/checklisty-paczek/${id}`, { waitUntil: 'commit' })
    await strona.getByRole('button', { name: 'Kompletowanie paczki', exact: true }).click()
    const link = strona.getByRole('link', { name: 'Otwórz zapisane zdjęcie paczki' })
    await link.waitFor()
    const bajty = await strona.evaluate(async (sciezka) => [...new Uint8Array(await (await fetch(sciezka)).arrayBuffer())], await link.getAttribute('href'))
    assert.equal(sha256(Buffer.from(bajty)), sha256(Buffer.from(png, 'base64')))

    await otworzUstawieniaDanych(strona)
    await strona.getByRole('button', { name: 'Wycofaj ostatnie odtworzenie E4' }).click()
    await strona.getByRole('dialog').getByRole('button', { name: 'Potwierdź wycofanie E4', exact: true }).click()
    await strona.getByText(/Wycofano odtworzenie E4/).waitFor()
    const poWycofaniu = await strona.evaluate(async (dokumentId) => {
      const { pobierzChecklistePaczki } = await import('/src/moduly/dokumenty/generatory/checklisty_paczek/rejestrChecklistPaczek.ts')
      const { pobierzZdjeciaPaczekDoBackupu } = await import('/src/moduly/dokumenty/generatory/checklisty_paczek/zdjeciaPaczek.ts')
      return { dokument: pobierzChecklistePaczki(dokumentId), zdjecia: (await pobierzZdjeciaPaczekDoBackupu()).length }
    }, id)
    assert.deepEqual(poWycofaniu, { dokument: null, zdjecia: 0 })

    await strona.evaluate(async (dokumentId) => {
      const { utworzRecznaChecklistePaczki } = await import('/src/moduly/dokumenty/generatory/checklisty_paczek/rejestrChecklistPaczek.ts')
      const { repozytoriumWspolnychDokumentow } = await import('/src/wspolne/dokumenty/rejestrDokumentow.ts')
      const wzor = utworzRecznaChecklistePaczki(null)
      repozytoriumWspolnychDokumentow.utworz({ ...wzor, id: dokumentId, tytul: 'Checklista docelowa' })
    }, id)
    await wczytajPlik(strona, plik)
    await strona.getByText(/Brakujące lub niespójne powiązania zdjęć – 0/).waitFor()
    await potwierdzOdtworzenie(strona)
    await strona.getByText(/konflikcie z profilem docelowym/).waitFor()
    assert.deepEqual(await strona.evaluate(async (dokumentId) => {
      const { repozytoriumWspolnychDokumentow } = await import('/src/wspolne/dokumenty/rejestrDokumentow.ts')
      const { pobierzZdjeciaPaczekDoBackupu } = await import('/src/moduly/dokumenty/generatory/checklisty_paczek/zdjeciaPaczek.ts')
      return { tytul: repozytoriumWspolnychDokumentow.pobierzPoId(dokumentId)?.tytul, zdjecia: (await pobierzZdjeciaPaczekDoBackupu()).length }
    }, id), { tytul: 'Checklista docelowa', zdjecia: 0 })
  } finally {
    await cel?.close()
    await przegladarka.close()
    if (dirname(profil) === katalogTymczasowy && basename(profil).startsWith('pomagier-e4-ui-')) {
      await rm(profil, { recursive: true, force: true, maxRetries: 3 })
    }
  }
})
