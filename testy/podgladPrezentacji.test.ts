import assert from 'node:assert/strict'
import test from 'node:test'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'
import { utworzFixturePptx, xmlSlajdu, przestrzenPrezentacji, przestrzenRysunku } from './fixturePptx'
import { otworzPptx } from '../src/moduly/narzedzia/poprawiacz_prezentacji/pptx/otworzPptx'
import { utworzSlajd } from '../src/moduly/narzedzia/poprawiacz_prezentacji/pptx/slajdyPptx'
import { parsujXmlPptx } from '../src/moduly/narzedzia/poprawiacz_prezentacji/pptx/xmlPptx'
import { edytujSlajd } from '../src/moduly/narzedzia/poprawiacz_prezentacji/operacje/edycjaPrezentacji'
import { tozsamoscObiektu } from '../src/moduly/narzedzia/poprawiacz_prezentacji/operacje/porownaniePrezentacji'
import { fragmentyObiektu, nalozSzkicNaSlajd, obliczEdycjeWTekscie, zlozTekst } from '../src/moduly/narzedzia/poprawiacz_prezentacji/operacje/szkicTekstu'
import { poczatkowyStanPoprawiacza, type DanePoprawiacza } from '../src/moduly/narzedzia/poprawiacz_prezentacji/modele/stanPoprawiacza'
import { MenedzerStronPdf, oknoSasiadow, type ZrodloStronPdf } from '../src/moduly/narzedzia/poprawiacz_prezentacji/podglad/menedzerStronPdf'
import { dodajRender, przytnijRendery } from '../src/moduly/narzedzia/poprawiacz_prezentacji/podglad/renderyPodgladu'
import { ustalZmianyPodgladu } from '../src/moduly/narzedzia/poprawiacz_prezentacji/podglad/zmianyPodgladu'
import { kolorCzytelnyNaTle, odczytajStylTekstu, szacujRozmiarEmu } from '../src/moduly/narzedzia/poprawiacz_prezentacji/podglad/stylTekstu'
import { probkujTlo } from '../src/moduly/narzedzia/poprawiacz_prezentacji/podglad/probkaTla'
import { sasiedniWidoczny, widoczneIndeksySlajdow, wyznaczSlajdyDoKontroli } from '../src/moduly/narzedzia/poprawiacz_prezentacji/operacje/slajdyDoKontroli'
import type { RoznicaPrezentacji } from '../src/moduly/narzedzia/poprawiacz_prezentacji/operacje/porownaniePrezentacji'
import { ZarzadcaSzkicuTekstu } from '../src/moduly/narzedzia/poprawiacz_prezentacji/podglad/zarzadcaSzkicuTekstu'

Object.defineProperty(globalThis, 'DOMParser', { value: DOMParser, configurable: true })
Object.defineProperty(globalThis, 'XMLSerializer', { value: XMLSerializer, configurable: true })

const dwaAkapity = `<p:sp xmlns:p="${przestrzenPrezentacji}" xmlns:a="${przestrzenRysunku}"><p:nvSpPr><p:cNvPr id="2" name="Tytuł"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="100000" y="100000"/><a:ext cx="4000000" cy="1000000"/></a:xfrm><a:prstGeom prst="rect"/></p:spPr><p:txBody><a:bodyPr anchor="ctr" lIns="10000"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="2000" b="1" i="1"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill><a:latin typeface="Georgia"/></a:rPr><a:t>Ala </a:t></a:r><a:r><a:t>ma kota</a:t></a:r></a:p><a:p><a:r><a:t>Drugi akapit</a:t></a:r></a:p></p:txBody></p:sp>`

function slajdZTytulem() {
  const dokument = parsujXmlPptx(xmlSlajdu(dwaAkapity), 'slajd.xml')
  const slajd = utworzSlajd(dokument, 'ppt/slides/slide1.xml', 1, 10000000, 6000000)
  return { slajd, obiekt: slajd.obiekty[0] }
}

