import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { SlajdPptx } from './pptx/modelPptx'
import type { MenedzerStronPdf } from './podglad/menedzerStronPdf'
import PodgladStrukturalny from './PodgladStrukturalny'

/** Miniatura z obrazu PDF; do czasu jego przygotowania (tylko dla slajdów w pobliżu) szkic obiektów. */
function MiniaturaSlajdu({ slajd, menedzer, czyBlisko }: { slajd: SlajdPptx; menedzer?: MenedzerStronPdf; czyBlisko: boolean }) {
  const plotno = useRef<HTMLCanvasElement>(null)
  const [gotowa, ustawGotowa] = useState(false)
  const czyGotowa = Boolean(menedzer) && gotowa
  useLayoutEffect(() => {
    if (!menedzer) return
    const rysuj = () => {
      const element = plotno.current
      const wynik = menedzer.najlepszy(slajd.numer)
      if (!element || !wynik) { ustawGotowa(false); return }
      const zrodlo = wynik.obraz as HTMLCanvasElement
      element.width = zrodlo.width; element.height = zrodlo.height
      element.getContext('2d')?.drawImage(zrodlo, 0, 0)
      ustawGotowa(true)
    }
    rysuj()
    return menedzer.subskrybuj(slajd.numer, rysuj)
  }, [menedzer, slajd.numer])
  return <span className="prezentacja-miniatura" style={{ aspectRatio: `${slajd.szerokosc}/${slajd.wysokosc}` }}>
    {menedzer && <canvas ref={plotno} hidden={!czyGotowa} aria-hidden="true" />}
    {!czyGotowa && czyBlisko && <PodgladStrukturalny slajd={slajd} problemy={[]} kontury={false} />}
  </span>
}

export default memo(MiniaturaSlajdu)
