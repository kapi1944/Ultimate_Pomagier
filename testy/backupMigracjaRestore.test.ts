import assert from 'node:assert/strict'
import test from 'node:test'
import { odzyskajPrzerwaneOdtwarzanie, serializujBackup, serializujPlikBackupu, sha256Kopii, sprawdzPlikBackupu } from '../src/wspolne/dane/backupDanych.ts'
import { odczytajBackupMigracjiE4 } from '../src/wspolne/dane/backupMigracjiE4.ts'
import { czyNalezyPrzypomniecOPelnymBackupu, kluczBackupuRejestruProgramow, kluczOstatniegoPelnegoBackupu, odczytajKopieLokalna, pobierzListeKopiiLokalnych, przywrocBackup, przywrocKopieLokalna, sprawdzBackup, sprawdzKopieLokalna, utworzBackup, utworzKopieLokalnaPrzedOperacja } from '../src/wspolne/dane/backupDanych.ts'
import { analizujMigracjeStarszychDokumentow, wykonajMigracjeStarszychDokumentow } from '../src/wspolne/dokumenty/migracjaStarszychDokumentow.ts'
import { utworzNowyDokument } from '../src/wspolne/dokumenty/modelDokumentu.ts'
import { kluczRejestruDokumentow, pobierzStanRejestruDokumentow } from '../src/wspolne/dokumenty/rejestrDokumentow.ts'
import { kluczRepozytoriumDokumentow } from '../src/wspolne/dokumenty/repozytoriumDokumentow.ts'
import { informacjeOWersji } from '../src/aplikacja/wersjaAplikacji.ts'

const magazyn = new Map<string, string>()
globalThis.localStorage = {
  getItem: (klucz: string) => magazyn.get(klucz) ?? null,
  setItem: (klucz: string, wartosc: string) => magazyn.set(klucz, wartosc),
  removeItem: (klucz: string) => magazyn.delete(klucz),
  clear: () => magazyn.clear(),
  key: (indeks: number) => [...magazyn.keys()][indeks] ?? null,
  get length() { return magazyn.size },
} as Storage

function ustawDane() {
  magazyn.set('ultimatePomagier.rejestrDokumentow.v1', JSON.stringify({ wersja: 3, dokumenty: [], kopieRobocze: [], autosave: [], historia: [], migracje: [] }))
  magazyn.set('ultimate-pomagier.kartoteki.klienci', JSON.stringify([{ id: 'uzytkownik-testowy' }]))
  magazyn.set('ultimatePomagier.ustawieniaAplikacji.v1', JSON.stringify({ kontrast: 'wysoki' }))
}

function migawkaMagazynu() { return [...magazyn.entries()].sort(([pierwszy], [drugi]) => pierwszy.localeCompare(drugi)) }

test('pełny i częściowy backup mają manifest oraz nie obejmują sesji', () => {
  magazyn.clear(); ustawDane(); magazyn.set('ultimatePomagier.sesjaUzytkownika.v1', JSON.stringify({ id: 'sesja' }))
  const pelny = utworzBackup()
  const czesciowy = utworzBackup(['DOKUMENTY'])
  assert.equal(pelny.manifest.wersjaFormatu, 1)
  assert.equal(pelny.manifest.wersjaAplikacji, informacjeOWersji.wersja)
  assert.equal(sprawdzBackup(JSON.stringify({ ...pelny, manifest: { ...pelny.manifest, wersjaAplikacji: 'ultimate-pomagier-3.5' } })).poprawny, true)
  assert.ok(pelny.manifest.sumaKontrolna)
  assert.ok(pelny.dane['ultimate-pomagier.kartoteki.klienci'])
  assert.equal(pelny.dane['ultimatePomagier.sesjaUzytkownika.v1'], undefined)
  assert.ok(czesciowy.dane[kluczRejestruDokumentow])
  assert.equal(czesciowy.dane['ultimate-pomagier.kartoteki.klienci'], undefined)
})