test('edycja całego tekstu trafia do właściwego przebiegu i zachowuje akapity', () => {
  const { obiekt } = slajdZTytulem()
  const fragmenty = fragmentyObiektu(obiekt)
  assert.deepEqual(fragmenty, ['Ala ', 'ma kota', 'Drugi akapit'])
  assert.equal(zlozTekst(obiekt.element, fragmenty), 'Ala ma kota\nDrugi akapit')
  assert.deepEqual(obliczEdycjeWTekscie(obiekt.element, fragmenty, 'Ala ma psa\nDrugi akapit'), ['Ala ', 'ma psa', 'Drugi akapit'])
  assert.deepEqual(obliczEdycjeWTekscie(obiekt.element, fragmenty, 'Ala X ma kota\nDrugi akapit'), ['Ala X ', 'ma kota', 'Drugi akapit'])
  assert.deepEqual(obliczEdycjeWTekscie(obiekt.element, fragmenty, 'Ala ma kota\nDrugi'), ['Ala ', 'ma kota', 'Drugi'])
  assert.deepEqual(obliczEdycjeWTekscie(obiekt.element, fragmenty, 'Nowy'), ['Nowy', '', ''])
})

test('edycja nie łączy ani nie dzieli akapitów, a wklejony podział wiersza staje się spacją', () => {
  const { obiekt } = slajdZTytulem()
  const fragmenty = fragmentyObiektu(obiekt)
  assert.deepEqual(obliczEdycjeWTekscie(obiekt.element, fragmenty, 'Ala ma kotaDrugi akapit'), fragmenty)
  assert.deepEqual(obliczEdycjeWTekscie(obiekt.element, fragmenty, 'Ala ma\nkota\nDrugi akapit'), ['Ala ', 'ma kota', 'Drugi akapit'])
  assert.equal(obliczEdycjeWTekscie(obiekt.element, fragmenty, 'Ala ma kota\nDrugi akapit'), fragmenty)
})

test('szkic nakłada tekst tylko na obiekty slajdu, których dotyczy', () => {
  const { slajd, obiekt } = slajdZTytulem()
  const id = tozsamoscObiektu(slajd, obiekt)!
  assert.equal(nalozSzkicNaSlajd(slajd, {}), slajd)
  assert.equal(nalozSzkicNaSlajd(slajd, { 'inna/czesc.xml#9': ['x'] }), slajd)
  const podglad = nalozSzkicNaSlajd(slajd, { [id]: ['Ala ', 'ma psa', 'Drugi akapit'] })
  assert.equal(podglad.obiekty[0].tekst, 'Ala ma psa\nDrugi akapit')
  assert.equal(slajd.obiekty[0].tekst, 'Ala ma kota\nDrugi akapit')
  assert.equal(podglad.obiekty[0].element, obiekt.element)
})

test('styl tekstu pochodzi z XML, a rozmiar bez wpisu jest szacowany do pola', () => {
  const { obiekt } = slajdZTytulem()
  const styl = odczytajStylTekstu(obiekt)
  assert.equal(styl.rozmiarEmu, 20 * 12700)
  assert.deepEqual([styl.pogrubienie, styl.kursywa, styl.czcionka, styl.kolor, styl.wyrownanie, styl.kotwica], [true, true, 'Georgia', '#FF0000', 'center', 'center'])
  assert.equal(styl.wciecia.l, 10000)
  const male = szacujRozmiarEmu('Krótki tytuł', { x: 0, y: 0, cx: 6000000, cy: 400000 }, styl.wciecia)
  const duze = szacujRozmiarEmu('Krótki tytuł', { x: 0, y: 0, cx: 6000000, cy: 2000000 }, styl.wciecia)
  assert.ok(male < duze)
  assert.equal(szacujRozmiarEmu('', { x: 0, y: 0, cx: 1, cy: 1 }, styl.wciecia), 18 * 12700)
  assert.equal(kolorCzytelnyNaTle('rgb(250, 250, 250)'), '#1a1a1a')
  assert.equal(kolorCzytelnyNaTle('rgb(10, 20, 30)'), '#ffffff')
})

test('próbkowanie tła zwraca medianę punktów przy krawędzi pola', () => {
  const odczyty: [number, number][] = []
  const kontekst = { getImageData: (x: number, y: number) => { odczyty.push([x, y]); return { data: odczyty.length % 5 === 0 ? [0, 0, 0, 255] : [200, 210, 220, 255] } } }
  const tlo = probkujTlo(kontekst, 1000, 500, { x: 1000000, y: 500000, cx: 2000000, cy: 1000000 }, { szerokosc: 10000000, wysokosc: 5000000 })
  assert.equal(tlo, 'rgb(200, 210, 220)')
  assert.ok(odczyty.every(([x, y]) => x >= 100 && x <= 300 && y >= 50 && y <= 150))
})

