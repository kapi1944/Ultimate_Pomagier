import type { ProblemPrezentacji } from '../modele/modelPrezentacji'
import type { ModelPptx } from '../pptx/modelPptx'
import { analizujPrezentacje } from '../analiza/analizujPrezentacje'
import { mapaTozsamosci, tozsamoscObiektu } from './porownaniePrezentacji'

/** Propozycja poprawki wykryta w oryginale. Stan wdrożenia wynika z porównania z bieżącym modelem. */
export type PropozycjaPoprawki = {
  id: string
  problem: ProblemPrezentacji
  /** Stabilna tożsamość obiektu (cNvPr), a nie pozycja w drzewie; `null`, gdy obiektu nie da się pewnie wskazać. */
  tozsamosc: string | null
}

export function wyznaczPropozycje(oryginal: ModelPptx): PropozycjaPoprawki[] {
  return analizujPrezentacje(oryginal).problemy.map((problem) => {
    const slajd = oryginal.slajdy.find((pozycja) => pozycja.czesc === problem.czesc)
    const obiekt = slajd?.obiekty.find((pozycja) => pozycja.klucz === problem.kluczObiektu)
    return { id: problem.id, problem, tozsamosc: slajd && obiekt ? tozsamoscObiektu(slajd, obiekt) : null }
  })
}

/** Poprawka jest wdrożona, gdy obiekt z propozycji nie istnieje już w bieżącej wersji slajdu. */
export function czyPropozycjaWdrozona(propozycja: PropozycjaPoprawki, aktualny: ModelPptx): boolean {
  if (!propozycja.tozsamosc) return false
  const slajd = aktualny.slajdy.find((pozycja) => pozycja.czesc === propozycja.problem.czesc)
  return Boolean(slajd) && !mapaTozsamosci(slajd!).has(propozycja.tozsamosc)
}

/** Zbiór wdrożonych propozycji liczony jedną mapą tożsamości na slajd. */
export function wdrozonePropozycje(propozycje: PropozycjaPoprawki[], aktualny: ModelPptx): Set<string> {
  const mapy = new Map<string, Map<string, unknown>>()
  const wynik = new Set<string>()
  for (const propozycja of propozycje) {
    if (!propozycja.tozsamosc) continue
    const czesc = propozycja.problem.czesc
    if (!mapy.has(czesc)) {
      const slajd = aktualny.slajdy.find((pozycja) => pozycja.czesc === czesc)
      if (!slajd) continue
      mapy.set(czesc, mapaTozsamosci(slajd))
    }
    if (!mapy.get(czesc)!.has(propozycja.tozsamosc)) wynik.add(propozycja.id)
  }
  return wynik
}
