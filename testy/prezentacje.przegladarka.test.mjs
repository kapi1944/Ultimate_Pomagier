import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import test from 'node:test'
import { jsPDF } from 'jspdf'
import JSZip from 'jszip'
import { PDFDocument } from 'pdf-lib'
import { utworzFixturePptx } from './fixturePptx.ts'

const wymagaj = createRequire(import.meta.url)
const { chromium } = wymagaj(process.env.POMAGIER_PLAYWRIGHT || 'playwright')
const adres = process.env.POMAGIER_ADRES || 'http://127.0.0.1:5180'
const katalog = fileURLToPath(new URL('../tmp/prezentacje/', import.meta.url))
const uruchom = promisify(execFile)

function utworzPdf(liczba, orientacja = 'landscape', format = 'a4') {
  const pdf = new jsPDF({ orientation: orientacja, unit: 'mm', format })
  for (let numer = 1; numer <= liczba; numer++) {
    if (numer > 1) pdf.addPage()
    pdf.setFontSize(28); pdf.text(`Slajd ${numer}`, 20, 30)
    pdf.setFillColor(numer % 2 ? '#087F8C' : '#BC3A3A'); pdf.rect(20, 50, 50, 30, 'F')
  }
  return Buffer.from(pdf.output('arraybuffer'))
}

/** Przełącza okładki na wskazaną orientację i zwraca grupę jej akcji. Druga orientacja nie jest wtedy widoczna. */
async function wybierzOkladke(strona, orientacja) {
  await strona.getByRole('group', { name: 'Orientacja okładki', exact: true }).getByRole('button', { name: new RegExp(`^${orientacja}`, 'i') }).click()
  const grupa = strona.getByRole('group', { name: `Okładka ${orientacja}`, exact: true })
  await grupa.waitFor()
  return grupa
}

async function otworzNarzedzie(strona) {
  await strona.goto(adres)
  await strona.getByRole('button', { name: 'Otwórz demonstrację Architekta', exact: true }).click()
  await strona.goto(`${adres}/narzedzia/poprawiacz-prezentacji`)
  await strona.getByRole('heading', { name: 'Poprawiacz prezentacji', exact: true }).waitFor()
}

