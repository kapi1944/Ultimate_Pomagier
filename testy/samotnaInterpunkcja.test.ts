import assert from 'node:assert/strict'
import test from 'node:test'
import JSZip from 'jszip'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'
import { otworzPptx } from '../src/moduly/narzedzia/poprawiacz_prezentacji/pptx/otworzPptx'
import { poprawSamotnaInterpunkcje, zaplanujSamotnyZnak } from '../src/moduly/narzedzia/poprawiacz_prezentacji/operacje/samotnaInterpunkcja'
import { utworzFixturePptx, xmlSlajdu } from './fixturePptx'

Object.defineProperty(globalThis, 'DOMParser', { value: DOMParser, configurable: true })
Object.defineProperty(globalThis, 'XMLSerializer', { value: XMLSerializer, configurable: true })

function pole(id: number, akapity: string[]) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Tekst ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="500000" y="800000"/><a:ext cx="8000000" cy="2000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${akapity.join('')}</p:txBody></p:sp>`
}
const akapit = (tekst: string) => `<a:p><a:r><a:rPr lang="pl-PL" b="1"/><a:t>${tekst}</a:t></a:r></a:p>`

async function prezentacja(obiekty: string) {
  const archiwum = await JSZip.loadAsync(await utworzFixturePptx())
  archiwum.file('ppt/slides/slide3.xml', xmlSlajdu(obiekty))
  return otworzPptx(await archiwum.generateAsync({ type: 'arraybuffer' }))
}

const teksty = (model: Awaited<ReturnType<typeof prezentacja>>) => model.slajdy[0].obiekty.map((obiekt) => obiekt.tekst)

test('samotna kropka pod wierszami bez kropek jest usuwana (przypadek ze slajdu OZE)', async () => {
  const model = await prezentacja(pole(10, ['1. Wprowadzenie do procesu inwestycyjnego OZE', 'Omówienie różnych technologii OZE', 'Rola inwestora, dewelopera i administracji publicznej', '.'].map(akapit)))
  const wynik = await poprawSamotnaInterpunkcje(model)
  assert.deepEqual(teksty(wynik.model), ['1. Wprowadzenie do procesu inwestycyjnego OZE\nOmówienie różnych technologii OZE\nRola inwestora, dewelopera i administracji publicznej'])
  assert.deepEqual(wynik.wpisy.map((wpis) => wpis.akcja), ['usunięto'])
  assert.equal(wynik.zmienioneSlajdy, 1)
  assert.match(await wynik.model.archiwum.file(wynik.model.slajdy[0].czesc)!.async('string'), /b="1"/)
})

test('kropka jest przenoszona na koniec poprzedniego wiersza, gdy pozostałe wiersze też nią kończą', async () => {
  const model = await prezentacja(pole(10, ['Pierwsza myśl.', 'Druga myśl.', 'Trzecia myśl ', '.'].map(akapit)))
  const wynik = await poprawSamotnaInterpunkcje(model)
  assert.deepEqual(teksty(wynik.model), ['Pierwsza myśl.\nDruga myśl.\nTrzecia myśl.'])
  assert.deepEqual(wynik.wpisy.map((wpis) => wpis.akcja), ['przeniesiono'])
})

test('znak zapytania jest zawsze przenoszony, a znak po zakończonym wierszu usuwany', async () => {
  assert.equal(zaplanujSamotnyZnak('?', 'Czy to działa', ['Czy to działa']), 'przenies')
  assert.equal(zaplanujSamotnyZnak('.', 'Koniec.', ['Koniec.']), 'usun')
  assert.equal(zaplanujSamotnyZnak('.', 'Bez kropki', ['Bez kropki', 'Inny']), 'usun')
  assert.equal(zaplanujSamotnyZnak('.', null, ['Inny']), 'usun')
  const model = await prezentacja(pole(10, ['Czy to działa'].map(akapit).concat(akapit('?'))))
  assert.deepEqual(teksty((await poprawSamotnaInterpunkcje(model)).model), ['Czy to działa?'])
})

test('samotny znak po przerwaniu wiersza (a:br) jest usuwany razem z przerwaniem', async () => {
  const xml = '<a:p><a:r><a:t>Linia pierwsza</a:t></a:r><a:br/><a:r><a:t>Linia druga</a:t></a:r><a:br/><a:r><a:t>.</a:t></a:r></a:p>'
  const wynik = await poprawSamotnaInterpunkcje(await prezentacja(pole(10, [xml])))
  assert.deepEqual(teksty(wynik.model), ['Linia pierwsza\nLinia druga'])
  const zapis = await wynik.model.archiwum.file(wynik.model.slajdy[0].czesc)!.async('string')
  assert.equal((zapis.match(/<a:br\/>/g) ?? []).length, 1)
})

test('jedyna treść pola, zwykłe zdania i powtórne wywołanie nie zmieniają pakietu', async () => {
  const jedyny = await prezentacja(pole(10, [akapit('.')]))
  const wynikJedyny = await poprawSamotnaInterpunkcje(jedyny)
  assert.equal(wynikJedyny.model, jedyny)
  assert.deepEqual(wynikJedyny.wpisy.map((wpis) => wpis.akcja), ['pominięto'])

  const zwykly = await prezentacja(pole(10, [akapit('Zdanie kończy się kropką.'), akapit('Kolejne zdanie.')]))
  const wynikZwyklego = await poprawSamotnaInterpunkcje(zwykly)
  assert.equal(wynikZwyklego.model, zwykly)
  assert.equal(wynikZwyklego.wpisy.length, 0)

  const model = await prezentacja(pole(10, ['Tekst', '.'].map(akapit)))
  const poprawiony = await poprawSamotnaInterpunkcje(model)
  const ponownie = await poprawSamotnaInterpunkcje(poprawiony.model)
  assert.equal(ponownie.model, poprawiony.model)
  assert.equal(ponownie.wpisy.length, 0)
})

test('analiza nie zmienia modelu, a pozostałe części pakietu zostają bez zmian', async () => {
  const model = await prezentacja(pole(10, ['Tekst', '.'].map(akapit)))
  const oryginal = new Uint8Array(model.buforZrodlowy.slice(0))
  const analiza = await poprawSamotnaInterpunkcje(model, true)
  assert.equal(analiza.model, model)
  assert.equal(analiza.wpisy.length, 1)
  assert.deepEqual(new Uint8Array(model.buforZrodlowy), oryginal)
  const wynik = await poprawSamotnaInterpunkcje(model)
  assert.deepEqual(wynik.model.slajdy.map((slajd) => slajd.czesc), model.slajdy.map((slajd) => slajd.czesc))
  assert.deepEqual(await wynik.model.archiwum.file('ppt/media/image1.bin')!.async('uint8array'), await model.archiwum.file('ppt/media/image1.bin')!.async('uint8array'))
  assert.equal(wynik.model.archiwum.comment, model.archiwum.comment)
})
