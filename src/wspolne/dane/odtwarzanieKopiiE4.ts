import { czyLogowanieDesktopowe } from '../../aplikacja/logowanie/daneDesktop'
import { pobierzZalogowanegoUzytkownika } from '../../aplikacja/logowanie/sesjaUzytkownika'
import { czyTrybDemonstracyjny } from '../../aplikacja/logowanie/uwierzytelnianie'
import { czyMozeZarzadzacUzytkownikami } from '../../kartoteki/uzytkownicy/uprawnienia'
import { dopiszZdjeciaZKopii, usunZdjeciaOdtworzenia } from '../../moduly/dokumenty/generatory/checklisty_paczek/zdjeciaPaczek'
import { czyDozwolonyKluczKopii, kluczOdtworzeniaE4, sha256Kopii, utworzKopieLokalnaPrzedOperacja } from './backupDanych'
import { odczytajBackupMigracjiE4 } from './backupMigracjiE4'

const nazwaBlokady = 'pomagier-odtwarzanie-e4'
type StanOdtworzenia = 'ZDJECIA' | 'IMPORT' | 'UKONCZONE' | 'WYCOFANIE'
type Odtworzenie = { id: string; kontoId: string; stan: StanOdtworzenia; dodawaneKlucze: Array<[string, string]>; liczbaZdjec: number }

export function czyMoznaOdtworzycE4(konto = pobierzZalogowanegoUzytkownika()) {
  return czyMozeZarzadzacUzytkownikami(konto) && (czyTrybDemonstracyjny || czyLogowanieDesktopowe())
}

function pobierzOperatora() {
  const konto = pobierzZalogowanegoUzytkownika()
  if (!konto || !czyMoznaOdtworzycE4(konto)) throw new Error('Odtworzenie E4 wymaga uprawnionego konta na odizolowanym profilu Windows.')
  return konto.id
}

function pobierzOdtworzenie(): Odtworzenie | null {
  const zapis = localStorage.getItem(kluczOdtworzeniaE4)
  if (zapis === null) return null
  const dane = JSON.parse(zapis) as Partial<Odtworzenie> | null
  if (!dane || typeof dane.id !== 'string' || !dane.id || typeof dane.kontoId !== 'string' || !dane.kontoId
    || !dane.stan || !['ZDJECIA', 'IMPORT', 'UKONCZONE', 'WYCOFANIE'].includes(dane.stan)
    || typeof dane.liczbaZdjec !== 'number' || !Number.isSafeInteger(dane.liczbaZdjec) || dane.liczbaZdjec < 0
    || !Array.isArray(dane.dodawaneKlucze) || dane.dodawaneKlucze.some((wpis) => !Array.isArray(wpis) || wpis.length !== 2
      || typeof wpis[0] !== 'string' || !czyDozwolonyKluczKopii(wpis[0]) || typeof wpis[1] !== 'string' || !/^[a-f0-9]{64}$/.test(wpis[1]))
    || new Set(dane.dodawaneKlucze.map(([klucz]) => klucz)).size !== dane.dodawaneKlucze.length) {
    throw new Error('Nie można odczytać kopii ochronnej operacji E4.')
  }
  return { id: dane.id, kontoId: dane.kontoId, stan: dane.stan, dodawaneKlucze: dane.dodawaneKlucze, liczbaZdjec: dane.liczbaZdjec }
}

function zBlokadaE4<T>(operacja: () => Promise<T>) {
  if (!navigator.locks) throw new Error('Odtwarzanie E4 wymaga blokady zapisu profilu. Otwórz aplikację Windows.')
  return navigator.locks.request(nazwaBlokady, operacja)
}

function skrotWartosci(tekst: string) {
  return sha256Kopii(new TextEncoder().encode(tekst).buffer)
}

async function pobierzDodaneWartosci(odtworzenie: Odtworzenie, wymagajNiezmienionych: boolean) {
  const dane = new Map<string, string>()
  for (const [klucz, odcisk] of odtworzenie.dodawaneKlucze) {
    const obecna = localStorage.getItem(klucz)
    if (obecna === null) continue
    if (await skrotWartosci(obecna) === odcisk) dane.set(klucz, obecna)
    else if (wymagajNiezmienionych) throw new Error('Po odtworzeniu zmieniono dane. Zachowaj bieżący profil i nie wycofuj tej operacji automatycznie.')
  }
  return dane
}

