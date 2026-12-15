// Jednorazowe żądanie otwarcia zakładki Ustawień (np. z banera aktualizacji). Pobierane przy montowaniu widoku.
let zadanaZakladka: string | null = null

export function zazadajZakladkiUstawien(zakladka: string): void { zadanaZakladka = zakladka }

export function pobierzZadanaZakladke<T extends string>(dozwolone: readonly T[]): T | null {
  const wynik = dozwolone.find((zakladka) => zakladka === zadanaZakladka) ?? null
  zadanaZakladka = null
  return wynik
}
