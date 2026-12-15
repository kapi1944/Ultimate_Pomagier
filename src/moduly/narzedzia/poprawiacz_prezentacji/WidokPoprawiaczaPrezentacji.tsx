import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import IkonaMenu from '../../../aplikacja/menu/IkonaMenu'
import { poczatkowyStanPoprawiacza, zmienStanPoprawiacza, type AkcjaPoprawiacza } from './modele/stanPoprawiacza'
import type { OperacjaPrezentacji } from './modele/modelPrezentacji'
import { otworzPptx } from './pptx/otworzPptx'
import { analizujPrezentacje } from './analiza/analizujPrezentacje'
import { zastosujPoprawki } from './operacje/zastosujPoprawki'
import { pobierzKopiePptx, zapiszPptx } from './pptx/zapiszPptx'
import TrybyPrezentacji, { type RenderPodgladu } from './TrybyPrezentacji'
import type { ModelPptx } from './pptx/modelPptx'
import { odtworzTransakcje, utworzTransakcje } from './operacje/historiaPrezentacji'
import IkonaPoprawiacza, { NaglowekPanelu, type TypIkonyPoprawiacza } from './IkonaPoprawiacza'
import PanelAnalizy from './analiza/PanelAnalizy'
import PanelPrzygotowania from './PanelPrzygotowania'
import PanelEksportu from './eksport/PanelEksportu'
import { pusteDaneOkladki } from './operacje/mapowanieDanych'
import { dodajRender, przytnijRendery, type KontekstRenderow } from './podglad/renderyPodgladu'
import './poprawiaczPrezentacji.css'

const operacjePoczatkowe: OperacjaPrezentacji[] = [
  { id: 'GÓRNY_PASEK', nazwa: 'Usuń obcy górny pasek', czyWybrana: true },
  { id: 'NUMERACJA', nazwa: 'Usuń obcą numerację', czyWybrana: true },
]

