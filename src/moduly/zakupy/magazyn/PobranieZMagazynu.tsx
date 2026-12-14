import { useDeferredValue, useMemo, useState } from 'react'
import type { Uzytkownik } from '../../../kartoteki/uzytkownicy/typyUzytkownikow'
import { czyMozeEdytowacMapeMagazynu } from '../../../kartoteki/uzytkownicy/uprawnienia'
import type { LokalizacjaMapy, DaneMagazynowe } from '../modele/zakupy'
import { zbudujListeDoPobrania, type PozycjaPobrania } from '../logika/pobraniaMagazynowe'
import { zapiszPobranieZMagazynu } from '../uslugi/pobraniaMagazynowe'
import './pobranieZMagazynu.css'

type Koszyk = Record<string, number> // klucz: JSON [produktId, wariantId, lokalizacjaId]
const klucz = (produktId: string, wariantId: string | undefined, lokalizacjaId: string) => JSON.stringify([produktId, wariantId, lokalizacjaId])

export default function PobranieZMagazynu({ dane, lokalizacje, uzytkownik, odswiez }: {
  dane: DaneMagazynowe; lokalizacje: LokalizacjaMapy[]; uzytkownik: Uzytkownik | null; odswiez: () => void
}) {
  const [fraza, ustawFraze] = useState('')
  const [koszyk, ustawKoszyk] = useState<Koszyk>({})
  const [komunikat, ustawKomunikat] = useState<{ rodzaj: 'ok' | 'blad'; tekst: string } | null>(null)
  const [zapisuje, ustawZapisuje] = useState(false)
  const opozniona = useDeferredValue(fraza)
  const lista = useMemo(() => zbudujListeDoPobrania(dane, lokalizacje, opozniona), [dane, lokalizacje, opozniona])
  const pelnaLista = useMemo(() => zbudujListeDoPobrania(dane, lokalizacje), [dane, lokalizacje])
  const mozeZapisac = czyMozeEdytowacMapeMagazynu(uzytkownik)
  const pozycjeKoszyka = Object.entries(koszyk).filter(([, ilosc]) => ilosc > 0)
  const sumaSztuk = pozycjeKoszyka.reduce((suma, [, ilosc]) => suma + ilosc, 0)

  function zmien(produktId: string, wariantId: string | undefined, lokalizacjaId: string, ilosc: number, maksimum: number) {
    const k = klucz(produktId, wariantId, lokalizacjaId)
    const nowa = Math.max(0, Math.min(maksimum, Number.isFinite(ilosc) ? ilosc : 0))
    ustawKomunikat(null)
    ustawKoszyk((obecny) => { const kopia = { ...obecny }; if (nowa > 0) kopia[k] = nowa; else delete kopia[k]; return kopia })
  }
  function zatwierdz() {
    if (!pozycjeKoszyka.length || zapisuje) return
    ustawZapisuje(true)
    const pozycje: PozycjaPobrania[] = pozycjeKoszyka.map(([k, ilosc]) => {
      const [produktId, wariantProduktuId, lokalizacjaId] = JSON.parse(k) as [string, string | null, string]
      return { produktId, wariantProduktuId: wariantProduktuId ?? undefined, lokalizacjaId, ilosc }
    })
    const wynik = zapiszPobranieZMagazynu(pozycje, uzytkownik)
    ustawZapisuje(false)
    if (wynik.blad) { ustawKomunikat({ rodzaj: 'blad', tekst: wynik.blad }); odswiez(); return }
    ustawKoszyk({})
    ustawKomunikat({ rodzaj: 'ok', tekst: `Zapisano pobranie: ${pozycjeKoszyka.length} poz., razem ${sumaSztuk}.` })
    odswiez()
  }

  return <section className="pobranie" aria-labelledby="pobranie-tytul">
    <h2 id="pobranie-tytul">Pobranie z magazynu</h2>
    {!mozeZapisac && <p role="alert">Twoje konto nie ma uprawnienia do zapisu ruchów magazynowych.</p>}
    <label className="pobranie__szukaj">Szukaj produktu lub miejsca
      <input type="search" inputMode="search" enterKeyHint="search" autoComplete="off" value={fraza} onChange={(z) => ustawFraze(z.target.value)} placeholder="np. papier, koperta, REG-02" />
    </label>
    <p className="pobranie__podpowiedz" aria-live="polite">{pelnaLista.length ? `Pozycji do pobrania: ${lista.length}` : 'Brak produktów ze stanem w aktywnych lokalizacjach. Przyjmij zapas na mapie magazynu.'}</p>
    <ul className="pobranie__lista">
      {lista.map((produkt) => <li key={produkt.klucz} className="pobranie__produkt">
        <strong>{produkt.nazwa}</strong>
        {produkt.miejsca.map((miejsce) => {
          const ilosc = koszyk[klucz(produkt.produktId, produkt.wariantProduktuId, miejsce.lokalizacjaId)] ?? 0
          const etykieta = `${produkt.nazwa}, ${miejsce.adres}`
          return <div key={miejsce.stanId} className="pobranie__miejsce">
            <span className="pobranie__adres">{miejsce.adres}<small>Stan: {miejsce.ilosc} {produkt.jednostkaMiary}</small></span>
            <div className="pobranie__krokowy" role="group" aria-label={`Ilość do pobrania: ${etykieta}`}>
              <button type="button" aria-label={`Mniej: ${etykieta}`} disabled={ilosc <= 0 || !mozeZapisac} onClick={() => zmien(produkt.produktId, produkt.wariantProduktuId, miejsce.lokalizacjaId, ilosc - 1, miejsce.ilosc)}>−</button>
              <input type="number" inputMode="decimal" min={0} max={miejsce.ilosc} step="any" aria-label={`Ilość: ${etykieta}`} value={ilosc || ''} placeholder="0" disabled={!mozeZapisac}
                onChange={(z) => zmien(produkt.produktId, produkt.wariantProduktuId, miejsce.lokalizacjaId, z.target.value === '' ? 0 : Number(z.target.value), miejsce.ilosc)} />
              <button type="button" aria-label={`Więcej: ${etykieta}`} disabled={ilosc >= miejsce.ilosc || !mozeZapisac} onClick={() => zmien(produkt.produktId, produkt.wariantProduktuId, miejsce.lokalizacjaId, ilosc + 1, miejsce.ilosc)}>+</button>
            </div>
          </div>
        })}
      </li>)}
    </ul>
    <div className="pobranie__pasek" role="region" aria-label="Podsumowanie pobrania">
      <span aria-live="polite">{pozycjeKoszyka.length ? `W koszyku: ${pozycjeKoszyka.length} poz., razem ${sumaSztuk}` : 'Koszyk pusty'}</span>
      <button type="button" disabled={!pozycjeKoszyka.length} onClick={() => ustawKoszyk({})}>Wyczyść</button>
      <button type="button" className="pobranie__zatwierdz" disabled={!pozycjeKoszyka.length || !mozeZapisac || zapisuje} onClick={zatwierdz}>{zapisuje ? 'Zapisywanie…' : 'Zapisz pobranie'}</button>
    </div>
    {komunikat && <p role={komunikat.rodzaj === 'blad' ? 'alert' : 'status'} className={`pobranie__komunikat pobranie__komunikat--${komunikat.rodzaj}`}>{komunikat.tekst}</p>}
  </section>
}
