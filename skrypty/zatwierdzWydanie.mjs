import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { sprawdzPublikacjeWindows, sprawdzManifestKanalu } from './publikujAktualizacjeWindows.mjs'
import { sprawdzPlikiWindows, uruchomKontroleAuthenticode, wymagajAuthenticode } from './weryfikujWydanieWindows.mjs'

export function pobierzSzkicWydania(tag, repozytorium, wykonaj = execFileSync) {
  const identyfikator = wykonaj('gh', ['release', 'view', tag, '--repo', repozytorium, '--json', 'databaseId', '--jq', '.databaseId'], { encoding: 'utf8', windowsHide: true }).trim()
  if (!/^[1-9]\d*$/.test(identyfikator)) throw new Error('Nie udało się ustalić identyfikatora szkicu wydania.')
  return JSON.parse(wykonaj('gh', ['api', `repos/${repozytorium}/releases/${identyfikator}`], { encoding: 'utf8', windowsHide: true }))
}

export function sprawdzSzkicPublikacji(wydanie, tag, repozytorium) {
  if (!wydanie.draft || wydanie.prerelease || wydanie.tag_name !== tag || !/^v\d+\.\d+\.\d+$/.test(tag)
    || typeof wydanie.body !== 'string' || !Array.isArray(wydanie.assets)) throw new Error('Brak przygotowanego stabilnego szkicu.')
  const fragment = /```pomagier-wydanie\s*\n([\s\S]*?)\n```/.exec(wydanie.body)
  if (!fragment) throw new Error('Brak manifestu szkicu.')
  const manifest = JSON.parse(fragment[1])
  if (manifest.schemat !== 1 || `v${manifest.wersja}` !== tag || manifest.kanal !== 'stabilna' || !/^[a-f0-9]{40}$/.test(manifest.commit)
    || !Array.isArray(manifest.pliki) || new Set(manifest.pliki.map((plik) => plik.platforma)).size !== 3) throw new Error('Niekompletny manifest szkicu.')
  const prefiksSzkicu = `https://github.com/${repozytorium}/releases/tag/`
  const etykietaSzkicu = typeof wydanie.html_url === 'string' && wydanie.html_url.startsWith(prefiksSzkicu) ? wydanie.html_url.slice(prefiksSzkicu.length) : ''
  const etykietaPobierania = /^untagged-[a-f0-9]+$/.test(etykietaSzkicu) ? etykietaSzkicu : tag
  for (const plik of manifest.pliki) {
    const artefakt = wydanie.assets.find((element) => element.name === plik.nazwa)
    if (!/^[a-zA-Z0-9_.-]+$/.test(plik.nazwa) || !/^[a-f0-9]{64}$/.test(plik.sha256)
      || !artefakt || artefakt.state !== 'uploaded' || artefakt.size !== plik.rozmiar || artefakt.size <= 0
      || artefakt.digest !== `sha256:${plik.sha256}`
      || artefakt.browser_download_url !== `https://github.com/${repozytorium}/releases/download/${etykietaPobierania}/${plik.nazwa}`) throw new Error('Pliki szkicu są niekompletne lub zmienione.')
    if (plik.platforma === 'windows') {
      const podpis = wydanie.assets.find((element) => element.name === `${plik.nazwa}.sig`)
      if (plik.podpis?.rodzaj !== 'tauri' || !podpis || podpis.state !== 'uploaded' || podpis.size <= 0 || podpis.digest !== `sha256:${plik.podpis.sha256}`) throw new Error('Brak zgodnego podpisu Windows.')
    } else if (plik.platforma === 'android') {
      if (plik.podpis?.rodzaj !== 'android' || !/^[a-f0-9]{64}$/.test(plik.podpis.certyfikatSha256) || plik.identyfikator !== 'pl.ultimatepomagier.desktop' || !Number.isSafeInteger(plik.versionCode)) throw new Error('Brak metadanych podpisanego APK.')
    } else if (plik.platforma !== 'web' || plik.podpis?.rodzaj !== 'sha256') throw new Error('Nieobsługiwana platforma szkicu.')
  }
  const aktualizator = wydanie.assets.find((element) => element.name === 'latest.json')
  if (!aktualizator || aktualizator.state !== 'uploaded' || aktualizator.size <= 0) throw new Error('Brak manifestu aktualizatora Windows.')
  return manifest
}