test('zmiana tekstu daje obiekt rysowany na żywo, a zmiana układu oznacza podgląd przestarzały', async () => {
  const model = await otworzPptx(await utworzFixturePptx())
  const slajd = model.slajdy[0]
  const id = tozsamoscObiektu(slajd, slajd.obiekty[3])!
  assert.deepEqual(ustalZmianyPodgladu(slajd, slajd), { rodzaj: 'brak', zywe: [] })
  const poTekscie = await edytujSlajd(model, slajd, [{ id, fragment: { indeks: 0, tekst: 'Zmieniony' } }])
  const zmianaTekstu = ustalZmianyPodgladu(slajd, poTekscie.slajdy[0])
  assert.equal(zmianaTekstu.rodzaj, 'tekst')
  assert.deepEqual(zmianaTekstu.zywe, [{ id, tekstPodstawy: 'Rok 2026' }])
  const poUkladzie = await edytujSlajd(model, slajd, [{ id, fragment: { indeks: 0, tekst: 'Zmieniony' }, geometria: { x: 8000000, y: 5400000, cx: 600000, cy: 300000 } }])
  assert.equal(ustalZmianyPodgladu(slajd, poUkladzie.slajdy[0]).rodzaj, 'inne')
  const zeSzkicu = ustalZmianyPodgladu(slajd, nalozSzkicNaSlajd(slajd, { [id]: ['Szkic'] }))
  assert.equal(zeSzkicu.rodzaj, 'tekst')
  assert.equal(zeSzkicu.zywe[0].id, id)
})

test('po edycji zostaje najświeższy poprzedni render, a nowy render bieżącej wersji go zastępuje', () => {
  const oryginal = { nazwa: 'oryginal' }, v1 = { nazwa: 'v1' }, v2 = { nazwa: 'v2' }, v3 = { nazwa: 'v3' }
  const numery = new Map<object, number>([[oryginal, 1], [v1, 2], [v2, 3], [v3, 4]])
  const kontekst = (biezacy: object) => ({ biezacy, oryginal, numer: (model: object) => numery.get(model) ?? -1 })
  const render = (model: object) => ({ model, id: Math.random() })
  const rOryginal = render(oryginal), rV1 = render(v1)
  assert.deepEqual(przytnijRendery([rOryginal, rV1], kontekst(v2)), [rOryginal, rV1])
  let rendery = dodajRender([rOryginal, rV1], render(v2), kontekst(v2))
  assert.deepEqual(rendery.map((wpis) => wpis.model), [oryginal, v2])
  const rV3 = render(v3)
  rendery = dodajRender(rendery, rV3, kontekst(v3))
  assert.deepEqual(rendery.map((wpis) => wpis.model), [oryginal, v3])
  const spozniony = dodajRender(rendery, render(v1), kontekst(v3))
  assert.equal(spozniony, rendery)
  const starszyJakoPrzestarzaly = dodajRender([rOryginal], render(v1), kontekst(v3))
  assert.deepEqual(starszyJakoPrzestarzaly.map((wpis) => wpis.model), [oryginal, v1])
})

function zrodloTestowe(liczbaStron: number, opcje: { blad?: number; brama?: (numer: number, szerokosc: number) => Promise<void> } = {}) {
  const wywolania: { numer: number; szerokosc: number }[] = []
  let zamkniete = false
  const zrodlo: ZrodloStronPdf = {
    liczbaStron,
    renderuj: async (numer, szerokosc, sygnal) => {
      wywolania.push({ numer, szerokosc })
      await opcje.brama?.(numer, szerokosc)
      sygnal.throwIfAborted()
      if (opcje.blad === numer) throw new Error(`Błąd strony ${numer}`)
      return { width: szerokosc, height: Math.round(szerokosc * 9 / 16) }
    },
    zamknij: () => { zamkniete = true },
  }
  return { zrodlo, wywolania, czyZamkniete: () => zamkniete }
}

