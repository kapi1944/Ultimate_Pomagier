import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sprawdzPublikacjeWindows } from '../skrypty/publikujAktualizacjeWindows.mjs'
import { sprawdzPlikiWindows, wymagajAuthenticode } from '../skrypty/weryfikujWydanieWindows.mjs'
import { odciskSzkicu } from '../skrypty/zatwierdzWydanie.mjs'

test('kontrola plików akceptuje podpis Tauri CLI i odrzuca modyfikację artefaktu, sumy lub wersji', async () => {
  const katalog = await mkdtemp(join(tmpdir(), 'pomagier-podpis-testowy-'))
  const instalator = join(katalog, 'Instalator testowy.exe')
  const sciezkaKlucza = join(katalog, 'test.key')
  const tauri = fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url))
  const uruchom = (argumenty) => execFileSync(process.execPath, [tauri, 'signer', ...argumenty], { windowsHide: true })
  const dane = 'Testowa zawartość instalatora'
  const suma = createHash('sha256').update(dane).digest('hex')
  try {
    await writeFile(instalator, dane)
    await writeFile(`${instalator}.sha256`, `${suma}  Instalator testowy.exe\n`)
    uruchom(['generate', '--ci', '--write-keys', sciezkaKlucza])
    uruchom(['sign', '--private-key-path', sciezkaKlucza, '--app-version', '4.1.3', instalator])
    const klucz = await readFile(`${sciezkaKlucza}.pub`, 'utf8')
    assert.ok(await sprawdzPlikiWindows(instalator, suma, klucz, '4.1.3'))
    await assert.rejects(sprawdzPlikiWindows(instalator, suma, klucz, '4.1.4'), /nie potwierdza wersji/)

    await writeFile(`${instalator}.sha256`, `${'0'.repeat(64)}  Instalator testowy.exe\n`)
    await assert.rejects(sprawdzPlikiWindows(instalator, suma, klucz, '4.1.3'), /SHA-256/)

    const zmienioneDane = dane + ' po zmianie'
    const zmienionaSuma = createHash('sha256').update(zmienioneDane).digest('hex')
    await writeFile(instalator, zmienioneDane)
    await writeFile(`${instalator}.sha256`, `${zmienionaSuma}  Instalator testowy.exe\n`)
    await assert.rejects(sprawdzPlikiWindows(instalator, zmienionaSuma, klucz, '4.1.3'), /Podpis Tauri nie odpowiada/)
  } finally {
    await rm(katalog, { recursive: true, force: true })
  }
})

test('opcja Authenticode i odcisk dokładnie zweryfikowanego szkicu', () => {
  assert.equal(wymagajAuthenticode(''), false)
  assert.equal(wymagajAuthenticode('false'), false)
  assert.equal(wymagajAuthenticode('true'), true)
  assert.throws(() => wymagajAuthenticode('enabled'))
  const instalator = { id: 2, name: 'instalator.exe', size: 12, digest: 'sha256:abc', state: 'uploaded' }
  const manifest = { id: 3, name: 'latest.json', size: 4, digest: 'sha256:def', state: 'uploaded' }
  const szkic = { id: 1, tag_name: 'v4.1.3', body: 'Opis', assets: [instalator, manifest] }
  assert.equal(odciskSzkicu(szkic), odciskSzkicu({ ...szkic, assets: [manifest, instalator] }))
  assert.notEqual(odciskSzkicu(szkic), odciskSzkicu({ ...szkic, assets: [{ ...instalator, id: 4 }, manifest] }))
  assert.notEqual(odciskSzkicu(szkic), odciskSzkicu({ ...szkic, assets: [instalator, { ...manifest, digest: 'sha256:xyz' }] }))
})

test('publikacja wymaga rosnącej wersji ponad oba kanały i kompletnej deklaracji zgodności', () => {
  for (const kanal of ['stabilny', 'testowy']) {
    const manifest = { version: '4.0.2', kanal, zgodnoscDanych: 1, commit: 'b'.repeat(40) }
    const wydania = [{ tag_name: 'v4.0.0', prerelease: false }, { tag_name: 'v4.0.1', prerelease: true }]
    sprawdzPublikacjeWindows(manifest, wydania, kanal, 'v4.0.2', 'Poprawka aktualizatora.')
    for (const wersja of ['4.0.2', '4.0.3', '4.1.0']) assert.throws(() => sprawdzPublikacjeWindows(manifest, [...wydania, { tag_name: `v${wersja}` }], kanal, 'v4.0.2', 'Opis'), /wyższa/)
    for (const zmiany of [{ version: '4.0.2-rc.1' }, { zgodnoscDanych: undefined }, { zgodnoscDanych: 0 }, { kanal: 'nieznany' }, { commit: 'main' }]) {
      assert.throws(() => sprawdzPublikacjeWindows({ ...manifest, ...zmiany }, [], kanal, 'v4.0.2', 'Opis'))
    }
    assert.throws(() => sprawdzPublikacjeWindows(manifest, [], kanal, 'main', 'Opis'))
    assert.throws(() => sprawdzPublikacjeWindows(manifest, [], kanal, 'v4.0.2', ''))
  }
})

 test('manifest kanału musi odpowiadać wspólnemu wydaniu i podpisowi', async () => {
 const { sprawdzManifestKanalu } = await import('../skrypty/publikujAktualizacjeWindows.mjs')
 const wydanie = {wersja:'4.0.2',commit:'a'.repeat(40),pliki:[{platforma:'windows',nazwa:'instalator.exe'}]}
 const platforma = {url:'https://github.com/wlasciciel/projekt/releases/download/v4.0.2/instalator.exe',signature:'podpis'}
 const manifest = {version:'4.0.2',commit:wydanie.commit,kanal:'stabilny',platforms:{'windows-x86_64':platforma}}
 const kanal = {...manifest,platforms:{'windows-stabilny':platforma}}
 sprawdzManifestKanalu(manifest,kanal,wydanie,'podpis','wlasciciel/projekt')
 assert.throws(()=>sprawdzManifestKanalu(manifest,kanal,wydanie,'inny','wlasciciel/projekt'))
 assert.throws(()=>sprawdzManifestKanalu(manifest,{...kanal,commit:'b'.repeat(40)},wydanie,'podpis','wlasciciel/projekt'))
 })
