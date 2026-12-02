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
  assert.deepEqual(po.pozycje.map((p) => p.nazwa), dane.pozycje.map((p) => p.nazwa))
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

test('Dyspozycje materiałowe z maila trafiają na pozycje niepowiązanej Checklisty i chronią ręczne zmiany', () => {
  const mail = readFileSync(new URL('./fixtures/mailPaczkaOisw.txt', import.meta.url), 'utf8')
  const wynik = analizujDaneSzkoleniaZMaila(mail)
  const dyspozycje = wynik.pola.filter((p) => p.pole.startsWith('dyspozycja'))
  assert.equal(dyspozycje.filter((p) => p.warianty.length).length, 5)
  const wartosci = Object.fromEntries(wynik.pola.filter((p) => polaMailaObslugiwanePrzezChecklistePaczek.includes(p.pole) && p.warianty.length && !p.konflikt).map((p) => [p.pole, p.warianty[0].wartosc]))
  const dane = nowaChecklista()
  const po = zastosujMailaDoChecklisty(dane, wartosci)
  const pozycja = (nazwa: string) => po.pozycje.find((p) => p.nazwa.toLocaleLowerCase('pl') === nazwa)!
  const dodatkowe = pozycja('materiały dodatkowe')
  assert.equal(dodatkowe.importDyspozycji?.rodzaj, 'materialyDodatkowe')
  assert.equal(dodatkowe.czyOnline, false)
  assert.match(dodatkowe.uwagiDrukowane, /Wydruk do przygotowania/)
  assert.equal(po.szczegolyOrganizacyjneId, null)
  assert.equal(po.migawkaZrodla, null)
  // Ponowny import nie nadpisuje pozycji z ręcznie zmienioną dyspozycją.
  const reczna = { ...po, pozycje: po.pozycje.map((p) => p.id === dodatkowe.id ? { ...p, czyOnline: true } : p) }
  assert.equal(zastosujMailaDoChecklisty(reczna, wartosci).pozycje.find((p) => p.id === dodatkowe.id)!.czyOnline, true)
  // Zapisana wersja wydruku blokuje zastosowanie dyspozycji komunikatem.
  const zWydrukiem = { ...dane, wersjeWydruku: [{ wersja: 1, identyfikator: 'x', odciskTresci: 'x', utworzono: '2026-12-01', autorId: null }] }
  assert.throws(() => zastosujMailaDoChecklisty(zWydrukiem, wartosci), /wersję wydruku/)
})

test('Kolory kategorii: wspólne mapowanie dla checklisty i etykiety kolorowej', async () => {
  const { pobierzKluczKoloruKategorii } = await import('../src/moduly/dokumenty/generatory/checklisty_paczek/modelChecklistyPaczki.ts')
  const { oznaczGrupyKategorii } = await import('../src/moduly/dokumenty/generatory/checklisty_paczek/modelEtykietyPaczki.ts')
  assert.deepEqual(['Materiały', 'Teczki', 'Pakiet CRM', 'Gadżety', 'Inne', 'Coś'].map(pobierzKluczKoloruKategorii), ['materialy', 'teczki', 'pakiet-crm', 'gadzety', 'inne', 'niestandardowa'])
  const wiersze = oznaczGrupyKategorii([{ id: '1', nazwa: 'A' }, { id: '2', nazwa: 'B' }], (p) => p.id === '1' ? 'Teczki' : 'Gadżety')
  assert.deepEqual(wiersze.map((w) => w.kluczKoloruKategorii), ['teczki', 'gadzety'])
})
