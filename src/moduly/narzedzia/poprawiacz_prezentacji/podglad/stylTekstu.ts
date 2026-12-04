import type { GeometriaPptx, ObiektSlajdu } from '../pptx/modelPptx'
import { dzieckoXml, dzieciXml, potomkowieXml } from '../pptx/xmlPptx'

const EMU_NA_PUNKT = 12700

export type StylTekstu = {
  /** Rozmiar zapisany w pliku w EMU albo `null`, gdy dziedziczony z układu lub wzorca. */
  rozmiarEmu: number | null
  pogrubienie: boolean
  kursywa: boolean
  czcionka: string | null
  kolor: string | null
  wyrownanie: 'left' | 'center' | 'right' | 'justify'
  kotwica: 'flex-start' | 'center' | 'flex-end'
  wciecia: { l: number; g: number; p: number; d: number }
}

const wyrownania: Record<string, StylTekstu['wyrownanie']> = { l: 'left', ctr: 'center', r: 'right', just: 'justify' }
const kotwice: Record<string, StylTekstu['kotwica']> = { t: 'flex-start', ctr: 'center', b: 'flex-end' }
const czyWlaczone = (wartosc: string | null) => wartosc === '1' || wartosc === 'true'

/** Odczytuje z XML to, co wprost określa wygląd tekstu obiektu; dziedziczenia z wzorca nie rozwiązuje. */
export function odczytajStylTekstu(obiekt: ObiektSlajdu): StylTekstu {
  const element = obiekt.element
  const przebiegi = potomkowieXml(element, 'rPr')
  const domyslne = potomkowieXml(element, 'defRPr')
  const zRozmiarem = [...przebiegi, ...domyslne].find((wezel) => Number(wezel.getAttribute('sz')) > 0)
  const pierwszy = przebiegi[0]
  const wypelnienie = dzieckoXml(pierwszy, 'solidFill')
  const kolor = dzieckoXml(wypelnienie, 'srgbClr')?.getAttribute('val')
  const typ = dzieckoXml(pierwszy, 'latin')?.getAttribute('typeface')
  const wlasciwosci = potomkowieXml(element, 'bodyPr')[0]
  const liczba = (nazwa: string, domyslna: number) => {
    const wartosc = wlasciwosci?.getAttribute(nazwa)
    return wartosc !== null && wartosc !== undefined && Number.isFinite(Number(wartosc)) ? Number(wartosc) : domyslna
  }
  const akapit = potomkowieXml(element, 'pPr')[0] ?? dzieciXml(element).map((dziecko) => dzieckoXml(dziecko, 'pPr')).find(Boolean)
  return {
    rozmiarEmu: zRozmiarem ? Number(zRozmiarem.getAttribute('sz')) / 100 * EMU_NA_PUNKT : null,
    pogrubienie: czyWlaczone(pierwszy?.getAttribute('b') ?? null),
    kursywa: czyWlaczone(pierwszy?.getAttribute('i') ?? null),
    czcionka: typ && !typ.startsWith('+') ? typ : null,
    kolor: kolor && /^[0-9a-f]{6}$/i.test(kolor) ? `#${kolor}` : null,
    wyrownanie: wyrownania[akapit?.getAttribute('algn') ?? ''] ?? 'left',
    kotwica: kotwice[wlasciwosci?.getAttribute('anchor') ?? ''] ?? 'flex-start',
    wciecia: { l: liczba('lIns', 91440), g: liczba('tIns', 45720), p: liczba('rIns', 91440), d: liczba('bIns', 45720) },
  }
}

/**
 * Szacuje rozmiar czcionki, gdy plik go nie podaje: największy, przy którym dotychczasowy tekst
 * (ten widoczny w wyrenderowanym PDF) mieści się w polu. Dzięki temu nowy tekst ma podobną skalę.
 */
export function szacujRozmiarEmu(tekstPodstawy: string, geometria: GeometriaPptx, wciecia: StylTekstu['wciecia']) {
  if (!tekstPodstawy.trim()) return 18 * EMU_NA_PUNKT
  const szerokosc = Math.max(1, geometria.cx - wciecia.l - wciecia.p)
  const wysokosc = Math.max(1, geometria.cy - wciecia.g - wciecia.d)
  for (let punkty = 60; punkty >= 8; punkty--) {
    const rozmiar = punkty * EMU_NA_PUNKT
    const znakowWLinii = Math.max(1, Math.floor(szerokosc / (rozmiar * 0.5)))
    const linie = tekstPodstawy.split('\n').reduce((suma, wiersz) => suma + Math.max(1, Math.ceil(wiersz.length / znakowWLinii)), 0)
    if (linie * rozmiar * 1.2 <= wysokosc) return rozmiar
  }
  return 8 * EMU_NA_PUNKT
}

/** Czarny lub biały tekst zależnie od jasności tła (`rgb(r, g, b)` lub `#rrggbb`). */
export function kolorCzytelnyNaTle(tlo: string) {
  const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(tlo)
  const hex = /^#([0-9a-f]{6})$/i.exec(tlo)
  const [r, g, b] = rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
    : hex ? [0, 2, 4].map((poczatek) => parseInt(hex[1].slice(poczatek, poczatek + 2), 16)) : [255, 255, 255]
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45 ? '#ffffff' : '#1a1a1a'
}