test('Poprawiacz: niezalezne okladki, import, mapowanie, druk PDF, ZIP i uniewaznianie podgladu', { timeout: 180000 }, async () => {
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const strona = await przegladarka.newPage({ viewport: { width: 1440, height: 1000 } })
    const bledy = []; strona.on('pageerror', (blad) => bledy.push(blad.message))
    strona.on('console', (wiadomosc) => { if (wiadomosc.type() === 'error' && wiadomosc.text().includes('conflicting property')) bledy.push(wiadomosc.text()) })
    await otworzNarzedzie(strona)
    await mkdir(katalog, { recursive: true })
    await strona.getByLabel('Nazwa szkolenia', { exact: true }).fill('Szkolenie regresyjne SEMPER')
    await strona.getByLabel('Data szkolenia', { exact: true }).fill('30 października 2026 r.')
    await strona.getByLabel('Miejscowość', { exact: true }).fill('Warszawa')
    await strona.getByLabel('Trener', { exact: true }).fill('Anna Kowalska')
    await strona.getByLabel('E-mail trenera', { exact: true }).fill('anna@example.test')
    for (const orientacja of ['pionowa', 'pozioma']) {
      const pobranie = strona.waitForEvent('download')
      await (await wybierzOkladke(strona, orientacja)).getByRole('button', { name: /PPTX, do edycji/ }).click()
      const plik = await pobranie
      const folder = `${katalog}/wypelniona-${orientacja}`
      await mkdir(folder, { recursive: true }); await plik.saveAs(`${folder}/zrodlo.pptx`)
    }
    await strona.getByLabel('Wybierz plik prezentacji PPTX').setInputFiles(fileURLToPath(new URL('../public/szablony/prezentacje/semper-poziom.pptx', import.meta.url)))
    await strona.getByRole('button', { name: 'Analizuj prezentację', exact: true }).click()
    await strona.getByRole('heading', { name: 'EKSPORT I DRUK' }).waitFor()
    await strona.getByRole('button', { name: 'Profil SEMPER: wysokość 20,5 cm' }).click()
    await strona.getByRole('button', { name: 'Zastosuj wymiary i korektę', exact: true }).click()
    await strona.getByText(/Zastosowano wymiary/).waitFor()
    await strona.getByLabel('Nazwa szkolenia', { exact: true }).fill('Szkolenie regresyjne SEMPER')
    await strona.getByLabel('Trener', { exact: true }).fill('Anna Kowalska')
    await strona.getByLabel('E-mail trenera', { exact: true }).fill('anna@example.test')
    await strona.getByText(/Zatwierdź mapowanie pól/).click()
    await strona.getByRole('button', { name: 'Zastosuj zatwierdzone mapowanie', exact: true }).click()
    await strona.getByText('Uzupełniono wyłącznie zatwierdzone pola pierwszego slajdu.').waitFor()
    const zlyPdf = utworzPdf(1)
    await strona.getByLabel('Wczytaj PDF aktualnego PPTX (wszystkie slajdy)').setInputFiles({ name: 'zly.pdf', mimeType: 'application/pdf', buffer: zlyPdf })
    await strona.getByRole('alert').filter({ hasText: /PDF ma 1 stron/ }).waitFor()
    await strona.getByLabel('Wczytaj PDF aktualnego PPTX (wszystkie slajdy)').setInputFiles({ name: 'zgodny.pdf', mimeType: 'application/pdf', buffer: utworzPdf(3, 'landscape', [338.667, 205]) })
    await strona.getByRole('heading', { name: 'Podgląd wydruku' }).waitFor()
    await strona.waitForFunction(() => document.querySelector('.poprawiacz-prezentacji__wydruk')?.width === 1100)
    const druk = strona.waitForEvent('download')
    await strona.getByRole('button', { name: 'Pobierz PDF do druku', exact: true }).click()
    const plikDruku = await druk; await plikDruku.saveAs(`${katalog}/druk-ui.pdf`)
    for (const orientacja of ['pionowa', 'pozioma']) {
      await (await wybierzOkladke(strona, orientacja)).getByLabel(/^Wczytaj PDF okładki (pionowej|poziomej) po eksporcie z PowerPoint$/).setInputFiles({ name: 'okladka.pdf', mimeType: 'application/pdf', buffer: utworzPdf(1, orientacja === 'pionowa' ? 'portrait' : 'landscape') })
      await strona.waitForFunction(() => document.querySelector('.poprawiacz-prezentacji')?.getAttribute('aria-busy') === 'false')
      assert.equal(await strona.getByRole('alert').count(), 0, await strona.getByRole('alert').allTextContents())
    }
    // Przełączanie orientacji nie gubi wczytanych PDF: obie orientacje nadal je mają.
    const orientacje = strona.getByRole('group', { name: 'Orientacja okładki', exact: true })
    for (const nazwa of ['Pionowa', 'Pozioma']) await orientacje.getByRole('button', { name: `${nazwa} wczytany PDF`, exact: true }).waitFor()
    await wybierzOkladke(strona, 'pionowa')
    await strona.getByText('Ta okładka korzysta z PDF wczytanego z PowerPoint.').waitFor()
    const komplet = strona.waitForEvent('download')
    await strona.getByRole('button', { name: 'Pobierz komplet ZIP', exact: true }).click()
    const plikKompletu = await komplet; await plikKompletu.saveAs(`${katalog}/komplet-ui.zip`)
    const zip = await JSZip.loadAsync(await readFile(`${katalog}/komplet-ui.zip`))
    assert.ok(zip.file('okladka_pionowa.pdf')); assert.ok(zip.file('okladka_pozioma.png')); assert.ok(zip.file('USTAWIENIA_DRUKU.txt'))
    assert.equal(Object.keys(zip.files).filter((nazwa) => nazwa.endsWith('.pptx')).length, 1)
    await strona.locator('.poprawiacz-prezentacji__wydruk').screenshot({ path: `${katalog}/podglad-ui.png` })
    await strona.getByRole('button', { name: 'Zastosuj wymiary i korektę', exact: true }).click()
    await strona.getByText(/Zastosowano wymiary/).waitFor()
    assert.equal(await strona.getByRole('heading', { name: 'Podgląd wydruku' }).count(), 0)
    await strona.setViewportSize({ width: 390, height: 844 })
    assert.ok(await strona.locator('.poprawiacz-prezentacji').evaluate((element) => element.scrollWidth <= element.clientWidth + 1))
    assert.deepEqual(bledy, [])
  } catch (blad) { console.error(blad); throw blad }
  finally { await przegladarka.close() }
})

test('Okładki SEMPER: przełącznik orientacji pokazuje akcje jednej orientacji i zapamiętuje wybór', { timeout: 120000 }, async () => {
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const strona = await przegladarka.newPage({ viewport: { width: 1280, height: 900 } })
    const bledy = []; strona.on('pageerror', (blad) => bledy.push(blad.message))
    await mkdir(katalog, { recursive: true })
    await otworzNarzedzie(strona)
    await strona.getByLabel('Nazwa szkolenia', { exact: true }).fill('Szkolenie regresyjne SEMPER')
    const orientacje = strona.getByRole('group', { name: 'Orientacja okładki', exact: true })
    for (const [orientacja, druga, biernik] of [['pozioma', 'pionowa', 'poziomą'], ['pionowa', 'pozioma', 'pionową']]) {
      const grupa = await wybierzOkladke(strona, orientacja)
      assert.equal(await orientacje.getByRole('button', { pressed: true }).count(), 1)
      assert.equal(await strona.getByRole('group', { name: `Okładka ${druga}`, exact: true }).count(), 0)
      assert.deepEqual(await grupa.locator('.poprawiacz-prezentacji__pobierania-okladki').getByRole('button').evaluateAll((przyciski) => przyciski.map((przycisk) => przycisk.getAttribute('aria-label'))), ['PDF, druk A4', 'PNG, obraz', 'PPTX, do edycji'].map((opis) => `Pobierz okładkę ${biernik}: ${opis}`))
      assert.deepEqual(await grupa.locator('.poprawiacz-prezentacji__ikona-format').allTextContents(), ['PDF', 'PNG', 'PPTX'])
      // Akcja korzysta z tej samej logiki generowania co wcześniej: plik ma nazwę i treść okładki tej orientacji.
      const pobranie = strona.waitForEvent('download')
      await grupa.getByRole('button', { name: /PPTX, do edycji/ }).click()
      const plik = await pobranie
      assert.equal(plik.suggestedFilename(), `okladka_${orientacja}.pptx`)
      const zip = await JSZip.loadAsync(await readFile(await plik.path()))
      assert.ok(zip.file('ppt/presentation.xml'))
    }
    await strona.reload()
    await strona.getByRole('heading', { name: 'Poprawiacz prezentacji', exact: true }).waitFor()
    await strona.getByRole('group', { name: 'Okładka pionowa', exact: true }).waitFor()
    await wybierzOkladke(strona, 'pozioma')
    await strona.reload()
    await strona.getByRole('group', { name: 'Okładka pozioma', exact: true }).waitFor()
    assert.equal(await strona.getByRole('group', { name: 'Orientacja okładki', exact: true }).getByRole('button', { name: 'Pozioma', exact: true }).getAttribute('aria-pressed'), 'true')
    await strona.locator('section[aria-label="Generator okładek SEMPER"]').screenshot({ path: `${katalog}/okladki-przelacznik.png` })
    assert.deepEqual(bledy, [])
  } finally { await przegladarka.close() }
})

