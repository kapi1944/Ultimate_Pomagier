/**
 * Które wyrenderowane PDF-y zachować. Obok PDF oryginału trzymamy jeden PDF bieżącej wersji
 * albo, gdy ten dopiero powstaje, najświeższy starszy PDF. Dzięki temu po edycji podgląd nie znika:
 * użytkownik widzi poprzedni render z naniesionymi na żywo zmianami, aż przyjdzie nowy.
 */
export type KontekstRenderow = { biezacy: object | null; oryginal: object | null; numer: (model: object) => number }

export function przytnijRendery<T extends { model: object }>(rendery: T[], { oryginal, numer }: KontekstRenderow): T[] {
  const pozostale = rendery.filter((render) => render.model !== oryginal)
  const najswiezszy = pozostale.reduce<T | undefined>((wynik, render) => !wynik || numer(render.model) > numer(wynik.model) ? render : wynik, undefined)
  return [...rendery.filter((render) => render.model === oryginal), ...(najswiezszy ? [najswiezszy] : [])]
}

export function dodajRender<T extends { model: object }>(obecne: T[], nowy: T, kontekst: KontekstRenderow): T[] {
  const { biezacy, oryginal, numer } = kontekst
  const bezNowego = obecne.filter((render) => render.model !== nowy.model)
  if (nowy.model === oryginal) return [...bezNowego, nowy]
  if (nowy.model === biezacy) return [...bezNowego.filter((render) => render.model === oryginal), nowy]
  if (bezNowego.some((render) => render.model === biezacy)) return obecne
  const przestarzaly = bezNowego.find((render) => render.model !== oryginal && render.model !== biezacy)
  if (przestarzaly && numer(przestarzaly.model) > numer(nowy.model)) return obecne
  return [...bezNowego.filter((render) => render.model === oryginal || render.model === biezacy), nowy]
}
