import type { GeometriaPptx } from '../pptx/modelPptx'

type Kontekst = { getImageData: (x: number, y: number, szerokosc: number, wysokosc: number) => { data: ArrayLike<number> } }

const mediana = (liczby: number[]) => [...liczby].sort((a, b) => a - b)[Math.floor(liczby.length / 2)] ?? 255

/**
 * Kolor tła pod obiektem w wyrenderowanym obrazie: mediana punktów tuż przy krawędzi pola.
 * Służy do zakrycia starego tekstu, gdy nowy rysujemy na żywo nad przestarzałym PDF.
 */
export function probkujTlo(kontekst: Kontekst, szerokoscPlotna: number, wysokoscPlotna: number, geometria: GeometriaPptx, slajd: { szerokosc: number; wysokosc: number }) {
  const lewo = geometria.x / slajd.szerokosc * szerokoscPlotna
  const gora = geometria.y / slajd.wysokosc * wysokoscPlotna
  const prawo = lewo + geometria.cx / slajd.szerokosc * szerokoscPlotna
  const dol = gora + geometria.cy / slajd.wysokosc * wysokoscPlotna
  const ogranicz = (wartosc: number, maksimum: number) => Math.min(Math.max(Math.round(wartosc), 0), maksimum - 1)
  const wciecie = 2
  const xs = [lewo + wciecie, (lewo + prawo) / 2, prawo - wciecie, (3 * lewo + prawo) / 4, (lewo + 3 * prawo) / 4]
  const ys = [gora + wciecie, (gora + dol) / 2, dol - wciecie]
  const kanaly: number[][] = [[], [], []]
  for (const y of ys) for (const x of xs) {
    const piksel = kontekst.getImageData(ogranicz(x, szerokoscPlotna), ogranicz(y, wysokoscPlotna), 1, 1).data
    for (let kanal = 0; kanal < 3; kanal++) kanaly[kanal].push(piksel[kanal])
  }
  return `rgb(${kanaly.map(mediana).join(', ')})`
}