test('PowerPoint: automatyczny render po edycji i ponowne otwarcie okładek PPTX oraz eksport PDF i PNG', {
  timeout: 180000, skip: process.platform !== 'win32' || process.env.POMAGIER_TEST_POWERPOINT !== '1',
}, async () => {
  const katalogRoboczy = await mkdtemp(join(tmpdir(), 'pomagier-powerpoint-'))
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  const skrypt = fileURLToPath(new URL('../src-tauri/src/renderuj_prezentacje.ps1', import.meta.url))
  let numerRenderu = 0
  async function renderuj(bajty, czyZrzuty = false) {
    const katalogRenderu = join(katalogRoboczy, String(++numerRenderu))
    await mkdir(katalogRenderu)
    await writeFile(join(katalogRenderu, 'zrodlo.pptx'), Buffer.from(bajty))
    await uruchom('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', skrypt,
      '-Katalog', katalogRenderu, ...(czyZrzuty ? ['-CzyZrzuty'] : [])], { windowsHide: true })
    return {
      pdf: await readFile(join(katalogRenderu, 'wynik.pdf')),
      png: czyZrzuty ? await readFile(join(katalogRenderu, 'slajd-1.png')) : null,
    }
  }
  try {
    await mkdir(katalog, { recursive: true })
    const strona = await przegladarka.newPage({ viewport: { width: 1600, height: 1200 } })
    await otworzNarzedzie(strona)
    await strona.getByLabel('Nazwa szkolenia', { exact: true }).fill('Warsztat SEMPER')
    await strona.getByLabel('Trener', { exact: true }).fill('Anna Kowalska')
    await strona.getByLabel('E-mail trenera', { exact: true }).fill('anna@example.test')
    const adresWzorca = '**/szablony/prezentacje/semper-pion.pptx'
    const pionowa = await wybierzOkladke(strona, 'pionowa')
    await strona.route(adresWzorca, (trasa) => trasa.fulfill({ status: 404 }))
    await pionowa.getByRole('button', { name: /PPTX, do edycji/ }).click()
    await strona.getByRole('alert').filter({ hasText: /semper-pion\.pptx/ }).waitFor()
    await strona.getByText('Diagnostyka eksportu (1)', { exact: true }).waitFor()
    await strona.unroute(adresWzorca)
    async function pobierz(przycisk) {
      const zdarzenie = strona.waitForEvent('download')
      await przycisk.click()
      const plik = await zdarzenie
      return readFile(await plik.path())
    }
    for (const orientacja of ['pionowa', 'pozioma']) {
      const grupa = await wybierzOkladke(strona, orientacja)
      const pptx = await pobierz(grupa.getByRole('button', { name: /PPTX, do edycji/ }))
      const wynik = await renderuj(pptx, true)
      assert.equal((await PDFDocument.load(wynik.pdf)).getPageCount(), 1)
      await writeFile(join(katalog, `powerpoint-${orientacja}.png`), wynik.png)
      await grupa.getByLabel(/^Wczytaj PDF okładki (pionowej|poziomej) po eksporcie z PowerPoint$/).setInputFiles({ name: 'powerpoint.pdf', mimeType: 'application/pdf', buffer: wynik.pdf })
      if (orientacja === 'pionowa') {
        await strona.evaluate(() => {
          window.przywrocKodowaniePng = HTMLCanvasElement.prototype.toBlob
          HTMLCanvasElement.prototype.toBlob = (zapisz) => zapisz(null)
        })
        await grupa.getByRole('button', { name: /PNG, obraz/ }).click()
        await strona.getByRole('alert').filter({ hasText: /Generowanie okładki \(pionowa, PNG\)/ }).waitFor()
      }
      const pdf = await pobierz(grupa.getByRole('button', { name: /PDF, druk A4/ }))
      if (orientacja === 'pionowa') {
        await strona.evaluate(() => { HTMLCanvasElement.prototype.toBlob = window.przywrocKodowaniePng })
      }
      const dokument = await PDFDocument.load(pdf)
      assert.equal(dokument.getPageCount(), 1)
      const { width: szerokosc, height: wysokosc } = dokument.getPage(0).getSize()
      assert.ok(Math.abs(szerokosc * 25.4 / 72 - (orientacja === 'pionowa' ? 210 : 297)) < .1)
      assert.ok(Math.abs(wysokosc * 25.4 / 72 - (orientacja === 'pionowa' ? 297 : 210)) < .1)
      const png = await pobierz(grupa.getByRole('button', { name: /PNG, obraz/ }))
      assert.equal(png.subarray(1, 4).toString(), 'PNG')
      assert.equal(png.readUInt32BE(16), orientacja === 'pionowa' ? 2480 : 3508)
      await writeFile(join(katalog, `eksport-${orientacja}.pdf`), pdf)
      await writeFile(join(katalog, `eksport-${orientacja}.png`), png)
    }
    await strona.exposeFunction('testowyPowerPoint', async (bajty) => {
      const { pdf } = await renderuj(bajty)
      const opis = Buffer.from(JSON.stringify({ silnik: 'PowerPoint', uwagi: [] }))
      const dlugosc = Buffer.alloc(4)
      dlugosc.writeUInt32LE(opis.length)
      return [...Buffer.concat([dlugosc, opis, pdf])]
    })
    // Przeglądarka zastępuje transport Tauri. Render każdej rewizji wykonuje rzeczywisty PowerPoint.
    await strona.evaluate(() => {
      window.isTauri = true
      window.__TAURI_INTERNALS__ = { invoke: async (polecenie, dane) => {
        if (polecenie === 'informacje_o_platformie') return { system: 'windows' }
        if (polecenie !== 'renderuj_prezentacje' || !(dane instanceof ArrayBuffer)) throw new Error('Nieoczekiwane wywołanie Tauri.')
        return new Uint8Array(await window.testowyPowerPoint([...new Uint8Array(dane)])).buffer
      } }
    })
    await strona.getByLabel('Wybierz plik prezentacji PPTX').setInputFiles(fileURLToPath(new URL('../public/szablony/prezentacje/semper-poziom.pptx', import.meta.url)))
    await strona.getByRole('button', { name: 'Analizuj prezentację', exact: true }).click()
    const tryby = strona.getByRole('region', { name: 'Tryby prezentacji' })
    const plotno = tryby.locator('.prezentacja-podglad canvas:not([hidden])')
    await plotno.waitFor({ timeout: 45000 })
    const przed = await plotno.evaluate((element) => element.toDataURL())
    await tryby.locator('.prezentacja-podglad .prezentacja-obiekt[data-tozsamosc$="#29717"]').press('Enter')
    await tryby.getByLabel('Fragment tekstu 1', { exact: true }).fill('Zmieniony wieloakapitowy tytuł')
    await tryby.getByRole('button', { name: 'Zastosuj właściwości', exact: true }).click()
    await tryby.getByText('Historia zmian (1)', { exact: true }).waitFor()
    await plotno.waitFor({ timeout: 45000 })
    assert.notEqual(await plotno.evaluate((element) => element.toDataURL()), przed)
    assert.equal(numerRenderu, 4)
    await strona.getByLabel('Źródło okładki').selectOption('pierwszySlajd')
    assert.equal((await PDFDocument.load(await pobierz((await wybierzOkladke(strona, 'pionowa')).getByRole('button', { name: /PDF, druk A4/ })))).getPageCount(), 1)
    await tryby.screenshot({ path: join(katalog, 'powerpoint-podglad-po-edycji.png') })
  } finally {
    await przegladarka.close()
    await rm(katalogRoboczy, { recursive: true, force: true })
  }
})

