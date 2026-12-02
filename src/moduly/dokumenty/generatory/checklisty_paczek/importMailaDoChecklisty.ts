import type { PoleImportuSzkolenia, WartosciImportuSzkolenia } from '../../../../wspolne/parsery/importDanychSzkoleniaZMaila'
import { polaDyspozycjiImportu, polaWysylkiImportuSzkolenia, sprawdzWartosciImportuSzkolenia } from '../../../../wspolne/parsery/importDanychSzkoleniaZMaila'
import type { DyspozycjeMaterialowe } from '../../../zamkniete/szczegoly_organizacyjne/typy'
import { parsujDyspozycje } from '../../../zamkniete/szczegoly_organizacyjne/uslugi/parserMailaSzczegolow'
import { czyMoznaImportowacDyspozycje, zastosujDyspozycjeZMailaDoChecklisty } from './dyspozycjeChecklistyPaczki'
import { pobierzDaneSzkoleniaChecklisty, type DaneChecklistyPaczki } from './modelChecklistyPaczki'

// Adapter wejścia: wynik wspólnego importera maila → zmiany lokalnych danych Checklisty.
// Import nie tworzy powiązania ze Szczegółami organizacyjnymi; dotyczy tylko tej Checklisty.
export const polaMailaObslugiwanePrzezChecklistePaczek: readonly PoleImportuSzkolenia[] = ['tytulSzkolenia', 'dataOd', 'dataDo', 'trener', 'miejsce', 'nazwaKlienta', 'liczbaUczestnikow', 'limitUczestnikow', ...polaWysylkiImportuSzkolenia]
const polaOdbiorcy = [['odbiorcaNazwaFirmy', 'nazwaFirmy'], ['odbiorcaImieNazwisko', 'imieNazwisko'], ['odbiorcaUlica', 'ulica'], ['odbiorcaNrBudynku', 'nrBudynku'], ['odbiorcaNrLokalu', 'nrLokalu'], ['odbiorcaKodPocztowy', 'kodPocztowy'], ['odbiorcaMiasto', 'miasto'], ['odbiorcaTelefon', 'telefon'], ['odbiorcaEmail', 'email']] as const

export function odczytajWartosciChecklistyDoImportu(dane: Pick<DaneChecklistyPaczki, 'daneSzkolenia' | 'migawkaZrodla' | 'klient' | 'daneOdbiorcy' | 'pozycje'>): WartosciImportuSzkolenia {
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
    ...Object.fromEntries(polaDyspozycjiImportu.map(([pole, rodzaj]) => [pole, dane.pozycje.find((pozycja) => pozycja.importDyspozycji?.rodzaj === rodzaj)?.importDyspozycji?.dyspozycja.tekstZrodlowy ?? ''])),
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
  const poDanych: DaneChecklistyPaczki = {
    ...dane,
    daneSzkolenia: nowe,
    daneOdbiorcy: odbiorca,
    ...(wartosci.nazwaKlienta ? { klient: wartosci.nazwaKlienta, czyKlientNadpisany: true } : {}),
  }
  // Dyspozycje materiałowe (druk/online) trafiają na pozycje tą samą logiką co dyspozycje ze Szczegółów.
  const dyspozycje: DyspozycjeMaterialowe = {}
  for (const [pole, rodzaj] of polaDyspozycjiImportu) if (wartosci[pole]) dyspozycje[rodzaj] = parsujDyspozycje(wartosci[pole], poDanych.klient)
  if (!Object.keys(dyspozycje).length) return poDanych
  if (!czyMoznaImportowacDyspozycje(poDanych)) throw new Error('Checklista ma zapisaną wersję wydruku albo status uniemożliwiający zmianę — nie można zastosować dyspozycji materiałowych. Odznacz pola dyspozycji i zastosuj import ponownie.')
  return zastosujDyspozycjeZMailaDoChecklisty(poDanych, dyspozycje).dane
}
