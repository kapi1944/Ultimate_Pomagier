import { pobierzZdjeciaPaczekDoBackupu } from '../../moduly/dokumenty/generatory/checklisty_paczek/zdjeciaPaczek'
import type { DaneChecklistyPaczki } from '../../moduly/dokumenty/generatory/checklisty_paczek/modelChecklistyPaczki'
import { kluczRejestruDokumentow, type StanRejestruDokumentow } from '../dokumenty/rejestrDokumentow'
import { odczytajZapisRejestru } from '../dokumenty/serializacjaRejestruDokumentow'
import { czyDozwolonyKluczKopii, czyHistorycznyKluczPomijanyZKopii, pobierzKluczeKategorii, serializujBackup, sha256Kopii, sprawdzBackup, utworzBackup } from './backupDanych'

type ZdjecieWKopii = { klucz: [string, string, string]; odcisk: string; typ: string; rozmiar: number; sha256: string; dane: string }
type ZawartoscKopii = { kopia: string; pozostaleKlucze: Record<string, string>; zdjecia: ZdjecieWKopii[] }

function skrotTekstu(tekst: string) {
  return sha256Kopii(new TextEncoder().encode(tekst).buffer)
}

function odczytajBase64(plik: Blob) {
  return new Promise<string>((rozwiaz, odrzuc) => {
    const czytnik = new FileReader()
    czytnik.onload = () => typeof czytnik.result === 'string'
      ? rozwiaz(czytnik.result.slice(czytnik.result.indexOf(',') + 1))
      : odrzuc(new Error('Nie udało się zakodować zdjęcia.'))
    czytnik.onerror = () => odrzuc(czytnik.error)
    czytnik.readAsDataURL(plik)
  })
}

export async function utworzBackupMigracjiE4() {
  const kopia = utworzBackup()
  const pozostaleKlucze = Object.fromEntries(pobierzKluczeKategorii('WSZYSTKO').flatMap((klucz) => {
    const zapis = localStorage.getItem(klucz)
    return zapis !== null && !Object.hasOwn(kopia.dane, klucz) ? [[klucz, zapis]] : []
  }))
  const zdjecia = []
  for (const { klucz, odcisk, plik } of await pobierzZdjeciaPaczekDoBackupu()) {
    zdjecia.push({ klucz, odcisk, typ: plik.type, rozmiar: plik.size, sha256: await sha256Kopii(await plik.arrayBuffer()), dane: await odczytajBase64(plik) })
  }
  const odczytaneKlucze = { ...kopia.dane, ...pozostaleKlucze }
  const aktualneKlucze = pobierzKluczeKategorii('WSZYSTKO').filter((klucz) => localStorage.getItem(klucz) !== null)
  if (aktualneKlucze.length !== Object.keys(odczytaneKlucze).length
    || aktualneKlucze.some((klucz) => odczytaneKlucze[klucz] !== localStorage.getItem(klucz))) {
    throw new Error('Dane zmieniły się podczas odczytu. Zakończ edycję i ponownie utwórz kopię.')
  }
  const zawartosc = JSON.stringify({ kopia: serializujBackup(kopia), pozostaleKlucze, zdjecia } satisfies ZawartoscKopii)
  const manifest = { wersja: 1, algorytm: 'SHA-256', sha256: await skrotTekstu(zawartosc), liczbaZdjec: zdjecia.length }
  return JSON.stringify({ manifest, zawartosc })
}