test('rzeczywiste PDF: 1, 10, 99, 100, 101 i 292 slajdy oraz dokladny podzial stron', { timeout: 900000 }, async () => {
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const strona = await przegladarka.newPage()
    await otworzNarzedzie(strona)
    for (const liczba of [1, 10, 99, 100, 101, 292]) {
      const wynik = await strona.evaluate(async ({ bajty, liczba }) => {
        const { wygenerujPdfDruku } = await import('/src/moduly/narzedzia/poprawiacz_prezentacji/eksport/eksportMaterialow.ts')
        const { domyslneUstawieniaDruku, przygotujPlanDruku } = await import('/src/moduly/narzedzia/poprawiacz_prezentacji/eksport/planDruku.ts')
        const { otworzPdfPrezentacji, renderujStronePdf } = await import('/src/moduly/narzedzia/poprawiacz_prezentacji/eksport/renderowaniePdf.ts')
        const pliki = await wygenerujPdfDruku(new Uint8Array(bajty).buffer, przygotujPlanDruku(liczba, domyslneUstawieniaDruku()))
        const strony = []
        for (const plik of pliki) {
          const dokument = await otworzPdfPrezentacji(await plik.plik.arrayBuffer())
          try {
            const widok = (await dokument.getPage(1)).getViewport({ scale: 1 })
            const wynik = { liczba: dokument.numPages, pozioma: widok.width > widok.height }
            if (liczba === 101 && plik.nazwa === 'materialy_do_druku.pdf') {
              const obraz = await renderujStronePdf(dokument, 1, 1100)
              const piksele = obraz.getContext('2d').getImageData(0, 0, obraz.width, obraz.height).data
              let czerwoneNaGorze = 0, turkusoweNaDole = 0
              for (let indeks = 0; indeks < piksele.length; indeks += 4) {
                const czyGora = indeks / 4 / obraz.width < obraz.height / 2
                if (czyGora && piksele[indeks] > 150 && piksele[indeks + 1] < 90 && piksele[indeks + 2] < 90) czerwoneNaGorze++
                if (!czyGora && piksele[indeks] < 50 && piksele[indeks + 1] > 80 && piksele[indeks + 1] < 170 && piksele[indeks + 2] > 80) turkusoweNaDole++
              }
              if (czerwoneNaGorze < 1000 || turkusoweNaDole < 1000) throw new Error('Render PDF nie zachował kolejności dwóch slajdów na stronie.')
              wynik.obraz = obraz.toDataURL('image/png').split(',')[1]
            }
            strony.push(wynik)
          }
          finally { await dokument.loadingTask.destroy() }
        }
        return strony
      }, { bajty: [...utworzPdf(liczba)], liczba })
      for (const plik of wynik) { if (plik.obraz) { await mkdir(katalog, { recursive: true }); await writeFile(`${katalog}/dwa-slajdy-w-pdf.png`, Buffer.from(plik.obraz, 'base64')); delete plik.obraz } }
      assert.deepEqual(wynik, liczba > 100 ? [{ liczba: 1, pozioma: false }, { liczba: Math.ceil((liczba - 1) / 2), pozioma: true }] : [{ liczba, pozioma: true }])
      console.log(`PDF ${liczba} slajdów: ${wynik.map((plik) => plik.liczba).join(' + ')} stron`)
    }
  } catch (blad) { console.error(blad); throw blad }
  finally { await przegladarka.close() }
})