test('walidacja odrzuca uszkodzony backup i nieobsługiwaną wersję', () => {
  magazyn.clear(); ustawDane(); const backup = utworzBackup()
  assert.equal(sprawdzBackup('{uszkodzony').poprawny, false)
  assert.equal(sprawdzBackup(JSON.stringify({ ...backup, manifest: { ...backup.manifest, wersjaFormatu: 99 } })).poprawny, false)
  assert.equal(sprawdzBackup(JSON.stringify({ ...backup, manifest: { ...backup.manifest, sumaKontrolna: '00000000' } })).poprawny, false)
})

test('manifest dopuszcza tylko znane sekcje i jedno zgodne powiązanie każdego klucza', () => {
  magazyn.clear(); ustawDane()
  const plik = utworzBackup()
  const proby = [
    (kopia: typeof plik) => { delete kopia.manifest.sekcje.DOKUMENTY; delete kopia.manifest.liczbaRekordow.DOKUMENTY },
    (kopia: typeof plik) => { kopia.manifest.sekcje.INNA = []; kopia.manifest.liczbaRekordow.INNA = 0 },
    (kopia: typeof plik) => { kopia.manifest.sekcje.DOKUMENTY.push('ultimate-pomagier.ankiety.szkic') },
    (kopia: typeof plik) => { kopia.manifest.sekcje.USTAWIENIA.push('ultimatePomagier.sesjaUzytkownika.v1') },
    (kopia: typeof plik) => { kopia.manifest.sekcje.KARTOTEKI = kopia.manifest.sekcje.DOKUMENTY; kopia.manifest.sekcje.DOKUMENTY = [] },
    (kopia: typeof plik) => { kopia.manifest.sekcje.DOKUMENTY.push(kluczRejestruDokumentow) },
    (kopia: typeof plik) => { kopia.manifest.sekcje.USTAWIENIA.push(kluczRejestruDokumentow) },
    (kopia: typeof plik) => { Object.assign(kopia.manifest, { sekcje: [] }) },
  ]
  assert.equal(sprawdzBackup(JSON.stringify(plik)).poprawny, true)
  const przed = migawkaMagazynu()
  for (const zmien of proby) {
    const kopia = structuredClone(plik)
    zmien(kopia)
    assert.equal(sprawdzBackup(JSON.stringify(kopia)).poprawny, false)
    assert.throws(() => przywrocBackup(kopia), /nieprawidłow|niepoprawn|pomija/)
    assert.deepEqual(migawkaMagazynu(), przed)
  }
})

test('archiwum v2 chroni manifest i dane, a poprzedni format pozostaje czytelny', async () => {
  magazyn.clear(); ustawDane()
  const kopia = utworzBackup()
  const plik = await serializujPlikBackupu(kopia)
  assert.equal((await sprawdzPlikBackupu(plik)).poprawny, true)
  assert.equal((await sprawdzPlikBackupu(JSON.stringify(kopia))).poprawny, true)
  const odczyt = JSON.parse(plik)
  assert.equal(odczyt.wersjaFormatu, 2)
  const zawartosc = JSON.parse(odczyt.zawartosc)
  zawartosc.manifest.wersjaAplikacji = 'Test innej wersji'
  odczyt.zawartosc = JSON.stringify(zawartosc)
  assert.equal((await sprawdzPlikBackupu(JSON.stringify(odczyt))).poprawny, false)
})

test('pusta sekcja jest informacją o kopii, bez uprawnienia do usunięcia dokumentów', () => {
  magazyn.clear(); ustawDane()
  const kopia = utworzBackup(['KARTOTEKI'])
  kopia.manifest.sekcje.DOKUMENTY = []
  kopia.manifest.liczbaRekordow.DOKUMENTY = 0
  const zapis = magazyn.get(kluczRejestruDokumentow)
  assert.equal(sprawdzBackup(JSON.stringify(kopia)).poprawny, true)
  przywrocBackup(kopia)
  assert.equal(magazyn.get(kluczRejestruDokumentow), zapis)
})

