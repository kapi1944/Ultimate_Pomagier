import type { ObiektSlajdu, SlajdPptx } from '../pptx/modelPptx'
import { mapaTozsamosci } from '../operacje/porownaniePrezentacji'

export type ZywyObiekt = { id: string; tekstPodstawy: string }
export type ZmianyPodgladu = {
  /** `tekst` — różni się wyłącznie treść; `inne` — także układ lub formatowanie; `brak` — slajd zgodny z PDF. */
  rodzaj: 'brak' | 'tekst' | 'inne'
  zywe: ZywyObiekt[]
}

const podpisy = new WeakMap<Document, string>()

/** Zserializowany slajd bez treści i atrybutów `a:t` (edycja dodaje `xml:space`): równość oznacza, że zmieniły się najwyżej teksty. */
function podpisBezTekstu(dokument: Document) {
  let podpis = podpisy.get(dokument)
  if (podpis === undefined) {
    podpis = new XMLSerializer().serializeToString(dokument).replace(/<((?:[\w-]+:)?t)(?:\s[^>]*)?>[^<]*<\/(?:[\w-]+:)?t>/g, '<$1></$1>')
    podpisy.set(dokument, podpis)
  }
  return podpis
}

/**
 * Porównuje slajd z modelu, z którego powstał wyświetlany PDF (`podstawa`), z slajdem bieżącym
 * (z modelu i szkicu). Obiekty ze zmienionym tekstem są rysowane na żywo nad obrazem PDF,
 * dopóki lokalny renderer nie dostarczy nowego PDF.
 */
export function ustalZmianyPodgladu(podstawa: SlajdPptx | undefined, biezacy: SlajdPptx): ZmianyPodgladu {
  if (!podstawa) return { rodzaj: 'brak', zywe: [] }
  const stare = mapaTozsamosci(podstawa)
  const zywe: ZywyObiekt[] = []
  for (const [id, obiekty] of mapaTozsamosci(biezacy)) {
    const poprzednie: ObiektSlajdu | undefined = stare.get(id)?.[0]
    if (obiekty.length !== 1 || stare.get(id)?.length !== 1 || !poprzednie) continue
    if (poprzednie.tekst !== obiekty[0].tekst) zywe.push({ id, tekstPodstawy: poprzednie.tekst })
  }
  const czyInne = podstawa.dokument !== biezacy.dokument && podpisBezTekstu(podstawa.dokument) !== podpisBezTekstu(biezacy.dokument)
  return { rodzaj: czyInne ? 'inne' : zywe.length ? 'tekst' : 'brak', zywe }
}
