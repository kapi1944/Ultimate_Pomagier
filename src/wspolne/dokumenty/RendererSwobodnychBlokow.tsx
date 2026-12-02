import type { CSSProperties } from 'react'
import { czyPoleTytuluSzkolenia, zapobiegajSierotomWTytule } from './typografiaTytulu'
import type { TrybRenderowaniaDokumentu } from './trybRenderowaniaDokumentu'
import {
  czyBlokWidocznyNaStronie,
  pobierzTekstBloku,
  pobierzZrodloObrazuBloku,
  type BlokSwobodnyDokumentu,
  type KontekstSwobodnychBlokow,
} from './modelSwobodnychBlokow'

type WlasciwosciRendereraSwobodnychBlokow = {
  bloki: BlokSwobodnyDokumentu[]
  numerStrony: number
  kontekst: KontekstSwobodnychBlokow
  trybRenderowania: TrybRenderowaniaDokumentu
  szerokoscStronyMm?: number
  wysokoscStronyMm?: number
  styleBlokow?: Record<string, CSSProperties>
}

const wyrownanieCss = {
  lewo: 'left',
  srodek: 'center',
  prawo: 'right',
  wyjustuj: 'justify',
} as const

function pobierzStylPolozenia(blok: BlokSwobodnyDokumentu, szerokoscStronyMm: number, wysokoscStronyMm: number): CSSProperties {
  return {
    position: 'absolute',
    left: `${blok.xMm * 100 / szerokoscStronyMm}%`,
    top: `${blok.yMm * 100 / wysokoscStronyMm}%`,
    width: `${blok.szerokoscMm * 100 / szerokoscStronyMm}%`,
    height: `${blok.wysokoscMm * 100 / wysokoscStronyMm}%`,
    zIndex: blok.indeksWarstwy,
    boxSizing: 'border-box',
    overflow: 'hidden',
    pointerEvents: 'none',
    ...(blok.ramka ? { border: `${blok.ramka.szerokoscPx}px ${blok.ramka.styl} ${blok.ramka.kolor}` } : {}),
  }
}

function pobierzTekstBlokuDoWyswietlenia(blok: Parameters<typeof pobierzTekstBloku>[0], kontekst: KontekstSwobodnychBlokow) {
  const tekst = pobierzTekstBloku(blok, kontekst)
  return blok.dane.zrodlo.rodzaj !== 'statyczne' && czyPoleTytuluSzkolenia(blok.dane.zrodlo.sciezka) ? zapobiegajSierotomWTytule(tekst) : tekst
}

export default function RendererSwobodnychBlokow({ bloki, numerStrony, kontekst, trybRenderowania, szerokoscStronyMm = 210, wysokoscStronyMm = 297, styleBlokow }: WlasciwosciRendereraSwobodnychBlokow) {
  return bloki.filter((blok) => czyBlokWidocznyNaStronie(blok, numerStrony)).map((blok) => {
    const stylPolozenia = pobierzStylPolozenia(blok, szerokoscStronyMm, wysokoscStronyMm)

    if (blok.typ === 'tekst') {
      return (
        <div
          data-blok-swobodny={blok.id}
          data-tryb-renderowania={trybRenderowania}
          key={blok.id}
          style={{
            ...stylPolozenia,
            color: blok.dane.kolor,
            fontFamily: blok.dane.rodzinaCzcionki,
            fontSize: `${blok.dane.rozmiarCzcionkiPt * 0.168}cqw`,
            fontWeight: blok.dane.gruboscCzcionki,
            fontStyle: blok.dane.kursywa ? 'italic' : 'normal',
            textDecoration: blok.dane.podkreslenie ? 'underline' : 'none',
            lineHeight: blok.dane.interlinia,
            textAlign: wyrownanieCss[blok.dane.wyrownanie],
            padding: `${(blok.dane.marginesWewnetrznyMm ?? 0) / 2.1}cqw`,
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            ...styleBlokow?.[blok.id],
          }}
        >
          {pobierzTekstBlokuDoWyswietlenia(blok, kontekst)}
        </div>
      )
    }

    const zrodlo = pobierzZrodloObrazuBloku(blok, kontekst)
    return zrodlo ? (
      <img
        alt={blok.dane.tekstAlternatywny}
        data-blok-swobodny={blok.id}
        data-tryb-renderowania={trybRenderowania}
        key={blok.id}
        src={zrodlo}
        style={{
          ...stylPolozenia,
          objectFit: blok.dane.zachowajProporcje ? blok.dane.trybDopasowania : 'fill',
        }}
      />
    ) : null
  })
}