test('pełna kopia pomija konta, sesje, techniczne klucze i wcześniejsze kopie', () => {
  magazyn.clear(); ustawDane()
  const chronione = ['ultimatePomagier.uzytkownicy.v1', 'ultimatePomagier.uzytkownicy.kopiaPrzedZmiana.v2',
    'ultimatePomagier.sesjaUzytkownika.v1', 'ultimate-pomagier.aktywna-rola', 'sesja-obcej-aplikacji',
    'ultimatePomagier.backup.lokalny.v1.indeks', 'ultimatePomagier.migracjaDokumentow.kopia.1', 'ultimatePomagier.zapamietanyLogin.v1']
  for (const klucz of chronione) magazyn.set(klucz, 'dane-techniczne')
  const kopia = utworzBackup()
  assert.ok(kopia.dane['ultimate-pomagier.kartoteki.klienci'])
  for (const klucz of chronione) assert.ok(!Object.hasOwn(kopia.dane, klucz))
})

test('kopia ochronna wycofuje dodanie klucza i zachowuje niezależne dane', () => {
  magazyn.clear(); ustawDane()
  const kopia = utworzBackup(['KARTOTEKI'])
  const klucz = 'ultimate-pomagier.kartoteki.klienci'
  magazyn.delete(klucz)
  const { kopiaPrzedRestore } = przywrocBackup(kopia)
  assert.ok(magazyn.has(klucz))
  przywrocKopieLokalna(kopiaPrzedRestore.klucz)
  assert.equal(magazyn.has(klucz), false)
  assert.ok(magazyn.has(kluczRejestruDokumentow))
})

test('brak miejsca na kopię ochronną zatrzymuje import przed zapisem', () => {
  magazyn.clear(); ustawDane()
  const kopia = utworzBackup()
  const przed = migawkaMagazynu()
  const zapisz = localStorage.setItem
  localStorage.setItem = () => { throw new DOMException('Brak miejsca', 'QuotaExceededError') }
  try { assert.throws(() => przywrocBackup(kopia), /Brak miejsca/) } finally { localStorage.setItem = zapisz }
  assert.deepEqual(migawkaMagazynu(), przed)
})

test('przerwana próba wycofania wznawia się z trwałej kopii ochronnej', () => {
  magazyn.clear(); ustawDane()
  const kopia = utworzBackup()
  const klucz = 'ultimate-pomagier.kartoteki.klienci'
  magazyn.set(klucz, 'stan przed odtworzeniem')
  const zapisz = localStorage.setItem
  localStorage.setItem = (nazwa, dane) => {
    if (nazwa === klucz) throw new DOMException('Błąd zapisu', 'QuotaExceededError')
    zapisz(nazwa, dane)
  }
  try { assert.throws(() => przywrocBackup(kopia), /Błąd zapisu/) } finally { localStorage.setItem = zapisz }
  odzyskajPrzerwaneOdtwarzanie()
  assert.equal(magazyn.get(klucz), 'stan przed odtworzeniem')
  assert.doesNotThrow(odzyskajPrzerwaneOdtwarzanie)
})

test('lokalna rotacja zachowuje tylko trzy ostatnie kopie', () => {
  magazyn.clear(); ustawDane()
  for (let indeks = 0; indeks < 4; indeks += 1) utworzKopieLokalnaPrzedOperacja('AUTOMATYCZNA')
  const indeks = JSON.parse(magazyn.get('ultimatePomagier.backup.lokalny.v1.indeks') ?? '[]') as unknown[]
  assert.equal(indeks.length, 3)
})

test('lokalną kopię można wylistować, odczytać, zweryfikować i przywrócić', () => {
  magazyn.clear(); ustawDane()
  const utworzona = utworzKopieLokalnaPrzedOperacja('AUTOMATYCZNA')
  const lista = pobierzListeKopiiLokalnych()
  assert.equal(lista.length, 1)
  assert.equal(lista[0].klucz, utworzona.klucz)
  assert.equal(lista[0].poprawna, true)
  assert.equal(sprawdzKopieLokalna(utworzona.klucz).poprawny, true)
  assert.equal(odczytajKopieLokalna(utworzona.klucz).manifest.sumaKontrolna, utworzona.backup.manifest.sumaKontrolna)
  magazyn.set('ultimate-pomagier.kartoteki.klienci', JSON.stringify([{ id: 'zmieniony' }]))
  przywrocKopieLokalna(utworzona.klucz)
  assert.equal(magazyn.get('ultimate-pomagier.kartoteki.klienci'), JSON.stringify([{ id: 'uzytkownik-testowy' }]))
})