test('menedżer stron: najpierw bieżący slajd, potem sąsiedzi, na końcu miniatury wszystkich', async () => {
  const { zrodlo, wywolania } = zrodloTestowe(30)
  const menedzer = new MenedzerStronPdf(async () => zrodlo, { oddajSterowanie: () => Promise.resolve() })
  menedzer.ustawBiezacy(15)
  await menedzer.gdyBezczynny()
  assert.deepEqual(wywolania.slice(0, 5), [{ numer: 15, szerokosc: 800 }, { numer: 16, szerokosc: 800 }, { numer: 14, szerokosc: 800 }, { numer: 17, szerokosc: 800 }, { numer: 13, szerokosc: 800 }])
  const szybkie = wywolania.filter((wywolanie) => wywolanie.szerokosc === 800)
  assert.equal(szybkie.length, 2 * oknoSasiadow + 1)
  assert.deepEqual(wywolania.slice(szybkie.length).map((wywolanie) => wywolanie.szerokosc), Array(30).fill(240))
  assert.equal(menedzer.najlepszy(15)?.poziom, 'szybki')
  assert.equal(menedzer.najlepszy(1)?.poziom, 'mini')
  assert.equal(menedzer.najlepszy(30)?.poziom, 'mini')
})

test('menedżer stron: pełna rozdzielczość dopiero na żądanie i tylko dla bieżącego slajdu', async () => {
  const { zrodlo, wywolania } = zrodloTestowe(5)
  const menedzer = new MenedzerStronPdf(async () => zrodlo, { oddajSterowanie: () => Promise.resolve() })
  menedzer.ustawBiezacy(2)
  await menedzer.gdyBezczynny()
  assert.ok(!wywolania.some((wywolanie) => wywolanie.szerokosc === 1600))
  menedzer.zazadajPelny(2)
  await menedzer.gdyBezczynny()
  assert.deepEqual(wywolania.filter((wywolanie) => wywolanie.szerokosc === 1600), [{ numer: 2, szerokosc: 1600 }])
  assert.equal(menedzer.najlepszy(2)?.poziom, 'pelny')
  menedzer.ustawBiezacy(3)
  menedzer.zazadajPelny(2)
  await menedzer.gdyBezczynny()
  assert.equal(menedzer.najlepszy(3)?.poziom, 'szybki')
})

test('menedżer stron: zmiana slajdu w trakcie renderu przerywa daleką pracę i przestawia kolejność', async () => {
  let odblokuj: (() => void) | undefined
  const { zrodlo, wywolania } = zrodloTestowe(60, { brama: (numer, szerokosc) => numer === 1 && szerokosc === 800 && !odblokuj ? new Promise<void>((rozwiaz) => { odblokuj = rozwiaz }) : Promise.resolve() })
  const menedzer = new MenedzerStronPdf(async () => zrodlo, { oddajSterowanie: () => Promise.resolve() })
  menedzer.ustawBiezacy(1)
  while (!odblokuj) await new Promise((rozwiaz) => setTimeout(rozwiaz, 2))
  menedzer.ustawBiezacy(50)
  odblokuj?.()
  await menedzer.gdyBezczynny()
  assert.deepEqual(wywolania.slice(0, 2), [{ numer: 1, szerokosc: 800 }, { numer: 50, szerokosc: 800 }])
  assert.equal(menedzer.najlepszy(50)?.poziom, 'szybki')
  assert.equal(menedzer.najlepszy(1)?.poziom, 'mini')
})

test('menedżer stron: limit szybkich obrazów usuwa najdalsze, błąd pojedynczej strony i zamknięcie dokumentu', async () => {
  const { zrodlo, czyZamkniete } = zrodloTestowe(40, { blad: 4 })
  const menedzer = new MenedzerStronPdf(async () => zrodlo, { oddajSterowanie: () => Promise.resolve(), limitSzybki: 15 })
  let powiadomienia = 0
  menedzer.subskrybuj(5, () => { powiadomienia++ })
  menedzer.ustawBiezacy(5)
  await menedzer.gdyBezczynny()
  assert.ok(powiadomienia >= 1)
  assert.equal(menedzer.blad(4), 'Błąd strony 4')
  assert.equal(menedzer.blad(5), null)
  assert.equal(menedzer.najlepszy(5)?.poziom, 'szybki')
  menedzer.ustawBiezacy(30)
  await menedzer.gdyBezczynny()
  const szybkich = Array.from({ length: 40 }, (_, indeks) => menedzer.najlepszy(indeks + 1)?.poziom).filter((poziom) => poziom === 'szybki').length
  assert.ok(szybkich <= 15)
  assert.equal(menedzer.najlepszy(30)?.poziom, 'szybki')
  assert.equal(menedzer.najlepszy(33)?.poziom, 'szybki')
  assert.equal(menedzer.najlepszy(5)?.poziom, 'mini')
  menedzer.zniszcz()
  await Promise.resolve()
  assert.equal(czyZamkniete(), true)
  assert.equal(menedzer.najlepszy(5), null)
})

