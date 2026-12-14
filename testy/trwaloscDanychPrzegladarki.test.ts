import assert from 'node:assert/strict'
import test from 'node:test'
import { czyPokazacPodpowiedz, czyPrzegladarkaZOgraniczeniemPamieci } from '../src/wspolne/dane/trwaloscDanychPrzegladarki'

const iphoneSafari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const iphoneChrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1'
const macSafari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
const macChrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const windowsChrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

test('ostrzeżenie dotyczy Safari na Macu oraz każdej przeglądarki na iPhonie, nie Chrome na Macu ani Windowsa', () => {
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: iphoneSafari }), true)
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: iphoneChrome }), true)
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: macSafari }), true)
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: macSafari, maxTouchPoints: 5 }), true, 'iPadOS podaje się za Maca')
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: macChrome }), false)
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: windowsChrome }), false)
})

test('brak ostrzeżenia w aplikacji natywnej i po dodaniu do ekranu początkowego', () => {
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: iphoneSafari, czyTrybAplikacji: true }), false)
  assert.equal(czyPrzegladarkaZOgraniczeniemPamieci({ userAgent: macSafari, czyAplikacjaNatywna: true }), false)
})

test('ukrycie podpowiedzi trwa 7 dni, a uszkodzony zapis nie ukrywa jej na stałe', () => {
  const teraz = Date.UTC(2026, 11, 10)
  assert.equal(czyPokazacPodpowiedz(null, teraz), true)
  assert.equal(czyPokazacPodpowiedz('śmieci', teraz), true)
  assert.equal(czyPokazacPodpowiedz(String(teraz - 6 * 24 * 3600 * 1000), teraz), false)
  assert.equal(czyPokazacPodpowiedz(String(teraz - 7 * 24 * 3600 * 1000), teraz), true)
})