test('trzy tryby: edycja, historia, zsynchronizowane porownanie, klawiatura i skala 75/85%', { timeout: 180000 }, async () => {
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const strona = await przegladarka.newPage({ viewport: { width: 1600, height: 1000 } })
    const bledy = []; strona.on('pageerror', (blad) => bledy.push(blad.message))
    await otworzNarzedzie(strona)
    await strona.getByLabel('Wybierz plik prezentacji PPTX').setInputFiles({ name: 'tryby.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(await utworzFixturePptx()) })
    await strona.getByRole('button', { name: 'Analizuj prezentację', exact: true }).click()
    const tryby = strona.getByRole('region', { name: 'Tryby prezentacji' })
    await tryby.waitFor()
    await tryby.locator('.prezentacja-lista-obiektow').getByRole('button', { name: 'Obiekt 5', exact: true }).click()
    await tryby.getByLabel('Fragment tekstu 1', { exact: true }).fill('Ręczna zmiana żółć')
    await tryby.getByRole('button', { name: 'Zastosuj właściwości', exact: true }).click()
    await tryby.getByText('Historia zmian (1)', { exact: true }).waitFor()
    await tryby.getByRole('button', { name: 'Porównawczy', exact: true }).click()
    assert.equal(await tryby.getByText('ORYGINAŁ', { exact: true }).count(), 1)
    assert.equal(await tryby.getByText('PO POPRAWKACH', { exact: true }).count(), 1)
    await tryby.locator('summary').filter({ hasText: 'WYKRYTE ZMIANY' }).click()
    await tryby.getByRole('button', { name: 'Zielony', exact: true }).click()
    assert.ok(await tryby.locator('[data-tozsamosc]').evaluateAll((elementy) => elementy.some((element) => element.style.borderColor === 'rgb(67, 160, 71)')))
    await tryby.locator('summary').filter({ hasText: 'WYKRYTE ZMIANY' }).click()
    await tryby.getByRole('button', { name: '200%', exact: true }).click()
    assert.match(await tryby.locator('.prezentacja-porownanie').getAttribute('style'), /scale\(2\)/)
    await tryby.getByLabel('Wariant', { exact: true }).selectOption('przezroczystosc')
    assert.equal(await tryby.locator('.prezentacja-nakladka__oryginal').evaluate((element) => getComputedStyle(element).opacity), '0.5')
    await tryby.getByLabel('Wariant', { exact: true }).selectOption('odslanianie')
    assert.match(await tryby.locator('.prezentacja-nakladka__oryginal').getAttribute('style'), /inset/)
    await tryby.getByRole('button', { name: 'Cofnij', exact: true }).click()
    await tryby.getByText('WYKRYTE ZMIANY (0)', { exact: true }).waitFor()
    await tryby.getByRole('button', { name: 'Ponów', exact: true }).click()
    await tryby.getByText('WYKRYTE ZMIANY (1)', { exact: true }).waitFor()
    await tryby.getByRole('button', { name: 'Dopasuj do okna', exact: true }).click()
    await tryby.getByRole('button', { name: 'Pełnoekranowy', exact: true }).click()
    await strona.locator('.prezentacja-tryby--pelny').waitFor()
    await strona.keyboard.press('End'); assert.equal(await tryby.getByLabel('Numer slajdu').inputValue(), '3')
    await strona.keyboard.press('Home'); assert.equal(await tryby.getByLabel('Numer slajdu').inputValue(), '1')
    await strona.keyboard.press('ArrowRight'); assert.equal(await tryby.getByLabel('Numer slajdu').inputValue(), '2')
    await strona.keyboard.press('Escape')
    await tryby.getByRole('button', { name: 'Roboczy', exact: true }).waitFor()
    assert.equal(await tryby.getByLabel('Numer slajdu').inputValue(), '2')
    await tryby.getByLabel('Numer slajdu').fill('1')
    for (const skala of [75, 85]) {
      await strona.evaluate(async (wartosc) => { const modul = await import('/src/aplikacja/ustawienia/skalaInterfejsu.ts'); await modul.zastosujSkaleInterfejsu(wartosc) }, skala)
      await tryby.getByRole('button', { name: 'Dopasuj do okna', exact: true }).click()
      const obiekt = tryby.locator('.prezentacja-scena [data-tozsamosc$="#5"]')
      await obiekt.scrollIntoViewIfNeeded()
      const prostokat = await obiekt.boundingBox()
      await strona.mouse.move(prostokat.x + prostokat.width / 2, prostokat.y + prostokat.height / 2)
      await strona.mouse.down()
      await strona.mouse.move(prostokat.x + prostokat.width / 2 - 30, prostokat.y + prostokat.height / 2 - 20, { steps: 10 })
      assert.equal(await tryby.getByText(`Historia zmian (${skala === 75 ? 1 : 2})`, { exact: true }).count(), 1, 'ruch nie zapisuje historii przed puszczeniem')
      await strona.mouse.up()
      await tryby.getByText(`Historia zmian (${skala === 75 ? 2 : 3})`, { exact: true }).waitFor()
    }
    await mkdir(katalog, { recursive: true })
    await tryby.screenshot({ path: `${katalog}/tryb-roboczy.png` })
    await tryby.getByRole('button', { name: 'Porównawczy', exact: true }).click()
    await tryby.getByLabel('Wariant', { exact: true }).selectOption('obok')
    await tryby.screenshot({ path: `${katalog}/tryb-porownawczy.png` })
    await strona.setViewportSize({ width: 390, height: 844 })
    assert.ok(await tryby.evaluate((element) => element.scrollWidth <= element.clientWidth + 1))
    assert.deepEqual(bledy, [])
  } finally { await przegladarka.close() }
})

test('dotyk: zaznaczenie nie otwiera klawiatury, a tryby nie gubia slajdu', { timeout: 90000 }, async () => {
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const strona = await przegladarka.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    await otworzNarzedzie(strona)
    await strona.getByLabel('Wybierz plik prezentacji PPTX').setInputFiles({ name: 'dotyk.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(await utworzFixturePptx()) })
    await strona.getByRole('button', { name: 'Analizuj prezentację', exact: true }).tap()
    const tryby = strona.getByRole('region', { name: 'Tryby prezentacji' })
    await tryby.waitFor()
    await tryby.locator('.prezentacja-lista-obiektow').getByRole('button', { name: 'Obiekt 5', exact: true }).tap()
    assert.equal(await strona.evaluate(() => ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)), false)
    await tryby.getByLabel('Zaznaczanie wielu obiektów', { exact: true }).check()
    await tryby.locator('.prezentacja-lista-obiektow').getByRole('button', { name: 'Obiekt 2', exact: true }).tap()
    await tryby.getByText(/Zaznaczono: 2\./).waitFor()
    await tryby.getByLabel('Zaznaczanie wielu obiektów', { exact: true }).uncheck()
    await tryby.locator('.prezentacja-lista-obiektow').getByRole('button', { name: 'Obiekt 5', exact: true }).tap()
    const sesja = await strona.context().newCDPSession(strona)
    const obiekt = tryby.locator('.prezentacja-scena [data-tozsamosc$="#5"]')
    await obiekt.scrollIntoViewIfNeeded()
    const prostokat = await obiekt.boundingBox()
    const x = prostokat.x + prostokat.width / 2, y = prostokat.y + prostokat.height / 2
    await sesja.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await sesja.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 20, y: y - 15 }] })
    await sesja.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await tryby.getByText('Historia zmian (1)', { exact: true }).waitFor()
    for (let indeks = 0; indeks < 10; indeks++) {
      await tryby.getByRole('button', { name: 'Porównawczy', exact: true }).tap()
      await tryby.getByRole('button', { name: 'Roboczy', exact: true }).tap()
    }
    assert.equal(await tryby.getByLabel('Numer slajdu').inputValue(), '1')
    assert.ok(await tryby.locator('canvas').count() <= 2)
    await tryby.screenshot({ path: `${katalog}/tryb-dotyk.png` })
  } finally { await przegladarka.close() }
})