export async function odczytajBackupMigracjiE4(tekst: string) {
  const { manifest, zawartosc } = JSON.parse(tekst) as {
    manifest?: { wersja?: number; algorytm?: string; sha256?: string; liczbaZdjec?: number }; zawartosc?: unknown
  }
  if (manifest?.wersja !== 1 || manifest.algorytm !== 'SHA-256' || typeof zawartosc !== 'string'
    || manifest.sha256 !== await skrotTekstu(zawartosc)) {
    throw new Error('Manifest lub suma kontrolna kopii migracyjnej jest nieprawidłowa.')
  }
  const { kopia, pozostaleKlucze, zdjecia } = JSON.parse(zawartosc) as ZawartoscKopii
  if (typeof kopia !== 'string' || !pozostaleKlucze || typeof pozostaleKlucze !== 'object' || Array.isArray(pozostaleKlucze)
    || Object.values(pozostaleKlucze).some((zapis) => typeof zapis !== 'string')
    || !Array.isArray(zdjecia) || manifest.liczbaZdjec !== zdjecia.length) throw new Error('Kopia migracyjna ma nieprawidłową strukturę.')
  const wynik = sprawdzBackup(kopia)
  if (!wynik.poprawny || !wynik.backup) throw new Error(wynik.blad ?? 'Niepoprawny backup danych.')
  const daneKopii = wynik.backup.dane
  if (Object.keys(pozostaleKlucze).some((klucz) => Object.hasOwn(daneKopii, klucz)
    || (!czyDozwolonyKluczKopii(klucz) && !czyHistorycznyKluczPomijanyZKopii(klucz)))) throw new Error('Kopia E4 zawiera niedozwolone lub powtórzone dane profilu.')
  const daneProfilu = Object.fromEntries([...Object.entries(daneKopii), ...Object.entries(pozostaleKlucze)]
    .filter(([klucz]) => czyDozwolonyKluczKopii(klucz) && klucz !== 'ultimate-pomagier-aktywny-widok'))

  const odciskiZdjec = new Map<string, string>()
  const plikiZdjec = []
  for (const zdjecie of zdjecia) {
    if (!Array.isArray(zdjecie?.klucz) || zdjecie.klucz.length !== 3 || !zdjecie.klucz.every((id) => typeof id === 'string' && id)
      || !['image/jpeg', 'image/png', 'image/webp'].includes(zdjecie.typ) || typeof zdjecie.dane !== 'string'
      || typeof zdjecie.odcisk !== 'string' || !Number.isSafeInteger(zdjecie.rozmiar) || zdjecie.rozmiar < 1 || zdjecie.rozmiar > 12 * 1024 * 1024
      || zdjecie.dane.length !== 4 * Math.ceil(zdjecie.rozmiar / 3)) {
      throw new Error('Kopia zawiera nieprawidłowe metadane zdjęcia.')
    }
    const klucz = JSON.stringify(zdjecie.klucz)
    if (odciskiZdjec.has(klucz)) throw new Error('Kopia zawiera zduplikowane zdjęcie paczki.')
    const bajty = Uint8Array.from(atob(zdjecie.dane), (znak) => znak.charCodeAt(0))
    if (bajty.length !== zdjecie.rozmiar || await sha256Kopii(bajty.buffer) !== zdjecie.sha256) {
      throw new Error('Suma kontrolna jednego ze zdjęć jest nieprawidłowa.')
    }
    odciskiZdjec.set(klucz, zdjecie.odcisk)
    plikiZdjec.push({ klucz: zdjecie.klucz, odcisk: zdjecie.odcisk, plik: new Blob([bajty], { type: zdjecie.typ }) })
  }

  const zapis = daneProfilu[kluczRejestruDokumentow]
  const odczyt = zapis === undefined ? {} : odczytajZapisRejestru(zapis)
  if (!odczyt || typeof odczyt !== 'object' || Array.isArray(odczyt)) throw new Error('Kopia zawiera nieprawidłowy rejestr dokumentów.')
  const stan = odczyt as Partial<StanRejestruDokumentow>
  if ((stan.dokumenty !== undefined && !Array.isArray(stan.dokumenty)) || (stan.historia !== undefined && !Array.isArray(stan.historia))) {
    throw new Error('Kopia zawiera nieprawidłową listę dokumentów lub historię.')
  }
  const dokumenty = stan.dokumenty ?? []
  if (dokumenty.some((dokument) => !dokument || typeof dokument.id !== 'string' || !dokument.id.trim())) {
    throw new Error('Kopia zawiera dokument bez poprawnego identyfikatora.')
  }
  const dokumentyPoId = new Set(dokumenty.map((dokument) => dokument.id))
  if (dokumentyPoId.size !== dokumenty.length) throw new Error('Kopia zawiera zduplikowane identyfikatory dokumentów.')
  const powiazaneZdjecia = new Set<string>()
  let brakZdjec = 0
  for (const dokument of dokumenty) {
    if (dokument.typ !== 'CHECKLISTA_PACZKI') continue
    const dane = dokument.daneDokumentu as Partial<DaneChecklistyPaczki> | null
    const paczki = dane?.paczki ?? []
    const zalaczniki = dane?.zalaczniki ?? []
    if (!Array.isArray(paczki) || !Array.isArray(zalaczniki) || paczki.some((paczka) => typeof paczka?.id !== 'string' || !paczka.id)
      || zalaczniki.some((zalacznik) => typeof zalacznik?.id !== 'string' || !zalacznik.id)) throw new Error('Kopia zawiera nieprawidłową checklistę.')
    const paczkiPoId = new Set(paczki.map((paczka) => paczka.id))
    if (paczkiPoId.size !== paczki.length) throw new Error('Checklista zawiera zduplikowane identyfikatory paczek.')
    if (new Set(zalaczniki.map((zalacznik) => zalacznik.id)).size !== zalaczniki.length) throw new Error('Checklista zawiera zduplikowane identyfikatory załączników.')
    for (const zalacznik of zalaczniki) {
      const weryfikacja = zalacznik.weryfikacjaPaczki
      if (zalacznik.typ !== 'ZDJECIE_PACZKI') continue
      if (!weryfikacja) { if (!zalacznik.dane) brakZdjec += 1; continue }
      const klucz = JSON.stringify([dokument.id, weryfikacja.paczkaId, zalacznik.id])
      if (powiazaneZdjecia.has(klucz)) throw new Error('Checklista zawiera zduplikowane odwołanie do zdjęcia.')
      powiazaneZdjecia.add(klucz)
      if (!paczkiPoId.has(weryfikacja.paczkaId) || weryfikacja.etap !== 'PO_SKOMPLETOWANIU' || odciskiZdjec.get(klucz) !== weryfikacja.odcisk) brakZdjec += 1
    }
  }
  const raport = {
    dokumenty: dokumenty.length, historia: stan.historia?.length ?? 0, zdjecia: zdjecia.length, brakZdjec,
    zdjeciaArchiwalneLubBezPowiazania: [...odciskiZdjec.keys()].filter((klucz) => !powiazaneZdjecia.has(klucz)).length,
  }
  return { raport, daneProfilu, zdjecia: plikiZdjec }
}

export async function sprawdzBackupMigracjiE4(tekst: string) {
  return (await odczytajBackupMigracjiE4(tekst)).raport
}
