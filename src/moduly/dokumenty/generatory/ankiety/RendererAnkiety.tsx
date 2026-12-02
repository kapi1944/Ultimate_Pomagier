import { zapobiegajSierotomWTytule } from '../../../../wspolne/dokumenty/typografiaTytulu'
import type { ReactNode } from 'react'
import { pobierzLogoOrganizatora } from '../../../../wspolne/dokumenty/logoOrganizatora'
import { EdytowalnaWarstwaSwobodnychBlokow } from '../../../../wspolne/dokumenty/EdytorSwobodnychBlokow'
import RendererSwobodnychBlokow from '../../../../wspolne/dokumenty/RendererSwobodnychBlokow'
import type { BlokSwobodnyDokumentu, KontekstSwobodnychBlokow } from '../../../../wspolne/dokumenty/modelSwobodnychBlokow'
import { czyOryginalnaTrescAnkiety, czyPytanieSkalowane, formatujZakresDatAnkiety, nazwyOrganizatorowAnkiety, pobierzSkalePytania, podzielAnkieteNaStrony, type DaneAnkiety, type PytanieAnkiety, type SekcjaAnkiety } from './modelAnkiety'

function StopkaAnkiety({ numerStrony, liczbaStron, nowoczesna }: { numerStrony: number; liczbaStron: number; nowoczesna: boolean }) {
  return <footer className={nowoczesna ? 'ankieta-nowoczesna__stopka' : 'ankieta-a4__stopka'}><strong>Strona: {numerStrony} z {liczbaStron}</strong><span>Ankieta ewaluacyjna Uczestnika szkolenia</span></footer>
}

function WierszDanych({ etykieta, children, wyrozniony = false }: { etykieta: string; children: ReactNode; wyrozniony?: boolean }) {
  return <div className="ankieta-a4__wiersz-danych"><span>{etykieta}</span><strong className={wyrozniony ? 'ankieta-a4__wartosc--wyrozniona' : undefined}>{children || '\u00a0'}</strong></div>
}

function DaneSzkolenia({ dane, nowoczesne = false }: { dane: DaneAnkiety; nowoczesne?: boolean }) {
  const dataIMiejsce = [dane.miejsce, formatujZakresDatAnkiety(dane.dataOd, dane.dataDo)].filter(Boolean).join(', ')
  if (nowoczesne) return <section className="ankieta-nowoczesna__dane" aria-label="Dane szkolenia"><div className="ankieta-nowoczesna__tytul-szkolenia"><span>Szkolenie</span><strong>{zapobiegajSierotomWTytule(dane.tytulSzkolenia) || '\u00a0'}</strong></div><dl><div><dt>Termin i miejsce</dt><dd>{dataIMiejsce || '\u00a0'}</dd></div><div><dt>Prowadzący</dt><dd>{dane.trener || '\u00a0'}</dd></div><div><dt>Organizator</dt><dd>{nazwyOrganizatorowAnkiety[dane.organizator]}</dd></div>{dane.nazwaGrupy && <div><dt>Grupa</dt><dd>{dane.nazwaGrupy}</dd></div>}</dl></section>
  return <section className="ankieta-a4__dane-szkolenia" aria-label="Dane szkolenia"><WierszDanych etykieta="Tytuł szkolenia" wyrozniony>{zapobiegajSierotomWTytule(dane.tytulSzkolenia)}</WierszDanych><WierszDanych etykieta="Data i miejsce szkolenia" wyrozniony>{dataIMiejsce}</WierszDanych><WierszDanych etykieta="Organizator szkolenia">{nazwyOrganizatorowAnkiety[dane.organizator]}</WierszDanych><WierszDanych etykieta="Ekspert prowadzący szkolenie">{dane.trener}</WierszDanych>{dane.nazwaGrupy && <WierszDanych etykieta="Grupa">{dane.nazwaGrupy}</WierszDanych>}</section>
}

function NaglowkiSkali({ pytanie }: { pytanie: PytanieAnkiety }) {
  const skala = pobierzSkalePytania(pytanie)
  return <>{skala.etykiety.map((etykieta, indeks) => <th key={`${etykieta}-${indeks}`}><span>{etykieta}</span>{pytanie.typ === 'OCENA_4' && <span>({skala.liczbaStopni - indeks} pkt)</span>}</th>)}</>
}

