/**
 * Menedżer stron jednego PDF-a podglądu. Dokument jest otwierany raz, a strony są rastrowane
 * w kolejności zależnej od aktualnego slajdu, więc szybkie przeglądanie nie czeka na parsowanie
 * całego PDF-a ani na renderowanie slajdów, które użytkownik już minął.
 *
 * Trzy poziomy jakości:
 * - `mini`   — małe obrazy wszystkich slajdów (miniatury i natychmiastowy podgląd zastępczy),
 * - `szybki` — średnia rozdzielczość slajdu bieżącego i najbliższych sąsiadów,
 * - `pelny`  — pełna rozdzielczość, wyłącznie dla slajdu, na którym użytkownik zatrzymał się dłużej.
 */

export type PoziomPodgladu = 'mini' | 'szybki' | 'pelny'
export type ObrazStrony = { width: number; height: number }

export type ZrodloStronPdf = {
  liczbaStron: number
  renderuj: (numer: number, szerokosc: number, sygnal: AbortSignal) => Promise<ObrazStrony>
  zamknij: () => Promise<void> | void
}

export const szerokosciPoziomow: Record<PoziomPodgladu, number> = { mini: 240, szybki: 800, pelny: 1600 }
/** Liczba slajdów po obu stronach bieżącego, dla których przygotowujemy poziom `szybki`. */
export const oknoSasiadow = 6

type Opcje = { limitSzybki?: number; limitPelny?: number; oddajSterowanie?: () => Promise<void> }
type Zadanie = { numer: number; poziom: PoziomPodgladu; kontroler: AbortController }

const oddajDomyslnie = () => new Promise<void>((rozwiaz) => setTimeout(rozwiaz, 0))
const klucz = (poziom: PoziomPodgladu, numer: number) => `${poziom}:${numer}`

function zwolnij(obraz: ObrazStrony) { obraz.width = 0; obraz.height = 0 }

export class MenedzerStronPdf {
  private readonly otworz: () => Promise<ZrodloStronPdf>
  private readonly limity: Record<'szybki' | 'pelny', number>
  private readonly oddaj: () => Promise<void>
  private zrodlo: Promise<ZrodloStronPdf> | null = null
  private liczba = 0
  private biezacy = 1
  private chcePelny: number | null = null
  private obrazy = new Map<string, ObrazStrony>()
  private bledy = new Map<number, string>()
  private ogolnyBlad: string | null = null
  private nasluchujacy = new Map<number, Set<() => void>>()
  private bezczynni: (() => void)[] = []
  private wToku: Zadanie | null = null
  private dziala = false
  private zniszczony = false

  constructor(otworz: () => Promise<ZrodloStronPdf>, opcje: Opcje = {}) {
    this.otworz = otworz
    this.limity = { szybki: Math.max(opcje.limitSzybki ?? 40, 2 * oknoSasiadow + 1), pelny: Math.max(opcje.limitPelny ?? 8, 1) }
    this.oddaj = opcje.oddajSterowanie ?? oddajDomyslnie
  }

  /** Ustawia slajd, który użytkownik ogląda, i przestawia kolejkę rastrowania. */
  ustawBiezacy(numer: number) {
    if (this.zniszczony) return
    this.biezacy = numer
    if (this.chcePelny !== null && this.chcePelny !== numer) this.chcePelny = null
    const zadanie = this.wToku
    if (zadanie && zadanie.poziom !== 'mini' && Math.abs(zadanie.numer - numer) > oknoSasiadow) zadanie.kontroler.abort()
    else if (zadanie?.poziom === 'pelny' && zadanie.numer !== numer) zadanie.kontroler.abort()
    this.uruchom()
  }

  /** Prosi o pełną rozdzielczość; wołać dopiero, gdy użytkownik zatrzymał się na slajdzie. */
  zazadajPelny(numer: number) {
    if (this.zniszczony) return
    this.chcePelny = numer
    this.uruchom()
  }

  /** Najlepszy dostępny obraz slajdu albo `null`, gdy nic jeszcze nie przygotowano. */
  najlepszy(numer: number): { obraz: ObrazStrony; poziom: PoziomPodgladu } | null {
    for (const poziom of ['pelny', 'szybki', 'mini'] as const) {
      const obraz = this.obrazy.get(klucz(poziom, numer))
      if (!obraz || obraz.width === 0) continue
      return { obraz, poziom }
    }
    return null
  }

  blad(numer: number) { return this.ogolnyBlad ?? this.bledy.get(numer) ?? null }

  subskrybuj(numer: number, funkcja: () => void) {
    const zbior = this.nasluchujacy.get(numer) ?? new Set()
    zbior.add(funkcja); this.nasluchujacy.set(numer, zbior)
    return () => { zbior.delete(funkcja); if (!zbior.size) this.nasluchujacy.delete(numer) }
  }

  /** Rozwiązuje się, gdy kolejka jest pusta. Używane w testach i do sprzątania. */
  gdyBezczynny() {
    return this.dziala ? new Promise<void>((rozwiaz) => this.bezczynni.push(rozwiaz)) : Promise.resolve()
  }

