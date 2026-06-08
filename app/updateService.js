import crypto from 'crypto'
import fs from 'fs'
import fsp from 'fs/promises'
import path from 'path'
import { Readable } from 'stream'
import { pipeline } from 'stream/promises'

const DEFAULT_OWNER = 'gifur'
const DEFAULT_REPO = 'worklyte'
const DEFAULT_API_BASE_URL = 'https://gitee.com/api/v5'
const DEFAULT_PLATFORM = 'win32'
const DEFAULT_ARCH = 'x64'
const UPDATE_MANIFEST_NAME = 'worklyte-update.json'

function stripVersionPrefix(version) {
  return String(version || '').trim().replace(/^v/i, '')
}

export function compareVersions(left, right) {
  const a = stripVersionPrefix(left).split(/[.-]/).map(part => Number.parseInt(part, 10))
  const b = stripVersionPrefix(right).split(/[.-]/).map(part => Number.parseInt(part, 10))
  const length = Math.max(a.length, b.length)
  for (let index = 0; index < length; index += 1) {
    const av = Number.isFinite(a[index]) ? a[index] : 0
    const bv = Number.isFinite(b[index]) ? b[index] : 0
    if (av > bv) return 1
    if (av < bv) return -1
  }
  return 0
}

function appendAccessToken(url, token) {
  if (!token) return url
  const parsed = new URL(url)
  if (!parsed.searchParams.has('access_token')) parsed.searchParams.set('access_token', token)
  return parsed.toString()
}

function getAssetDownloadUrl(asset) {
  return asset?.browser_download_url || asset?.download_url || asset?.url || ''
}

function getAssetName(asset) {
  return asset?.name || asset?.filename || ''
}

function findAsset(assets, predicate) {
  return (Array.isArray(assets) ? assets : []).find(asset => predicate(getAssetName(asset), asset))
}

async function fetchJson(url, { fetchImpl = fetch, token = '' } = {}) {
  const response = await fetchImpl(appendAccessToken(url, token), {
    headers: token ? { Authorization: `token ${token}` } : undefined
  })
  if (!response.ok) {
    throw createHttpError('请求失败', response, url)
  }
  return response.json()
}

async function fetchText(url, { fetchImpl = fetch, token = '' } = {}) {
  const response = await fetchImpl(appendAccessToken(url, token), {
    headers: token ? { Authorization: `token ${token}` } : undefined
  })
  if (!response.ok) {
    throw createHttpError('请求失败', response, url)
  }
  return response.text()
}

function createHttpError(message, response, url) {
  const statusText = response.statusText ? ` ${response.statusText}` : ''
  const error = new Error(`${message}：${response.status}${statusText}`)
  error.status = response.status
  error.statusText = response.statusText || ''
  error.url = url
  return error
}

function isHttpStatus(error, status) {
  return Number(error?.status) === status
}

function getGiteeReleaseMissingMessage(owner, repo) {
  return [
    `更新源不可访问或尚未创建 Release：${owner}/${repo}`,
    '请确认 Gitee 仓库已公开、已创建 Release，并包含 worklyte-update.json 与 zip 更新包。',
    '如果仓库是私有的，需要配置 WORKLYTE_GITEE_TOKEN，或改用公开 Release。'
  ].join('\n')
}

function parseSha256Text(text) {
  const match = String(text || '').match(/\b[a-fA-F0-9]{64}\b/)
  return match ? match[0].toLowerCase() : ''
}