export default function WidokPoprawiaczaPrezentacji() {
  const [dane, wyslijBezposrednio] = useReducer(zmienStanPoprawiacza, poczatkowyStanPoprawiacza)
  // Najnowszy stan dostępny od razu po akcji: zapisy w tle (np. tekstu) nie mogą czytać nieaktualnego modelu z domknięcia.
  const daneRef = useRef(poczatkowyStanPoprawiacza)
  const [numeryModeli] = useState(() => new WeakMap<ModelPptx, number>())
  const licznikModeli = useRef(0)
  const wyslijAkcje = useCallback((akcja: AkcjaPoprawiacza) => {
    daneRef.current = zmienStanPoprawiacza(daneRef.current, akcja)
    if ('model' in akcja && !numeryModeli.has(akcja.model)) numeryModeli.set(akcja.model, ++licznikModeli.current)
    wyslijBezposrednio(akcja)
  }, [numeryModeli])
  const kontekstRenderow = useCallback((): KontekstRenderow => ({
    biezacy: daneRef.current.model, oryginal: daneRef.current.oryginal, numer: (model) => numeryModeli.get(model as ModelPptx) ?? -1,
  }), [numeryModeli])
  const [czyPrzeciagany, ustawCzyPrzeciagany] = useState(false)
  const [operacje, ustawOperacje] = useState(operacjePoczatkowe)
  const [rendery, ustawRendery] = useState<RenderPodgladu[]>([])
  const [czyPotwierdzenie, ustawCzyPotwierdzenie] = useState(false)
  const [kopia, ustawKopie] = useState<{ plik: Blob; nazwa: string } | null>(null)
  const [czyPrzygotowanie, ustawCzyPrzygotowanie] = useState(false)
  const [daneOkladki, ustawDaneOkladki] = useState(pusteDaneOkladki)
  const polePliku = useRef<HTMLInputElement>(null)
  const modal = useRef<HTMLDialogElement>(null)
  const operacjaWToku = useRef(false)
  const numerRenderu = useRef(0)
  const czyZajety = czyPrzygotowanie || dane.stan === 'ANALIZOWANIE' || dane.stan === 'MODYFIKOWANIE'
  const wybrane = operacje.filter((operacja) => operacja.czyWybrana).map((operacja) => operacja.id)
  const trafienia = dane.analiza?.problemy.filter((problem) => wybrane.includes(problem.typ)) ?? []
  const numerySlajdow = [...new Set(trafienia.map((problem) => problem.numerSlajdu))]
  const etap = dane.stan === 'GOTOWE' ? 3 : dane.stan === 'ANALIZOWANIE' ? 1 : dane.analiza ? 2 : 0

  useEffect(() => {
    if (czyPotwierdzenie) modal.current?.showModal()
    else modal.current?.close()
  }, [czyPotwierdzenie])

  function wybierzPliki(pliki: File[]) {
    if (operacjaWToku.current || czyZajety) return
    const kolejnyStan = zmienStanPoprawiacza(dane, { typ: 'WYBIERZ_PLIK', pliki })
    wyslijAkcje({ typ: 'WYBIERZ_PLIK', pliki })
    if (!kolejnyStan.blad) {
      wyslijAkcje({ typ: 'SLAJD', indeks: 0 })
      ustawKopie(null)
      ustawRendery([])
      ustawOperacje(operacjePoczatkowe)
    }
  }

  async function zapiszOperacje(model: ModelPptx, nazwa: string, opcje?: { tylkoTekst?: boolean }) {
    const przed = daneRef.current.model
    if (!przed) return
    const transakcja = await utworzTransakcje(przed, model, nazwa)
    wyslijAkcje({ typ: 'ZAPISZ_OPERACJE', model, analiza: analizujPrezentacje(model), transakcja, tylkoTekst: opcje?.tylkoTekst })
    ustawKopie(null)
    // Poprzedni render zostaje jako przestarzały podgląd do czasu przyjścia nowego.
    ustawRendery((obecne) => przytnijRendery(obecne, kontekstRenderow()))
  }

  async function zmienHistorie(kierunek: 'przed' | 'po') {
    const biezace = daneRef.current
    if (!biezace.model || operacjaWToku.current || czyZajety) return
    const transakcja = (kierunek === 'przed' ? biezace.historia : biezace.ponawianie).at(-1)
    if (!transakcja) return
    operacjaWToku.current = true; ustawCzyPrzygotowanie(true)
    try {
      const model = await odtworzTransakcje(biezace.model, transakcja, kierunek)
      wyslijAkcje({ typ: 'HISTORIA', model, analiza: analizujPrezentacje(model), kierunek })
      ustawKopie(null)
      ustawRendery((obecne) => przytnijRendery(obecne, kontekstRenderow()))
    } catch (blad) { wyslijAkcje({ typ: 'BLAD', blad: blad instanceof Error ? blad.message : 'Błąd historii.' }) }
    finally { operacjaWToku.current = false; ustawCzyPrzygotowanie(false) }
  }

  const odbierzRender = useCallback((render: RenderPodgladu) => {
    const { model, oryginal, rewizja } = daneRef.current
    // Render starszej wersji, który skończył się po kolejnej edycji, nadal jest lepszy niż brak obrazu.
    if (render.model !== model && render.model !== oryginal && !numeryModeli.has(render.model)) return
    const klucz = ++numerRenderu.current
    ustawRendery((obecne) => dodajRender(obecne, { ...render, klucz }, kontekstRenderow()))
    if (render.model === model) wyslijAkcje({ typ: 'RENDER', rewizja })
  }, [kontekstRenderow, numeryModeli, wyslijAkcje])

  async function analizuj() {
    if (!dane.prezentacja || operacjaWToku.current) return
    operacjaWToku.current = true
    wyslijAkcje({ typ: 'ROZPOCZNIJ_ANALIZE' })
    try {
      if (dane.model) {
        wyslijAkcje({ typ: 'ZAKONCZ_ANALIZE', model: dane.model, analiza: analizujPrezentacje(dane.model) })
        return
      }
      const model = await otworzPptx(await dane.prezentacja.plik.arrayBuffer())
      wyslijAkcje({ typ: 'ZAKONCZ_ANALIZE', model, analiza: analizujPrezentacje(model) })
      ustawKopie(null)
      wyslijAkcje({ typ: 'SLAJD', indeks: 0 })
    } catch (blad) {
      wyslijAkcje({ typ: 'BLAD', blad: blad instanceof Error ? blad.message : 'Nie udało się przeanalizować PPTX.' })
    } finally { operacjaWToku.current = false }
  }

  async function popraw() {
    ustawCzyPotwierdzenie(false)
    if (!dane.model || !dane.prezentacja || operacjaWToku.current) return
    operacjaWToku.current = true
    wyslijAkcje({ typ: 'ROZPOCZNIJ_POPRAWKI' })
    try {
      const wynik = await zastosujPoprawki(dane.model, wybrane)
      const plik = await zapiszPptx(wynik.model)
      ustawKopie({ plik, nazwa: dane.prezentacja.nazwa })
      const transakcja = await utworzTransakcje(dane.model, wynik.model, 'Automatyczne poprawki')
      wyslijAkcje({ typ: 'ZAPISZ_OPERACJE', model: wynik.model, analiza: analizujPrezentacje(wynik.model), transakcja, raport: wynik.raport })
    } catch (blad) {
      wyslijAkcje({ typ: 'BLAD', blad: blad instanceof Error ? blad.message : 'Nie udało się zastosować poprawek.' })
    } finally { operacjaWToku.current = false }
  }

  return (
    <section className="narzedzia poprawiacz-prezentacji" data-stan={dane.stan} aria-busy={czyZajety}>
      <header className="narzedzia__naglowek">
        <h1>Poprawiacz prezentacji</h1>
        <p>Analizuj, poprawiaj i przygotowuj prezentacje PowerPoint zgodnie ze standardami SEMPER.</p>
      </header>
      <ol className="poprawiacz-prezentacji__etapy" aria-label="Etapy pracy z prezentacją">
        {([['PLIK', 'plik'], ['ANALIZA', 'analiza'], ['POPRAWKI', 'poprawki'], ['PRZYGOTOWANIE DO DRUKU', 'druk']] as [string, TypIkonyPoprawiacza][]).map(([nazwa, ikona], indeks) => (
          <li key={nazwa} aria-current={indeks === etap ? 'step' : undefined} data-ukonczony={indeks < etap || undefined}>
            <span className="poprawiacz-prezentacji__numer-etapu" aria-hidden="true">{indeks < etap ? <IkonaPoprawiacza typ="gotowe" /> : indeks + 1}</span>
            <IkonaPoprawiacza typ={ikona} /> {nazwa}
            {indeks < etap && <span className="poprawiacz-sr">(ukończony)</span>}
          </li>
        ))}
      </ol>
      {dane.blad && <p role="alert">{dane.blad}</p>}
      {czyZajety && <p role="status">{dane.stan === 'ANALIZOWANIE' ? 'Analizowanie prezentacji…' : 'Stosowanie i weryfikacja poprawek…'}</p>}
      {dane.model && <TrybyPrezentacji dane={dane} wyslij={wyslijAkcje} zapisz={zapiszOperacje} historia={(kierunek) => void zmienHistorie(kierunek)} czyZajety={czyZajety} ustawZajety={ustawCzyPrzygotowanie} rendery={rendery} odbierzRender={odbierzRender} pobierzDane={() => daneRef.current} />}
      <div className="poprawiacz-prezentacji__uklad poprawiacz-prezentacji__uklad--przygotowanie">
        <div className="poprawiacz-prezentacji__lewy-panel">
          <section className="narzedzia__panel" aria-labelledby="poprawiacz-plik">
            <NaglowekPanelu id="poprawiacz-plik" ikona="plik" tytul="Plik prezentacji" opis="Krok 1: wskaż PPTX, następnie uruchom analizę." />
            <div className={czyPrzeciagany ? 'poprawiacz-prezentacji__plik poprawiacz-prezentacji__plik--przeciagany' : 'poprawiacz-prezentacji__plik'}
              onDragOver={(zdarzenie) => { zdarzenie.preventDefault(); if (!czyZajety) ustawCzyPrzeciagany(true) }}
              onDragLeave={(zdarzenie) => {
                if (!(zdarzenie.relatedTarget instanceof Node) || !zdarzenie.currentTarget.contains(zdarzenie.relatedTarget)) ustawCzyPrzeciagany(false)
              }}
              onDrop={(zdarzenie) => { zdarzenie.preventDefault(); ustawCzyPrzeciagany(false); wybierzPliki(Array.from(zdarzenie.dataTransfer.files)) }}>
              <IkonaMenu typ="prezentacja" />
              <strong>Przeciągnij tutaj plik PPTX</strong>
              <input ref={polePliku} type="file" accept=".pptx" aria-label="Wybierz plik prezentacji PPTX" hidden disabled={czyZajety}
                onChange={(zdarzenie) => {
                  const pliki = Array.from(zdarzenie.currentTarget.files ?? [])
                  if (pliki.length) wybierzPliki(pliki)
                  zdarzenie.currentTarget.value = ''
                }} />
              <button type="button" disabled={czyZajety} onClick={() => polePliku.current?.click()}>Wybierz PPTX</button>
            </div>
            {dane.prezentacja && <div className="poprawiacz-prezentacji__wybrany-plik" aria-live="polite">
              <strong>{dane.prezentacja.nazwa}</strong><span>{dane.prezentacja.rozmiar.toLocaleString('pl-PL')} B</span>
              <button type="button" disabled={czyZajety} onClick={() => { wyslijAkcje({ typ: 'USUN_PLIK' }); ustawKopie(null); ustawRendery([]); wyslijAkcje({ typ: 'SLAJD', indeks: 0 }) }}><IkonaPoprawiacza typ="usun" />Usuń plik</button>
            </div>}
            <p className="narzedzia__opis">Przetwarzanie odbywa się lokalnie. Oryginalny plik na dysku pozostaje bez zmian.</p>
            <button type="button" className="poprawiacz-przycisk--glowny" disabled={!dane.prezentacja || czyZajety} onClick={analizuj}><IkonaPoprawiacza typ="analiza" />Analizuj prezentację</button>
          </section>
          {dane.analiza && <PanelAnalizy analiza={dane.analiza} operacje={operacje} ustawOperacje={ustawOperacje}
            czyZajety={czyZajety} otworzSlajd={(numer) => wyslijAkcje({ typ: 'SLAJD', indeks: numer - 1 })} potwierdzPoprawki={() => ustawCzyPotwierdzenie(true)} />}
          {dane.raport && <section className="narzedzia__panel" aria-label="Raport poprawek" role="status">
            <NaglowekPanelu id="poprawiacz-gotowe" ikona="gotowe" tytul="Gotowe" /><p>Usunięto: {dane.raport.paski} pasków; {dane.raport.numery} numerów.</p>
            <p>Zmodyfikowano: {dane.raport.slajdy.length} slajdów. Ponowna analiza potwierdziła liczbę usuniętych elementów.</p>
            {kopia && <button type="button" className="poprawiacz-przycisk--glowny" onClick={() => pobierzKopiePptx(kopia.plik, kopia.nazwa)}><IkonaPoprawiacza typ="pobierz" />Pobierz poprawioną kopię PPTX</button>}
            <p className="narzedzia__opis">Dalsze przygotowanie materiałów jest dostępne w panelu Eksport i druk.</p>
          </section>}
          <PanelPrzygotowania key={dane.model ? dane.prezentacja?.nazwa : 'okladka'} model={dane.model} czyZajety={czyZajety} ustawZajety={ustawCzyPrzygotowanie}
            nazwaPliku={dane.prezentacja?.nazwa ?? 'Prezentacja.pptx'} daneOkladki={daneOkladki} ustawDaneOkladki={ustawDaneOkladki}
            zmienModel={(model, operacja) => zapiszOperacje(model, operacja ?? 'Przygotowanie SEMPER')} />
        </div>
        {!dane.model && <div className="narzedzia__panel"><p>Podgląd pojawi się po przeanalizowaniu prezentacji.</p></div>}

      </div>
      <PanelEksportu key={dane.prezentacja?.nazwa ?? 'okladka'} model={dane.model} render={rendery.find((render) => render.model === dane.model) ?? null} odbierzRender={odbierzRender} nazwa={dane.prezentacja?.nazwa ?? 'SEMPER.pptx'} daneOkladki={daneOkladki} czyZajety={czyZajety} ustawZajety={ustawCzyPrzygotowanie} />
      <dialog ref={modal} className="poprawiacz-prezentacji__modal" aria-labelledby="poprawiacz-potwierdzenie" onCancel={() => ustawCzyPotwierdzenie(false)}>
        <h2 id="poprawiacz-potwierdzenie">Potwierdź poprawki</h2>
        <p>Zmodyfikowanych zostanie {numerySlajdow.length} slajdów. Oryginalny plik na dysku nie zostanie nadpisany.</p>
        <div className="poprawiacz-prezentacji__akcje"><button type="button" autoFocus onClick={() => ustawCzyPotwierdzenie(false)}>Anuluj</button><button type="button" onClick={popraw}>Zastosuj poprawki</button></div>
      </dialog>
    </section>
  )
}
