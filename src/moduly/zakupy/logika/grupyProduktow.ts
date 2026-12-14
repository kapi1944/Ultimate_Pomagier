import type { GrupaProduktu, Produkt } from '../modele/zakupy'

// Kolejność i podział odpowiadają arkuszowi stałych zamówień SEMPER.
// ID są zapisywane w produktach: przy zmianie nazwy grupy nie zmieniaj ID.
export const grupyProduktow = [
  { id: 'papier-i-oprawa', nazwa: 'Papier i oprawa dokumentów' },
  { id: 'materialy-firmowe', nazwa: 'Materiały firmowe SEMPER i IIST' },
  { id: 'koperty-i-pakowanie', nazwa: 'Koperty i pakowanie' },
  { id: 'kartony', nazwa: 'Kartony' },
  { id: 'grzbiety', nazwa: 'Grzbiety' },
] as const satisfies readonly GrupaProduktu[]

export type IdGrupyProduktow = (typeof grupyProduktow)[number]['id']

export const grupaPozostalychProduktow: GrupaProduktu = { id: 'pozostale', nazwa: 'Pozostałe' }

export type ProduktyWGrupie = { grupa: GrupaProduktu; produkty: Produkt[] }

// Zachowuje kolejność produktów w grupie. Produkt bez grupy lub z nieznaną grupą trafia do „Pozostałych”,
// więc nic nie znika z katalogu. Puste grupy są pomijane.
export function pogrupujProdukty(produkty: Produkt[]): ProduktyWGrupie[] {
  const wynik: ProduktyWGrupie[] = grupyProduktow.map((grupa) => ({ grupa, produkty: [] }))
  const pozostale: ProduktyWGrupie = { grupa: grupaPozostalychProduktow, produkty: [] }
  for (const produkt of produkty) {
    const grupa = wynik.find((pozycja) => pozycja.grupa.id === produkt.grupaProduktuId) ?? pozostale
    grupa.produkty.push(produkt)
  }
  return [...wynik, pozostale].filter((pozycja) => pozycja.produkty.length > 0)
}