test('kopia przed operacją nie zmienia daty pełnego backupu użytkownika', () => {
  magazyn.clear(); ustawDane()
  const dataPelnego = '2026-07-01T00:00:00.000Z'
  magazyn.set(kluczOstatniegoPelnegoBackupu, dataPelnego)
  utworzKopieLokalnaPrzedOperacja('PRZED_OPERACJA')
  assert.equal(magazyn.get(kluczOstatniegoPelnegoBackupu), dataPelnego)
  assert.equal(czyNalezyPrzypomniecOPelnymBackupu(new Date('2026-08-25T00:00:00.000Z')), true)
  utworzBackup(['WSZYSTKO'], true)
  assert.notEqual(magazyn.get(kluczOstatniegoPelnegoBackupu), dataPelnego)
  assert.equal(czyNalezyPrzypomniecOPelnymBackupu(new Date()), false)
})

test('restore pełny i częściowy tworzy kopię przed zmianą oraz weryfikuje wynik', () => {
  magazyn.clear(); ustawDane(); const backup = utworzBackup()
  magazyn.set('ultimate-pomagier.kartoteki.klienci', JSON.stringify([{ id: 'zmieniony' }]))
  const wynikPelny = przywrocBackup(backup)
  assert.ok(magazyn.get(wynikPelny.kopiaPrzedRestore.klucz))
  assert.equal(magazyn.get('ultimate-pomagier.kartoteki.klienci'), JSON.stringify([{ id: 'uzytkownik-testowy' }]))
  const dokumenty = utworzBackup(['DOKUMENTY'])
  magazyn.set('ultimatePomagier.ustawieniaAplikacji.v1', JSON.stringify({ kontrast: 'niski' }))
  przywrocBackup(dokumenty, ['DOKUMENTY'])
  assert.equal(magazyn.get('ultimatePomagier.ustawieniaAplikacji.v1'), JSON.stringify({ kontrast: 'niski' }))
})

test('pełna kopia i kopia ochronna zachowują dane modułu magazynowego', () => {
  magazyn.clear(); ustawDane()
  const kluczMagazynu = 'ultimatePomagier.zakupy.lokalizacje.v1'
  const zapis = JSON.stringify({ produkty: [{ id: 'produkt-testowy' }] })
  magazyn.set(kluczMagazynu, zapis)
  const kopia = utworzBackup()
  assert.equal(kopia.dane[kluczMagazynu], zapis)
  assert.equal(utworzBackup(['DOKUMENTY']).dane[kluczMagazynu], undefined)

  magazyn.clear()
  const wynik = przywrocBackup(kopia)
  assert.ok(wynik.przywroconeKlucze.includes(kluczMagazynu))
  assert.equal(magazyn.get(kluczMagazynu), zapis)

  const zapisPrzedPowtorka = JSON.stringify({ produkty: [{ id: 'nowszy-produkt-testowy' }] })
  magazyn.set(kluczMagazynu, zapisPrzedPowtorka)
  const { kopiaPrzedRestore } = przywrocBackup(kopia)
  assert.equal(kopiaPrzedRestore.backup.dane[kluczMagazynu], zapisPrzedPowtorka)
})

test('starsza pełna kopia zachowuje dane docelowego modułu pominięte w archiwum', () => {
  magazyn.clear(); ustawDane()
  const starszaKopia = utworzBackup()
  const kluczMagazynu = 'ultimatePomagier.zakupy.lokalizacje.v1'
  const zapis = JSON.stringify({ produkty: [{ id: 'produkt-lokalny' }] })
  magazyn.set(kluczMagazynu, zapis)
  assert.equal(starszaKopia.dane[kluczMagazynu], undefined)

  przywrocBackup(starszaKopia)
  assert.equal(magazyn.get(kluczMagazynu), zapis)
})

