import { execFile, spawn } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const wykonaj = promisify(execFile)

export async function przygotujSrodowiskoWebView2(test, identyfikator = '') {
  const repozytorium = await realpath(fileURLToPath(new URL('..', import.meta.url)))
  const katalogBazowy = join(repozytorium, 'tmp')
  await mkdir(katalogBazowy, { recursive: true })
  if (await realpath(katalogBazowy) !== katalogBazowy) {
    throw new Error(`Katalog testów WebView2 jest przekierowany (${katalogBazowy}).`)
  }
  const katalog = await mkdtemp(join(katalogBazowy, 'wv-'))
  const katalogLogowania = join(katalog, identyfikator)
  let proces
  let dziennik = ''

  test.after(async () => {
    // W razie błędu zamykamy drzewo wyłącznie procesu uruchomionego przez ten test.
    if (proces?.pid && proces.exitCode === null && proces.signalCode === null) {
      try {
        await wykonaj('taskkill.exe', ['/PID', String(proces.pid), '/T', '/F'], {
          windowsHide: true, timeout: 10000,
        })
      } catch (blad) {
        if (proces.exitCode === null && proces.signalCode === null) {
          throw new Error(`Nie zamknięto drzewa testowego WebView2 (${proces.pid}, ${katalog}).`, { cause: blad })
        }
      }
    }
    const rzeczywistyKatalog = await realpath(katalog)
    if (rzeczywistyKatalog !== katalog || dirname(rzeczywistyKatalog) !== katalogBazowy) {
      throw new Error(`Katalog profilu testowego został przekierowany (${katalog}).`)
    }
    await rm(rzeczywistyKatalog, { recursive: true, maxRetries: 10, retryDelay: 200 })
  })

  try {
    if (identyfikator) await mkdir(katalogLogowania)
    const proba = join(katalogLogowania, 'proba-zapisu')
    await writeFile(proba, '', { flag: 'wx' })
    await rm(proba)
  } catch (blad) {
    throw new Error(`Brak zapisu przed startem WebView2 (${katalogLogowania}, ${katalogLogowania.length} znaków): ${blad.message}`, { cause: blad })
  }

  function uruchom(plik) {
    const zmienne = Object.fromEntries(Object.entries(process.env)
      .filter(([nazwa]) => !['WEBVIEW2_USER_DATA_FOLDER', 'WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'].includes(nazwa.toUpperCase())))
    dziennik = ''
    proces = spawn(plik, [], {
      windowsHide: true,
      env: {
        ...zmienne,
        POMAGIER_KATALOG_TESTOWY: katalog,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const zapisz = (dane) => { dziennik = (dziennik + dane).slice(-6000) }
    proces.stdout.on('data', zapisz)
    proces.stderr.on('data', zapisz)
    proces.on('error', (blad) => zapisz(blad.message))
    return proces
  }

  function opisz(komunikat) {
    return `${komunikat} Katalog WebView2: ${katalogLogowania} (${katalogLogowania.length} znaków). `
      + `Kod procesu: ${proces?.exitCode ?? proces?.signalCode ?? 'brak'}.\n${dziennik.trim()}`
  }

  return { katalog, uruchom, opisz }
}
