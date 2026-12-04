import { otworzPdfPrezentacji, renderujStronePdf } from '../eksport/renderowaniePdf'
import { MenedzerStronPdf } from './menedzerStronPdf'

const rejestr = new Map<ArrayBuffer, MenedzerStronPdf>()

/** Jeden menedżer na bufor PDF: ten sam dokument jest otwierany raz, niezależnie od liczby widoków. */
export function pobierzMenedzeraPdf(bufor: ArrayBuffer, proporcjaSlajdu: number) {
  let menedzer = rejestr.get(bufor)
  if (!menedzer) {
    menedzer = new MenedzerStronPdf(async () => {
      const dokument = await otworzPdfPrezentacji(bufor)
      return {
        liczbaStron: dokument.numPages,
        renderuj: (numer, szerokosc, sygnal) => renderujStronePdf(dokument, numer, szerokosc, false, sygnal, proporcjaSlajdu),
        zamknij: () => dokument.loadingTask.destroy(),
      }
    })
    rejestr.set(bufor, menedzer)
  }
  return menedzer
}

/** Zwalnia menedżery, których PDF nie jest już używany (pamięć obrazów i dokument pdf.js). */
export function zwolnijNieuzywaneMenedzeryPdf(aktywne: ArrayBuffer[]) {
  for (const [bufor, menedzer] of rejestr) {
    if (aktywne.includes(bufor)) continue
    menedzer.zniszcz(); rejestr.delete(bufor)
  }
}