test('przywrócenie całej częściowej kopii zachowuje sekcje, których w niej nie ma', () => {
  magazyn.clear(); ustawDane()
  const kopiaDokumentow = utworzBackup(['DOKUMENTY'])
  const kluczUstawien = 'ultimatePomagier.ustawieniaAplikacji.v1'
  const ustawienia = JSON.stringify({ kontrast: 'niski' })
  magazyn.set(kluczUstawien, ustawienia)

  przywrocBackup(kopiaDokumentow)
  assert.equal(magazyn.get(kluczUstawien), ustawienia)
})

test('częściowy backup PROGRAMY zawiera tylko programy ze wspólnego rejestru i restore chroni inne generatory', () => {
  magazyn.clear(); ustawDane()
  const program = utworzNowyDokument({
    id: 'program-1', typ: 'PROGRAM_SZKOLENIA', tytul: 'Program z backupu', generatorId: 'programy_szkolen', daneDokumentu: {}, ustawieniaDokumentu: {},
  })
  const lista = utworzNowyDokument({
    id: 'lista-1', typ: 'LISTA_OBECNOSCI', tytul: 'Lista obecności', generatorId: 'listy_obecnosci', daneDokumentu: {}, ustawieniaDokumentu: {},
  })
  magazyn.set(kluczRejestruDokumentow, JSON.stringify({ wersja: 3, dokumenty: [program, lista], kopieRobocze: [], autosave: [], historia: [], migracje: [] }))

  const backup = utworzBackup(['PROGRAMY'])
  const rejestrBackupu = JSON.parse(backup.dane[kluczBackupuRejestruProgramow]) as { dokumenty: Array<{ id: string }> }
  assert.deepEqual(rejestrBackupu.dokumenty.map((dokument) => dokument.id), ['program-1'])
  assert.equal(backup.dane[kluczRejestruDokumentow], undefined)

  const zmienionyProgram = { ...program, tytul: 'Zmieniony program' }
  const nowaLista = { ...lista, tytul: 'Lista po imporcie' }
  for (const zakres of [['PROGRAMY'], ['WSZYSTKO']] as const) {
    magazyn.set(kluczRejestruDokumentow, JSON.stringify({ wersja: 3, dokumenty: [zmienionyProgram, nowaLista], kopieRobocze: [], autosave: [], historia: [], migracje: [] }))
    przywrocBackup(backup, [...zakres])
    const odtworzony = pobierzStanRejestruDokumentow()
    assert.equal(odtworzony.dokumenty.find((dokument) => dokument.id === 'program-1')?.tytul, 'Program z backupu')
    assert.equal(odtworzony.dokumenty.find((dokument) => dokument.id === 'lista-1')?.tytul, 'Lista po imporcie')
  }
})

test('błąd restore przywraca pełny poprzedni stan transakcyjny', () => {
  magazyn.clear(); ustawDane(); const backup = utworzBackup()
  magazyn.set('ultimate-pomagier.kartoteki.klienci', JSON.stringify([{ id: 'stan-przed-restore' }]))
  const zapiszOryginalnie = localStorage.setItem
  let czyPierwszyBlad = true
  localStorage.setItem = ((klucz: string, wartosc: string) => {
    if (klucz === 'ultimate-pomagier.kartoteki.klienci' && czyPierwszyBlad) { czyPierwszyBlad = false; throw new Error('Brak miejsca') }
    magazyn.set(klucz, wartosc)
  }) as Storage['setItem']
  assert.throws(() => przywrocBackup(backup), /Brak miejsca/)
  localStorage.setItem = zapiszOryginalnie
  assert.equal(magazyn.get('ultimate-pomagier.kartoteki.klienci'), JSON.stringify([{ id: 'stan-przed-restore' }]))
})

