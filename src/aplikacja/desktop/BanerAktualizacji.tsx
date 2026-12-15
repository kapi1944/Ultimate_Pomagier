import { useEffect, useState } from 'react'
import { isTauri, invoke } from '@tauri-apps/api/core'
import { informacjeOWersji } from '../wersjaAplikacji'
import { pobierzRejestrWydan, rozpoznajPlatforme, type PlatformaWydania, type PlikWydania } from './rejestrWydan'
import { odczytajOdlozonaWersje, okresSprawdzaniaAktualizacjiMs, wybierzPowiadomienieOAktualizacji, zapamietajOdlozonaWersje } from './powiadomienieOAktualizacji'
import './baner.css'

type Wlasciwosci = { otworzSzczegoly: () => void }
type InformacjeOPlatformie = { system: string, sklepMicrosoft?: boolean }

async function ustalPlatforme(): Promise<{ platforma: PlatformaWydania, sklepMicrosoft: boolean }> {
  if (!isTauri()) return { platforma: rozpoznajPlatforme(navigator.userAgent, navigator.platform), sklepMicrosoft: false }
  const wynik = await invoke<InformacjeOPlatformie>('informacje_o_platformie')
  return { platforma: rozpoznajPlatforme(wynik.system), sklepMicrosoft: wynik.sklepMicrosoft === true }
}

/** Powiadamia o nowszym stabilnym wydaniu przy starcie i co kilka godzin. Błędy sieci nie przeszkadzają w pracy. */
export default function BanerAktualizacji({ otworzSzczegoly }: Wlasciwosci) {
  const [wydanie, ustawWydanie] = useState<PlikWydania | undefined>()

  useEffect(() => {
    // Serwer deweloperski (także testy przeglądarkowe) nie jest wydaniem: nie odpytuje API GitHub w tle,
    // bo anonimowy limit zapytań kończy się błędami 403 w konsoli. Ręczne sprawdzenie w Ustawieniach działa bez zmian.
    if (import.meta.env.DEV) return
    let aktywny = true
    let kontroler: AbortController | undefined
    async function sprawdz() {
      if (!navigator.onLine) return
      kontroler?.abort()
      kontroler = new AbortController()
      const limit = window.setTimeout(() => kontroler?.abort(), 20000)
      try {
        const { platforma, sklepMicrosoft } = await ustalPlatforme()
        if (sklepMicrosoft) { if (aktywny) ustawWydanie(undefined); return }
        const pliki = await pobierzRejestrWydan(kontroler.signal)
        if (aktywny) ustawWydanie(wybierzPowiadomienieOAktualizacji(pliki, platforma, informacjeOWersji.wersja, odczytajOdlozonaWersje()))
      } catch (przyczyna) {
        if (aktywny && !(przyczyna instanceof DOMException && przyczyna.name === 'AbortError')) console.warn('Nie udało się sprawdzić dostępności nowej wersji.', przyczyna)
      } finally { window.clearTimeout(limit) }
    }
    void sprawdz()
    const cykl = window.setInterval(() => void sprawdz(), okresSprawdzaniaAktualizacjiMs)
    return () => { aktywny = false; window.clearInterval(cykl); kontroler?.abort() }
  }, [])

  if (!wydanie) return null
  return <aside className="baner-aktualizacji" role="status" aria-label="Dostępna nowa wersja">
    <p><strong>Dostępna nowa wersja {wydanie.wersja}.</strong> Używasz wersji {informacjeOWersji.wersja}. Przed aktualizacją zapisz formularze i wykonaj kopię danych.</p>
    <div className="baner-aktualizacji__akcje">
      <button type="button" onClick={otworzSzczegoly}>Zobacz i zaktualizuj</button>
      <button type="button" onClick={() => { zapamietajOdlozonaWersje(wydanie.wersja); ustawWydanie(undefined) }}>Później</button>
    </div>
  </aside>
}
