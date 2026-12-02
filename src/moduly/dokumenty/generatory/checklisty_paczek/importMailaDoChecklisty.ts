import type { PoleImportuSzkolenia, WartosciImportuSzkolenia } from '../../../../wspolne/parsery/importDanychSzkoleniaZMaila'
import { polaWysylkiImportuSzkolenia, sprawdzWartosciImportuSzkolenia } from '../../../../wspolne/parsery/importDanychSzkoleniaZMaila'
import { pobierzDaneSzkoleniaChecklisty, type DaneChecklistyPaczki } from './modelChecklistyPaczki'

// Adapter wejścia: wynik wspólnego importera maila → zmiany lokalnych danych Checklisty.
// Import nie tworzy powiązania ze Szczegółami organizacyjnymi; dotyczy tylko tej Checklisty.
export const polaMailaObslugiwanePrzezChecklistePaczek: readonly PoleImportuSzkolenia[] = ['tytulSzkolenia', 'dataOd', 'dataDo', 'trener', 'miejsce', 'nazwaKlienta', 'liczbaUczestnikow', 'limitUczestnikow', ...polaWysylkiImportuSzkolenia]
const polaOdbiorcy = [['odbiorcaNazwaFirmy', 'nazwaFirmy'], ['odbiorcaImieNazwisko', 'imieNazwisko'], ['odbiorcaUlica', 'ulica'], ['odbiorcaNrBudynku', 'nrBudynku'], ['odbiorcaNrLokalu', 'nrLokalu'], ['odbiorcaKodPocztowy', 'kodPocztowy'], ['odbiorcaMiasto', 'miasto'], ['odbiorcaTelefon', 'telefon'], ['odbiorcaEmail', 'email']] as const

export function odczytajWartosciChecklistyDoImportu(dane: Pick<DaneChecklistyPaczki, 'daneSzkolenia' | 'migawkaZrodla' | 'klient' | 'daneOdbiorcy'>): WartosciImportuSzkolenia {
  const szkolenie = pobierzDaneSzkoleniaChecklisty(dane)
  return {
    tytulSzkolenia: szkolenie.tytulSzkolenia,
    dataOd: szkolenie.terminy[0] ?? '',
    dataDo: szkolenie.terminy.at(-1) ?? '',
    trener: szkolenie.trenerzy.join(', '),
    miejsce: szkolenie.miejsce,
    nazwaKlienta: dane.klient,
    liczbaUczestnikow: szkolenie.liczbaUczestnikow > 0 ? String(szkolenie.liczbaUczestnikow) : '',
    ...Object.fromEntries(polaOdbiorcy.map(([pole, klucz]) => [pole, dane.daneOdbiorcy[klucz]])),
  }
}

function rozwinZakresDat(dataOd: string, dataDo: string): string[] {
  const poczatek = Date.parse(dataOd)
  const liczbaDni = (Date.parse(dataDo) - poczatek) / 86400000 + 1
  return Array.from({ length: liczbaDni }, (_, indeks) => new Date(poczatek + indeks * 86400000).toISOString().slice(0, 10))
}

export function zastosujMailaDoChecklisty(dane: DaneChecklistyPaczki, wartosci: WartosciImportuSzkolenia): DaneChecklistyPaczki {
  const blad = sprawdzWartosciImportuSzkolenia(wartosci)
  if (blad) throw new Error(blad)
  const szkolenie = pobierzDaneSzkoleniaChecklisty(dane)
  const nowe = { ...szkolenie }
  if (wartosci.tytulSzkolenia) nowe.tytulSzkolenia = wartosci.tytulSzkolenia
  if (wartosci.miejsce) nowe.miejsce = wartosci.miejsce
  if (wartosci.trener) nowe.trenerzy = wartosci.trener.split(',').map((osoba) => osoba.trim()).filter(Boolean)
  if (wartosci.dataOd && wartosci.dataDo) nowe.terminy = rozwinZakresDat(wartosci.dataOd, wartosci.dataDo)
  // Dokładna liczba z maila ma pierwszeństwo przed maksymalnym limitem.
  const liczba = wartosci.liczbaUczestnikow || wartosci.limitUczestnikow
  if (liczba) nowe.liczbaUczestnikow = Number(liczba)
  const odbiorca = { ...dane.daneOdbiorcy }
  for (const [pole, klucz] of polaOdbiorcy) if (wartosci[pole]) odbiorca[klucz] = wartosci[pole]
  return {
    ...dane,
    daneSzkolenia: nowe,
    daneOdbiorcy: odbiorca,
    ...(wartosci.nazwaKlienta ? { klient: wartosci.nazwaKlienta, czyKlientNadpisany: true } : {}),
  }
}