  zniszcz() {
    if (this.zniszczony) return
    this.zniszczony = true
    this.wToku?.kontroler.abort()
    for (const obraz of this.obrazy.values()) zwolnij(obraz)
    this.obrazy.clear(); this.nasluchujacy.clear()
    void this.zrodlo?.then((zrodlo) => zrodlo.zamknij()).catch(() => undefined)
  }

  private powiadom(numer: number) { for (const funkcja of [...this.nasluchujacy.get(numer) ?? []]) funkcja() }
  private powiadomWszystkich() { for (const numer of [...this.nasluchujacy.keys()]) this.powiadom(numer) }

  private uruchom() {
    if (this.dziala || this.zniszczony) return
    this.dziala = true
    void this.pompa().finally(() => {
      this.dziala = false
      for (const rozwiaz of this.bezczynni.splice(0)) rozwiaz()
    })
  }

  private async pompa() {
    let zrodlo: ZrodloStronPdf
    try {
      this.zrodlo ??= this.otworz()
      zrodlo = await this.zrodlo
    } catch (przyczyna) {
      this.ogolnyBlad = przyczyna instanceof Error ? przyczyna.message : 'Nie udało się otworzyć PDF podglądu.'
      this.powiadomWszystkich(); return
    }
    this.liczba = zrodlo.liczbaStron
    while (!this.zniszczony) {
      const nastepne = this.wybierzNastepne()
      if (!nastepne) return
      const zadanie: Zadanie = { ...nastepne, kontroler: new AbortController() }
      this.wToku = zadanie
      try {
        const obraz = await zrodlo.renderuj(zadanie.numer, szerokosciPoziomow[zadanie.poziom], zadanie.kontroler.signal)
        if (this.zniszczony || zadanie.kontroler.signal.aborted) { zwolnij(obraz); continue }
        this.zapisz(zadanie, obraz)
        this.powiadom(zadanie.numer)
      } catch (przyczyna) {
        if (this.zniszczony || zadanie.kontroler.signal.aborted) continue
        this.bledy.set(zadanie.numer, przyczyna instanceof Error ? przyczyna.message : 'Błąd podglądu PDF.')
        this.powiadom(zadanie.numer)
      } finally { this.wToku = null }
      await this.oddaj()
    }
  }

  private zapisz(zadanie: Zadanie, obraz: ObrazStrony) {
    const adres = klucz(zadanie.poziom, zadanie.numer)
    const poprzedni = this.obrazy.get(adres)
    if (poprzedni) zwolnij(poprzedni)
    this.obrazy.set(adres, obraz)
    if (zadanie.poziom === 'mini') return
    const limit = this.limity[zadanie.poziom]
    const przedrostek = `${zadanie.poziom}:`
    // Usuwamy obrazy najdalsze od bieżącego slajdu. Limit nie może być mniejszy niż okno sąsiadów,
    // bo wtedy usunięty obraz byłby od razu przygotowywany ponownie.
    const adresy = [...this.obrazy.keys()].filter((pozycja) => pozycja.startsWith(przedrostek))
    const numer = (pozycja: string) => Number(pozycja.slice(przedrostek.length))
    const kandydaci = adresy.filter((pozycja) => pozycja !== adres && numer(pozycja) !== this.biezacy)
      .sort((a, b) => Math.abs(numer(b) - this.biezacy) - Math.abs(numer(a) - this.biezacy))
    for (const stary of kandydaci.slice(0, Math.max(0, adresy.length - limit))) {
      zwolnij(this.obrazy.get(stary)!); this.obrazy.delete(stary)
    }
  }

  private czyPotrzebne(poziom: PoziomPodgladu, numer: number) {
    if (numer < 1 || numer > this.liczba || this.bledy.has(numer)) return false
    if (this.obrazy.has(klucz(poziom, numer))) return false
    if (poziom === 'szybki' && this.obrazy.has(klucz('pelny', numer))) return false
    return true
  }

  private wybierzNastepne(): { numer: number; poziom: PoziomPodgladu } | null {
    const bieg = this.biezacy
    if (this.czyPotrzebne('szybki', bieg)) return { numer: bieg, poziom: 'szybki' }
    if (this.chcePelny === bieg && this.czyPotrzebne('pelny', bieg)) return { numer: bieg, poziom: 'pelny' }
    for (let odleglosc = 1; odleglosc <= oknoSasiadow; odleglosc++) {
      for (const numer of [bieg + odleglosc, bieg - odleglosc]) if (this.czyPotrzebne('szybki', numer)) return { numer, poziom: 'szybki' }
    }
    for (let odleglosc = 0; odleglosc < this.liczba; odleglosc++) {
      for (const numer of [bieg + odleglosc, bieg - odleglosc]) if (this.czyPotrzebne('mini', numer)) return { numer, poziom: 'mini' }
    }
    return null
  }
}
