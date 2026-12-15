// Safari (iPhone, iPad i Mac) może usunąć dane witryny po 7 dniach bez interakcji (ITP),
// o ile aplikacja nie jest dodana do ekranu początkowego. Pomagier trzyma dane w localStorage,
// więc dla tych przeglądarek prosimy o trwałe przechowywanie i pokazujemy podpowiedź o kopii.
export type SrodowiskoPrzegladarki = { userAgent: string; maxTouchPoints?: number; czyAplikacjaNatywna?: boolean; czyTrybAplikacji?: boolean }

export function czyPrzegladarkaZOgraniczeniemPamieci({ userAgent, maxTouchPoints = 0, czyAplikacjaNatywna = false, czyTrybAplikacji = false }: SrodowiskoPrzegladarki) {
  if (czyAplikacjaNatywna || czyTrybAplikacji) return false
  const czyIos = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  // Każda przeglądarka na iOS używa WebKit, więc ograniczenie dotyczy też Chrome i Firefoksa na iPhonie.
  if (czyIos) return true
  return /Macintosh/.test(userAgent) && /Safari\//.test(userAgent) && !/Chrome|Chromium|Edg\/|OPR\/|Firefox/.test(userAgent)
}

export function odczytajSrodowiskoPrzegladarki(): SrodowiskoPrzegladarki {
  const okno = window as unknown as { __TAURI_INTERNALS__?: unknown; navigator: Navigator & { standalone?: boolean } }
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    czyAplikacjaNatywna: Boolean(okno.__TAURI_INTERNALS__),
    czyTrybAplikacji: okno.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true,
  }
}

// Prośba o trwałe przechowywanie nie blokuje działania i nie wyświetla błędu, gdy przeglądarka jej nie obsługuje.
export async function poprosOTrwaleDane(): Promise<'TRWALE' | 'ODMOWA' | 'NIEOBSLUGIWANE'> {
  try {
    if (!navigator.storage?.persist) return 'NIEOBSLUGIWANE'
    if (await navigator.storage.persisted?.()) return 'TRWALE'
    return (await navigator.storage.persist()) ? 'TRWALE' : 'ODMOWA'
  } catch (blad) {
    console.warn('Nie udało się poprosić przeglądarki o trwałe przechowywanie danych.', blad)
    return 'NIEOBSLUGIWANE'
  }
}

export const kluczPodpowiedziTrwalosci = 'ultimatePomagier.podpowiedzTrwalosci.v1'
const okresUkrycia = 7 * 24 * 60 * 60 * 1000
export function czyPokazacPodpowiedz(zapis: string | null, teraz = Date.now()) {
  const ukryto = Number(zapis)
  return !Number.isFinite(ukryto) || ukryto <= 0 || teraz - ukryto >= okresUkrycia
}
