import type { Produkt } from '../modele/zakupy'

// ID są stabilne: wskazują je stany i ruchy magazynowe. Nie zmieniaj ich przy poprawianiu nazw.
const pozycje: [id: string, nazwa: string, jednostkaMiary?: string][] = [
  ['regularny-ramka-biala', 'Ramka biała'],
  ['regularny-obwoluta-a4-ofertowka', 'Obwoluta A4 (ofertówka)'],
  ['regularny-okladka-czarna-chromolux', 'Okładka czarna CHROMOLUX'],
  ['regularny-okladka-foliowa-raport-150um', 'Okładka foliowa (raport) 150um'],
  ['regularny-papier-dyplomowy', 'Papier dyplomowy'],
  ['regularny-papier-a4', 'Papier A4', 'ryza'],
  ['regularny-dlugopis-semper', 'Długopis SEMPER'],
  ['regularny-teczka-semper', 'Teczka SEMPER'],
  ['regularny-notatnik-a4-semper', 'Notatnik A4 SEMPER'],
  ['regularny-torba-semper', 'Torba SEMPER'],
  ['regularny-okladka-semper', 'Okładka SEMPER'],
  ['regularny-okladka-iist', 'Okładka IIST'],
  ['regularny-koperta-xxl-babelkowa-l-21', 'Koperta XXL bąbelkowa L/21'],
  ['regularny-koperta-xl-babelkowa-h-18', 'Koperta XL bąbelkowa H/18'],
  ['regularny-koperta-c4-box-z-dnem', 'Koperta C4 BOX (z dnem)'],
  ['regularny-koperta-c4-rozszerzana', 'Koperta C4 rozszerzana'],
  ['regularny-koperta-c4', 'Koperta C4'],
  ['regularny-koperta-b4-szersza', 'Koperta B4 (szersza)'],
  ['regularny-koperta-srednia-c5', 'Koperta średnia C5'],
  ['regularny-koperta-mala-c6', 'Koperta mała C6'],
  ['regularny-koperta-kurierska-tekturowa', 'Koperta kurierska (tekturowa)'],
  ['regularny-foliopaki-c3-350x460', 'Foliopaki C3 350x460'],
  ['regularny-tasma-pakowa-3m-scotch-309-brazowa-50-x-66', 'Taśma pakowa 3M Scotch 309 brązowa, 50 x 66'],
  ['regularny-karton-8-cm', 'Karton 8 cm'],
  ['regularny-karton-10-cm', 'Karton 10 cm'],
  ['regularny-karton-15-cm', 'Karton 15 cm'],
  ['regularny-karton-20-cm', 'Karton 20 cm'],
  ['regularny-karton-25-cm', 'Karton 25 cm'],
  ['regularny-karton-30-cm', 'Karton 30 cm'],
  ['regularny-grzbiety-8-mm', 'Grzbiety 8 mm'],
  ['regularny-grzbiety-10-mm', 'Grzbiety 10 mm'],
  ['regularny-grzbiety-12-mm', 'Grzbiety 12 mm'],
  ['regularny-grzbiety-14-mm', 'Grzbiety 14 mm'],
  ['regularny-grzbiety-16-mm', 'Grzbiety 16 mm'],
  ['regularny-grzbiety-18-mm', 'Grzbiety 18 mm'],
  ['regularny-grzbiety-19-mm', 'Grzbiety 19 mm'],
  ['regularny-grzbiety-20-mm', 'Grzbiety 20 mm'],
  ['regularny-grzbiety-22-mm', 'Grzbiety 22 mm'],
  ['regularny-grzbiety-25-mm', 'Grzbiety 25 mm'],
  ['regularny-grzbiety-28-mm', 'Grzbiety 28 mm'],
]

const kluczNazwy = (nazwa: string) => nazwa.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl-PL')

// Dopełnia wspólny katalog bez nadpisywania zapisanych danych. Produkt dodany wcześniej ręcznie
// pod tą samą nazwą zostaje oznaczony zamiast zdublowany.
export function uzupelnijRegularnieKupowaneProdukty(produkty: Produkt[]): Produkt[] {
  const uzupelnione = [...produkty]
  for (const [id, nazwa, jednostkaMiary = 'szt.'] of pozycje) {
    let indeks = uzupelnione.findIndex((produkt) => produkt.id === id)
    if (indeks < 0) indeks = uzupelnione.findIndex((produkt) => kluczNazwy(produkt.nazwa) === kluczNazwy(nazwa))
    if (indeks < 0) uzupelnione.push({ id, nazwa, jednostkaMiary, rodzaj: 'MATERIAL_ZUZYWALNY', sposobEwidencji: 'ILOSCIOWY', czyAktywny: true, czyRegularnieKupowany: true })
    else if (uzupelnione[indeks].czyRegularnieKupowany === undefined) uzupelnione[indeks] = { ...uzupelnione[indeks], czyRegularnieKupowany: true }
  }
  return uzupelnione
}
