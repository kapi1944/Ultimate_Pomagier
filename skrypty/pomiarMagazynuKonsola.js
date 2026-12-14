// Etap 0 migracji do IndexedDB: pomiar profilu przeglądarki (wersja web lub dev).
// Wklej całość do konsoli DevTools na stronie Ultimate Pomagiera. Skrypt tylko czyta dane:
// nie zapisuje do localStorage i nie tworzy baz IndexedDB. Pobiera plik JSON z nazwami kluczy i rozmiarami, bez wartości.
// Plik przetwórz: node --import ./testy/rejestrujLoaderTs.mjs skrypty/pomiarMagazynuDanych.mjs <plik>
(async () => {
  const kluczRejestru = 'ultimatePomagier.rejestrDokumentow.v1'
  const ostrzezenia = []

  async function dlugoscRozpakowanegoRejestru(zapis) {
    const odczyt = JSON.parse(zapis)
    if (!odczyt || odczyt.wersja !== 4 || odczyt.kodowanie !== 'gzip-base64') return undefined
    const bajty = Uint8Array.from(atob(odczyt.dane), (znak) => znak.charCodeAt(0))
    const strumien = new Blob([bajty]).stream().pipeThrough(new DecompressionStream('gzip'))
    return (await new Response(strumien).text()).length
  }

  const wpisy = []
  for (let indeks = 0; indeks < localStorage.length; indeks += 1) {
    const klucz = localStorage.key(indeks)
    if (klucz === null) continue
    const wartosc = localStorage.getItem(klucz) ?? ''
    const wpis = { klucz, znaki: klucz.length + wartosc.length }
    if (klucz === kluczRejestru) {
      try {
        const rozpakowany = await dlugoscRozpakowanegoRejestru(wartosc)
        if (rozpakowany !== undefined) wpis.znakiRozpakowane = klucz.length + rozpakowany
      } catch (blad) {
        ostrzezenia.push(`Nie udało się rozpakować rejestru dokumentów: ${blad instanceof Error ? blad.message : String(blad)}`)
      }
    }
    wpisy.push(wpis)
  }

  let zdjecia = null
  const bazy = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : []
  if (bazy.some((baza) => baza.name === 'ultimatePomagier.zdjeciaPaczek')) {
    zdjecia = await new Promise((rozwiaz, odrzuc) => {
      const otwarcie = indexedDB.open('ultimatePomagier.zdjeciaPaczek')
      otwarcie.onupgradeneeded = () => otwarcie.transaction?.abort()
      otwarcie.onerror = () => odrzuc(otwarcie.error)
      otwarcie.onsuccess = () => {
        const baza = otwarcie.result
        if (!baza.objectStoreNames.contains('zdjecia')) { baza.close(); rozwiaz({ liczba: 0, bajty: 0 }); return }
        const zadanie = baza.transaction('zdjecia', 'readonly').objectStore('zdjecia').getAll()
        zadanie.onerror = () => { baza.close(); odrzuc(zadanie.error) }
        zadanie.onsuccess = () => {
          baza.close()
          const zapisy = zadanie.result
          rozwiaz({ liczba: zapisy.length, bajty: zapisy.reduce((suma, zapis) => suma + (zapis?.plik instanceof Blob ? zapis.plik.size : 0), 0) })
        }
      }
    })
  } else if (typeof indexedDB.databases !== 'function') {
    ostrzezenia.push('Przeglądarka nie udostępnia listy baz IndexedDB; pominięto zdjęcia paczek.')
  }

  const szacunek = navigator.storage?.estimate ? await navigator.storage.estimate() : null
  const wynik = {
    rodzaj: 'pomiar-magazynu-konsola',
    utworzono: new Date().toISOString(),
    origin: location.origin,
    wpisy,
    zdjecia,
    szacunek: szacunek ? { uzycie: szacunek.usage, limit: szacunek.quota } : null,
    ostrzezenia,
  }
  const odnosnik = document.createElement('a')
  odnosnik.href = URL.createObjectURL(new Blob([JSON.stringify(wynik, null, 2)], { type: 'application/json' }))
  odnosnik.download = `pomiar-magazynu-${wynik.utworzono.slice(0, 10)}.json`
  odnosnik.click()
  setTimeout(() => URL.revokeObjectURL(odnosnik.href), 1000)
  console.log(`Pomiar: ${wpisy.length} kluczy, ${wpisy.reduce((suma, wpis) => suma + wpis.znaki, 0)} znaków w localStorage.`, ostrzezenia)
  return wynik
})()