test('menedżer stron: błąd otwarcia dokumentu jest dostępny dla każdego slajdu', async () => {
  const menedzer = new MenedzerStronPdf(async () => { throw new Error('Uszkodzony PDF') }, { oddajSterowanie: () => Promise.resolve() })
  menedzer.ustawBiezacy(1)
  await menedzer.gdyBezczynny()
  assert.equal(menedzer.blad(1), 'Uszkodzony PDF')
  assert.equal(menedzer.blad(7), 'Uszkodzony PDF')
})

async function przygotujZarzadce(opcje: { operacjaWToku?: () => boolean; opoznienieZapisu?: () => Promise<void> } = {}) {
  const model = await otworzPptx(await utworzFixturePptx())
  const slajd = model.slajdy[0]
  const id = tozsamoscObiektu(slajd, slajd.obiekty[3])!
  let dane: DanePoprawiacza = { ...poczatkowyStanPoprawiacza, model, oryginal: model }
  const zapisy: { nazwa: string; tylkoTekst?: boolean; tekst: string }[] = []
  const bledy: string[] = []
  const zarzadca = new ZarzadcaSzkicuTekstu({
    pobierzDane: () => dane,
    zapisz: async (nowy, nazwa, parametry) => {
      await opcje.opoznienieZapisu?.()
      dane = { ...dane, model: nowy }
      zapisy.push({ nazwa, tylkoTekst: parametry?.tylkoTekst, tekst: nowy.slajdy[0].obiekty[3].tekst })
    },
    zglosBlad: (opis) => bledy.push(opis),
    czyOperacjaWToku: opcje.operacjaWToku ?? (() => false),
  }, 15)
  return { zarzadca, id, zapisy, bledy, model: () => dane.model! }
}

test('szkic tekstu: wpisy są widoczne od razu, a zapis w modelu to jeden wpis „Edycja tekstu”', async () => {
  const { zarzadca, id, zapisy, bledy, model } = await przygotujZarzadce()
  zarzadca.zmienFragment(id, 0, 'A')
  zarzadca.zmienFragment(id, 0, 'AB')
  assert.deepEqual(zarzadca.pobierz(), { [id]: ['AB'] })
  assert.equal(model().slajdy[0].obiekty[3].tekst, 'Rok 2026')
  await new Promise((rozwiaz) => setTimeout(rozwiaz, 60))
  assert.deepEqual(zapisy, [{ nazwa: 'Edycja tekstu', tylkoTekst: true, tekst: 'AB' }])
  assert.deepEqual(zarzadca.pobierz(), {})
  assert.deepEqual(bledy, [])
  zarzadca.zmienFragment(id, 0, 'AB')
  assert.deepEqual(zarzadca.pobierz(), {}, 'szkic zgodny z modelem znika')
})

test('szkic tekstu: anulowanie wraca do tekstu z modelu, a edycja całego tekstu trafia do przebiegów', async () => {
  const { zarzadca, id, zapisy } = await przygotujZarzadce()
  zarzadca.zmienCalyTekst(id, 'Rok 2027')
  assert.deepEqual(zarzadca.pobierz(), { [id]: ['Rok 2027'] })
  zarzadca.anuluj(id)
  await zarzadca.zatwierdz(true)
  assert.deepEqual(zapisy, [])
  zarzadca.zmienCalyTekst(id, 'Rok 2028')
  await zarzadca.zatwierdz(true)
  assert.equal(zapisy.length, 1)
  assert.equal(zapisy[0].tekst, 'Rok 2028')
})