test('wierne PDF: wspolna metoda renderowania, odswiezanie cache i brak renderowania calej prezentacji przy zmianie trybu', { timeout: 120000 }, async () => {
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const strona = await przegladarka.newPage({ viewport: { width: 1600, height: 1200 } })
    await otworzNarzedzie(strona)
    await strona.getByLabel('Wybierz plik prezentacji PPTX').setInputFiles({ name: 'render.pptx', mimeType: 'application/octet-stream', buffer: Buffer.from(await utworzFixturePptx()) })
    await strona.getByRole('button', { name: 'Analizuj prezentację', exact: true }).click()
    const tryby = strona.getByRole('region', { name: 'Tryby prezentacji' })
    await tryby.locator('.prezentacja-lista-obiektow').getByRole('button', { name: 'Obiekt 5', exact: true }).click()
    await tryby.getByLabel('Fragment tekstu 1', { exact: true }).fill('Zmieniona wersja')
    await tryby.getByRole('button', { name: 'Zastosuj właściwości', exact: true }).click()
    await tryby.getByText('Historia zmian (1)', { exact: true }).waitFor()
    await tryby.getByRole('button', { name: 'Porównawczy', exact: true }).click()
    await tryby.getByText('Renderowanie podglądu', { exact: true }).click()
    const bufor = utworzPdf(3, 'landscape', [250, 150])
    await tryby.getByLabel('PDF oryginału', { exact: true }).setInputFiles({ name: 'oryginal.pdf', mimeType: 'application/pdf', buffer: bufor })
    await strona.waitForFunction(() => document.querySelector('.poprawiacz-prezentacji').getAttribute('aria-busy') === 'false')
    await tryby.getByLabel('PDF aktualnej wersji', { exact: true }).setInputFiles({ name: 'aktualny.pdf', mimeType: 'application/pdf', buffer: bufor })
    await strona.waitForFunction(() => [...document.querySelectorAll('.prezentacja-podglad canvas')].filter((plotno) => !plotno.hidden && plotno.width === 1600).length === 2)
    const sesja = await strona.context().newCDPSession(strona)
    await sesja.send('HeapProfiler.collectGarbage')
    const przed = await sesja.send('Runtime.getHeapUsage')
    for (let indeks = 0; indeks < 12; indeks++) {
      await tryby.getByRole('button', { name: 'Roboczy', exact: true }).click()
      await tryby.getByRole('button', { name: 'Porównawczy', exact: true }).click()
    }
    await sesja.send('HeapProfiler.collectGarbage')
    const po = await sesja.send('Runtime.getHeapUsage')
    assert.ok(po.usedSize - przed.usedSize < 32 * 1024 * 1024, 'przelaczanie nie moze zatrzymywac kolejnych kopii PDF i modeli')
    console.log('Pamięć po 24 przełączeniach: ' + Math.round((po.usedSize - przed.usedSize) / 1024) + ' KiB')
    await tryby.getByRole('button', { name: 'Porównaj piksele', exact: true }).click()
    await tryby.getByText(/Różnice wizualne: 0.00%/).waitFor()
    await tryby.getByLabel('PDF aktualnej wersji', { exact: true }).setInputFiles({ name: 'a4.pdf', mimeType: 'application/pdf', buffer: utworzPdf(3) })
    await tryby.getByRole('alert').filter({ hasText: /ma inne proporcje/ }).waitFor()
    assert.equal(await tryby.locator('.prezentacja-podglad canvas:not([hidden])').count(), 1)
    const inny = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [250, 150] })
    for (let numer = 1; numer <= 3; numer++) { if (numer > 1) inny.addPage(); inny.setFillColor('#00ff00'); inny.rect(0, 0, 297, 210, 'F') }
    await tryby.getByLabel('PDF aktualnej wersji', { exact: true }).setInputFiles({ name: 'inny.pdf', mimeType: 'application/pdf', buffer: Buffer.from(inny.output('arraybuffer')) })
    await strona.waitForFunction(() => {
      const plotno = document.querySelectorAll('.prezentacja-podglad canvas')[1]
      return plotno && !plotno.hidden && plotno.getContext('2d').getImageData(10, 10, 1, 1).data[1] > 240 && plotno.getContext('2d').getImageData(10, 10, 1, 1).data[0] < 20
    })
    assert.equal(await tryby.getByText(/Różnice wizualne: 0.00%/).count(), 0, 'wynik starego PDF musi byc uniewazniony')
    await tryby.getByText('Renderowanie podglądu', { exact: true }).click()
    await tryby.screenshot({ path: `${katalog}/porownanie-pdf.png` })
    await tryby.getByRole('button', { name: 'Pełnoekranowy', exact: true }).click()
    await strona.locator('.prezentacja-tryby--pelny canvas:not([hidden])').waitFor()
    await strona.screenshot({ path: `${katalog}/pelnoekranowy-pdf.png` })
    await strona.keyboard.press('Escape')
    await tryby.getByRole('button', { name: 'Roboczy', exact: true }).click()
    await tryby.locator('.prezentacja-podglad canvas:not([hidden])').waitFor()
    for (const powiekszenie of ['100%', '150%', '200%', '400%']) {
      await tryby.getByRole('button', { name: powiekszenie, exact: true }).click()
      const scena = tryby.locator('.prezentacja-podglad')
      const obraz = await scena.locator('canvas').boundingBox()
      const nakladka = await scena.locator('.prezentacja-struktura').boundingBox()
      assert.deepEqual(obraz, nakladka, `obraz i obiekty w tym samym miejscu przy ${powiekszenie}`)
      assert.ok(Math.abs(obraz.width / obraz.height - 5 / 3) < .002)
    }
    await tryby.getByRole('button', { name: 'Dopasuj do okna' }).click()
    await tryby.locator('.prezentacja-lista-obiektow').getByRole('button', { name: 'Obiekt 5', exact: true }).click()
    await tryby.getByLabel('Fragment tekstu 1', { exact: true }).fill('Nowa rewizja')
    await tryby.getByRole('button', { name: 'Zastosuj właściwości', exact: true }).click()
    await tryby.getByText('Historia zmian (2)', { exact: true }).waitFor()
    // PDF poprzedniej rewizji zostaje pod spodem tylko jako tło z nałożoną edycją na żywo i jawnym oznaczeniem
    // (nigdy jako wynik porównania pikseli — ten jest unieważniany osobno).
    await tryby.getByText(/Podgląd na żywo — dokładny render jest odświeżany/).waitFor()
    assert.equal(await tryby.locator('.prezentacja-podglad canvas:not([hidden])').count(), 1, 'przestarzały PDF jest tłem podglądu na żywo')
    assert.ok(await tryby.locator('.prezentacja-struktura').getByText('Nowa rewizja').count() > 0, 'zmieniony tekst jest widoczny natychmiast na slajdzie')
  } finally { await przegladarka.close() }
})

