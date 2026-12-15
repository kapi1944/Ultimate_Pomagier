import type { ModelPptx } from '../pptx/modelPptx'
import { otworzPptx } from '../pptx/otworzPptx'
import { dzieckoXml, dzieciXml, potomkowieXml } from '../pptx/xmlPptx'
import { zapiszZmianyPptx } from '../pptx/zmianyPptx'

export type AkcjaSamotnejInterpunkcji = 'przeniesiono' | 'usunięto' | 'pominięto'

export type WpisSamotnejInterpunkcji = {
  slajd: number
  obiekt: string
  znak: string
  akcja: AkcjaSamotnejInterpunkcji
  opis: string
}

export type WynikSamotnejInterpunkcji = {
  model: ModelPptx
  wpisy: WpisSamotnejInterpunkcji[]
  zmienioneSlajdy: number
}

type Wiersz = {
  akapit: Element
  /** Przerwanie wiersza (`a:br`) poprzedzające ten wiersz wewnątrz akapitu. */
  przerwanie: Element | null
  elementy: Element[]
  tekst: string
  /** Wiersz zawiera pola lub inne elementy, których nie wolno przekształcać. */
  czyZlozony: boolean
}

const ZNAKI_KONCOWE = /[.,;:!?…]$/
const SAMOTNY_ZNAK = /^(?:[.,;:!?…]|\.{3})$/
/** Znaki niosące sens zdania — przenosimy je zawsze, nigdy nie traktujemy jako zbędnych. */
const ZNAKI_ZNACZACE = new Set(['!', '?', '…', '...', ':'])

export function czySamotnyZnakInterpunkcyjny(tekst: string) {
  return SAMOTNY_ZNAK.test(tekst.trim())
}

function wierszeAkapitu(akapit: Element): Wiersz[] {
  const wiersze: Wiersz[] = []
  let biezacy: Wiersz = { akapit, przerwanie: null, elementy: [], tekst: '', czyZlozony: false }
  for (const element of dzieciXml(akapit)) {
    if (['pPr', 'endParaRPr'].includes(element.localName)) continue
    if (element.localName === 'br') {
      wiersze.push(biezacy)
      biezacy = { akapit, przerwanie: element, elementy: [], tekst: '', czyZlozony: false }
      continue
    }
    biezacy.elementy.push(element)
    if (element.localName === 'r') biezacy.tekst += potomkowieXml(element, 't').map((t) => t.textContent ?? '').join('')
    else biezacy.czyZlozony = true
  }
  wiersze.push(biezacy)
  return wiersze
}

function wierszeTekstu(poleTekstowe: Element): Wiersz[] {
  return dzieciXml(poleTekstowe, 'p').flatMap(wierszeAkapitu)
}

function usunWiersz(wiersze: Wiersz[], indeks: number) {
  const wiersz = wiersze[indeks]
  const pozostale = wiersze.filter((pozycja) => pozycja.akapit === wiersz.akapit)
  if (pozostale.length === 1) {
    wiersz.akapit.parentNode?.removeChild(wiersz.akapit)
    return
  }
  for (const element of wiersz.elementy) element.parentNode?.removeChild(element)
  // Pierwszy wiersz akapitu nie ma własnego przerwania — usuwamy to, które go od następnego oddziela.
  const przerwanie = wiersz.przerwanie ?? pozostale[pozostale.indexOf(wiersz) + 1]?.przerwanie
  przerwanie?.parentNode?.removeChild(przerwanie)
}

function dopiszDoPoprzedniego(poprzedni: Wiersz, znak: string) {
  const ostatni = poprzedni.elementy[poprzedni.elementy.length - 1]
  if (!ostatni || ostatni.localName !== 'r') return false
  const teksty = potomkowieXml(ostatni, 't')
  const t = teksty[teksty.length - 1]
  if (!t) return false
  t.textContent = (t.textContent ?? '').trimEnd() + znak
  return true
}

/**
 * Decyzja dla samotnego znaku: przenieść go na koniec poprzedniego wiersza albo usunąć.
 * Znaki znaczące (`!`, `?`, `…`, `:`) są przenoszone; `.`, `,` i `;` tylko wtedy, gdy pozostałe
 * wiersze pola również nimi się kończą — w przeciwnym razie są zbędnym śladem po formatowaniu.
 */
export function zaplanujSamotnyZnak(znak: string, poprzedni: string | null, inne: string[]): 'przenies' | 'usun' {
  if (poprzedni === null || !poprzedni.trim() || ZNAKI_KONCOWE.test(poprzedni.trimEnd())) return 'usun'
  if (ZNAKI_ZNACZACE.has(znak)) return 'przenies'
  const niepuste = inne.filter((tekst) => tekst.trim())
  const konczace = niepuste.filter((tekst) => tekst.trimEnd().endsWith(znak)).length
  return konczace > 0 && konczace * 2 >= niepuste.length ? 'przenies' : 'usun'
}

