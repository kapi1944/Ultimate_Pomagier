import type { Uzytkownik } from '../../../kartoteki/uzytkownicy/typyUzytkownikow'
import { pobierzZMagazynu, type PozycjaPobrania } from '../logika/pobraniaMagazynowe'
import { pobierzLokalizacjeMagazynowe, zapiszLokalizacjeMagazynowe, type OdczytMapy } from './magazynLokalizacji'

// Pobranie zawsze liczy się od NAJNOWSZEGO zapisu (nie od stanu ekranu), więc dwa telefony/okna
// nie pobiorą tego samego zapasu dwa razy. Wynik: nowy odczyt albo komunikat błędu, bez częściowego zapisu.
export function zapiszPobranieZMagazynu(pozycje: PozycjaPobrania[], uzytkownik: Uzytkownik | null): { odczyt: OdczytMapy; blad: string | null } {
  const obecny = pobierzLokalizacjeMagazynowe()
  if (obecny.blad) return { odczyt: obecny, blad: `Nie można odczytać magazynu: ${obecny.blad}` }
  if (!uzytkownik) return { odczyt: obecny, blad: 'Zaloguj się, aby zapisać pobranie.' }
  try {
    const dane = pobierzZMagazynu(obecny.daneMagazynowe, obecny.lokalizacje, pozycje, uzytkownik.id)
    const wynik = zapiszLokalizacjeMagazynowe(obecny.lokalizacje, obecny.zapisBazowy, uzytkownik, dane)
    return wynik.blad ? { odczyt: obecny, blad: wynik.blad } : { odczyt: wynik, blad: null }
  } catch (blad) {
    return { odczyt: obecny, blad: blad instanceof Error ? blad.message : 'Nie zapisano pobrania.' }
  }
}
