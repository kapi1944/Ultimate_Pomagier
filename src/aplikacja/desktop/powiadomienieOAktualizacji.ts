import { czyNowszaWersjaStabilna } from './aktualizacjeDesktop'
import { wybierzNajnowsze, type PlatformaWydania, type PlikWydania } from './rejestrWydan'

export type OcenaWydania = 'nowsze' | 'aktualne' | 'starsze' | 'nieustalone'

const kluczOdlozonej = 'ultimate-pomagier.aktualizacja.odlozona-wersja'
export const okresSprawdzaniaAktualizacjiMs = 6 * 60 * 60 * 1000

/** Porównuje najnowsze stabilne wydanie z zainstalowaną wersją (bez przyrostków przedwydaniowych). */
export function ocenWydanie(najnowsze: Pick<PlikWydania, 'wersja'> | undefined, obecnaWersja: string): OcenaWydania {
  if (!najnowsze) return 'nieustalone'
  const obecna = obecnaWersja.split('-')[0]
  if (czyNowszaWersjaStabilna(obecna, najnowsze.wersja)) return 'nowsze'
  if (czyNowszaWersjaStabilna(najnowsze.wersja, obecna)) return 'starsze'
  return 'aktualne'
}

/** Zwraca wydanie, o którym należy powiadomić, albo undefined, gdy powiadomienie nie jest potrzebne. */
export function wybierzPowiadomienieOAktualizacji(pliki: PlikWydania[], platforma: PlatformaWydania, obecnaWersja: string, odlozonaWersja: string | null): PlikWydania | undefined {
  const najnowsze = wybierzNajnowsze(pliki, platforma)
  if (!najnowsze || ocenWydanie(najnowsze, obecnaWersja) !== 'nowsze') return undefined
  return najnowsze.wersja === odlozonaWersja ? undefined : najnowsze
}

export function odczytajOdlozonaWersje(): string | null {
  try { return localStorage.getItem(kluczOdlozonej) } catch { return null }
}

export function zapamietajOdlozonaWersje(wersja: string): void {
  try { localStorage.setItem(kluczOdlozonej, wersja) } catch { /* brak dostępu do pamięci: baner pojawi się ponownie przy kolejnym uruchomieniu */ }
}
