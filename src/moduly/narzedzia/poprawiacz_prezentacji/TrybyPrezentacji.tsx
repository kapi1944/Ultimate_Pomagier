import { useEffect, useMemo, useRef, useState, type Dispatch, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useKontekstUzytkownika } from '../../../aplikacja/logowanie/useKontekstUzytkownika'
import type { AkcjaPoprawiacza, DanePoprawiacza, TrybPrezentacji } from './modele/stanPoprawiacza'
import type { ModelPptx, SlajdPptx } from './pptx/modelPptx'
import { zapiszZmianyPptx } from './pptx/zmianyPptx'
import { analizujUklad } from './analiza/analizujUklad'
import { porownajPrezentacje, tozsamoscObiektu } from './operacje/porownaniePrezentacji'
import { czyEdytowalny, edytujSlajd, type ZmianaObiektu } from './operacje/edycjaPrezentacji'
import { normalizujKolorRoznic, pobierzKolorRoznic, zapiszKolorRoznic } from './modele/preferencjePodgladu'
import { porownajPiksele } from './operacje/porownaniePikseli'
import { czyPlatformaRenderujePptx, otworzPdfPrezentacji, renderujStronePdf, renderujPptxDoPdf, renderujPoczatekPptxDoPdf, sprawdzPdfPrezentacji } from './eksport/renderowaniePdf'
import { wdrozonePropozycje, wyznaczPropozycje, type PropozycjaPoprawki } from './operacje/propozycjePoprawek'
import PanelPropozycjiPoprawek from './PanelPropozycjiPoprawek'
import PodgladSlajdu from './PodgladSlajdu'
import MiniaturaSlajdu from './MiniaturaSlajdu'
import WlasciwosciObiektu from './WlasciwosciObiektu'
import type { EdycjaTekstu } from './PodgladStrukturalny'
import { czyMoznaEdytowacTekst, nalozSzkicNaSlajd } from './operacje/szkicTekstu'
import { sasiedniWidoczny, widoczneIndeksySlajdow, wyznaczSlajdyDoKontroli } from './operacje/slajdyDoKontroli'
import { useSzkicTekstu } from './podglad/useSzkicTekstu'
import { pobierzMenedzeraPdf, zwolnijNieuzywaneMenedzeryPdf } from './podglad/menedzeryPdf'

/** Po edycji lokalny renderer dostaje chwilę spokoju, by nie startować pełnego eksportu przy każdym zapisie. */
const OPOZNIENIE_RENDERU_PO_EDYCJI_MS = 1200

/** Pierwsze slajdy renderujemy osobno i najpierw: użytkownik widzi wierny podgląd, zanim powstanie PDF całej prezentacji. */
const LICZBA_SLAJDOW_WSTEPNYCH = 3

type WstepnyRender = { model: ModelPptx; bufor: ArrayBuffer; liczba: number; uwagi: string[]; silnik?: 'PowerPoint' | 'LibreOffice' }
export type RenderPodgladu = { model: ModelPptx; bufor: ArrayBuffer; uwagi: string[]; klucz?: number; silnik?: 'PowerPoint' | 'LibreOffice' }

