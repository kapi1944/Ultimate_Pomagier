import { useEffect, useState } from 'react'
import { czyPokazacPodpowiedz, czyPrzegladarkaZOgraniczeniemPamieci, kluczPodpowiedziTrwalosci, odczytajSrodowiskoPrzegladarki, poprosOTrwaleDane } from '../wspolne/dane/trwaloscDanychPrzegladarki'
import './podpowiedzTrwaloscDanych.css'

function odczytajUkrycie() { try { return localStorage.getItem(kluczPodpowiedziTrwalosci) } catch { return null } }

export default function PodpowiedzTrwaloscDanych() {
  const [widoczna, ustawWidoczna] = useState(() => czyPrzegladarkaZOgraniczeniemPamieci(odczytajSrodowiskoPrzegladarki()) && czyPokazacPodpowiedz(odczytajUkrycie()))
  useEffect(() => { if (widoczna) void poprosOTrwaleDane() }, [widoczna])
  if (!widoczna) return null
  function ukryj() {
    try { localStorage.setItem(kluczPodpowiedziTrwalosci, String(Date.now())) } catch (blad) { console.warn('Nie zapisano ukrycia podpowiedzi.', blad) }
    ustawWidoczna(false)
  }
  return <aside className="podpowiedz-trwalosci" role="status" aria-label="Ochrona danych w Safari">
    <p><strong>Safari może usunąć dane aplikacji po 7 dniach bez użycia.</strong> Dodaj Pomagiera do ekranu początkowego (Udostępnij → Do ekranu początkowego) i regularnie pobieraj kopię danych w Ustawieniach.</p>
    <button type="button" onClick={ukryj}>Rozumiem</button>
  </aside>
}
