import JSZip from 'jszip'
import type { ModelPptx } from './modelPptx'
import { dzieciXml, parsujXmlPptx, potomkowieXml } from './xmlPptx'

/**
 * Kopia PPTX zawierająca tylko pierwsze `liczba` slajdów, w tej samej kolejności i z tymi samymi numerami.
 * Służy wyłącznie do szybkiego, wstępnego renderu podglądu — nigdy do zapisu ani eksportu.
 * Pozostałe części pakietu zostają w archiwum, ale nie są wymienione na liście slajdów, więc renderer ich nie eksportuje.
 */
export async function utworzWycinekPptx(model: ModelPptx, liczba: number): Promise<ArrayBuffer> {
  if (!Number.isInteger(liczba) || liczba < 1 || liczba >= model.slajdy.length) throw new Error('Wycinek musi obejmować część slajdów prezentacji.')
  const archiwum = await JSZip.loadAsync(model.buforZrodlowy)
  const plik = archiwum.file('ppt/presentation.xml')
  if (!plik) throw new Error('Brak ppt/presentation.xml.')
  const dokument = parsujXmlPptx(await plik.async('string'), 'ppt/presentation.xml')
  const lista = potomkowieXml(dokument, 'sldIdLst')[0]
  if (!lista) throw new Error('Prezentacja nie ma listy slajdów.')
  for (const wpis of dzieciXml(lista, 'sldId').slice(liczba)) lista.removeChild(wpis)
  // Sekcje i pokazy niestandardowe wskazują slajdy po identyfikatorze; po obcięciu listy byłyby uszkodzone.
  for (const element of [...potomkowieXml(dokument, 'sectionLst'), ...potomkowieXml(dokument, 'custShowLst')]) {
    const rodzic = element.parentNode
    if (!rodzic) continue
    // Rozszerzenie `p:ext` zawierające tylko listę sekcji usuwamy w całości.
    if (element.localName === 'sectionLst' && rodzic.nodeName.endsWith('ext') && dzieciXml(rodzic).length === 1) rodzic.parentNode?.removeChild(rodzic)
    else rodzic.removeChild(element)
  }
  archiwum.file('ppt/presentation.xml', new XMLSerializer().serializeToString(dokument))
  return archiwum.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}
