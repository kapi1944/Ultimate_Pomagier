const TWARDA_SPACJA = '\u00a0'

/**
 * Zapobiega pozostawieniu jednoliterowych słów (np. „z", „w", „i", „o", „u", „a")
 * na końcu linii: spacja po takim słowie zamieniana jest na twardą spację,
 * dzięki czemu przeglądarka, druk i PDF przenoszą słowo do następnej linii.
 * Funkcja służy wyłącznie do prezentacji — nie zapisuj jej wyniku jako danych źródłowych.
 */
export function zapobiegajSierotomWTytule(tekst: string): string {
  return tekst.replace(/(?<=(?:^|[\s(„"'“”])\p{L})[ \t]+(?=\S)/gu, TWARDA_SPACJA)
}

export function czyPoleTytuluSzkolenia(sciezka: string): boolean {
  return /(^|\.)tytulSzkolenia$/.test(sciezka)
}
