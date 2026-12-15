export type TypIkonyPoprawiacza =
  | 'plik' | 'analiza' | 'poprawki' | 'druk' | 'uklad' | 'grafika' | 'dane' | 'interpunkcja'
  | 'gotowe' | 'pobierz' | 'usun' | 'szukaj'

const sciezki: Record<TypIkonyPoprawiacza, string[]> = {
  plik: ['M6 2h8l4 4v16H6z', 'M14 2v5h5', 'M12 18v-6', 'M9 14l3-3 3 3'],
  analiza: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14', 'M16.5 16.5L21 21', 'M8 11h6', 'M11 8v6'],
  poprawki: ['M4 20L15 9', 'M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z', 'M19 12l.7 1.3L21 14l-1.3.7L19 16l-.7-1.3L17 14l1.3-.7z'],
  druk: ['M7 8V3h10v5', 'M6 17H4v-7h16v7h-2', 'M7 14h10v7H7z'],
  uklad: ['M3 4h18v16H3z', 'M3 9h18', 'M9 9v11'],
  grafika: ['M3 4h18v16H3z', 'M3 16l5-5 4 4 3-3 6 6', 'M15 8h.01'],
  dane: ['M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z', 'M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6', 'M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6'],
  interpunkcja: ['M5 7h14', 'M5 12h9', 'M5 17h6', 'M18 18h.01'],
  gotowe: ['M5 12l4 4 10-10'],
  pobierz: ['M12 3v12', 'M7 11l5 5 5-5', 'M4 20h16'],
  usun: ['M5 7h14', 'M9 3h6', 'M6 7l1 14h10l1-14'],
  szukaj: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14', 'M16.5 16.5L21 21'],
}

/** Dekoracyjna ikona narzędzi poprawiacza; znaczenie przekazuje zawsze towarzyszący tekst. */
export default function IkonaPoprawiacza({ typ }: { typ: TypIkonyPoprawiacza }) {
  return (
    <svg aria-hidden="true" focusable="false" className="poprawiacz-ikona" fill="none" viewBox="0 0 24 24">
      {sciezki[typ].map((d) => <path d={d} key={d} />)}
    </svg>
  )
}

/** Nagłówek panelu: ikona, tytuł i jednozdaniowy opis, co panel robi. */
export function NaglowekPanelu({ id, ikona, tytul, opis }: { id: string; ikona: TypIkonyPoprawiacza; tytul: string; opis?: string }) {
  return (
    <header className="poprawiacz-panel__naglowek">
      <span className="poprawiacz-panel__ikona"><IkonaPoprawiacza typ={ikona} /></span>
      <div>
        <h2 id={id}>{tytul}</h2>
        {opis && <p className="narzedzia__opis">{opis}</p>}
      </div>
    </header>
  )
}
