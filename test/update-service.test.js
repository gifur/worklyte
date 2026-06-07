import os from 'os'
import path from 'path'
import fsp from 'fs/promises'
import { describe, expect, it } from 'vitest'
import {
  checkForUpdate,
  compareVersions,
  createPortableUpdateScript,
  downloadUpdatePackage,
  preparePortableUpdate,
  sha256File
} from '../app/updateService.js'

describe('update service', () => {
  it('compares semantic versions with optional v prefix', () => {
    expect(compareVersions('v1.5.0', '1.4.1')).toBe(1)
    expect(compareVersions('1.4.1', '1.4.1')).toBe(0)
    expect(compareVersions('1.4.0', '1.4.1')).toBe(-1)
  })

  it('checks latest gitee release using update manifest asset', async () => {
    const release = {
      tag_name: 'v1.5.0',
      body: 'release notes',
      assets: [
        { name: 'worklyte-update.json', browser_download_url: 'https://example.test/manifest.json' },
        { name: 'Worklyte-win32-x64-v1.5.0.zip', browser_download_url: 'https://example.test/app.zip', size: 3 }
      ]
    }
    const manifest = {
      version: '1.5.0',
      platform: process.platform,
      arch: process.arch,
      file: {
        name: 'Worklyte-win32-x64-v1.5.0.zip',
        size: 3,
        sha256: 'abc'
      },
      notes: '更新说明'
    }
    const fetchImpl = async (url) => {
      if (url.includes('/releases/latest')) return new Response(JSON.stringify(release), { status: 200 })
      if (url === 'https://example.test/manifest.json') return new Response(JSON.stringify(manifest), { status: 200 })
      return new Response('not found', { status: 404, statusText: 'Not Found' })
    }

    const result = await checkForUpdate({
      currentVersion: '1.4.1',
      owner: 'gifur',
      repo: 'worklyte',
      fetchImpl
    })

    expect(result.available).toBe(true)
    expect(result.latestVersion).toBe('1.5.0')
    expect(result.update.file.name).toBe('Worklyte-win32-x64-v1.5.0.zip')
    expect(result.update.assets.packageUrl).toBe('https://example.test/app.zip')
  })

  it('explains gitee release 404 as a missing or inaccessible update source', async () => {
    await expect(checkForUpdate({
      currentVersion: '1.4.1',
      owner: 'gifur',
      repo: 'worklyte',
      fetchImpl: async () => new Response('not found', { status: 404, statusText: 'Not Found' })
    })).rejects.toThrow('更新源不可访问或尚未创建 Release：gifur/worklyte')
  })

  it('downloads zip package and verifies sha256', async () => {
    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'worklyte-update-test-'))
    const body = 'zip-content'
    const hashPath = path.join(tempDir, 'source.zip')
    await fsp.writeFile(hashPath, body)
    const sha256 = await sha256File(hashPath)

    const result = await downloadUpdatePackage({
      baseDir: tempDir,
      update: {
        version: '1.5.0',
        file: {
          name: 'Worklyte-win32-x64-v1.5.0.zip',
          sha256
        },
        assets: {
          packageUrl: 'https://example.test/app.zip'
        }
      },
      fetchImpl: async () => new Response(body, { status: 200 })
    })

    expect(result.fileName).toBe('Worklyte-win32-x64-v1.5.0.zip')
    expect(result.sha256).toBe(sha256)
    await expect(fsp.stat(result.filePath)).resolves.toBeTruthy()
  })

  it('creates a portable updater cmd script', () => {
    const script = createPortableUpdateScript({
      zipPath: 'C:\\Users\\me\\update.zip',
      appDir: 'C:\\Apps\\Worklyte',
      exeName: 'Worklyte.exe',
      stageDir: 'C:\\Users\\me\\stage',
      backupDir: 'C:\\Users\\me\\backup',
      logPath: 'C:\\Users\\me\\install.log',
      extractorPath: 'C:\\Apps\\Worklyte\\resources\\updater\\7za.exe',
      currentPid: 123
    })

    expect(script).toContain('tasklist /FI "PID eq %PID_TO_WAIT%"')
    expect(script).toContain('"%EXTRACTOR_PATH%" x -y -o"%STAGE_DIR%" "%ZIP_PATH%"')
    expect(script).toContain('tar -xf "%ZIP_PATH%" -C "%STAGE_DIR%"')
    expect(script).toContain('move "%APP_DIR%" "%BACKUP_DIR%"')
    expect(script).toContain('start "" "%APP_DIR%\\%EXE_NAME%"')
  })

  it('prepares portable update helper files', async () => {
    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'worklyte-prepare-update-test-'))
    const appDir = path.join(tempDir, 'Worklyte')
    const zipDir = path.join(tempDir, 'v1.5.0')
    await fsp.mkdir(appDir)
    await fsp.mkdir(zipDir)
    const zipPath = path.join(zipDir, 'Worklyte-win32-x64-v1.5.0.zip')
    await fsp.writeFile(zipPath, 'zip')

    const prepared = await preparePortableUpdate({
      zipPath,
      appDir,
      exeName: 'Worklyte.exe',
      baseDir: tempDir,
      extractorPath: path.join(tempDir, '7za.exe'),
      currentPid: 123
    })

    expect(prepared.scriptPath).toMatch(/install\.cmd$/)
    await expect(fsp.stat(prepared.scriptPath)).resolves.toBeTruthy()
    const script = await fsp.readFile(prepared.scriptPath, 'utf8')
    expect(script).toContain('Worklyte.exe')
  })
})