function inferManifestFromRelease(release, { platform = DEFAULT_PLATFORM, arch = DEFAULT_ARCH } = {}) {
  const assets = Array.isArray(release.assets) ? release.assets : []
  const version = stripVersionPrefix(release.tag_name || release.name)
  const zipAsset = findAsset(assets, name => {
    const lower = name.toLowerCase()
    return lower.endsWith('.zip') && lower.includes(platform) && lower.includes(arch)
  }) || findAsset(assets, name => name.toLowerCase().endsWith('.zip'))
  if (!zipAsset) throw new Error('最新 Release 中未找到 zip 更新包')

  const shaAsset = findAsset(assets, name => name === `${getAssetName(zipAsset)}.sha256`) ||
    findAsset(assets, name => name.toLowerCase().endsWith('.sha256'))

  return {
    version,
    channel: 'stable',
    platform,
    arch,
    mandatory: false,
    minVersion: '',
    notes: release.body || release.description || '',
    file: {
      name: getAssetName(zipAsset),
      size: zipAsset.size || 0,
      sha256: ''
    },
    assets: {
      packageUrl: getAssetDownloadUrl(zipAsset),
      sha256Url: shaAsset ? getAssetDownloadUrl(shaAsset) : ''
    }
  }
}

function normalizeManifest(manifest, release) {
  const assets = Array.isArray(release.assets) ? release.assets : []
  const fileName = manifest?.file?.name || ''
  const zipAsset = fileName ? findAsset(assets, name => name === fileName) : null
  const shaAsset = fileName
    ? findAsset(assets, name => name === `${fileName}.sha256`)
    : null

  return {
    version: stripVersionPrefix(manifest.version || release.tag_name || release.name),
    channel: manifest.channel || 'stable',
    platform: manifest.platform || DEFAULT_PLATFORM,
    arch: manifest.arch || DEFAULT_ARCH,
    mandatory: !!manifest.mandatory,
    minVersion: manifest.minVersion || '',
    notes: manifest.notes || release.body || release.description || '',
    file: {
      name: fileName || getAssetName(zipAsset),
      size: Number(manifest?.file?.size || zipAsset?.size || 0),
      sha256: String(manifest?.file?.sha256 || '').toLowerCase()
    },
    assets: {
      packageUrl: manifest?.file?.url || manifest?.assets?.packageUrl || getAssetDownloadUrl(zipAsset),
      sha256Url: manifest?.file?.sha256Url || manifest?.assets?.sha256Url || getAssetDownloadUrl(shaAsset)
    }
  }
}

export async function checkForUpdate({
  currentVersion,
  owner = DEFAULT_OWNER,
  repo = DEFAULT_REPO,
  apiBaseUrl = DEFAULT_API_BASE_URL,
  platform = process.platform,
  arch = process.arch,
  token = process.env.WORKLYTE_GITEE_TOKEN || '',
  fetchImpl = fetch
} = {}) {
  const releaseUrl = `${String(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '')}/repos/${owner}/${repo}/releases/latest`
  let release
  try {
    release = await fetchJson(releaseUrl, { fetchImpl, token })
  } catch (err) {
    if (isHttpStatus(err, 404)) throw new Error(getGiteeReleaseMissingMessage(owner, repo))
    throw err
  }
  const assets = Array.isArray(release.assets) ? release.assets : []
  const manifestAsset = findAsset(assets, name => name === UPDATE_MANIFEST_NAME)

  let updateInfo
  if (manifestAsset) {
    const manifestText = await fetchText(getAssetDownloadUrl(manifestAsset), { fetchImpl, token })
    updateInfo = normalizeManifest(JSON.parse(manifestText), release)
  } else {
    updateInfo = inferManifestFromRelease(release, { platform, arch })
  }

  if (!updateInfo.assets.packageUrl) throw new Error('最新 Release 中未找到更新包下载地址')
  if (updateInfo.platform && updateInfo.platform !== platform) throw new Error(`最新版本不适用于当前平台：${updateInfo.platform}`)
  if (updateInfo.arch && updateInfo.arch !== arch) throw new Error(`最新版本不适用于当前架构：${updateInfo.arch}`)

  return {
    currentVersion: stripVersionPrefix(currentVersion),
    latestVersion: updateInfo.version,
    available: compareVersions(updateInfo.version, currentVersion) > 0,
    update: updateInfo
  }
}