function popraw(poleTekstowe: Element, slajd: number, obiekt: string, wpisy: WpisSamotnejInterpunkcji[]) {
  // Pominięte wiersze leżą zawsze przed kolejnymi usunięciami, więc ich indeksy pozostają stabilne.
  const pominiete = new Set<number>()
  for (let zabezpieczenie = 0; zabezpieczenie < 200; zabezpieczenie++) {
    const wiersze = wierszeTekstu(poleTekstowe)
    const indeks = wiersze.findIndex((wiersz, i) => !pominiete.has(i) && !wiersz.czyZlozony && czySamotnyZnakInterpunkcyjny(wiersz.tekst))
    if (indeks < 0) return
    const wiersz = wiersze[indeks]
    const znak = wiersz.tekst.trim()
    const inne = wiersze.filter((pozycja, i) => i !== indeks && !czySamotnyZnakInterpunkcyjny(pozycja.tekst))
    if (!inne.some((pozycja) => pozycja.tekst.trim())) {
      // Samotny znak jest jedyną treścią pola — nie ma czego poprawiać bez utraty pola.
      pominiete.add(indeks)
      wpisy.push({ slajd, obiekt, znak, akcja: 'pominięto', opis: 'Samotny znak jest jedyną treścią pola — pozostawiono bez zmian.' })
      continue
    }
    const poprzedni = indeks > 0 ? wiersze[indeks - 1] : null
    const decyzja = zaplanujSamotnyZnak(znak, poprzedni?.tekst ?? null, inne.map((pozycja) => pozycja.tekst))
    if (decyzja === 'przenies' && poprzedni) {
      if (poprzedni.czyZlozony || !dopiszDoPoprzedniego(poprzedni, znak)) {
        pominiete.add(indeks)
        wpisy.push({ slajd, obiekt, znak, akcja: 'pominięto', opis: 'Poprzedni wiersz zawiera pole lub nietypowy element — sprawdź ręcznie.' })
        continue
      }
      usunWiersz(wiersze, indeks)
      wpisy.push({ slajd, obiekt, znak, akcja: 'przeniesiono', opis: 'Znak dopisano na końcu poprzedniego wiersza.' })
    } else {
      usunWiersz(wiersze, indeks)
      wpisy.push({ slajd, obiekt, znak, akcja: 'usunięto', opis: 'Samotny znak usunięto; poprzedni wiersz nie wymaga zakończenia.' })
    }
  }
}

/**
 * Wykrywa samotne znaki interpunkcyjne w osobnym akapicie lub wierszu (np. kropka pod listą)
 * i usuwa je albo przenosi na koniec poprzedniego wiersza. Zwraca ten sam model, gdy nic się nie zmieniło.
 * Z `czyTylkoAnaliza` nie modyfikuje pakietu — zwraca wyłącznie listę wykrytych miejsc.
 */
export async function poprawSamotnaInterpunkcje(model: ModelPptx, czyTylkoAnaliza = false): Promise<WynikSamotnejInterpunkcji> {
  const kopia = await otworzPptx(model.buforZrodlowy)
  const zmiany = new Map<string, Document>()
  const wpisy: WpisSamotnejInterpunkcji[] = []
  const slajdyZeZmiana = new Set<number>()
  for (const slajd of kopia.slajdy) {
    const przed = new XMLSerializer().serializeToString(slajd.dokument)
    for (const obiekt of slajd.obiekty) {
      if (obiekt.typ !== 'ksztalt') continue
      const poleTekstowe = dzieckoXml(obiekt.element, 'txBody')
      if (!poleTekstowe) continue
      const liczbaWpisow = wpisy.length
      popraw(poleTekstowe, slajd.numer, obiekt.nazwa || obiekt.id, wpisy)
      if (wpisy.slice(liczbaWpisow).some((wpis) => wpis.akcja !== 'pominięto')) slajdyZeZmiana.add(slajd.numer)
    }
    if (przed !== new XMLSerializer().serializeToString(slajd.dokument)) zmiany.set(slajd.czesc, slajd.dokument)
  }
  if (czyTylkoAnaliza || !zmiany.size) return { model, wpisy, zmienioneSlajdy: czyTylkoAnaliza ? slajdyZeZmiana.size : 0 }
  const wynik = await zapiszZmianyPptx(kopia, zmiany)
  if (wynik.slajdy.length !== model.slajdy.length || wynik.slajdy.some((slajd, indeks) => slajd.czesc !== model.slajdy[indeks].czesc)) {
    throw new Error('Zmieniła się kolejność slajdów. Nie zapisano wyniku.')
  }
  return { model: wynik, wpisy, zmienioneSlajdy: zmiany.size }
}
