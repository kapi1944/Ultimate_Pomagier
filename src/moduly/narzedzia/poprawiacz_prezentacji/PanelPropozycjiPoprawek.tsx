import type { PropozycjaPoprawki } from './operacje/propozycjePoprawek'

type Wlasciwosci = {
  propozycje: PropozycjaPoprawki[]
  wdrozone: ReadonlySet<string>
  czyZajety: boolean
  otworzSlajd: (numer: number) => void
  przelacz: (propozycja: PropozycjaPoprawki, czyWdrozona: boolean) => void
}

/** Lista propozycji poprawek wykrytych w oryginale; każdą można wdrożyć i cofnąć niezależnie od pozostałych. */
export default function PanelPropozycjiPoprawek({ propozycje, wdrozone, czyZajety, otworzSlajd, przelacz }: Wlasciwosci) {
  return <section className="prezentacja-propozycje" aria-labelledby="prezentacja-propozycje-tytul">
    <h3 id="prezentacja-propozycje-tytul">Propozycje poprawek ({wdrozone.size} z {propozycje.length} wdrożonych)</h3>
    {!propozycje.length ? <p>Nie wykryto propozycji poprawek.</p> : <ul className="prezentacja-propozycje__lista">
      {propozycje.map((propozycja) => {
        const czyWdrozona = wdrozone.has(propozycja.id)
        const opis = `Slajd ${propozycja.problem.numerSlajdu}: ${propozycja.problem.opis}`
        return <li key={propozycja.id} data-wdrozona={czyWdrozona || undefined}>
          <button type="button" className="prezentacja-propozycje__opis" onClick={() => otworzSlajd(propozycja.problem.numerSlajdu)}>{opis}</button>
          <span className="prezentacja-propozycje__stan">{czyWdrozona ? 'Wdrożona' : 'Niewdrożona'}</span>
          <button type="button" aria-label={`${czyWdrozona ? 'Przywróć' : 'Wdróż'} poprawkę — ${opis}`} disabled={czyZajety || !propozycja.tozsamosc}
            title={propozycja.tozsamosc ? undefined : 'Obiektu nie da się pewnie wskazać. Użyj przycisku „Zastosuj poprawki”.'}
            onClick={() => przelacz(propozycja, czyWdrozona)}>{czyWdrozona ? 'Przywróć' : 'Wdróż'}</button>
        </li>
      })}
    </ul>}
  </section>
}
