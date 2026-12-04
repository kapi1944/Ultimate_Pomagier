import { useEffect, useState, useSyncExternalStore } from 'react'
import { ZarzadcaSzkicuTekstu, type WejscieSzkicu } from './zarzadcaSzkicuTekstu'

export function useSzkicTekstu(wejscie: WejscieSzkicu) {
  const [zarzadca] = useState(() => new ZarzadcaSzkicuTekstu(wejscie))
  useEffect(() => { zarzadca.ustawWejscie(wejscie) })
  useEffect(() => () => zarzadca.zatrzymajStoper(), [zarzadca])
  const szkic = useSyncExternalStore(zarzadca.subskrybuj, zarzadca.pobierz)
  return { zarzadca, szkic }
}