test('szybki podglad: przegladanie bez placeholderow, tekst na zywo w formularzu i na slajdzie, tryb samych slajdow do kontroli', { timeout: 120000 }, async () => {
  const przegladarka = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const strona = await przegladarka.newPage({ viewport: { width: 1600, height: 1000 } })
    const bledy = []; strona.on('pageerror', (blad) => bledy.push(blad.message))
    await otworzNarzedzie(strona)
    // Renderer zastąpiony wolnym (1,5 s) generatorem PDF o proporcjach slajdu 10 000 000 × 6 000 000 EMU.
    const dlugosc = Buffer.alloc(4)
    const opis = Buffer.from(JSON.stringify({ silnik: 'LibreOffice', uwagi: [] }))
    dlugosc.writeUInt32LE(opis.length)
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [250, 150] })
    for (let numer = 1; numer <= 3; numer++) {
      if (numer > 1) pdf.addPage()
      pdf.setFontSize(40); pdf.text(`Slajd ${numer}`, 20, 40)
      pdf.setFillColor(numer % 2 ? '#087F8C' : '#BC3A3A'); pdf.rect(20, 60, 80, 40, 'F')
    }
    const odpowiedz = [...Buffer.concat([dlugosc, opis, Buffer.from(pdf.output('arraybuffer'))])]
    await strona.exposeFunction('testowyRender', async () => { await new Promise((rozwiaz) => setTimeout(rozwiaz, 1500)); return odpowiedz })
    await strona.evaluate(() => {
      window.isTauri = true
      window.__TAURI_INTERNALS__ = { invoke: async (polecenie) => {
        if (polecenie === 'informacje_o_platformie') return { system: 'windows' }
        if (polecenie !== 'renderuj_prezentacje') throw new Error('Nieoczekiwane wywołanie Tauri.')
        return new Uint8Array(await window.testowyRender()).buffer
      } }
    })
    await strona.getByLabel('Wybierz plik prezentacji PPTX').setInputFiles({ name: 'szybki.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(await utworzFixturePptx()) })
    await strona.getByRole('button', { name: 'Analizuj prezentację', exact: true }).click()
    const tryby = strona.getByRole('region', { name: 'Tryby prezentacji' })
    const plotno = tryby.locator('.prezentacja-podglad canvas:not([hidden])')
    await plotno.waitFor({ timeout: 30000 })

    // Szybkie przeglądanie: po pierwszym obrazie żaden slajd nie pokazuje komunikatu „Renderowanie slajdu…”.
    await tryby.getByRole('button', { name: 'następny ›', exact: true }).focus()
    const komunikaty = await strona.evaluate(async () => {
      const wyniki = []
      const sekcja = document.querySelector('.prezentacja-tryby')
      for (const klawisz of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowRight']) {
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: klawisz, bubbles: true }))
        await new Promise((rozwiaz) => requestAnimationFrame(() => rozwiaz()))
        wyniki.push({ komunikat: sekcja.querySelectorAll('.prezentacja-podglad__komunikat').length, plotno: sekcja.querySelectorAll('.prezentacja-podglad canvas:not([hidden])').length })
      }
      return wyniki
    })
    assert.deepEqual(komunikaty, Array(5).fill({ komunikat: 0, plotno: 1 }))
    await tryby.getByLabel('Numer slajdu').fill('1')

    // Tekst z formularza jest widoczny na slajdzie od razu, bez przycisku „Zastosuj właściwości”.
    await tryby.locator('.prezentacja-lista-obiektow').getByRole('button', { name: 'Obiekt 5', exact: true }).click()
    const obiekt = tryby.locator('.prezentacja-scena [data-tozsamosc$="#5"]')
    await tryby.getByLabel('Fragment tekstu 1', { exact: true }).fill('Zmiana na żywo')
    await obiekt.filter({ hasText: 'Zmiana na żywo' }).waitFor({ timeout: 700 })
    assert.equal(await plotno.count(), 1, 'obraz PDF pozostaje widoczny pod tekstem na żywo')
    await tryby.getByText('Historia zmian (1)', { exact: true }).waitFor({ timeout: 5000 })
    assert.equal(await tryby.getByLabel('Fragment tekstu 1', { exact: true }).inputValue(), 'Zmiana na żywo')
    assert.equal(await strona.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Fragment tekstu 1', 'zapis w tle nie odbiera fokusu polu')

    // Edycja bezpośrednio na slajdzie.
    await obiekt.dblclick()
    const pole = tryby.getByLabel('Edycja tekstu: Obiekt 5', { exact: true })
    await pole.waitFor()
    await pole.press('Control+A')
    await pole.pressSequentially('Wpisane na slajdzie')
    await tryby.getByLabel('Fragment tekstu 1', { exact: true }).waitFor()
    assert.equal(await tryby.getByLabel('Fragment tekstu 1', { exact: true }).inputValue(), 'Wpisane na slajdzie')
    await pole.press('Enter')
    await pole.waitFor({ state: 'detached' })
    await tryby.getByText('Historia zmian (2)', { exact: true }).waitFor({ timeout: 5000 })
    await obiekt.filter({ hasText: 'Wpisane na slajdzie' }).waitFor()

    // Tryb samych slajdów do kontroli jest domyślnie wyłączony i ukrywa poprawne slajdy.
    const skupienie = tryby.getByLabel(/Tylko slajdy wymagające uwagi/)
    assert.equal(await skupienie.isChecked(), false)
    const miniatury = tryby.locator('.prezentacja-miniatury > button')
    assert.equal(await miniatury.count(), 3)
    await skupienie.check()
    assert.equal(await miniatury.count() < 3, true)
    assert.equal(await miniatury.filter({ hasText: /^Slajd 3/ }).count(), 0)
    await skupienie.uncheck()
    assert.equal(await miniatury.count(), 3)
    assert.deepEqual(bledy, [])
  } finally { await przegladarka.close() }
})