function PolaOceny({ nowoczesne = false, pytanie }: { nowoczesne?: boolean; pytanie: PytanieAnkiety }) {
  return <>{pobierzSkalePytania(pytanie).etykiety.map((etykieta, indeks) => <td key={`${etykieta}-${indeks}`}><span aria-hidden="true" className={nowoczesne ? 'ankieta-nowoczesna__checkbox' : 'ankieta-a4__checkbox'} /></td>)}</>
}

function SekcjaOceny({ sekcja, nowoczesna }: { sekcja: SekcjaAnkiety; nowoczesna: boolean }) {
  const pytanieWzorcowe = sekcja.pytania.find(czyPytanieSkalowane)
  if (!pytanieWzorcowe) return null
  return <section className={nowoczesna ? 'ankieta-nowoczesna__sekcja ankieta-nowoczesna__sekcja--ocena' : 'ankieta-a4__oceny'}>
    {sekcja.nazwa && <header><h2>{sekcja.nazwa}</h2>{sekcja.opis && <p>{sekcja.opis}</p>}</header>}
    <table><thead><tr><th>{nowoczesna ? 'Kryterium' : sekcja.nazwa.toLocaleUpperCase('pl')}</th><NaglowkiSkali pytanie={pytanieWzorcowe} /></tr></thead><tbody>{sekcja.pytania.filter(czyPytanieSkalowane).map((pytanie, indeks) => <tr key={pytanie.id}><td>{indeks + 1}. {pytanie.tekst}{pytanie.wymagane && <sup aria-label="Wymagane">*</sup>}</td><PolaOceny nowoczesne={nowoczesna} pytanie={pytanie} /></tr>)}</tbody></table>
    {(pobierzSkalePytania(pytanieWzorcowe).opisSkali || pobierzSkalePytania(pytanieWzorcowe).opisLewy || pobierzSkalePytania(pytanieWzorcowe).opisPrawy) && <p className="ankieta__opis-skali">{[pobierzSkalePytania(pytanieWzorcowe).opisLewy, pobierzSkalePytania(pytanieWzorcowe).opisSkali, pobierzSkalePytania(pytanieWzorcowe).opisPrawy].filter(Boolean).join(' — ')}</p>}
  </section>
}

function OcenyOryginalne({ sekcje }: { sekcje: SekcjaAnkiety[] }) {
  const oceniane = sekcje.filter((sekcja) => sekcja.pytania.length && sekcja.pytania.every(czyPytanieSkalowane))
  return <section className="ankieta-a4__oceny" aria-label="Pytania i ocena"><h2>PYTANIA/OCENA</h2><table><tbody>{oceniane.flatMap((sekcja) => {
    const pytanieWzorcowe = sekcja.pytania[0]
    return [
      <tr className="ankieta-a4__naglowek-sekcji-ocen" key={`naglowek-${sekcja.id}`}><th>{sekcja.nazwa.toLocaleUpperCase('pl')}</th><NaglowkiSkali pytanie={pytanieWzorcowe} /></tr>,
      ...sekcja.pytania.map((pytanie, indeks) => <tr key={pytanie.id}><td>{indeks + 1}. {pytanie.tekst}{pytanie.wymagane && <sup aria-label="Wymagane">*</sup>}</td><PolaOceny pytanie={pytanie} /></tr>),
    ]
  })}</tbody></table></section>
}

function OdpowiedziTakNie({ nowoczesne }: { nowoczesne: boolean }) {
  return <div className={nowoczesne ? 'ankieta-nowoczesna__tak-nie' : 'ankieta-a4__odpowiedzi-tak-nie'}>{['TAK', 'NIE', 'NIE DOTYCZY'].map((odpowiedz) => <span key={odpowiedz}>{odpowiedz}<i aria-hidden="true" /></span>)}</div>
}