export async function sha256File(filePath) {
  const hash = crypto.createHash('sha256')
  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

export async function downloadUpdatePackage({
  update,
  baseDir,
  token = process.env.WORKLYTE_GITEE_TOKEN || '',
  fetchImpl = fetch
} = {}) {
  if (!update?.assets?.packageUrl) throw new Error('缺少更新包下载地址')
  const fileName = update.file?.name || path.basename(new URL(update.assets.packageUrl).pathname)
  if (!fileName.toLowerCase().endsWith('.zip')) throw new Error('更新包必须是 zip 文件')

  const versionDir = path.join(baseDir, `v${stripVersionPrefix(update.version)}`)
  await fsp.mkdir(versionDir, { recursive: true })
  const targetPath = path.join(versionDir, fileName)

  const response = await fetchImpl(appendAccessToken(update.assets.packageUrl, token), {
    headers: token ? { Authorization: `token ${token}` } : undefined
  })
  if (!response.ok) throw new Error(`下载失败：${response.status} ${response.statusText}`)
  if (!response.body) throw new Error('下载失败：响应内容为空')
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(targetPath))

  let expectedSha256 = update.file?.sha256 || ''
  if (!expectedSha256 && update.assets.sha256Url) {
    expectedSha256 = parseSha256Text(await fetchText(update.assets.sha256Url, { fetchImpl, token }))
  }
  if (!expectedSha256) throw new Error('缺少 sha256 校验值')

  const actualSha256 = await sha256File(targetPath)
  if (actualSha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    await fsp.rm(targetPath, { force: true })
    throw new Error('更新包校验失败，已删除下载文件')
  }

  return {
    version: stripVersionPrefix(update.version),
    fileName,
    filePath: targetPath,
    directory: versionDir,
    sha256: actualSha256
  }
}

export function getDefaultUpdateDirectory({ localAppData = process.env.LOCALAPPDATA, appName = 'Worklyte' } = {}) {
  return path.join(localAppData || process.cwd(), appName, 'updates')
}

export async function canWriteDirectory(directory) {
  const marker = path.join(directory, `.worklyte-update-write-test-${process.pid}-${Date.now()}`)
  try {
    await fsp.writeFile(marker, 'ok')
    await fsp.rm(marker, { force: true })
    return true
  } catch {
    return false
  }
}

