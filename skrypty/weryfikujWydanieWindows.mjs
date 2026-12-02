import { createHash, createPublicKey, verify } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const skryptAuthenticode = fileURLToPath(new URL('./authenticode.ps1', import.meta.url))

export function wymagajAuthenticode(wartosc = process.env.WINDOWS_AUTHENTICODE_REQUIRED ?? '') {
  if (!['', 'false', 'true'].includes(wartosc)) throw new Error('WINDOWS_AUTHENTICODE_REQUIRED przyjmuje true lub false.')
  return wartosc === 'true'
}

export function uruchomKontroleAuthenticode(tryb, argumenty = []) {
  const zmienne = { ...process.env }
  for (const nazwa of ['GH_TOKEN', 'GITHUB_TOKEN', 'ACTIONS_RUNTIME_TOKEN', 'GITHUB_ENV', 'GITHUB_OUTPUT', 'GITHUB_PATH',
    'TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD', 'ESIGNER_USER', 'ESIGNER_PASSWORD', 'ESIGNER_TOTP_SECRET']) delete zmienne[nazwa]
  return execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', skryptAuthenticode, '-Tryb', tryb, ...argumenty], {
    encoding: 'utf8', windowsHide: true, env: zmienne, stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
}

export async function sprawdzPlikiWindows(instalator, sumaOczekiwana, kluczPubliczny, wersja) {
  const dane = await readFile(instalator)
  const suma = createHash('sha256').update(dane).digest('hex')
  if (suma !== sumaOczekiwana
    || (await readFile(`${instalator}.sha256`, 'utf8')).trim() !== `${suma}  ${basename(instalator)}`) {
    throw new Error('SHA-256 instalatora różni się od sumy zapisanej w wydaniu.')
  }
  const podpis = (await readFile(`${instalator}.sig`, 'utf8')).trim()
  sprawdzPodpisTauri(dane, podpis, kluczPubliczny, wersja)
  return podpis
}

function dekodujBase64(wartosc) {
  const dane = Buffer.from(wartosc, 'base64')
  if (dane.toString('base64') !== wartosc) throw new Error('Niepoprawne kodowanie podpisu lub klucza Tauri.')
  return dane
}

function sprawdzPodpisTauri(dane, podpis, kluczPubliczny, wersja) {
  const [, kluczBase64] = dekodujBase64(kluczPubliczny?.trim() ?? '').toString('utf8').trimEnd().split(/\r?\n/)
  const [, podpisBase64, komentarz, podpisKomentarzaBase64] = dekodujBase64(podpis).toString('utf8').trimEnd().split(/\r?\n/)
  const klucz = dekodujBase64(kluczBase64 ?? '')
  const podpisPliku = dekodujBase64(podpisBase64 ?? '')
  const podpisKomentarza = dekodujBase64(podpisKomentarzaBase64 ?? '')
  const prefiksKomentarza = 'trusted comment: '
  // Format Minisign używany przez tauri-plugin-updater: Ed25519 nad BLAKE2b-512 oraz podpis komentarza.
  if (klucz.length !== 42 || klucz.toString('ascii', 0, 2) !== 'Ed' || podpisPliku.length !== 74
    || podpisPliku.toString('ascii', 0, 2) !== 'ED' || !klucz.subarray(2, 10).equals(podpisPliku.subarray(2, 10))
    || !komentarz?.startsWith(prefiksKomentarza) || podpisKomentarza.length !== 64) {
    throw new Error('Podpis lub klucz publiczny Tauri ma nieprawidłowy format albo identyfikator.')
  }
  const kluczEd25519 = createPublicKey({ format: 'der', type: 'spki',
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), klucz.subarray(10)]) })
  const podpisEd25519 = podpisPliku.subarray(10)
  const skrot = createHash('blake2b512').update(dane).digest()
  const trescKomentarza = komentarz.slice(prefiksKomentarza.length)
  const komentarzPodpisany = Buffer.concat([podpisEd25519, Buffer.from(trescKomentarza)])
  if (!verify(null, skrot, kluczEd25519, podpisEd25519) || !verify(null, komentarzPodpisany, kluczEd25519, podpisKomentarza)) {
    throw new Error('Podpis Tauri nie odpowiada instalatorowi lub zmieniono podpisany komentarz.')
  }
  const wersjaPodpisana = trescKomentarza.split('\t').find(pole => pole.startsWith('version:'))?.slice('version:'.length)
  if (wersjaPodpisana !== wersja) throw new Error('Podpis Tauri nie potwierdza wersji instalatora.')
}