test('szkic tekstu: tekst wpisany w trakcie zapisu nie ginie i trafia do kolejnego zapisu', async () => {
  let odblokuj: (() => void) | undefined
  let pierwszy = true
  const { zarzadca, id, zapisy } = await przygotujZarzadce({ opoznienieZapisu: () => pierwszy ? (pierwszy = false, new Promise<void>((rozwiaz) => { odblokuj = rozwiaz })) : Promise.resolve() })
  zarzadca.zmienFragment(id, 0, 'AB')
  const zapis = zarzadca.zatwierdz(true)
  while (!odblokuj) await new Promise((rozwiaz) => setTimeout(rozwiaz, 2))
  zarzadca.zmienFragment(id, 0, 'ABCD')
  odblokuj?.()
  await zapis
  assert.deepEqual(zarzadca.pobierz(), { [id]: ['ABCD'] })
  await new Promise((rozwiaz) => setTimeout(rozwiaz, 80))
  assert.deepEqual(zapisy.map((zapisany) => zapisany.tekst), ['AB', 'ABCD'])
  assert.deepEqual(zarzadca.pobierz(), {})
})

test('szkic tekstu: zapis w tle ustępuje innej operacji, ale zapis wymuszony ją wyprzedza', async () => {
  let wToku = true
  const { zarzadca, id, zapisy } = await przygotujZarzadce({ operacjaWToku: () => wToku })
  zarzadca.zmienFragment(id, 0, 'X')
  await new Promise((rozwiaz) => setTimeout(rozwiaz, 50))
  assert.deepEqual(zapisy, [])
  assert.deepEqual(zarzadca.pobierz(), { [id]: ['X'] })
  await zarzadca.zatwierdz(true)
  assert.equal(zapisy.length, 1)
  wToku = false
  zarzadca.zatrzymajStoper()
})

test('tryb skupienia: do kontroli trafiają slajdy z problemami, uwagami układu, niejasnymi zmianami i uwagami renderera', () => {
  const roznica = (slajd: number, typ: RoznicaPrezentacji['typ'], id: string) => ({ id, slajd, czesc: `s${slajd}`, tozsamosc: null, nazwa: 'Obiekt', typ, przed: '', po: '' }) as RoznicaPrezentacji
  const wynik = wyznaczSlajdyDoKontroli({
    problemy: [{ id: 'p', opis: 'Obcy górny pasek', numerSlajdu: 3, czesc: 's3', kluczObiektu: 'k', typ: 'GÓRNY_PASEK' }],
    uwagiUkladu: [{ numerSlajdu: 5, obiekt: '2', opis: 'Obiekt wychodzi poza slajd.' }],
    roznice: [roznica(7, 'Niejednoznaczny', 'a'), roznica(8, 'Tekst', 'b'), roznica(9, 'Tekst', 'c'), roznica(10, 'Położenie', 'd'), roznica(11, 'Tekst', 'e')],
    statusRoznicy: (zmiana) => ({ b: 'Zmiana poprawna', c: 'Wymaga kontroli', d: 'Problem' } as Record<string, string>)[zmiana.id],
    uwagiRenderu: ["Slajd 4: tekst w obiekcie 'Title 1' moze wychodzic poza pole.", 'PDF wczytano ręcznie.', "Slajd 3: tekst w obiekcie 'X' moze wychodzic poza pole."],
  })
  assert.deepEqual([...wynik.keys()].sort((a, b) => a - b), [3, 4, 5, 7, 9, 10])
  assert.deepEqual(wynik.get(3), ['Obcy górny pasek', "tekst w obiekcie 'X' moze wychodzic poza pole."])
  assert.equal(wynik.has(8), false, 'zmiana oceniona jako poprawna nie czyni slajdu niepewnym')
  assert.equal(wynik.has(11), false, 'zmiana, której użytkownik nie oznaczył, nie jest niepewna')
})

test('tryb skupienia: widoczne tylko slajdy do kontroli oraz bieżący, nawigacja pomija ukryte', () => {
  const doKontroli = new Map([[3, ['x']], [10, ['y']], [500, ['z']]])
  assert.equal(widoczneIndeksySlajdow(800, null, 0).length, 800)
  const widoczne = widoczneIndeksySlajdow(800, doKontroli, 40)
  assert.deepEqual(widoczne, [2, 9, 40, 499])
  assert.equal(sasiedniWidoczny(widoczne, 9, 1), 40)
  assert.equal(sasiedniWidoczny(widoczne, 40, -1), 9)
  assert.equal(sasiedniWidoczny(widoczne, 499, 1), null)
  assert.equal(sasiedniWidoczny(widoczne, 2, -1), null)
  assert.deepEqual(widoczneIndeksySlajdow(5, new Map(), 2), [2], 'gdy nic nie wymaga uwagi, zostaje tylko bieżący slajd')
})