export function sprawdzZasobyAuthenticode(wydanie, manifest) {
  const rozszerzenia = new Map([['windows', '.exe'], ['android', '.apk'], ['web', '.zip']])
  if (manifest.pliki.length !== rozszerzenia.size || manifest.pliki.some(({ platforma, nazwa }) => {
    const rozszerzenie = rozszerzenia.get(platforma)
    return !rozszerzenie || !nazwa.endsWith(rozszerzenie)
  })) throw new Error('Zasoby szkicu mają niezgodne formaty plików dla deklarowanych platform.')
  const plikWindows = manifest.pliki.find(plik => plik.platforma === 'windows')
  const oczekiwane = new Set([
    ...manifest.pliki.flatMap(({ nazwa }) => [nazwa, `${nazwa}.sha256`]),
    `${plikWindows.nazwa}.sig`, 'latest.json', 'windows-stabilny.json', 'rejestr-wydania.json',
  ])
  const nazwy = new Set(wydanie.assets.map(plik => plik.name))
  if (wydanie.assets.length !== oczekiwane.size || nazwy.size !== oczekiwane.size
    || wydanie.assets.some(plik => !oczekiwane.has(plik.name) || plik.state !== 'uploaded'
      || plik.size <= 0 || !/^sha256:[a-f0-9]{64}$/.test(plik.digest))) {
    throw new Error('Zasoby szkicu nie odpowiadają kompletowi plików sprawdzanego wydania.')
  }
}

