import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { analizujDaneSzkoleniaZMaila } from '../src/wspolne/parsery/importDanychSzkoleniaZMaila.ts'
import { utworzDomyslneDaneChecklisty } from '../src/moduly/dokumenty/generatory/checklisty_paczek/modelChecklistyPaczki.ts'
import { odczytajWartosciChecklistyDoImportu, polaMailaObslugiwanePrzezChecklistePaczek, zastosujMailaDoChecklisty } from '../src/moduly/dokumenty/generatory/checklisty_paczek/importMailaDoChecklisty.ts'

const mailWysylka = readFileSync(new URL('./fixtures/mailWysylkaSiedziba.txt', import.meta.url), 'utf8')
const mailNbp = readFileSync(new URL('./fixtures/mailSzkolenieNbp.txt', import.meta.url), 'utf8')
const nowaChecklista = () => utworzDomyslneDaneChecklisty({ identyfikator: 'test', numerDzienny: 1 })

test('Mail o wysyłce: analiza zwraca odbiorcę paczki z fragmentami źródłowymi', () => {
  const wynik = analizujDaneSzkoleniaZMaila(mailWysylka)
  const pole = (nazwa: string) => wynik.pola.find((p) => p.pole === nazwa)!
  assert.equal(wynik.blokada, undefined)
  assert.equal(pole('odbiorcaImieNazwisko').warianty[0].wartosc, 'Ryszard Przybył')
  assert.equal(pole('odbiorcaEmail').warianty[0].wartosc, 'rprzybyl@wfosigw.lodz.pl')
  assert.equal(pole('odbiorcaKodPocztowy').warianty[0].wartosc, '93-465')
  assert.equal(pole('odbiorcaMiasto').warianty[0].wartosc, 'Łódź')
  for (const dane of wynik.pola) for (const wariant of dane.warianty) assert.ok(wariant.fragment.length > 0)
})

test('Import do Checklisty uzupełnia odbiorcę i klienta, zachowując pozostałe dane', () => {
  const dane = nowaChecklista()
  const wartosci = Object.fromEntries(analizujDaneSzkoleniaZMaila(mailWysylka).pola
    .filter((p) => polaMailaObslugiwanePrzezChecklistePaczek.includes(p.pole) && p.warianty.length).map((p) => [p.pole, p.warianty[0].wartosc]))
  const po = zastosujMailaDoChecklisty(dane, wartosci)
  assert.equal(po.daneOdbiorcy.imieNazwisko, 'Ryszard Przybył')
  assert.equal(po.daneOdbiorcy.ulica, 'Dubois')
  assert.equal(po.daneOdbiorcy.kraj, 'Polska')
  assert.match(po.klient, /Wojewódzki Fundusz/)
  assert.equal(po.czyKlientNadpisany, true)
  assert.deepEqual(po.pozycje, dane.pozycje)
  assert.equal(po.szczegolyOrganizacyjneId, dane.szczegolyOrganizacyjneId)
})

test('Import do Checklisty: terminy rozwinięte na dni, trener i miejsce z maila', () => {
  const po = zastosujMailaDoChecklisty(nowaChecklista(), { tytulSzkolenia: 'Szkolenie testowe', dataOd: '2026-11-05', dataDo: '2026-11-07', trener: 'Maria Sobieska', miejsce: 'Węgrów' })
  assert.deepEqual(po.daneSzkolenia?.terminy, ['2026-11-05', '2026-11-06', '2026-11-07'])
  assert.deepEqual(po.daneSzkolenia?.trenerzy, ['Maria Sobieska'])
  assert.equal(po.daneSzkolenia?.tytulSzkolenia, 'Szkolenie testowe')
  assert.equal(analizujDaneSzkoleniaZMaila(mailNbp).pola.find((p) => p.pole === 'odbiorcaEmail')!.status, 'brak')
})

test('Import do Checklisty odrzuca błędny e-mail i niepełny termin, a odczyt wartości zwraca bieżące dane', () => {
  assert.throws(() => zastosujMailaDoChecklisty(nowaChecklista(), { odbiorcaEmail: 'nie-email' }), /e-mail/)
  assert.throws(() => zastosujMailaDoChecklisty(nowaChecklista(), { dataOd: '2026-11-05' }), /obie daty/)
  const dane = zastosujMailaDoChecklisty(nowaChecklista(), { odbiorcaMiasto: 'Łódź' })
  assert.equal(odczytajWartosciChecklistyDoImportu(dane).odbiorcaMiasto, 'Łódź')
})

test('Mail od Kasi (OISW Poznań): komplet danych szkolenia i odbiorcy trafia do Checklisty', () => {
  const mail = readFileSync(new URL('./fixtures/mailPaczkaOisw.txt', import.meta.url), 'utf8')
  const wynik = analizujDaneSzkoleniaZMaila(mail)
  assert.equal(wynik.blokada, undefined)
  const wartosci = Object.fromEntries(wynik.pola.filter((p) => polaMailaObslugiwanePrzezChecklistePaczek.includes(p.pole) && p.warianty.length && !p.konflikt).map((p) => [p.pole, p.warianty[0].wartosc]))
  const po = zastosujMailaDoChecklisty(nowaChecklista(), wartosci)
  assert.equal(po.daneSzkolenia?.tytulSzkolenia, 'Klasyfikacja budżetowa w jednostkach sektora finansów publicznych z uwzględnieniem najnowszych zmian')
  assert.deepEqual(po.daneSzkolenia?.terminy, ['2026-12-08', '2026-12-09'])
  assert.deepEqual(po.daneSzkolenia?.trenerzy, ['Beata Dudkiewicz'])
  assert.equal(po.daneSzkolenia?.liczbaUczestnikow, 15)
  assert.equal(po.daneSzkolenia?.miejsce, 'Okręgowy Inspektorat Służby Więziennej w Poznaniu, UL. Młyńska 1, 61-729 Poznań')
  assert.equal(po.klient, 'Okręgowy Inspektorat Służby Więziennej w Poznaniu')
  assert.deepEqual({ ...po.daneOdbiorcy }, { ...po.daneOdbiorcy, nazwaFirmy: 'Okręgowy Inspektorat Służby Więziennej w Poznaniu', imieNazwisko: 'Alicja Skrzeczkowska', ulica: 'Młyńska', nrBudynku: '1', kodPocztowy: '61-729', miasto: 'Poznań', telefon: '61 856 82 76', email: 'alicja.skrzeczkowska@sw.gov.pl' })
})
