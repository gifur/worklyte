import path from 'path'
import { describe, expect, it } from 'vitest'
import {
  normalizeDownloadedUpdate,
  normalizeExternalUrl,
  normalizeFloatingDataPayload,
  normalizeModeStatePayload,
  normalizeNotificationPayload,
  normalizeOpenDirectoryRequest,
  normalizeUpdateDownloadRequest
} from '../app/ipcValidation.js'

describe('IPC validation', () => {
  it('accepts trusted update download payloads', () => {
    const payload = normalizeUpdateDownloadRequest({
      version: '1.4.2',
      channel: 'stable',
      platform: 'win32',
      arch: 'x64',
      file: {
        name: 'worklyte-win32-x64.zip',
        size: 12,
        sha256: 'a'.repeat(64)
      },
      assets: {
        packageUrl: 'https://gitee.com/gifur/worklyte/releases/download/v1.4.2/worklyte-win32-x64.zip',
        sha256Url: 'https://gitee.com/gifur/worklyte/releases/download/v1.4.2/worklyte-win32-x64.zip.sha256'
      }
    })

    expect(payload).toMatchObject({
      version: '1.4.2',
      file: { name: 'worklyte-win32-x64.zip', sha256: 'a'.repeat(64) }
    })
  })

  it('rejects untrusted update URLs and path-like filenames', () => {
    expect(normalizeUpdateDownloadRequest({
      file: { name: '..\\worklyte.zip' },
      assets: { packageUrl: 'https://gitee.com/gifur/worklyte/releases/download/v1.4.2/worklyte.zip' }
    })).toBeNull()

    expect(normalizeUpdateDownloadRequest({
      file: { name: 'worklyte.zip' },
      assets: { packageUrl: 'https://example.com/worklyte.zip' }
    })).toBeNull()
  })

  it('keeps update file paths inside the update directory', () => {
    const baseDir = path.resolve('tmp', 'updates')
    const inside = path.join(baseDir, 'v1.4.2', 'worklyte.zip')
    const outside = path.resolve('tmp', 'other', 'worklyte.zip')

    expect(normalizeDownloadedUpdate({ filePath: inside }, { baseDir })?.filePath).toBe(path.resolve(inside))
    expect(normalizeDownloadedUpdate({ filePath: outside }, { baseDir })).toBeNull()
    expect(normalizeOpenDirectoryRequest(path.join(baseDir, 'v1.4.2'), { baseDir })).toBe(path.resolve(baseDir, 'v1.4.2'))
    expect(normalizeOpenDirectoryRequest(outside, { baseDir })).toBeNull()
  })

  it('normalizes external URLs to http and https only', () => {
    expect(normalizeExternalUrl('https://gitee.com/gifur/worklyte')?.protocol).toBe('https:')
    expect(normalizeExternalUrl('file:///C:/Windows/System32/calc.exe')).toBeNull()
  })

  it('bounds notification payloads', () => {
    const payload = normalizeNotificationPayload({
      title: 'x'.repeat(200),
      body: 'y'.repeat(1200),
      options: {
        notificationId: 'bad id with spaces',
        actions: ['稍后', '知道了', 'x'.repeat(100), 'ignored']
      }
    })

    expect(payload.title).toHaveLength(120)
    expect(payload.body).toHaveLength(1000)
    expect(payload.options.notificationId).toBe('')
    expect(payload.options.actions).toEqual(['稍后', '知道了', 'x'.repeat(32)])
  })

  it('normalizes renderer mode state payloads', () => {
    expect(normalizeModeStatePayload('dnd')).toEqual({ mode: 'dnd' })
    expect(normalizeModeStatePayload('invalid', { defaultMode: 'detect' })).toEqual({ mode: 'detect' })

    const payload = normalizeModeStatePayload({
      mode: 'dnd',
      label: 'x'.repeat(120),
      manualDndActive: 1,
      systemDndActive: '',
      delayActive: true,
      delayEndTime: '1234'
    })

    expect(payload).toMatchObject({
      mode: 'dnd',
      manualDndActive: true,
      systemDndActive: false,
      delayActive: true,
      delayEndTime: 1234
    })
    expect(payload.label).toHaveLength(80)
  })

  it('normalizes floating window data payloads', () => {
    const payload = normalizeFloatingDataPayload({
      blinkSeconds: -10,
      sittingMinutes: '15',
      drinkMinutes: Number.POSITIVE_INFINITY,
      workTime: 30,
      overtime: 5,
      nightEnvironment: true,
      mode: 'invalid',
      modeLabel: 'x'.repeat(120),
      present: 1,
      personalTimersPaused: 0,
      runState: {
        kind: 'camera-needed',
        label: 'y'.repeat(160),
        description: 'z'.repeat(160),
        tone: 'warning'
      },
      nightNextReminders: {
        inputReminderMs: '60000',
        eyeRestReminderMs: -10,
        drinkReminderMs: Number.POSITIVE_INFINITY
      },
      thresholds: {
        blinkTimeoutSec: 999,
        sitTimeoutMin: '15',
        drinkTimeoutMin: Number.POSITIVE_INFINITY
      },
      reminders: {
        blink: false,
        sit: true,
        drink: 0
      }
    })

    expect(payload).toMatchObject({
      blinkSeconds: 0,
      sittingMinutes: 15,
      drinkMinutes: 0,
      workTime: 30,
      overtime: 5,
      mode: 'detect',
      nightEnvironment: true,
      present: true,
      personalTimersPaused: false,
      runState: {
        kind: 'camera-needed',
        tone: 'warning'
      },
      nightNextReminders: {
        inputReminderMs: 60000,
        eyeRestReminderMs: 0,
        drinkReminderMs: 0
      },
      thresholds: {
        blinkTimeoutSec: 120,
        sitTimeoutMin: 15,
        drinkTimeoutMin: 10
      },
      reminders: {
        blink: false,
        sit: true,
        drink: true
      }
    })
    expect(payload.modeLabel).toHaveLength(80)
    expect(payload.runState.label).toHaveLength(120)
    expect(payload.runState.description).toHaveLength(120)
    expect(normalizeFloatingDataPayload(null)).toBeNull()
  })
})
