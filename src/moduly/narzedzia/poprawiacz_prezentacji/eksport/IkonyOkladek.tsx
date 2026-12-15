import type { OrientacjaOkladki } from '../operacje/okladkiSemper'

export type FormatPlikuOkladki = 'PDF' | 'PNG' | 'PPTX'

/** Kartka z zagiętym rogiem i opaską z nazwą formatu. Ikona jest dekoracyjna — nazwę przycisku niesie tekst. */
export function IkonaPlikuFormatu({ format }: { format: FormatPlikuOkladki }) {
  return <svg className={`poprawiacz-prezentacji__ikona-pliku poprawiacz-prezentacji__ikona-pliku--${format.toLowerCase()}`} viewBox="0 0 32 40" width="32" height="40" aria-hidden="true" focusable="false">
    <path d="M3 2h18l8 8v26a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" className="poprawiacz-prezentacji__ikona-kartka" />
    <path d="M21 2v6a2 2 0 0 0 2 2h6" className="poprawiacz-prezentacji__ikona-rog" />
    <rect x="0" y="21" width="32" height="12" rx="2" className="poprawiacz-prezentacji__ikona-opaska" />
    <text x="16" y="30.5" textAnchor="middle" className="poprawiacz-prezentacji__ikona-format">{format}</text>
  </svg>
}

/** Miniatura kształtu kartki A4 w danej orientacji. */
export function MiniaturaOrientacji({ orientacja }: { orientacja: OrientacjaOkladki }) {
  const pionowa = orientacja === 'pionowa'
  return <svg className="poprawiacz-prezentacji__miniatura-orientacji" viewBox="0 0 30 30" width="30" height="30" aria-hidden="true" focusable="false">
    <rect x={pionowa ? 7.5 : 1.5} y={pionowa ? 1.5 : 7.5} width={pionowa ? 15 : 27} height={pionowa ? 27 : 15} rx="1.5" />
  </svg>
}
