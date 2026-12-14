import { useState } from 'react'
import { podsekcjeMagazynu, podsekcjeZakupow, trasyZakupow, type WidokZakupow as TypWidokuZakupow } from '../../aplikacja/nawigacja/konfiguracjaZakupow'
import { useKontekstUzytkownika } from '../../aplikacja/logowanie/useKontekstUzytkownika'
import { czyZapotrzebowanieZakupoweJestAktywne } from '../zamkniete/pulpit/logika/zapotrzebowaniaZakupowe'
import type { LokalizacjaMapy } from './modele/zakupy'
import { pobierzStanZakupow } from './uslugi/stanZakupow'
import { pobierzLokalizacjeMagazynowe } from './uslugi/magazynLokalizacji'
import { pogrupujProdukty } from './logika/grupyProduktow'
import WidokStanowMagazynowych from './magazyn/WidokStanowMagazynowych'
import WidokMapyMagazynu from './magazyn/WidokMapyMagazynu'
import PobranieZMagazynu from './magazyn/PobranieZMagazynu'
import './zakupy.css'

export default function WidokZakupow({ widok, ustawWidok }: {
  widok: TypWidokuZakupow
  ustawWidok: (widok: TypWidokuZakupow) => void
}) {
  const [stan, ustawStan] = useState(pobierzStanZakupow)
  const [czyPobranie, ustawPobranie] = useState(false)
  const { zalogowanyUzytkownik } = useKontekstUzytkownika()
  const podsekcja = trasyZakupow.find((podsekcja) => podsekcja.widok === widok)!
  const aktywneZapotrzebowania = stan.zapotrzebowania.filter((zapotrzebowanie) => czyZapotrzebowanieZakupoweJestAktywne(zapotrzebowanie.status))
  const bladMagazynu = widok === 'zakupy_magazyn' || widok === 'zakupy_katalog' ? pobierzLokalizacjeMagazynowe().blad : null

  return (
    <section className="zakupy" aria-labelledby="zakupy-tytul">
      <header>
        <h1 id="zakupy-tytul">{podsekcja.etykieta}</h1>
        <p>{podsekcja.opis}</p>
      </header>
      <nav aria-label="Obszary zakupów" className="zakupy__nawigacja">
        {podsekcjeZakupow.map((pozycja) => (
          <button key={pozycja.widok} type="button" aria-current={widok === pozycja.widok ? 'page' : undefined} onClick={() => ustawWidok(pozycja.widok)}>
            {pozycja.etykieta}
          </button>
        ))}
      </nav>
      {(widok === 'zakupy_magazyn' || widok === 'zakupy_mapa_magazynu') && <nav className="zakupy__nawigacja" aria-label="Widoki magazynu">
        {podsekcjeMagazynu.map((pozycja) => <button key={pozycja.widok} type="button" aria-current={widok === pozycja.widok ? 'page' : undefined} onClick={() => ustawWidok(pozycja.widok)}>{pozycja.etykieta}</button>)}
      </nav>}
      <div className="zakupy__panel">
        {bladMagazynu && <p role="alert">Nie można odczytać magazynu: {bladMagazynu} Zachowano zapis źródłowy.</p>}
        {widok === 'zakupy_pulpit' ? (
          <>
            <h2>Potrzeby zakupowe</h2>
            <p>Aktywne zapotrzebowania: <strong>{aktywneZapotrzebowania.length}</strong></p>
            <button type="button" onClick={() => ustawWidok('zakupy_zapotrzebowania')}>Przejdź do zapotrzebowań</button>
          </>
        ) : widok === 'zakupy_zapotrzebowania' ? (
          <>
            <h2>Zgłoszenia zespołu</h2>
            <p>Zapotrzebowania zgłoszone w Pulpicie. Na tym etapie edycja pozostaje dostępna w Pulpicie.</p>
            {stan.zapotrzebowania.length ? (
              <ul className="zakupy__zgloszenia">
                {stan.zapotrzebowania.map((zapotrzebowanie) => (
                  <li key={zapotrzebowanie.id}>
                    <strong>{zapotrzebowanie.nazwa}</strong>
                    {stan.pozycjeZapotrzebowan.filter((pozycja) => pozycja.zapotrzebowanieId === zapotrzebowanie.id).map((pozycja) => (
                      <p key={pozycja.id}>Ilość: {pozycja.ilosc}</p>
                    ))}
                    <p>{czyZapotrzebowanieZakupoweJestAktywne(zapotrzebowanie.status) ? 'Aktywne' : 'Zakończone'}</p>
                    {zapotrzebowanie.uwagi && <p>{zapotrzebowanie.uwagi}</p>}
                  </li>
                ))}
              </ul>
            ) : <p>Nie zgłoszono jeszcze zapotrzebowań.</p>}
          </>
        ) : widok === 'zakupy_katalog' ? (
          <>
            <h2>Regularnie kupowane produkty</h2>
            {pogrupujProdukty(stan.produkty.filter((produkt) => produkt.czyRegularnieKupowany && produkt.czyAktywny)).map(({ grupa, produkty }) => (
              <section key={grupa.id} className="zakupy__grupa-katalogu" aria-labelledby={`grupa-katalogu-${grupa.id}`}>
                <h3 id={`grupa-katalogu-${grupa.id}`}>{grupa.nazwa}</h3>
                <ul>
                  {produkty.map((produkt) => (
                    <li key={produkt.id}>{produkt.nazwa} ({produkt.jednostkaMiary})</li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        ) : widok === 'zakupy_magazyn' ? <>
          <div className="zakupy__nawigacja" role="group" aria-label="Tryb magazynu">
            <button type="button" aria-pressed={!czyPobranie} onClick={() => ustawPobranie(false)}>Stany</button>
            <button type="button" aria-pressed={czyPobranie} onClick={() => ustawPobranie(true)}>Pobranie</button>
          </div>
          {czyPobranie ? <PobranieZMagazynu dane={stan} lokalizacje={stan.lokalizacjeMagazynowe as LokalizacjaMapy[]} uzytkownik={zalogowanyUzytkownik} odswiez={() => ustawStan(pobierzStanZakupow())} /> : <WidokStanowMagazynowych dane={stan} />}
        </> : widok === 'zakupy_mapa_magazynu' ? <WidokMapyMagazynu dane={stan} uzytkownik={zalogowanyUzytkownik} odswiez={() => ustawStan(pobierzStanZakupow())} /> : (
          <>
            <h2>Obszar w przygotowaniu</h2>
            <p>Obsługa tego obszaru będzie dostępna w kolejnym etapie rozwoju modułu ZAKUPY.</p>
          </>
        )}
      </div>
    </section>
  )
}
