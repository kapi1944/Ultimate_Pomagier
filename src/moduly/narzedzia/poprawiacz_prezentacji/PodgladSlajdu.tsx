import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { GeometriaPptx, SlajdPptx } from './pptx/modelPptx'
import type { ProblemPrezentacji } from './modele/modelPrezentacji'
import PodgladStrukturalny, { type EdycjaTekstu, type ZywyObiektPodgladu } from './PodgladStrukturalny'
import type { MenedzerStronPdf } from './podglad/menedzerStronPdf'
import { ustalZmianyPodgladu } from './podglad/zmianyPodgladu'
import { probkujTlo } from './podglad/probkaTla'
import { tozsamoscObiektu } from './operacje/porownaniePrezentacji'

const bezTla = new Map<string, string>()
const czyRowneMapy = (a: Map<string, string>, b: Map<string, string>) => a.size === b.size && [...a].every(([klucz, wartosc]) => b.get(klucz) === wartosc)

/**
 * Slajd = obraz strony PDF (jeśli jest) + warstwa interaktywna. Obraz pochodzi z menedżera stron,
 * który zawsze ma pod ręką coś do pokazania (miniaturę lub wersję szybką), więc przy szybkim
 * przeglądaniu nie ma chwili z samym szkicem obiektów. `podstawa` to slajd z modelu, z którego
 * powstał pokazywany PDF; różnice tekstu względem niego są rysowane na żywo nad obrazem.
 */
export default function PodgladSlajdu({ slajd, problemy, menedzer, podstawa, zaznaczenie = [], podswietlenia = [], kolor, kontury, marginesy, siatka, wybierz, przesun, edycjaTekstu }: {
  slajd: SlajdPptx; problemy: ProblemPrezentacji[]; menedzer?: MenedzerStronPdf; podstawa?: SlajdPptx
  zaznaczenie?: string[]; podswietlenia?: string[]; kolor: string; kontury: boolean; marginesy: boolean; siatka?: boolean
  wybierz?: (id: string, wiele: boolean) => void; przesun?: (id: string, geometria: GeometriaPptx) => void; edycjaTekstu?: EdycjaTekstu
}) {
  const plotno = useRef<HTMLCanvasElement>(null)
  const [gotowy, ustawGotowy] = useState(false)
  const czyGotowy = Boolean(menedzer) && gotowy
  const [opisBledu, ustawOpisBledu] = useState('')
  const [wersjaObrazu, ustawWersjeObrazu] = useState(0)
  const [tla, ustawTla] = useState(bezTla)
  const zmiany = useMemo(() => menedzer ? ustalZmianyPodgladu(podstawa, slajd) : { rodzaj: 'brak' as const, zywe: [] }, [menedzer, podstawa, slajd])

  useLayoutEffect(() => {
    if (!menedzer) return
    const rysuj = () => {
      const element = plotno.current
      if (!element) return
      const wynik = menedzer.najlepszy(slajd.numer)
      if (!wynik) { ustawGotowy(false); ustawOpisBledu(menedzer.blad(slajd.numer) ?? ''); return }
      const zrodlo = wynik.obraz as HTMLCanvasElement
      if (element.width !== zrodlo.width || element.height !== zrodlo.height) { element.width = zrodlo.width; element.height = zrodlo.height }
      element.getContext('2d')?.drawImage(zrodlo, 0, 0)
      ustawGotowy(true); ustawOpisBledu(''); ustawWersjeObrazu((wersja) => wersja + 1)
    }
    menedzer.ustawBiezacy(slajd.numer)
    rysuj()
    const rezygnacja = menedzer.subskrybuj(slajd.numer, rysuj)
    // Pełna rozdzielczość tylko dla slajdu, na którym użytkownik się zatrzymał — przy przeglądaniu wystarcza wersja szybka.
    const stoper = window.setTimeout(() => menedzer.zazadajPelny(slajd.numer), 160)
    return () => { rezygnacja(); window.clearTimeout(stoper) }
  }, [menedzer, slajd.numer])

  useLayoutEffect(() => {
    const element = plotno.current
    const kontekst = czyGotowy && zmiany.zywe.length ? element?.getContext('2d') : null
    if (!element || !kontekst) { ustawTla((poprzednie) => poprzednie.size ? bezTla : poprzednie); return }
    const mapa = new Map<string, string>()
    for (const zywy of zmiany.zywe) {
      const obiekt = slajd.obiekty.find((kandydat) => tozsamoscObiektu(slajd, kandydat) === zywy.id)
      if (obiekt?.geometria) mapa.set(zywy.id, probkujTlo(kontekst, element.width, element.height, obiekt.geometria, slajd))
    }
    ustawTla((poprzednie) => czyRowneMapy(poprzednie, mapa) ? poprzednie : mapa)
  }, [czyGotowy, wersjaObrazu, zmiany, slajd])

  const zywe = useMemo(() => new Map<string, ZywyObiektPodgladu>(zmiany.zywe.map((zywy) => [zywy.id, { tlo: tla.get(zywy.id) ?? '#ffffff', tekstPodstawy: zywy.tekstPodstawy }])), [zmiany, tla])
  return <div className="prezentacja-podglad" style={{ aspectRatio: `${slajd.szerokosc}/${slajd.wysokosc}` }}>
    {menedzer && <canvas ref={plotno} hidden={!czyGotowy} aria-label={`Wierny podgląd slajdu ${slajd.numer}`} />}
    <PodgladStrukturalny slajd={slajd} problemy={problemy} czyNakladka={czyGotowy} zaznaczenie={zaznaczenie}
      podswietlenia={podswietlenia} kolor={kolor} kontury={kontury} marginesy={marginesy} siatka={siatka} wybierz={wybierz} przesun={przesun}
      zywe={czyGotowy ? zywe : undefined} edycjaTekstu={edycjaTekstu} />
    {opisBledu ? <p className="prezentacja-podglad__komunikat" role="alert">{opisBledu}</p>
      : menedzer && !czyGotowy ? <p className="prezentacja-podglad__komunikat" role="status">Renderowanie slajdu…</p>
        : czyGotowy && zmiany.rodzaj !== 'brak' && <p className="prezentacja-podglad__odswiezanie" role="status">Podgląd na żywo — dokładny render jest odświeżany</p>}
  </div>
}