export default function TrybyPrezentacji({ dane, wyslij, zapisz, historia, czyZajety, ustawZajety, rendery, odbierzRender, pobierzDane }: {
  dane: DanePoprawiacza; wyslij: Dispatch<AkcjaPoprawiacza>; zapisz: (model: ModelPptx, nazwa: string, opcje?: { tylkoTekst?: boolean }) => Promise<void>
  historia: (kierunek: 'przed' | 'po') => void; czyZajety: boolean; ustawZajety: (wartosc: boolean) => void; rendery: RenderPodgladu[]; odbierzRender: (render: RenderPodgladu) => void
  /** Najnowszy stan synchronicznie — zapisy w tle nie mogą polegać na domknięciu z ostatniego renderu. */
  pobierzDane: () => DanePoprawiacza
}) {
  const { zalogowanyUzytkownik } = useKontekstUzytkownika()
  const uzytkownik = zalogowanyUzytkownik?.id ?? 'anonim'
  const [kolor, ustawKolor] = useState(() => pobierzKolorRoznic(uzytkownik))
  const [wariant, ustawWariant] = useState('obok')
  const [procent, ustawProcent] = useState(50)
  const [kontury, ustawKontury] = useState(false)
  const [problemyWidoczne, ustawProblemyWidoczne] = useState(true)
  const [marginesy, ustawMarginesy] = useState(false)
  const [siatka, ustawSiatke] = useState(false)
  const [czyWiele, ustawCzyWiele] = useState(false)
  const [rozniceWidoczne, ustawRozniceWidoczne] = useState(true)
  const [oryginalWidoczny, ustawOryginalWidoczny] = useState(true)
  const [aktualnyWidoczny, ustawAktualnyWidoczny] = useState(true)
  const [filtr, ustawFiltr] = useState('Wszystkie')
  // Tryb skupienia: widoczne tylko slajdy niepewne lub wymagające poprawek. Domyślnie wyłączony.
  const [tylkoDoKontroli, ustawTylkoDoKontroli] = useState(false)
  const [statusy, ustawStatusy] = useState<Record<string, string>>({})
  const [blad, ustawBlad] = useState('')
  const [wynikPikseli, ustawWynikPikseli] = useState<{ rewizja: number; numer: number; pdfOryginalu?: number; pdfAktualny?: number; opis: string } | null>(null)
  const [renderowanie, ustawRenderowanie] = useState(false)
  const [czyRenderLokalny, ustawCzyRenderLokalny] = useState(false)
  const [automatycznyRender, ustawAutomatycznyRender] = useState<{ model: ModelPptx; blad?: string }>()
  const [wstepnyRender, ustawWstepnyRender] = useState<WstepnyRender>()
  const wstepnyModel = useRef<ModelPptx | null>(null)
  const renderWToku = useRef<Promise<void> | null>(null)
  const [szerokoscMiniatur, ustawSzerokoscMiniatur] = useState(130)
  const [szerokoscWlasciwosci, ustawSzerokoscWlasciwosci] = useState(280)
  const korzen = useRef<HTMLElement>(null)
  const miniatury = useRef<HTMLElement>(null)
  const { zarzadca: szkicTekstu, szkic } = useSzkicTekstu({ pobierzDane, zapisz, zglosBlad: ustawBlad, czyOperacjaWToku: () => blokada.current })
  const zadania = useRef({ numer: 0 })
  const blokada = useRef(false)
  const przesuwanie = useRef<{ x: number; y: number; poczatekX: number; poczatekY: number; skala: number } | null>(null)
  const slajd = dane.model!.slajdy[dane.indeksSlajdu]
  const oryginal = dane.oryginal?.slajdy.find((stary) => stary.czesc === slajd.czesc)
  const roznice = useMemo(() => dane.oryginal && dane.model ? porownajPrezentacje(dane.oryginal, dane.model) : [], [dane.oryginal, dane.model])
  const uwagi = useMemo(() => analizujUklad(slajd), [slajd])
  const slajdPodgladu = useMemo(() => nalozSzkicNaSlajd(slajd, szkic), [slajd, szkic])
  const wybrane = slajd.obiekty.filter((obiekt) => dane.zaznaczenie.includes(tozsamoscObiektu(slajd, obiekt) ?? ''))
  const aktualnyPdf = rendery.find((render) => render.model === dane.model)
  const oryginalnyPdf = rendery.find((render) => render.model === dane.oryginal)
  // Gdy PDF bieżącej wersji jeszcze powstaje, pokazujemy najświeższy starszy (albo PDF oryginału) z naniesionymi zmianami na żywo.
  const przestarzalyPdf = rendery.find((render) => render.model !== dane.model && render.model !== dane.oryginal) ?? oryginalnyPdf
  const czyPorownanie = dane.tryb === 'PORÓWNAWCZY'
  const pdfPodgladu = czyPorownanie ? aktualnyPdf : aktualnyPdf ?? przestarzalyPdf
  const wstepnyPdf = !czyPorownanie && !pdfPodgladu && wstepnyRender?.model === dane.model ? wstepnyRender : undefined
  const pdfDoObrazu = pdfPodgladu ?? wstepnyPdf
  const czyPelny = dane.tryb === 'PEŁNOEKRANOWY'
  const czyWiernePorownanie = Boolean(aktualnyPdf && oryginalnyPdf)
  const zajety = czyZajety || renderowanie
  const uwagiWszystkichSlajdow = useMemo(() => dane.model!.slajdy.flatMap(analizujUklad), [dane.model])
  const doKontroli = useMemo(() => wyznaczSlajdyDoKontroli({
    problemy: dane.analiza?.problemy ?? [], uwagiUkladu: uwagiWszystkichSlajdow, roznice,
    statusRoznicy: (roznica) => statusy[`${dane.rewizja}:${roznica.id}`], uwagiRenderu: pdfPodgladu?.uwagi ?? [],
  }), [dane.analiza, dane.rewizja, uwagiWszystkichSlajdow, roznice, statusy, pdfPodgladu])
  const liczbaSlajdow = dane.model!.slajdy.length
  const widoczne = useMemo(() => widoczneIndeksySlajdow(liczbaSlajdow, tylkoDoKontroli ? doKontroli : null, dane.indeksSlajdu), [liczbaSlajdow, tylkoDoKontroli, doKontroli, dane.indeksSlajdu])
  const poprzedniWidoczny = sasiedniWidoczny(widoczne, dane.indeksSlajdu, -1)
  const nastepnyWidoczny = sasiedniWidoczny(widoczne, dane.indeksSlajdu, 1)
  const menedzerMiniatur = pdfDoObrazu?.bufor ? pobierzMenedzeraPdf(pdfDoObrazu.bufor, slajd.szerokosc / slajd.wysokosc) : undefined
  const propozycje = useMemo(() => dane.oryginal ? wyznaczPropozycje(dane.oryginal) : [], [dane.oryginal])
  const wdrozone = useMemo(() => dane.model ? wdrozonePropozycje(propozycje, dane.model) : new Set<string>(), [propozycje, dane.model])
  const celRenderu = !aktualnyPdf ? dane.model : czyPorownanie && !oryginalnyPdf ? dane.oryginal : null

  useEffect(() => {
    let aktualne = true
    void czyPlatformaRenderujePptx().then((dostepna) => {
      if (aktualne) ustawCzyRenderLokalny(dostepna)
    }).catch((blad) => console.error('[Poprawiacz prezentacji] Odczyt platformy', blad))
    return () => { aktualne = false }
  }, [])

  useEffect(() => {
    if (!celRenderu || !czyRenderLokalny) return
    let aktualne = true
    const opoznienie = window.setTimeout(async () => {
      await renderWToku.current
      if (!aktualne) return
      ustawAutomatycznyRender({ model: celRenderu })
      const czyWstepny = celRenderu === dane.model && !czyPorownanie && !przestarzalyPdf
        && celRenderu.slajdy.length > LICZBA_SLAJDOW_WSTEPNYCH + 1 && wstepnyModel.current !== celRenderu
      const zadanie = (async () => {
        if (czyWstepny) {
          wstepnyModel.current = celRenderu
          try {
            const wstepny = await renderujPoczatekPptxDoPdf(celRenderu, LICZBA_SLAJDOW_WSTEPNYCH)
            ustawWstepnyRender({ model: celRenderu, liczba: LICZBA_SLAJDOW_WSTEPNYCH, ...wstepny })
          } catch (przyczyna) {
            // Szybki podgląd jest dodatkiem: błąd nie blokuje pełnego renderu.
            console.warn('[Poprawiacz prezentacji] Szybki render pierwszych slajdów', przyczyna)
          }
          if (!aktualne) return
        }
        // Wynik trafia do stanu także wtedy, gdy użytkownik zdążył edytować dalej: starszy render jest lepszy niż brak obrazu.
        odbierzRender({ model: celRenderu, ...await renderujPptxDoPdf(celRenderu) })
      })().catch((przyczyna: unknown) => {
        if (!aktualne) return
        const blad = przyczyna instanceof Error ? przyczyna.message : 'Nie udało się wyrenderować PPTX.'
        console.error('[Poprawiacz prezentacji] Renderowanie podglądu', blad)
        ustawAutomatycznyRender({ model: celRenderu, blad })
      })
      renderWToku.current = zadanie
      await zadanie
      if (renderWToku.current === zadanie) renderWToku.current = null
    }, przestarzalyPdf && celRenderu === dane.model ? OPOZNIENIE_RENDERU_PO_EDYCJI_MS : 350)
    return () => { aktualne = false; window.clearTimeout(opoznienie) }
  }, [celRenderu, czyRenderLokalny, odbierzRender, przestarzalyPdf, dane.model, czyPorownanie])

  useEffect(() => {
    // Wstępny render pierwszych slajdów jest zwalniany, gdy powstał pełny PDF bieżącej wersji.
    const wstepny = wstepnyRender && !aktualnyPdf ? [wstepnyRender.bufor] : []
    zwolnijNieuzywaneMenedzeryPdf([...rendery.map((render) => render.bufor), ...wstepny])
  }, [rendery, wstepnyRender, aktualnyPdf])
  useEffect(() => {
    const kontrola = zadania.current
    return () => { kontrola.numer++; zwolnijNieuzywaneMenedzeryPdf([]) }
  }, [zadania])
  // Zmiana slajdu lub trybu zapisuje oczekujący szkic tekstu w tle.
  useEffect(() => { void szkicTekstu.zatwierdz() }, [szkicTekstu, dane.indeksSlajdu, dane.tryb])
  // Aktywna miniatura zostaje w widoku przy szybkim przeglądaniu klawiaturą.
  useEffect(() => {
    const lista = miniatury.current
    const aktywna = lista?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!lista || !aktywna) return
    const gora = aktywna.offsetTop - lista.offsetTop
    if (gora < lista.scrollTop) lista.scrollTop = gora
    else if (gora + aktywna.offsetHeight > lista.scrollTop + lista.clientHeight) lista.scrollTop = gora + aktywna.offsetHeight - lista.clientHeight
  }, [dane.indeksSlajdu, dane.tryb])
  useEffect(() => {
    const kontrola = zadania.current
    kontrola.numer++
    return () => { kontrola.numer++ }
  }, [dane.model, zadania])
  useEffect(() => {
    if (!czyPelny) return
    const element = korzen.current!
    const poprzedniFokus = document.activeElement as HTMLElement | null
    element.focus()
    if (element.requestFullscreen) void element.requestFullscreen().catch(() => { ustawBlad('Pełny ekran działa wewnątrz aplikacji — środowisko nie udostępniło Fullscreen API.') })
    const zmiana = () => { if (!document.fullscreenElement) wyslij({ typ: 'TRYB', tryb: 'ROBOCZY' }) }
    document.addEventListener('fullscreenchange', zmiana)
    return () => {
      document.removeEventListener('fullscreenchange', zmiana)
      if (document.fullscreenElement === element) void document.exitFullscreen().catch(() => undefined)
      poprzedniFokus?.focus()
    }
  }, [czyPelny, wyslij])

  async function wykonaj(operacja: () => Promise<void>) {
    if (zajety || blokada.current) return
    blokada.current = true; ustawRenderowanie(true); ustawZajety(true); ustawBlad('')
    try { await szkicTekstu.zatwierdz(true); await operacja() }
    catch (przyczyna) { ustawBlad(przyczyna instanceof Error ? przyczyna.message : 'Nie udało się wykonać operacji.') }
    finally { blokada.current = false; ustawRenderowanie(false); ustawZajety(false) }
  }
  function zmien(zmiany: ZmianaObiektu[], nazwa: string) {
    const czesc = slajd.czesc
    void wykonaj(async () => {
      // Model czytamy w chwili zapisu: wcześniejszy zapis tekstu w tle mógł go już zmienić.
      const aktualne = pobierzDane(), model = aktualne.model!
      const biezacy = model.slajdy.find((pozycja) => pozycja.czesc === czesc) ?? slajd
      await zapisz(await edytujSlajd(model, biezacy, zmiany, aktualne.oryginal?.slajdy.find((pozycja) => pozycja.czesc === czesc), aktualne.oryginal ?? undefined), nazwa)
    })
  }
  function cofnijLubPonow(kierunek: 'przed' | 'po') { void szkicTekstu.zatwierdz(true).then(() => historia(kierunek)) }
  const edycjaTekstu: EdycjaTekstu | undefined = dane.tryb === 'ROBOCZY' ? {
    czyMoznaEdytowac: czyMoznaEdytowacTekst,
    zmien: (id, tekst) => szkicTekstu.zmienCalyTekst(id, tekst),
    zatwierdz: () => { void szkicTekstu.zatwierdz() },
    anuluj: (id) => szkicTekstu.anuluj(id),
  } : undefined
  function wybierz(id: string, wiele: boolean) {
    wyslij({ typ: 'ZAZNACZENIE', identyfikatory: wiele || czyWiele ? dane.zaznaczenie.includes(id) ? dane.zaznaczenie.filter((stary) => stary !== id) : [...dane.zaznaczenie, id] : [id] })
  }
  function przelaczSkupienie(wlaczone: boolean) {
    ustawTylkoDoKontroli(wlaczone)
    if (!wlaczone || doKontroli.has(dane.indeksSlajdu + 1)) return
    const numery = [...doKontroli.keys()].sort((a, b) => a - b)
    const cel = numery.find((numer) => numer - 1 > dane.indeksSlajdu) ?? numery[0]
    if (cel !== undefined) wyslij({ typ: 'SLAJD', indeks: cel - 1 })
  }
  function przelaczPropozycje(propozycja: PropozycjaPoprawki, czyWdrozona: boolean) {
    void wykonaj(async () => {
      // Model czytamy w chwili zapisu: wcześniejsza operacja w tle mogła go już zmienić.
      const aktualne = pobierzDane(), model = aktualne.model!
      const cel = model.slajdy.find((pozycja) => pozycja.czesc === propozycja.problem.czesc)
      if (!cel || !propozycja.tozsamosc) throw new Error('Nie odnaleziono obiektu poprawki.')
      const zmiana = czyWdrozona ? { id: propozycja.tozsamosc, przywroc: true } : { id: propozycja.tozsamosc, usun: true }
      await zapisz(await edytujSlajd(model, cel, [zmiana], aktualne.oryginal?.slajdy.find((pozycja) => pozycja.czesc === cel.czesc), aktualne.oryginal ?? undefined),
        czyWdrozona ? 'Przywrócenie poprawki' : 'Wdrożenie poprawki')
    })
  }
  function zmienTryb(tryb: TrybPrezentacji) { wyslij({ typ: 'TRYB', tryb }); ustawBlad('') }
  function podglad(wersja: SlajdPptx, czyOryginal = false) {
    const render = czyOryginal ? oryginalnyPdf : pdfDoObrazu
    const poza = render === wstepnyPdf && wstepnyPdf !== undefined && slajd.numer > wstepnyPdf.liczba
    const bufor = (czyPorownanie && !czyWiernePorownanie) || poza ? undefined : render?.bufor
    const menedzer = bufor ? pobierzMenedzeraPdf(bufor, slajd.szerokosc / slajd.wysokosc) : undefined
    const podstawa = czyOryginal ? undefined : render?.model.slajdy.find((pozycja) => pozycja.czesc === slajd.czesc)
    const podswietleniaRoznic = rozniceWidoczne && (czyOryginal ? oryginalWidoczny : aktualnyWidoczny)
      ? roznice.filter((roznica) => roznica.czesc === slajd.czesc && roznica.tozsamosc).map((roznica) => roznica.tozsamosc!) : []
    const podswietlenia = [...podswietleniaRoznic, ...(!czyOryginal && problemyWidoczne ? slajd.obiekty.filter((obiekt) => uwagi.some((uwaga) => uwaga.obiekt === obiekt.id)).map((obiekt) => tozsamoscObiektu(slajd, obiekt)).filter((id): id is string => Boolean(id)) : [])]
    const obraz = <PodgladSlajdu slajd={wersja} problemy={czyOryginal ? [] : dane.analiza?.problemy ?? []}
      menedzer={menedzer} podstawa={podstawa} edycjaTekstu={czyOryginal ? undefined : edycjaTekstu}
      zaznaczenie={dane.zaznaczenie} podswietlenia={podswietlenia} kolor={kolor} kontury={kontury} marginesy={marginesy} siatka={siatka && dane.tryb === 'ROBOCZY'}
      wybierz={wybierz} przesun={dane.tryb !== 'ROBOCZY' || zajety ? undefined : (id, geometria) => {
        const obiekt = slajd.obiekty.find((kandydat) => tozsamoscObiektu(slajd, kandydat) === id)
        if (!obiekt?.geometria) return
        const cele = dane.zaznaczenie.includes(id) ? wybrane.filter(czyEdytowalny) : [obiekt]
        const dx = geometria.x - obiekt.geometria.x, dy = geometria.y - obiekt.geometria.y
        const czyRozmiar = geometria.cx !== obiekt.geometria.cx || geometria.cy !== obiekt.geometria.cy
        zmien(cele.map((cel) => ({ id: tozsamoscObiektu(slajd, cel)!, geometria: cel === obiekt ? geometria : czyRozmiar ? cel.geometria! : { ...cel.geometria!, x: cel.geometria!.x + dx, y: cel.geometria!.y + dy } })), czyRozmiar ? 'Zmiana rozmiaru' : 'Przesunięcie obiektów')
      }} />
    if (!czyPorownanie || !oryginal) return obraz
    const szerokosc = Math.max(slajd.szerokosc, oryginal.szerokosc)
    const wysokosc = Math.max(slajd.wysokosc, oryginal.wysokosc)
    return <div className="prezentacja-pole-wersji" style={{ aspectRatio: `${szerokosc}/${wysokosc}` }}><div style={{ width: `${wersja.szerokosc / szerokosc * 100}%` }}>{obraz}</div></div>
  }
  const zawartosc = <section ref={korzen} tabIndex={-1} style={{ '--proporcja-slajdu': slajd.szerokosc / slajd.wysokosc } as CSSProperties} className={`narzedzia prezentacja-tryby${czyPelny ? ' prezentacja-tryby--pelny' : ''}`} aria-label="Tryby prezentacji"
    onKeyDown={(zdarzenie) => {
      if ((zdarzenie.target as HTMLElement).closest('input,textarea,select,[contenteditable="true"]')) return
      const klawisz = zdarzenie.key
      if (klawisz === 'Escape') { zdarzenie.preventDefault(); zmienTryb('ROBOCZY'); return }
      if ((zdarzenie.ctrlKey || zdarzenie.metaKey) && ['z', 'y'].includes(klawisz.toLowerCase())) {
        zdarzenie.preventDefault(); if (!zajety) cofnijLubPonow(klawisz.toLowerCase() === 'y' || zdarzenie.shiftKey ? 'po' : 'przed'); return
      }
      const indeks = klawisz === 'Home' ? widoczne[0] : klawisz === 'End' ? widoczne.at(-1)! : ['ArrowRight', 'ArrowDown'].includes(klawisz) ? nastepnyWidoczny : ['ArrowLeft', 'ArrowUp'].includes(klawisz) ? poprzedniWidoczny : null
      if (indeks !== null) { zdarzenie.preventDefault(); wyslij({ typ: 'SLAJD', indeks }) }
    }}>
    <div className="poprawiacz-prezentacji__akcje" aria-label="Wybór trybu">
      {([['ROBOCZY', 'Roboczy'], ['PEŁNOEKRANOWY', 'Pełnoekranowy'], ['PORÓWNAWCZY', 'Porównawczy']] as const).map(([tryb, nazwa]) => <button type="button" key={tryb} aria-pressed={dane.tryb === tryb} onClick={() => zmienTryb(tryb)}>{nazwa}</button>)}
      <button type="button" disabled={!dane.historia.length || zajety} onClick={() => cofnijLubPonow('przed')}>Cofnij</button>
      <button type="button" disabled={!dane.ponawianie.length || zajety} onClick={() => cofnijLubPonow('po')}>Ponów</button>
      <button type="button" onClick={() => wyslij({ typ: 'WIDOK', widok: { zoom: 1, x: 0, y: 0 } })}>Dopasuj do okna</button>
      {[100, 150, 200, 400].map((zoom) => <button type="button" key={zoom} onClick={() => wyslij({ typ: 'WIDOK', widok: { ...dane.widok, zoom: zoom / 100 } })}>{zoom}%</button>)}
      <label>Powiększenie<input type="range" min="50" max="400" step="1" value={dane.widok.zoom * 100} onChange={(zdarzenie) => wyslij({ typ: 'WIDOK', widok: { ...dane.widok, zoom: Number(zdarzenie.target.value) / 100 } })} /></label>
    </div>
    <div className="poprawiacz-prezentacji__akcje">
      <button type="button" disabled={poprzedniWidoczny === null} onClick={() => poprzedniWidoczny !== null && wyslij({ typ: 'SLAJD', indeks: poprzedniWidoczny })}>‹ poprzedni</button>
      <label>Slajd<input aria-label="Numer slajdu" type="number" inputMode="numeric" min="1" max={dane.model!.slajdy.length} value={dane.indeksSlajdu + 1} onChange={(zdarzenie) => { if (Number.isFinite(zdarzenie.target.valueAsNumber)) wyslij({ typ: 'SLAJD', indeks: zdarzenie.target.valueAsNumber - 1 }) }} /></label>
      <span aria-live="polite">/ {dane.model!.slajdy.length}</span>
      <button type="button" disabled={nastepnyWidoczny === null} onClick={() => nastepnyWidoczny !== null && wyslij({ typ: 'SLAJD', indeks: nastepnyWidoczny })}>następny ›</button>
      <label><input type="checkbox" checked={tylkoDoKontroli} onChange={(zdarzenie) => przelaczSkupienie(zdarzenie.target.checked)} />Tylko slajdy wymagające uwagi ({doKontroli.size} z {liczbaSlajdow})</label>
      <label><input type="checkbox" checked={kontury} onChange={(zdarzenie) => ustawKontury(zdarzenie.target.checked)} />Kontury obiektów</label>
      <label><input type="checkbox" checked={problemyWidoczne} onChange={(zdarzenie) => ustawProblemyWidoczne(zdarzenie.target.checked)} />Podświetl problemy</label>
      <label><input type="checkbox" checked={marginesy} onChange={(zdarzenie) => ustawMarginesy(zdarzenie.target.checked)} />Bezpieczne marginesy</label>
      <label><input type="checkbox" checked={siatka} onChange={(zdarzenie) => ustawSiatke(zdarzenie.target.checked)} />Siatka i przyciąganie</label>
      {dane.tryb === 'ROBOCZY' && <label><input type="checkbox" checked={czyWiele} onChange={(zdarzenie) => ustawCzyWiele(zdarzenie.target.checked)} />Zaznaczanie wielu obiektów</label>}
    </div>
    {blad && <p role="alert">{blad}</p>}
    {tylkoDoKontroli && !doKontroli.size && <p role="status">Żaden slajd nie wymaga uwagi — ukryto wszystkie poprawne slajdy.</p>}
    <p role="status">{czyPorownanie ? czyWiernePorownanie ? 'Obie wersje: render PDF.' : 'Obie wersje: podgląd strukturalny — wygląd uproszczony. Wczytaj PDF obu wersji do dokładnej inspekcji.' : aktualnyPdf ? `Podgląd PDF aktualnej wersji${aktualnyPdf.silnik ? ` (${aktualnyPdf.silnik})` : ''}.` : wstepnyPdf ? `Podgląd PDF pierwszych ${wstepnyPdf.liczba} slajdów — pozostałe doczytują się w tle.` : 'Podgląd strukturalny: uproszczony widok tekstów, obrazów, efektów i wzorców.'} {renderowanie ? 'Przetwarzanie…' : ''}</p>
    {celRenderu && automatycznyRender?.model === celRenderu && (automatycznyRender.blad
      ? <p role="alert">{automatycznyRender.blad} Ponów renderowanie lub wczytaj PDF w sekcji „Renderowanie podglądu”.</p>
      : <p role="status">Renderowanie PPTX lokalnie…</p>)}
    {(czyPorownanie ? [oryginalnyPdf, aktualnyPdf] : [aktualnyPdf]).some((render) => render?.uwagi.some((uwaga) => /ręczn/i.test(uwaga))) && <p>PDF wczytano ręcznie: zgodność treści z PPTX nie jest potwierdzona. Do porównania używaj tego samego renderera.</p>}
    {czyPorownanie && oryginalnyPdf?.silnik && aktualnyPdf?.silnik && oryginalnyPdf.silnik !== aktualnyPdf.silnik
      && <p>Oryginał i poprawki wyrenderowano w różnych programach. Porównanie może pokazywać różnice w sposobie renderowania.</p>}
    {czyPorownanie && <div className="poprawiacz-prezentacji__akcje">
      <label>Wariant<select aria-label="Wariant" value={wariant} onChange={(zdarzenie) => ustawWariant(zdarzenie.target.value)}><option value="obok">Obok siebie</option><option value="przezroczystosc">Nakładka: przezroczystość</option><option value="odslanianie">Nakładka: odsłanianie</option></select></label>
      {wariant !== 'obok' && <label>{wariant === 'odslanianie' ? 'Odsłonięcie oryginału' : 'Przezroczystość oryginału'}<input type="range" min="0" max="100" value={procent} onChange={(zdarzenie) => ustawProcent(Number(zdarzenie.target.value))} /></label>}
      <label><input type="checkbox" checked={oryginalWidoczny} onChange={(zdarzenie) => ustawOryginalWidoczny(zdarzenie.target.checked)} />Podświetlenia oryginału</label>
      <label><input type="checkbox" checked={aktualnyWidoczny} onChange={(zdarzenie) => ustawAktualnyWidoczny(zdarzenie.target.checked)} />Podświetlenia poprawek</label>
      <button type="button" disabled={!czyWiernePorownanie || !oryginal || zajety} onClick={() => void wykonaj(async () => {
        if (!oryginal) return
        const wyniki = await Promise.allSettled([otworzPdfPrezentacji(oryginalnyPdf!.bufor), otworzPdfPrezentacji(aktualnyPdf!.bufor)])
        const dokumenty = wyniki.flatMap((wynik) => wynik.status === 'fulfilled' ? [wynik.value] : [])
        try {
          const nieudany = wyniki.find((wynik) => wynik.status === 'rejected')
          if (nieudany?.status === 'rejected') throw nieudany.reason
          const slajdy = [oryginal, slajd]
          const obrazy = await Promise.all(dokumenty.map((dokument, indeks) => {
            const strona = slajdy[indeks]
            return renderujStronePdf(dokument, strona.numer, 400, false, undefined, strona.szerokosc / strona.wysokosc)
          }))
          if (obrazy[0].height !== obrazy[1].height) throw new Error('Porównanie pikseli wymaga zgodnych proporcji obu slajdów.')
          const piksele = obrazy.map((obraz) => obraz.getContext('2d')!.getImageData(0, 0, obraz.width, obraz.height).data)
          const wynik = porownajPiksele(piksele[0], piksele[1], obrazy[0].width, obrazy[0].height)
          ustawWynikPikseli({ rewizja: dane.rewizja, pdfOryginalu: oryginalnyPdf?.klucz, pdfAktualny: aktualnyPdf?.klucz, numer: slajd.numer, opis: 'Różnice wizualne: ' + wynik.procent.toFixed(2) + '%. Wynik pomocniczy z tolerancją 24/255 i 1 piksela; różnice rendererów mogą wpływać na wynik.' })
        } finally { await Promise.all(dokumenty.map((dokument) => dokument.loadingTask.destroy())) }
      })}>Porównaj piksele</button>
    </div>}
    {czyPorownanie && wynikPikseli?.rewizja === dane.rewizja && wynikPikseli?.pdfOryginalu === oryginalnyPdf?.klucz && wynikPikseli?.pdfAktualny === aktualnyPdf?.klucz && wynikPikseli?.numer === slajd.numer && <p role="status">{wynikPikseli.opis}</p>}
    <div className={`prezentacja-workspace${dane.tryb === 'ROBOCZY' ? ' prezentacja-workspace--roboczy' : ''}`} style={{ '--szerokosc-miniatur': `${szerokoscMiniatur}px`, '--szerokosc-wlasciwosci': `${szerokoscWlasciwosci}px` } as CSSProperties}>
      {dane.tryb === 'ROBOCZY' && <nav ref={miniatury} className="prezentacja-miniatury" aria-label="Miniatury slajdów">
        <label>Szerokość miniatur<input type="range" min="80" max="240" value={szerokoscMiniatur} onChange={(zdarzenie) => ustawSzerokoscMiniatur(Number(zdarzenie.target.value))} /></label>
        {widoczne.map((indeks) => ({ pozycja: dane.model!.slajdy[indeks], indeks })).map(({ pozycja, indeks }) => <button type="button" key={pozycja.czesc} title={doKontroli.get(pozycja.numer)?.join('\n')} aria-current={indeks === dane.indeksSlajdu ? 'page' : undefined} onClick={() => wyslij({ typ: 'SLAJD', indeks })}>
          Slajd {indeks + 1}<MiniaturaSlajdu slajd={pozycja} menedzer={menedzerMiniatur} czyBlisko={Math.abs(indeks - dane.indeksSlajdu) < 4} />
        </button>)}
      </nav>}
      <div className="prezentacja-scena" onPointerDown={(zdarzenie) => {
        if (zdarzenie.button !== 0 || (zdarzenie.target as HTMLElement).closest('[data-tozsamosc]') && dane.tryb === 'ROBOCZY') return
        const szerokosc = zdarzenie.currentTarget.getBoundingClientRect().width
        przesuwanie.current = { x: zdarzenie.clientX, y: zdarzenie.clientY, poczatekX: dane.widok.x, poczatekY: dane.widok.y, skala: szerokosc / zdarzenie.currentTarget.clientWidth }
        zdarzenie.currentTarget.setPointerCapture(zdarzenie.pointerId)
      }} onPointerMove={(zdarzenie) => {
        const ruch = przesuwanie.current
        if (ruch) wyslij({ typ: 'WIDOK', widok: { ...dane.widok, x: ruch.poczatekX + (zdarzenie.clientX - ruch.x) / ruch.skala, y: ruch.poczatekY + (zdarzenie.clientY - ruch.y) / ruch.skala } })
      }} onPointerUp={() => { przesuwanie.current = null }} onPointerCancel={() => { przesuwanie.current = null }}>
        <div className={`prezentacja-porownanie${czyPorownanie && wariant === 'obok' ? ' prezentacja-porownanie--obok' : ''}`} style={{ transform: `translate(${dane.widok.x}px, ${dane.widok.y}px) scale(${dane.widok.zoom})` }}>
          {czyPorownanie && oryginal && wariant === 'obok' ? <><div><strong>ORYGINAŁ</strong>{podglad(oryginal, true)}</div><div><strong>PO POPRAWKACH</strong>{podglad(slajdPodgladu)}</div></> : czyPorownanie && oryginal ? <div className="prezentacja-nakladka">
            <strong>ORYGINAŁ / PO POPRAWKACH</strong>
            {podglad(slajdPodgladu)}
            <div className="prezentacja-nakladka__oryginal" style={{ opacity: wariant === 'przezroczystosc' ? procent / 100 : 1, clipPath: wariant === 'odslanianie' ? `inset(0 ${100 - procent}% 0 0)` : undefined }}>{podglad(oryginal, true)}</div>
          </div> : podglad(slajdPodgladu)}
        </div>
      </div>
      {dane.tryb === 'ROBOCZY' && <div>
        <label>Szerokość właściwości<input type="range" min="200" max="420" value={szerokoscWlasciwosci} onChange={(zdarzenie) => ustawSzerokoscWlasciwosci(Number(zdarzenie.target.value))} /></label>
        <WlasciwosciObiektu key={`${dane.indeksSlajdu}:${dane.zaznaczenie.join(',')}`} slajd={slajd} wybrane={wybrane} zmien={zmien} czyZajety={zajety}
          szkic={szkic} zmienFragment={(id, indeks, tekst) => szkicTekstu.zmienFragment(id, indeks, tekst)} zatwierdzTekst={() => { void szkicTekstu.zatwierdz() }} kluczFormularza={dane.rewizjaStrukturalna} />
        <div className="prezentacja-lista-obiektow">{slajd.obiekty.map((obiekt) => <button type="button" key={obiekt.klucz} onClick={(zdarzenie) => { const id = tozsamoscObiektu(slajd, obiekt); if (id) wybierz(id, zdarzenie.ctrlKey || zdarzenie.shiftKey) }}>{obiekt.nazwa || obiekt.typ}{!czyEdytowalny(obiekt) && ' (tylko odczyt)'}</button>)}</div>
      </div>}
    </div>
    {!czyPelny && <>
      {dane.oryginal && <PanelPropozycjiPoprawek propozycje={propozycje} wdrozone={wdrozone} czyZajety={zajety}
        otworzSlajd={(numer) => wyslij({ typ: 'SLAJD', indeks: numer - 1 })} przelacz={przelaczPropozycje} />}
      <details><summary>Renderowanie podglądu</summary>
        <p>Ręcznie wczytany PDF jest sprawdzany pod kątem liczby stron. Zgodność treści i kolejności wymaga kontroli użytkownika. Porównuj PDF wygenerowane tym samym rendererem.</p>
        {([['oryginal', 'oryginału', dane.oryginal], ['aktualny', 'aktualnej wersji', dane.model]] as const).map(([klucz, etykieta, model]) => model && <div key={klucz}>
          <label>PDF {etykieta}<input type="file" accept=".pdf" disabled={zajety} onChange={(zdarzenie) => {
            const plik = zdarzenie.target.files?.[0]; zdarzenie.target.value = ''
            if (plik) void wykonaj(async () => {
              const zadanie = ++zadania.current.numer
              const bufor = await plik.arrayBuffer(); await sprawdzPdfPrezentacji(bufor, model.slajdy.length)
              if (zadanie === zadania.current.numer) odbierzRender({ model, bufor, uwagi: ['Ręczny PDF: potwierdź zgodność treści i użycie tego samego renderera.'] })
            })
          }} /></label>
          {czyRenderLokalny && <button type="button" disabled={zajety} onClick={() => void wykonaj(async () => {
            const zadanie = ++zadania.current.numer
            const wynik = await renderujPptxDoPdf(model)
            if (zadanie === zadania.current.numer) odbierzRender({ model, ...wynik })
          })}>Renderuj PDF {etykieta}</button>}
        </div>)}
      </details>
      <details className="prezentacja-zmiany"><summary>WYKRYTE ZMIANY ({roznice.length})</summary>
        <label><input type="checkbox" checked={rozniceWidoczne} onChange={(zdarzenie) => ustawRozniceWidoczne(zdarzenie.target.checked)} />Podświetl różnice</label>
        <div className="poprawiacz-prezentacji__akcje">
          {['#e53935', '#fdd835', '#1e88e5', '#43a047'].map((barwa, indeks) => <button type="button" key={barwa} aria-label={['Czerwony', 'Żółty', 'Niebieski', 'Zielony'][indeks]} style={{ borderColor: barwa }} onClick={() => { ustawKolor(barwa); if (!zapiszKolorRoznic(uzytkownik, barwa)) ustawBlad('Nie zapisano preferencji koloru. Kolor działa w bieżącej sesji.') }}>{['Czerwony', 'Żółty', 'Niebieski', 'Zielony'][indeks]}</button>)}
          <label>Kolor różnic<input type="color" value={kolor} onChange={(zdarzenie) => { ustawKolor(zdarzenie.target.value); if (!zapiszKolorRoznic(uzytkownik, zdarzenie.target.value)) ustawBlad('Nie zapisano preferencji koloru.') }} /></label>
          <label>HEX/RGB<input aria-label="Kolor różnic HEX/RGB" defaultValue={kolor} key={kolor} onBlur={(zdarzenie) => { const barwa = normalizujKolorRoznic(zdarzenie.target.value); if (barwa) { ustawKolor(barwa); if (!zapiszKolorRoznic(uzytkownik, barwa)) ustawBlad('Nie zapisano preferencji koloru.') } else ustawBlad('Podaj kolor #RRGGBB lub rgb(0, 0, 0).') }} /></label>
          <label>Typ zmiany<select value={filtr} onChange={(zdarzenie) => ustawFiltr(zdarzenie.target.value)}>{['Wszystkie', ...new Set(roznice.map((roznica) => roznica.typ))].map((typ) => <option key={typ}>{typ}</option>)}</select></label>
        </div>
        <div className="prezentacja-zmiany__lista">{roznice.filter((roznica) => filtr === 'Wszystkie' || roznica.typ === filtr).map((roznica) => <article key={`${dane.rewizja}:${roznica.id}`}>
          <button type="button" onClick={() => { wyslij({ typ: 'SLAJD', indeks: roznica.slajd - 1 }); wyslij({ typ: 'ZAZNACZENIE', identyfikatory: roznica.tozsamosc ? [roznica.tozsamosc] : [] }) }}>Slajd {roznica.slajd} · {roznica.typ} · {roznica.nazwa}</button>
          <p>Przed: {roznica.przed} → Po: {roznica.po}</p>
          <p>Lokalizacja (EMU): {JSON.stringify((roznica.aktualny ?? roznica.oryginal)?.geometria)}</p>
          <label>Status<select disabled={roznica.typ === 'Niejednoznaczny'} value={roznica.typ === 'Niejednoznaczny' ? 'Niejednoznaczna' : statusy[`${dane.rewizja}:${roznica.id}`] ?? 'Wymaga kontroli'} onChange={(zdarzenie) => ustawStatusy({ ...statusy, [`${dane.rewizja}:${roznica.id}`]: zdarzenie.target.value })}>{['Zmiana poprawna', 'Wymaga kontroli', 'Problem', 'Niejednoznaczna'].map((status) => <option key={status}>{status}</option>)}</select></label>
          <button type="button" disabled={!roznica.tozsamosc || zajety} onClick={() => {
            void wykonaj(async () => {
              const aktualne = pobierzDane(), model = aktualne.model!
              const cel = model.slajdy.find((pozycja) => pozycja.czesc === roznica.czesc)!
              await zapisz(await edytujSlajd(model, cel, [{ id: roznica.tozsamosc!, przywroc: true }], aktualne.oryginal?.slajdy.find((pozycja) => pozycja.czesc === cel.czesc), aktualne.oryginal ?? undefined), 'Przywrócenie obiektu')
            })
          }}>Przywróć obiekt</button>
        </article>)}</div>
      </details>
      <details><summary>Historia zmian ({dane.historia.length})</summary><p>Limit: 30 operacji / 32 MiB różnic (pojedyncza większa operacja jest zachowana). Oryginał i jeden ręczny punkt kontrolny pozostają w pamięci do usunięcia pliku.</p>
        <button type="button" disabled={zajety} onClick={() => wyslij({ typ: 'PUNKT_KONTROLNY' })}>Utwórz punkt kontrolny</button>
        <button type="button" disabled={!dane.punktKontrolny || zajety} onClick={() => void wykonaj(async () => zapisz(dane.punktKontrolny!, 'Przywrócenie punktu kontrolnego'))}>Przywróć punkt kontrolny</button>
        <ol>{dane.historia.map((operacja, indeks) => <li key={indeks}>{operacja.nazwa}</li>)}</ol>
      </details>
      <div className="poprawiacz-prezentacji__akcje">
        <button type="button" disabled={!dane.zaznaczenie.length || zajety} onClick={() => zmien(dane.zaznaczenie.map((id) => ({ id, przywroc: true })), 'Przywrócenie obiektów')}>Przywróć zaznaczone</button>
        <button type="button" disabled={!oryginal || zajety} onClick={() => void wykonaj(async () => zapisz(await zapiszZmianyPptx(pobierzDane().model!, new Map([[slajd.czesc, oryginal!.dokument]])), 'Przywrócenie slajdu'))}>Przywróć slajd</button>
      </div>
      <p className="narzedzia__opis">Przywracanie slajdu obejmuje jego obiekty; wspólne wymiary prezentacji pozostają aktualne.</p>
      {uwagi.length > 0 && <details><summary>Problemy układu ({uwagi.length})</summary>{uwagi.map((uwaga, indeks) => <p key={indeks}>{uwaga.opis}</p>)}</details>}
    </>}
  </section>
  return czyPelny ? createPortal(zawartosc, document.body) : zawartosc
}