test('migracja wykonuje backup przed zapisem i zachowuje fixture historii, autosave oraz cyklu życia', () => {
  magazyn.clear(); ustawDane()
  magazyn.set(kluczRepozytoriumDokumentow, JSON.stringify({
    dokumenty: [
      { id: 'program-1', typGeneratora: 'programy_szkolen', tytul: 'Program opublikowany', stanCyklu: 'opublikowany', statusBiznesowy: 'GOTOWY', utworzono: '2026-08-01T10:00:00.000Z', zaktualizowano: '2026-08-02T10:00:00.000Z', opublikowano: '2026-08-02T10:00:00.000Z', daneDokumentu: { moduly: [1, 2] }, metadaneGeneratora: {} },
      { id: 'lista-1', typGeneratora: 'listy_obecnosci', tytul: 'Lista z korektą', stanCyklu: 'kosz', statusBiznesowy: 'ROBOCZY', utworzono: '2026-08-01T10:00:00.000Z', zaktualizowano: '2026-08-02T10:00:00.000Z', usunieto: '2026-08-03T10:00:00.000Z', daneDokumentu: { korektyReczne: { tytul: 'Ręczny' } }, metadaneGeneratora: { szczegolyOrganizacyjneId: 'szczegoly-1', grupaId: 'grupa-1', odciskDanych: 'odcisk' } },
    ],
    historia: [{ id: 'historia-programu', typGeneratora: 'programy_szkolen', dokumentId: 'program-1', data: '2026-08-02T10:00:00.000Z', dane: { migawkaDokumentu: { moduly: [1] } } }],
  }))
  magazyn.set('ultimatePomagier.programySzkolen.autosave.v1', JSON.stringify({ idSesji: 'sesja-1', daneDokumentu: { tekst: 'autosave' }, zapisano: '2026-08-03T10:00:00.000Z' }))
  const raport = wykonajMigracjeStarszychDokumentow()
  const stan = pobierzStanRejestruDokumentow()
  assert.equal(raport.wykonano, true)
  assert.equal(stan.dokumenty.length, 2)
  assert.equal(stan.dokumenty.find((dokument) => dokument.id === 'lista-1')?.czyUsunietyMiekko, true)
  assert.equal(stan.historia.some((wpis) => wpis.typ === 'migracja_historii'), true)
  assert.equal(stan.autosave.length, 1)
  assert.ok(magazyn.get('ultimatePomagier.backup.lokalny.v1.indeks'))
})

test('dry-run nie zmienia żadnego klucza ani wartości localStorage', () => {
  magazyn.clear(); ustawDane()
  magazyn.set(kluczRepozytoriumDokumentow, JSON.stringify({ dokumenty: [{ id: 'program-dry-run', typGeneratora: 'programy_szkolen', tytul: 'Program', stanCyklu: 'kopia_robocza', daneDokumentu: { moduly: [] }, metadaneGeneratora: {} }], historia: [] }))
  magazyn.set('dowolny-klucz', 'wartość byte-for-byte')
  const przed = migawkaMagazynu()
  const raport = analizujMigracjeStarszychDokumentow()
  assert.equal(raport.dokumenty, 1)
  assert.deepEqual(migawkaMagazynu(), przed)
})

test('dry-run rejestru v2 nie migruje schematu ani nie tworzy jego kopii', () => {
  magazyn.clear()
  magazyn.set(kluczRejestruDokumentow, JSON.stringify({ wersja: 2, dokumenty: [], kopieRobocze: [] }))
  const przed = migawkaMagazynu()
  analizujMigracjeStarszychDokumentow()
  assert.deepEqual(migawkaMagazynu(), przed)
  assert.equal(magazyn.has('ultimatePomagier.rejestrDokumentow.kopia-bezpieczenstwa'), false)
})

test('migracja pustego legacy kończy się potwierdzonym, pustym rejestrem', () => {
  magazyn.clear()
  magazyn.set(kluczRepozytoriumDokumentow, JSON.stringify({ dokumenty: [], historia: [] }))
  const raport = wykonajMigracjeStarszychDokumentow()
  const stan = pobierzStanRejestruDokumentow()
  assert.equal(raport.wykonano, true)
  assert.equal(stan.dokumenty.length, 0)
  assert.equal(stan.migracje[0].stan, 'POTWIERDZONA')
})

