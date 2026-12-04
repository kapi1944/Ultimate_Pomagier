import type { DanePoprawiacza } from '../modele/stanPoprawiacza'
import type { ModelPptx, ObiektSlajdu } from '../pptx/modelPptx'
import { edytujSlajd, type ZmianaObiektu } from '../operacje/edycjaPrezentacji'
import { mapaTozsamosci } from '../operacje/porownaniePrezentacji'
import { fragmentyObiektu, obliczEdycjeWTekscie, ustawFragmentSzkicu, type SzkicTekstu } from '../operacje/szkicTekstu'

export const OPOZNIENIE_ZAPISU_TEKSTU_MS = 800

export type WejscieSzkicu = {
  pobierzDane: () => DanePoprawiacza
  zapisz: (model: ModelPptx, nazwa: string, opcje?: { tylkoTekst?: boolean }) => Promise<void>
  zglosBlad: (opis: string) => void
  /** Prawda, gdy trwa inna operacja zapisująca model; szkic poczeka wtedy na kolejną próbę. */
  czyOperacjaWToku: () => boolean
}

/**
 * Szkic tekstu: zmiana widoczna na slajdzie natychmiast, zapisywana w modelu (jako jeden wpis
 * „Edycja tekstu” w historii) po przerwie w pisaniu, po opuszczeniu pola albo przed inną operacją.
 * Zapisy są szeregowane, a każdy czyta najnowszy model, więc nie nadpisują się nawzajem.
 */
export class ZarzadcaSzkicuTekstu {
  private szkic: SzkicTekstu = {}
  private wejscie: WejscieSzkicu
  private readonly opoznienieMs: number
  private stoper: ReturnType<typeof setTimeout> | undefined
  private lancuch: Promise<void> = Promise.resolve()
  private nasluchujacy = new Set<() => void>()

  constructor(wejscie: WejscieSzkicu, opoznienieMs = OPOZNIENIE_ZAPISU_TEKSTU_MS) {
    this.wejscie = wejscie; this.opoznienieMs = opoznienieMs
  }

  ustawWejscie(wejscie: WejscieSzkicu) { this.wejscie = wejscie }
  pobierz = () => this.szkic
  subskrybuj = (funkcja: () => void) => { this.nasluchujacy.add(funkcja); return () => { this.nasluchujacy.delete(funkcja) } }
  /** Zatrzymuje oczekujący zapis (np. po zamknięciu widoku); sam szkic pozostaje. */
  zatrzymajStoper() { clearTimeout(this.stoper); this.stoper = undefined }

  private ustaw(szkic: SzkicTekstu) {
    this.szkic = szkic
    for (const funkcja of [...this.nasluchujacy]) funkcja()
  }

  private obiektModelu(id: string): ObiektSlajdu | undefined {
    const czesc = id.split('#')[0]
    const slajd = this.wejscie.pobierzDane().model?.slajdy.find((pozycja) => pozycja.czesc === czesc)
    const pasujace = slajd ? mapaTozsamosci(slajd).get(id) : undefined
    return pasujace?.length === 1 ? pasujace[0] : undefined
  }

  private planuj() {
    this.zatrzymajStoper()
    this.stoper = setTimeout(() => { void this.zatwierdz() }, this.opoznienieMs)
  }

  /** Zmiana jednego elementu `a:t` (pole formularza). */
  zmienFragment(id: string, indeks: number, tekst: string) {
    const obiekt = this.obiektModelu(id)
    if (!obiekt) return
    const modelowe = fragmentyObiektu(obiekt)
    const biezace = [...(this.szkic[id] ?? modelowe)]
    biezace[indeks] = tekst
    this.ustaw(ustawFragmentSzkicu(this.szkic, id, modelowe, biezace)); this.planuj()
  }

  /** Zmiana całego tekstu obiektu (edycja bezpośrednio na slajdzie); rozkładana na przebiegi tekstu. */
  zmienCalyTekst(id: string, tekst: string) {
    const obiekt = this.obiektModelu(id)
    if (!obiekt) return
    const modelowe = fragmentyObiektu(obiekt)
    const nowe = obliczEdycjeWTekscie(obiekt.element, this.szkic[id] ?? modelowe, tekst)
    if (!nowe) return
    this.ustaw(ustawFragmentSzkicu(this.szkic, id, modelowe, nowe)); this.planuj()
  }

  anuluj(id: string) {
    if (!(id in this.szkic)) return
    const reszta = { ...this.szkic }; delete reszta[id]
    this.ustaw(reszta)
  }

  /** Zapisuje szkic w modelu. Rozwiązuje się po zakończeniu zapisu; nie odrzuca (błędy trafiają do `zglosBlad`). */
  zatwierdz(czyWymuszony = false): Promise<void> {
    this.zatrzymajStoper()
    const zadanie = this.lancuch.then(() => this.zapiszSzkic(czyWymuszony))
    this.lancuch = zadanie
    return zadanie
  }

  private async zapiszSzkic(czyWymuszony: boolean) {
    const zapisywany = this.szkic
    const identyfikatory = Object.keys(zapisywany)
    if (!identyfikatory.length) return
    if (!czyWymuszony && this.wejscie.czyOperacjaWToku()) { this.planuj(); return }
    for (const czesc of new Set(identyfikatory.map((id) => id.split('#')[0]))) {
      try {
        const dane = this.wejscie.pobierzDane()
        const cel = dane.model?.slajdy.find((slajd) => slajd.czesc === czesc)
        if (!dane.model || !cel) continue
        const mapa = mapaTozsamosci(cel)
        const zmiany: ZmianaObiektu[] = identyfikatory.filter((id) => id.startsWith(`${czesc}#`)).flatMap((id) => {
          const obiekt = mapa.get(id)?.[0]
          const modelowe = obiekt ? fragmentyObiektu(obiekt) : []
          return zapisywany[id].flatMap((tekst, indeks) => tekst !== modelowe[indeks] ? [{ id, fragment: { indeks, tekst } }] : [])
        })
        if (!zmiany.length) continue
        const nowy = await edytujSlajd(dane.model, cel, zmiany, dane.oryginal?.slajdy.find((slajd) => slajd.czesc === czesc), dane.oryginal ?? undefined)
        await this.wejscie.zapisz(nowy, 'Edycja tekstu', { tylkoTekst: true })
      } catch (przyczyna) {
        this.wejscie.zglosBlad(przyczyna instanceof Error ? przyczyna.message : 'Nie udało się zapisać edycji tekstu.')
      }
    }
    // Zapisane wpisy znikają ze szkicu, o ile użytkownik nie zdążył ich w międzyczasie zmienić.
    const reszta = { ...this.szkic }
    for (const id of identyfikatory) if (reszta[id] === zapisywany[id]) delete reszta[id]
    this.ustaw(reszta)
    if (Object.keys(reszta).length) this.planuj()
  }
}