function PytanieDoWypelnienia({ pytanie, nowoczesne }: { pytanie: PytanieAnkiety; nowoczesne: boolean }) {
  if (pytanie.typ === 'NAGLOWEK_SEKCJI') return <h3 className="ankieta__naglowek-wstawiony">{pytanie.tekst}</h3>
  if (pytanie.typ === 'TEKST_INFORMACYJNY') return <p className="ankieta__tekst-informacyjny">{pytanie.tekst}</p>
  if (czyPytanieSkalowane(pytanie)) return <SekcjaOceny nowoczesna={nowoczesne} sekcja={{ id: `pojedyncze-${pytanie.id}`, nazwa: '', widoczna: true, pytania: [pytanie] }} />
  if (pytanie.typ === 'TAK_NIE_NIE_DOTYCZY') return <div className={nowoczesne ? 'ankieta-nowoczesna__pytanie' : 'ankieta-a4__uwagi'}><p>{pytanie.tekst}{pytanie.wymagane && <sup aria-label="Wymagane">*</sup>}</p><OdpowiedziTakNie nowoczesne={nowoczesne} /></div>
  if (pytanie.typ === 'JEDNOKROTNY_WYBOR') return <div className={nowoczesne ? 'ankieta-nowoczesna__pytanie' : 'ankieta-a4__uwagi'}><p>{pytanie.tekst}{pytanie.wymagane && <sup aria-label="Wymagane">*</sup>}</p><div className="ankieta__wybor-jednokrotny">{(pytanie.opcje?.length ? pytanie.opcje : ['Opcja 1', 'Opcja 2']).map((opcja) => <span key={opcja}><i aria-hidden="true" />{opcja}</span>)}</div></div>
  if (pytanie.typ === 'JEDNA_LINIA') return <div className={nowoczesne ? 'ankieta-nowoczesna__jedna-linia' : 'ankieta-a4__sekcja-email'}><strong>{pytanie.tekst}{pytanie.wymagane && <sup aria-label="Wymagane">*</sup>}</strong><span /></div>
  const liczbaLinii = nowoczesne && pytanie.typ === 'POLE_TEKSTOWE' ? 3 : 2
  return <div className={nowoczesne ? 'ankieta-nowoczesna__pytanie' : 'ankieta-a4__pytanie-otwarte'}><p>{pytanie.tekst}{pytanie.wymagane && <sup aria-label="Wymagane">*</sup>}</p><div className={nowoczesne ? 'ankieta-nowoczesna__linie' : undefined}>{Array.from({ length: liczbaLinii }, (_, indeks) => <span key={indeks} />)}</div></div>
}

function SekcjaPytan({ sekcja, nowoczesna }: { sekcja: SekcjaAnkiety; nowoczesna: boolean }) {
  const tylkoOceny = sekcja.pytania.length && sekcja.pytania.every((pytanie) => czyPytanieSkalowane(pytanie) && JSON.stringify(pobierzSkalePytania(pytanie)) === JSON.stringify(pobierzSkalePytania(sekcja.pytania[0])))
  if (tylkoOceny) return <SekcjaOceny nowoczesna={nowoczesna} sekcja={sekcja} />
  return <section className={nowoczesna ? `ankieta-nowoczesna__sekcja ${sekcja.id.startsWith('uwagi') ? 'ankieta-nowoczesna__sekcja--uwagi' : ''}` : `ankieta-a4__pytania-otwarte ${sekcja.id === 'email' ? 'ankieta-a4__kontakt' : ''}`}>
    {sekcja.nazwa && <header><h2>{sekcja.nazwa}</h2>{sekcja.opis && <p>{sekcja.opis}</p>}</header>}
    {!nowoczesna && sekcja.id.startsWith('email') && sekcja.opis && <p className="ankieta-a4__opis-email">{sekcja.opis}</p>}
    {sekcja.pytania.map((pytanie) => <PytanieDoWypelnienia key={pytanie.id} nowoczesne={nowoczesna} pytanie={pytanie} />)}
  </section>
}

type WlasciwosciRendereraAnkiety = { dane: DaneAnkiety; zaznaczonyBlokId?: string | null; trybEdycjiSzablonu?: boolean; zasobyObrazow?: Record<string, string | undefined>; onZaznaczBlok?: (id: string | null) => void; onZmienBlok?: (blok: BlokSwobodnyDokumentu) => void }