export function odciskSzkicu(wydanie, certyfikatSha256) {
  const pliki = wydanie.assets.map(({ id, name, size, digest, state }) => [id, name, size, digest, state])
  pliki.sort((pierwszy, drugi) => pierwszy[0] - drugi[0])
  return createHash('sha256').update(JSON.stringify([certyfikatSha256, wydanie.id, wydanie.tag_name, wydanie.draft, wydanie.prerelease, wydanie.body, pliki])).digest('hex')
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let katalog
  try {
    if (process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || process.env.GITHUB_REF !== 'refs/heads/main') {
      throw new Error('Publikacja wymaga ręcznego zatwierdzenia workflow uruchomionego z main.')
    }
    const wymagane = wymagajAuthenticode()
    const tylkoWeryfikacja = process.argv[2] === '--sprawdz-authenticode'
    if (tylkoWeryfikacja && !wymagane) throw new Error('Weryfikacja produkcyjna wymaga aktywnej polityki Authenticode.')
    const tag = process.env.TAG_WYDANIA?.trim() ?? ''
    if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Podaj dokładny tag wydania vX.Y.Z.')
    const certyfikatSha256 = process.env.WINDOWS_AUTHENTICODE_CERT_SHA256?.toLowerCase() ?? ''
    if (wymagane && !/^[a-f0-9]{64}$/.test(certyfikatSha256)) throw new Error('Brak prawidłowego odcisku certyfikatu Authenticode.')
    const commit = execFileSync('git', ['rev-parse', '--verify', `refs/tags/${tag}^{commit}`], { encoding: 'utf8', windowsHide: true }).trim()
    execFileSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { windowsHide: true })
    const repozytorium = process.env.GITHUB_REPOSITORY
    const wydanie = pobierzSzkicWydania(tag, repozytorium)
    const manifest = sprawdzSzkicPublikacji(wydanie, tag, repozytorium)
    if (commit !== manifest.commit) throw new Error('Tag nie wskazuje commita przygotowanych instalatorów.')
    const plikWindows = manifest.pliki.find(plik => plik.platforma === 'windows')
    if (wymagane) sprawdzZasobyAuthenticode(wydanie, manifest)
    katalog = mkdtempSync(join(tmpdir(), 'pomagier-zatwierdzenie-'))
    const nazwy = ['latest.json', 'windows-stabilny.json', plikWindows.nazwa + '.sig']
    if (tylkoWeryfikacja) nazwy.push(plikWindows.nazwa, plikWindows.nazwa + '.sha256')
    for (const nazwa of nazwy) {
      execFileSync('gh', ['release', 'download', tag, '--repo', repozytorium, '--pattern', nazwa, '--dir', katalog], { stdio: 'inherit', windowsHide: true })
      if (wymagane && nazwa !== plikWindows.nazwa) {
        const suma = createHash('sha256').update(readFileSync(join(katalog, nazwa))).digest('hex')
        const zasob = wydanie.assets.find(plik => plik.name === nazwa)
        if (zasob?.digest !== `sha256:${suma}`) throw new Error(`Pobrany plik różni się od pliku sprawdzanego szkicu: ${nazwa}.`)
      }
    }
    const aktualizacja = JSON.parse(readFileSync(join(katalog, 'latest.json'), 'utf8'))
    const kanal = JSON.parse(readFileSync(join(katalog, 'windows-stabilny.json'), 'utf8'))
    const podpis = readFileSync(join(katalog, plikWindows.nazwa + '.sig'), 'utf8')
    if (createHash('sha256').update(podpis).digest('hex') !== plikWindows.podpis.sha256) throw new Error('Niezgodny podpis artefaktu')
    const wydania = JSON.parse(execFileSync('gh', ['api', '--paginate', '--slurp', 'repos/' + repozytorium + '/releases?per_page=100'], { encoding: 'utf8' })).flat()
    sprawdzPublikacjeWindows(aktualizacja, wydania.filter(element => element.id !== wydanie.id), 'stabilny', tag, aktualizacja.notes)
    sprawdzManifestKanalu(aktualizacja, kanal, manifest, podpis, repozytorium)
    if (tylkoWeryfikacja) {
      const instalator = join(katalog, plikWindows.nazwa)
      await sprawdzPlikiWindows(instalator, plikWindows.sha256, process.env.TAURI_UPDATER_PUBLIC_KEY, manifest.wersja)
      console.log(uruchomKontroleAuthenticode('Pakiet', ['-Sciezka', instalator, '-SprawdzInstalacje']))
      appendFileSync(process.env.GITHUB_OUTPUT, `odcisk=${odciskSzkicu(wydanie, certyfikatSha256)}\n`)
    } else {
      if (wymagane) {
        if (process.env.ODEBRANY_WINDOWS_SHA256?.trim().toLowerCase() !== plikWindows.sha256) {
          throw new Error('Produkcja wymaga SHA-256 instalatora odebranego na czystym Windows 11.')
        }
        const odcisk = process.env.ODCISK_ZWERYFIKOWANEGO_SZKICU
        if (odcisk !== odciskSzkicu(wydanie, certyfikatSha256)
          || odcisk !== odciskSzkicu(pobierzSzkicWydania(tag, repozytorium), certyfikatSha256)) {
          throw new Error('Bieżący szkic nie przeszedł kontroli Authenticode i aktualizatora albo został zmieniony po kontroli.')
        }
      }
      const wspolnyKanal = wydania.find(element => element.tag_name === 'windows-aktualizacje')
      const istniejacyWskaznik = wspolnyKanal?.assets?.some(plik => plik.name === 'windows-stabilny.json')
      if (wymagane && istniejacyWskaznik && process.env.ODSWIEZ_KANAL_WINDOWS !== 'true') {
        throw new Error('Dotychczasowe klienty wymagają zgody na zmianę istniejącego wskaźnika kanału Windows.')
      }
      execFileSync('gh', ['api', '--method', 'PATCH', `repos/${repozytorium}/releases/${wydanie.id}`,
        '-F', 'draft=false', '-f', 'make_latest=true', '--silent'], { stdio: 'inherit', windowsHide: true })
      if (!wspolnyKanal) {
        execFileSync('gh', ['release', 'create', 'windows-aktualizacje', '--repo', repozytorium, '--target', manifest.commit, '--prerelease', '--latest=false', '--title', 'Kanały aktualizacji Windows', '--notes', 'Manifesty zatwierdzonych wydań.'], { stdio: 'inherit', windowsHide: true })
      }
      execFileSync('gh', ['release', 'upload', 'windows-aktualizacje', join(katalog, 'windows-stabilny.json'), '--repo', repozytorium, ...(istniejacyWskaznik ? ['--clobber'] : [])], { stdio: 'inherit', windowsHide: true })
    }
  } catch (blad) { console.error(blad.message); process.exitCode = 1 }
  finally { if (katalog) rmSync(katalog, { recursive: true, force: true }) }
}
