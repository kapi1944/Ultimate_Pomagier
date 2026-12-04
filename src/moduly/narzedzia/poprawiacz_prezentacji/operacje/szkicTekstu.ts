import type { ObiektSlajdu, SlajdPptx } from '../pptx/modelPptx'
import { dzieciXml, potomkowieXml, przestrzeniePptx } from '../pptx/xmlPptx'
import { czyEdytowalny } from './edycjaPrezentacji'
import { tozsamoscObiektu } from './porownaniePrezentacji'

/**
 * Szkic tekstu to zmiana jeszcze niezapisana w modelu PPTX: tożsamość obiektu → teksty kolejnych
 * elementów `a:t`. Podgląd rysuje szkic natychmiast, a zapis do modelu (z historią) następuje później.
 */
export type SzkicTekstu = Record<string, string[]>

type Segment = { indeks: number } | { separator: true }

export function fragmentyObiektu(obiekt: ObiektSlajdu): string[] {
  return potomkowieXml(obiekt.element, 't').map((fragment) => fragment.textContent ?? '')
}

export function czyMoznaEdytowacTekst(obiekt: ObiektSlajdu) {
  return Boolean(czyEdytowalny(obiekt)) && potomkowieXml(obiekt.element, 't').length > 0
}

/** Kolejność tekstów i separatorów (granica akapitu lub `a:br`) taka sama jak w odczycie obiektów slajdu. */
function odczytajSegmenty(element: Element): Segment[] {
  const indeksy = new Map(potomkowieXml(element, 't').map((fragment, indeks) => [fragment, indeks]))
  const segmenty: Segment[] = []
  potomkowieXml(element, 'p')
    .filter((akapit) => przestrzeniePptx.rysunek.includes(akapit.namespaceURI ?? ''))
    .forEach((akapit, numer) => {
      if (numer > 0) segmenty.push({ separator: true })
      for (const dziecko of dzieciXml(akapit)) {
        if (dziecko.localName === 'br') segmenty.push({ separator: true })
        else for (const tekst of potomkowieXml(dziecko, 't')) {
          const indeks = indeksy.get(tekst)
          if (indeks !== undefined) segmenty.push({ indeks })
        }
      }
    })
  return segmenty
}

export function zlozTekst(element: Element, fragmenty: string[]) {
  return odczytajSegmenty(element).map((segment) => 'separator' in segment ? '\n' : fragmenty[segment.indeks] ?? '').join('')
}

/**
 * Przenosi edycję całego tekstu obiektu na pojedyncze elementy `a:t`, zachowując akapity,
 * łamania i formatowanie przebiegów. Zmieniany jest zakres między wspólnym początkiem i końcem
 * starego oraz nowego tekstu; wstawiony tekst trafia do przebiegu, w którym zaczyna się zmiana.
 * Granice akapitów pozostają bez zmian — łączenie i dzielenie akapitów wymaga PowerPointa.
 */
export function obliczEdycjeWTekscie(element: Element, fragmenty: string[], nowyTekst: string): string[] | null {
  const segmenty = odczytajSegmenty(element)
  const stary = zlozTekst(element, fragmenty)
  if (stary === nowyTekst) return fragmenty
  let poczatek = 0
  while (poczatek < stary.length && poczatek < nowyTekst.length && stary[poczatek] === nowyTekst[poczatek]) poczatek++
  let koniec = 0
  const limit = Math.min(stary.length, nowyTekst.length) - poczatek
  while (koniec < limit && stary[stary.length - 1 - koniec] === nowyTekst[nowyTekst.length - 1 - koniec]) koniec++
  const usuniecieDo = stary.length - koniec
  const wstawiony = nowyTekst.slice(poczatek, nowyTekst.length - koniec).replace(/\r\n|\r|\n/g, ' ')

  const zakresy: { indeks: number; od: number; do: number }[] = []
  let pozycja = 0
  for (const segment of segmenty) {
    if ('separator' in segment) { pozycja += 1; continue }
    const dlugosc = (fragmenty[segment.indeks] ?? '').length
    zakresy.push({ indeks: segment.indeks, od: pozycja, do: pozycja + dlugosc }); pozycja += dlugosc
  }
  const cel = zakresy.find((zakres) => zakres.od < poczatek && poczatek <= zakres.do)
    ?? zakresy.find((zakres) => zakres.od === poczatek)
  if (!cel && wstawiony) return null

  const wynik = [...fragmenty]
  for (const zakres of zakresy) {
    const tekst = fragmenty[zakres.indeks] ?? ''
    const a = Math.min(Math.max(poczatek - zakres.od, 0), tekst.length)
    const b = Math.min(Math.max(usuniecieDo - zakres.od, 0), tekst.length)
    if (zakres === cel) wynik[zakres.indeks] = tekst.slice(0, a) + wstawiony + tekst.slice(b)
    else if (a < b) wynik[zakres.indeks] = tekst.slice(0, a) + tekst.slice(b)
  }
  return wynik
}

/** Slajd do podglądu: obiekty z szkicem mają tekst ze szkicu; pozostałe i elementy XML są współdzielone z modelem. */
export function nalozSzkicNaSlajd(slajd: SlajdPptx, szkic: SzkicTekstu): SlajdPptx {
  const przedrostek = `${slajd.czesc}#`
  if (!Object.keys(szkic).some((id) => id.startsWith(przedrostek))) return slajd
  return {
    ...slajd,
    obiekty: slajd.obiekty.map((obiekt) => {
      const id = tozsamoscObiektu(slajd, obiekt)
      const fragmenty = id ? szkic[id] : undefined
      return fragmenty ? { ...obiekt, tekst: zlozTekst(obiekt.element, fragmenty) } : obiekt
    }),
  }
}

/** Dodaje zmianę jednego fragmentu do szkicu; szkic identyczny z modelem znika. */
export function ustawFragmentSzkicu(szkic: SzkicTekstu, id: string, fragmentyModelu: string[], fragmenty: string[]): SzkicTekstu {
  const reszta = { ...szkic }
  delete reszta[id]
  const czyRowne = fragmenty.length === fragmentyModelu.length && fragmenty.every((tekst, indeks) => tekst === fragmentyModelu[indeks])
  return czyRowne ? reszta : { ...reszta, [id]: fragmenty }
}
