import assert from 'node:assert/strict'
import { czyPoleTytuluSzkolenia, zapobiegajSierotomWTytule } from '../src/wspolne/dokumenty/typografiaTytulu.ts'

const nbsp = '\u00a0'

assert.equal(
  zapobiegajSierotomWTytule('Klasyfikacja budżetowa w jednostkach sektora finansów publicznych z uwzględnieniem zmian'),
  `Klasyfikacja budżetowa w${nbsp}jednostkach sektora finansów publicznych z${nbsp}uwzględnieniem zmian`,
)
assert.equal(zapobiegajSierotomWTytule('Prawo a i o u'), `Prawo a${nbsp}i${nbsp}o${nbsp}u`)
assert.equal(zapobiegajSierotomWTytule('"W praktyce" i „Z teorii”'), `"W${nbsp}praktyce" i${nbsp}„Z${nbsp}teorii”`)
assert.equal(zapobiegajSierotomWTytule('Ala ma kota'), 'Ala ma kota')
assert.equal(zapobiegajSierotomWTytule('Excel w'), 'Excel w')
assert.equal(zapobiegajSierotomWTytule(''), '')
assert.equal(czyPoleTytuluSzkolenia('tytulSzkolenia'), true)
assert.equal(czyPoleTytuluSzkolenia('karta.tytulSzkolenia'), true)
assert.equal(czyPoleTytuluSzkolenia('trener'), false)
console.log('typografiaTytulu: OK')