export function createPortableUpdateScript({
  zipPath,
  appDir,
  exeName,
  stageDir,
  backupDir,
  logPath,
  extractorPath = '',
  currentPid
}) {
  return `
@echo off
setlocal EnableExtensions EnableDelayedExpansion
set "ZIP_PATH=${zipPath}"
set "APP_DIR=${appDir}"
set "EXE_NAME=${exeName}"
set "STAGE_DIR=${stageDir}"
set "BACKUP_DIR=${backupDir}"
set "LOG_PATH=${logPath}"
set "EXTRACTOR_PATH=${extractorPath}"
set "PID_TO_WAIT=${Number(currentPid) || 0}"

call :log Waiting for Worklyte process %PID_TO_WAIT% to exit
set /a WAIT_COUNT=0
:wait_loop
if "%PID_TO_WAIT%"=="0" goto after_wait
tasklist /FI "PID eq %PID_TO_WAIT%" 2>NUL | findstr /R /C:"[ ]%PID_TO_WAIT%[ ]" >NUL
if errorlevel 1 goto after_wait
if %WAIT_COUNT% GEQ 90 goto after_wait
set /a WAIT_COUNT+=1
timeout /t 1 /nobreak >NUL
goto wait_loop

:after_wait
timeout /t 1 /nobreak >NUL

if exist "%STAGE_DIR%" rmdir /s /q "%STAGE_DIR%" >>"%LOG_PATH%" 2>&1
mkdir "%STAGE_DIR%" >>"%LOG_PATH%" 2>&1
if errorlevel 1 goto fail

if exist "%EXTRACTOR_PATH%" (
  call :log Expanding archive with bundled 7za "%ZIP_PATH%"
  "%EXTRACTOR_PATH%" x -y -o"%STAGE_DIR%" "%ZIP_PATH%" >>"%LOG_PATH%" 2>&1
) else (
  call :log Bundled 7za not found, trying system tar
  tar -xf "%ZIP_PATH%" -C "%STAGE_DIR%" >>"%LOG_PATH%" 2>&1
)
if errorlevel 1 goto fail

set "SOURCE_DIR=%STAGE_DIR%"
if exist "%SOURCE_DIR%\\%EXE_NAME%" goto source_ready
for /f "delims=" %%F in ('dir /b /s "%STAGE_DIR%\\%EXE_NAME%" 2^>NUL') do (
  set "SOURCE_DIR=%%~dpF"
  if "!SOURCE_DIR:~-1!"=="\\" set "SOURCE_DIR=!SOURCE_DIR:~0,-1!"
  goto source_ready
)
call :log Update package does not contain %EXE_NAME%
goto fail

:source_ready
if not exist "%SOURCE_DIR%\\%EXE_NAME%" goto fail
if exist "%BACKUP_DIR%" rmdir /s /q "%BACKUP_DIR%" >>"%LOG_PATH%" 2>&1

call :log Backing up "%APP_DIR%" to "%BACKUP_DIR%"
move "%APP_DIR%" "%BACKUP_DIR%" >>"%LOG_PATH%" 2>&1
if errorlevel 1 goto fail

call :log Installing update from "%SOURCE_DIR%" to "%APP_DIR%"
move "%SOURCE_DIR%" "%APP_DIR%" >>"%LOG_PATH%" 2>&1
if errorlevel 1 goto rollback

if exist "%STAGE_DIR%" rmdir /s /q "%STAGE_DIR%" >>"%LOG_PATH%" 2>&1
call :log Starting updated app "%APP_DIR%\\%EXE_NAME%"
start "" "%APP_DIR%\\%EXE_NAME%"
call :log Update finished
exit /b 0

:rollback
call :log Update failed after backup, rolling back
if not exist "%APP_DIR%" if exist "%BACKUP_DIR%" move "%BACKUP_DIR%" "%APP_DIR%" >>"%LOG_PATH%" 2>&1
if exist "%APP_DIR%\\%EXE_NAME%" start "" "%APP_DIR%\\%EXE_NAME%"
exit /b 1

:fail
call :log Update failed
if exist "%APP_DIR%\\%EXE_NAME%" start "" "%APP_DIR%\\%EXE_NAME%"
exit /b 1

:log
echo [%DATE% %TIME%] %*>>"%LOG_PATH%"
exit /b 0
`.trim()
}

export async function preparePortableUpdate({
  zipPath,
  appDir,
  exeName,
  baseDir,
  extractorPath = '',
  currentPid = process.pid
}) {
  if (!zipPath || !appDir || !exeName || !baseDir) throw new Error('缺少自动更新参数')
  const appParentDir = path.dirname(appDir)
  if (!await canWriteDirectory(appParentDir)) {
    throw new Error('当前安装目录无写入权限，请手动解压更新包')
  }

  const versionLabel = path.basename(path.dirname(zipPath)).replace(/[^\w.-]/g, '_') || `update-${Date.now()}`
  const installDir = path.join(baseDir, 'install')
  await fsp.mkdir(installDir, { recursive: true })

  const stageDir = path.join(installDir, `${versionLabel}-stage`)
  const backupDir = path.join(installDir, `${versionLabel}-backup-${Date.now()}`)
  const logPath = path.join(installDir, `${versionLabel}-install.log`)
  const scriptPath = path.join(installDir, `${versionLabel}-install.cmd`)

  const script = createPortableUpdateScript({
    zipPath,
    appDir,
    exeName,
    stageDir,
    backupDir,
    logPath,
    extractorPath,
    currentPid
  })
  await fsp.writeFile(scriptPath, script, 'utf8')

  return {
    scriptPath,
    logPath,
    backupDir,
    stageDir
  }
}