async function wycofajZapis(odtworzenie: Odtworzenie, wymagajNiezmienionych = false) {
  const dane = odtworzenie.stan === 'ZDJECIA' ? new Map<string, string>() : await pobierzDodaneWartosci(odtworzenie, wymagajNiezmienionych)
  if ([...dane].some(([klucz, wartosc]) => localStorage.getItem(klucz) !== wartosc)) throw new Error('Dane zmieniły się podczas kontroli wycofania E4.')
  if (wymagajNiezmienionych) {
    if (pobierzOperatora() !== odtworzenie.kontoId) throw new Error('Konto zmieniło się podczas wycofania E4.')
    localStorage.setItem(kluczOdtworzeniaE4, JSON.stringify({ ...odtworzenie, stan: 'WYCOFANIE' }))
  }
  for (const klucz of dane.keys()) localStorage.removeItem(klucz)
  if (odtworzenie.liczbaZdjec) await usunZdjeciaOdtworzenia(odtworzenie.id)
  localStorage.removeItem(kluczOdtworzeniaE4)
}

export async function odzyskajPrzerwaneOdtworzenieE4() {
  const operacja = pobierzOdtworzenie()
  if (!operacja || operacja.stan === 'UKONCZONE') return
  await zBlokadaE4(async () => {
    const aktualna = pobierzOdtworzenie()
    if (aktualna && aktualna.stan !== 'UKONCZONE') await wycofajZapis(aktualna)
  })
}

export function czyMoznaWycofacE4() {
  const operacja = pobierzOdtworzenie()
  const konto = pobierzZalogowanegoUzytkownika()
  return operacja?.stan === 'UKONCZONE' && konto?.id === operacja.kontoId && czyMoznaOdtworzycE4(konto)
}

export async function wycofajOdtworzenieE4() {
  await zBlokadaE4(async () => {
    const kontoId = pobierzOperatora()
    const operacja = pobierzOdtworzenie()
    if (!operacja || operacja.stan !== 'UKONCZONE' || operacja.kontoId !== kontoId) throw new Error('Brak odtworzenia E4 do wycofania w tym profilu.')
    await wycofajZapis(operacja, true)
  })
}

export async function odtworzKopieE4(tekst: string) {
  const kontoId = pobierzOperatora()
  const { daneProfilu, zdjecia, raport } = await odczytajBackupMigracjiE4(tekst)
  if (raport.brakZdjec) throw new Error('Kopia zawiera brakujące lub niespójne zdjęcia. Nie można jej odtworzyć.')
  return zBlokadaE4(async () => {
    if (pobierzOperatora() !== kontoId) throw new Error('Konto zmieniło się podczas analizy kopii.')
    if (pobierzOdtworzenie()) throw new Error('Ten profil ma już operację E4. Do kolejnej migracji użyj pustego profilu.')
    const dodawane = new Map<string, string>()
    const odtworzenie: Odtworzenie = { id: crypto.randomUUID(), kontoId, stan: 'ZDJECIA', dodawaneKlucze: [], liczbaZdjec: zdjecia.length }
    for (const [klucz, wartosc] of Object.entries(daneProfilu)) {
      const obecna = localStorage.getItem(klucz)
      if (obecna === wartosc) continue
      if (obecna !== null) throw new Error('Dane z kopii są w konflikcie z profilem docelowym. Użyj pustego profilu.')
      dodawane.set(klucz, wartosc)
      odtworzenie.dodawaneKlucze.push([klucz, await skrotWartosci(wartosc)])
    }
    if (!dodawane.size && !zdjecia.length) throw new Error('Kopia nie zawiera nowych danych do odtworzenia.')
    utworzKopieLokalnaPrzedOperacja('PRZED_OPERACJA')
    localStorage.setItem(kluczOdtworzeniaE4, JSON.stringify(odtworzenie))
    try {
      if (zdjecia.length) await dopiszZdjeciaZKopii(odtworzenie.id, zdjecia)
      if (pobierzOperatora() !== kontoId || [...dodawane.keys()].some((klucz) => localStorage.getItem(klucz) !== null)) {
        throw new Error('Profil docelowy zmienił się podczas odtwarzania.')
      }
      localStorage.setItem(kluczOdtworzeniaE4, JSON.stringify({ ...odtworzenie, stan: 'IMPORT' }))
      odtworzenie.stan = 'IMPORT'
      for (const [klucz, wartosc] of dodawane) localStorage.setItem(klucz, wartosc)
      if ([...dodawane].some(([klucz, wartosc]) => localStorage.getItem(klucz) !== wartosc)) throw new Error('Nie udało się potwierdzić zapisu danych E4.')
      localStorage.setItem(kluczOdtworzeniaE4, JSON.stringify({ ...odtworzenie, stan: 'UKONCZONE' }))
      return raport
    } catch (blad) {
      await wycofajZapis(odtworzenie)
      throw blad
    }
  })
}
