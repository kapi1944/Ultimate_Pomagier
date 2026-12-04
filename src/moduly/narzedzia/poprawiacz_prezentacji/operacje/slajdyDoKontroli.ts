import type { ProblemPrezentacji } from '../modele/modelPrezentacji'
import type { UwagaUkladu } from '../analiza/analizujUklad'
import type { RoznicaPrezentacji } from './porownaniePrezentacji'

export type WejscieKontroli = {
  problemy: ProblemPrezentacji[]
  uwagiUkladu: UwagaUkladu[]
  roznice: RoznicaPrezentacji[]
  /** Status ustawiony przez użytkownika albo `undefined`, gdy zmiany jeszcze nie oceniał. */
  statusRoznicy: (roznica: RoznicaPrezentacji) => string | undefined
  /** Uwagi lokalnego renderera w postaci „Slajd N: …”. */
  uwagiRenderu: string[]
}

/**
 * Slajdy niepewne lub wymagające poprawek: numer slajdu → powody. Slajd bez wpisu uznajemy za
 * poprawny. Zmiany wprowadzone przez użytkownika nie czynią slajdu „niepewnym”, dopóki sam
 * nie oznaczy ich jako problem lub wymagające kontroli.
 */
export function wyznaczSlajdyDoKontroli({ problemy, uwagiUkladu, roznice, statusRoznicy, uwagiRenderu }: WejscieKontroli) {
  const wynik = new Map<number, string[]>()
  const dodaj = (numer: number, powod: string) => {
    const powody = wynik.get(numer) ?? []
    if (!powody.includes(powod)) powody.push(powod)
    wynik.set(numer, powody)
  }
  for (const problem of problemy) dodaj(problem.numerSlajdu, problem.opis)
  for (const uwaga of uwagiUkladu) dodaj(uwaga.numerSlajdu, uwaga.opis)
  for (const roznica of roznice) {
    if (roznica.typ === 'Niejednoznaczny') { dodaj(roznica.slajd, 'Niejednoznaczna zmiana — wymaga kontroli'); continue }
    const status = statusRoznicy(roznica)
    if (status === 'Problem' || status === 'Wymaga kontroli' || status === 'Niejednoznaczna') dodaj(roznica.slajd, `Zmiana oznaczona do kontroli: ${roznica.typ}`)
  }
  for (const uwaga of uwagiRenderu) {
    const dopasowanie = /^Slajd (\d+):\s*(.+)$/.exec(uwaga)
    if (dopasowanie) dodaj(Number(dopasowanie[1]), dopasowanie[2])
  }
  return wynik
}

/** Indeksy (od 0) slajdów widocznych w widoku: wszystkie albo tylko do kontroli. Slajd bieżący zawsze zostaje. */
export function widoczneIndeksySlajdow(liczbaSlajdow: number, doKontroli: ReadonlyMap<number, unknown> | null, biezacy: number) {
  const wszystkie = Array.from({ length: liczbaSlajdow }, (_, indeks) => indeks)
  return doKontroli ? wszystkie.filter((indeks) => doKontroli.has(indeks + 1) || indeks === biezacy) : wszystkie
}

/** Najbliższy widoczny slajd w danym kierunku albo `null`, gdy bieżący jest ostatnim (pierwszym). */
export function sasiedniWidoczny(widoczne: number[], biezacy: number, kierunek: 1 | -1) {
  return kierunek === 1 ? widoczne.find((indeks) => indeks > biezacy) ?? null : [...widoczne].reverse().find((indeks) => indeks < biezacy) ?? null
}