test('błąd zapisu migracji przywraca rejestr byte-for-byte', () => {
  magazyn.clear(); ustawDane()
  magazyn.set(kluczRepozytoriumDokumentow, JSON.stringify({ dokumenty: [{ id: 'program-rollback', typGeneratora: 'programy_szkolen', tytul: 'Program', stanCyklu: 'kopia_robocza', daneDokumentu: {}, metadaneGeneratora: {} }], historia: [] }))
  const stanPrzed = magazyn.get(kluczRejestruDokumentow)!
  const zapiszOryginalnie = localStorage.setItem
  let czyRzucic = true
  localStorage.setItem = ((klucz: string, wartosc: string) => {
    if (klucz === kluczRejestruDokumentow && czyRzucic) { czyRzucic = false; throw new Error('Kontrolowany błąd zapisu migracji') }
    magazyn.set(klucz, wartosc)
  }) as Storage['setItem']
  try { assert.throws(() => wykonajMigracjeStarszychDokumentow(), /Kontrolowany błąd zapisu migracji/) } finally { localStorage.setItem = zapiszOryginalnie }
  assert.equal(magazyn.get(kluczRejestruDokumentow), stanPrzed)
})

test('błąd potwierdzenia migracji wycofuje wcześniej zapisany kandydat', () => {
  magazyn.clear(); ustawDane()
  magazyn.set(kluczRepozytoriumDokumentow, JSON.stringify({ dokumenty: [{ id: 'program-potwierdzenie', typGeneratora: 'programy_szkolen', tytul: 'Program', stanCyklu: 'kopia_robocza', daneDokumentu: {}, metadaneGeneratora: {} }], historia: [] }))
  const stanPrzed = magazyn.get(kluczRejestruDokumentow)!
  const zapiszOryginalnie = localStorage.setItem
  let liczbaZapisowRejestru = 0
  localStorage.setItem = ((klucz: string, wartosc: string) => {
    if (klucz === kluczRejestruDokumentow && ++liczbaZapisowRejestru === 2) throw new Error('Kontrolowany błąd potwierdzenia')
    magazyn.set(klucz, wartosc)
  }) as Storage['setItem']
  try { assert.throws(() => wykonajMigracjeStarszychDokumentow(), /Kontrolowany błąd potwierdzenia/) } finally { localStorage.setItem = zapiszOryginalnie }
  assert.equal(magazyn.get(kluczRejestruDokumentow), stanPrzed)
})

test('uszkodzony rejestr docelowy zatrzymuje analizę bez zapisu', () => {
  magazyn.clear()
  magazyn.set(kluczRejestruDokumentow, '{uszkodzony')
  const przed = migawkaMagazynu()
  assert.throws(() => analizujMigracjeStarszychDokumentow(), /uszkodzony JSON/)
  assert.deepEqual(migawkaMagazynu(), przed)
})

test('analiza E4 uznaje zdjęcie z błędnym lub brakującym etapem kompletowania za niespójne', async () => {
  const bajty = new Uint8Array([1, 2, 3])
  const skrot = (dane: Uint8Array<ArrayBuffer>) => sha256Kopii(dane.buffer)
  for (const [etap, brakZdjec] of [['PO_SKOMPLETOWANIU', 0], ['INNY_ETAP', 1], [undefined, 1]] as const) {
    magazyn.clear()
    const zalacznik = { id: 'z1', typ: 'ZDJECIE_PACZKI', dane: '', weryfikacjaPaczki: { paczkaId: 'p1', etap, odcisk: 'o1' } }
    magazyn.set(kluczRejestruDokumentow, JSON.stringify({ wersja: 3, historia: [], dokumenty: [{ id: 'd1', typ: 'CHECKLISTA_PACZKI', daneDokumentu: { paczki: [{ id: 'p1' }], zalaczniki: [zalacznik] } }] }))
    const zdjecie = { klucz: ['d1', 'p1', 'z1'], odcisk: 'o1', typ: 'image/png', rozmiar: bajty.length, sha256: await skrot(bajty), dane: Buffer.from(bajty).toString('base64') }
    const zawartosc = JSON.stringify({ kopia: serializujBackup(utworzBackup()), pozostaleKlucze: {}, zdjecia: [zdjecie] })
    const manifest = { wersja: 1, algorytm: 'SHA-256', sha256: await skrot(new TextEncoder().encode(zawartosc)), liczbaZdjec: 1 }
    const { raport } = await odczytajBackupMigracjiE4(JSON.stringify({ manifest, zawartosc }))
    assert.equal(raport.brakZdjec, brakZdjec, `etap: ${etap}`)
  }
})