export default function RendererAnkiety({ dane, zaznaczonyBlokId = null, trybEdycjiSzablonu = false, zasobyObrazow, onZaznaczBlok, onZmienBlok }: WlasciwosciRendereraAnkiety) {
  const strony = podzielAnkieteNaStrony(dane)
  const nowoczesna = dane.wariantSzablonu === 'NOWOCZESNA'
  const oryginalna = czyOryginalnaTrescAnkiety(dane)
  const logo = pobierzLogoOrganizatora(dane.organizator)
  const semperPelna = oryginalna && dane.preset === 'ORYGINALNA_SEMPER_PELNA'
  return <div className="ankieta-a4__dokument" data-liczba-stron={strony.length}>{strony.map((strona) => {
    const kontekst: KontekstSwobodnychBlokow = { dane: { ...(dane as unknown as Record<string, unknown>), numerStrony: strona.numer, liczbaStron: strony.length }, zasobyObrazow: { logo_organizatora: logo, ...zasobyObrazow } }
    const blokiStrony = dane.blokiSwobodne.map((blok): BlokSwobodnyDokumentu => {
      if (semperPelna && blok.id.startsWith('szablon-logo-') && blok.typ === 'obraz' && blok.xMm === 147.9 && blok.yMm === 12.6 && blok.szerokoscMm === 52 && blok.wysokoscMm === 19.75) return { ...blok, xMm: 167.9, yMm: 13.6, szerokoscMm: 32, wysokoscMm: 17.75 }
      if (semperPelna && blok.id.startsWith('szablon-tytul-') && blok.typ === 'tekst' && blok.dane.rozmiarCzcionkiPt === 11.5) return { ...blok, dane: { ...blok.dane, rozmiarCzcionkiPt: 14.5 } }
      if (strona.numer <= 2 || blok.przypisanieDoStrony.rodzaj !== 'strona' || blok.przypisanieDoStrony.numer !== 2 || !blok.id.startsWith('szablon-')) return blok
      const przypisanieDoStrony = { rodzaj: 'strona' as const, numer: strona.numer }
      if (blok.typ === 'tekst' && blok.id.startsWith('szablon-numer')) return { ...blok, przypisanieDoStrony, dane: { ...blok.dane, zrodlo: { rodzaj: 'pole_danych', sciezka: 'numerStrony' } } }
      return { ...blok, przypisanieDoStrony }
    })
    const sekcjeOcen = strona.sekcje.filter((sekcja) => sekcja.pytania.length && sekcja.pytania.every(czyPytanieSkalowane))
    return <section className={`ankieta-a4 ${nowoczesna ? 'ankieta-a4--nowoczesna' : ''} ${oryginalna ? 'ankieta-a4--oryginalna' : 'ankieta-a4--wlasna'} ${semperPelna ? 'ankieta-a4--semper-pelna' : ''}`} data-strona-dokumentu key={strona.numer}>
      {nowoczesna ? <div aria-hidden="true" className={`ankieta-nowoczesna__naglowek ankieta-nowoczesna__naglowek--${dane.organizator.toLocaleLowerCase('pl')}`} /> : <header className="ankieta-a4__naglowek"><span aria-hidden="true" className="ankieta-a4__numer-strony" /><span aria-hidden="true" className="ankieta-a4__tytul-naglowka" /><span aria-hidden="true" className="ankieta-a4__logo" /></header>}
      <main className={nowoczesna ? 'ankieta-nowoczesna__tresc' : `ankieta-a4__tresc ${strona.numer === 1 ? 'ankieta-a4__tresc--pierwsza' : 'ankieta-a4__tresc--druga'}`}>
        {strona.numer === 1 && <DaneSzkolenia dane={dane} nowoczesne={nowoczesna} />}
        {!nowoczesna && oryginalna && sekcjeOcen.length > 0 && <OcenyOryginalne sekcje={strona.sekcje} />}
        {strona.sekcje.filter((sekcja) => nowoczesna || !oryginalna || !sekcja.pytania.every(czyPytanieSkalowane)).map((sekcja) => <SekcjaPytan key={sekcja.id} nowoczesna={nowoczesna} sekcja={semperPelna && sekcja.id === 'uwagi' ? { ...sekcja, pytania: sekcja.pytania.map((pytanie) => ['uwagi-2', 'uwagi-3'].includes(pytanie.id) ? { ...pytanie, tekst: `* ${pytanie.tekst}` } : pytanie) } : sekcja} />)}
      </main>
      <StopkaAnkiety liczbaStron={strony.length} nowoczesna={nowoczesna} numerStrony={strona.numer} />
      <RendererSwobodnychBlokow bloki={blokiStrony} numerStrony={strona.numer} kontekst={kontekst} trybRenderowania="roboczy" />
      {onZaznaczBlok && onZmienBlok && <EdytowalnaWarstwaSwobodnychBlokow bloki={dane.blokiSwobodne} numerStrony={strona.numer} zaznaczonyBlokId={zaznaczonyBlokId} trybEdycjiSzablonu={trybEdycjiSzablonu} onZaznacz={onZaznaczBlok} onZmienBlok={onZmienBlok} />}
    </section>
  })}</div>
}
