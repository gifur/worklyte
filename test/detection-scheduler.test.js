import { describe, expect, it } from 'vitest'
import { createDetectionScheduler } from '../src/lib/detection-scheduler.js'

const baseIntervals = {
  poseIntervalMs: 200,
  objectIntervalMs: 300,
  holisticIntervalMs: 100,
  faceApiIntervalMs: 1000
}

function createScheduler() {
  return createDetectionScheduler({
    stableQuietMs: 120000,
    awayDebounceMs: 5000,
    nonPrimaryDebounceMs: 3000,
    recentOperationHoldMs: 10000
  })
}

describe('detection scheduler', () => {
  it('uses normal mode when motion is active', () => {
    const scheduler = createScheduler()
    const result = scheduler.update({
      at: 1000,
      baseIntervals,
      rawHasFace: true,
      isPresent: true,
      motionActive: true,
      motionQuietMs: 200000
    })

    expect(result.mode).toBe('normal')
    expect(result.reason).toBe('motion-active')
    expect(result.poseIntervalMs).toBe(200)
  })

  it('enters stable low mode after a long quiet period', () => {
    const scheduler = createScheduler()
    const result = scheduler.update({
      at: 1000,
      baseIntervals,
      rawHasFace: true,
      isPresent: true,
      motionActive: false,
      motionQuietMs: 130000
    })

    expect(result.mode).toBe('stableLow')
    expect(result.poseIntervalMs).toBe(600)
    expect(result.objectIntervalMs).toBe(1500)
  })

  it('does not enter away low from a single missing frame', () => {
    const scheduler = createScheduler()
    const result = scheduler.update({
      at: 1000,
      baseIntervals,
      rawHasFace: false,
      isPresent: true,
      presenceStateStabilization: true
    })

    expect(result.mode).toBe('normal')
  })

  it('enters away low after absence is stable', () => {
    const scheduler = createScheduler()
    scheduler.update({
      at: 1000,
      baseIntervals,
      rawHasFace: false,
      isPresent: false,
      presenceStateStabilization: true
    })
    const result = scheduler.update({
      at: 7000,
      baseIntervals,
      rawHasFace: false,
      isPresent: false,
      presenceStateStabilization: true
    })

    expect(result.mode).toBe('awayLow')
    expect(result.allowObject).toBe(false)
    expect(result.allowFaceApi).toBe(false)
  })

  it('requires stable mismatch before entering non-primary low mode', () => {
    const scheduler = createScheduler()
    const first = scheduler.update({
      at: 1000,
      baseIntervals,
      rawHasFace: true,
      isPresent: false,
      primaryLockEnabled: true,
      primaryMatch: false
    })
    const second = scheduler.update({
      at: 4500,
      baseIntervals,
      rawHasFace: true,
      isPresent: false,
      primaryLockEnabled: true,
      primaryMatch: false
    })

    expect(first.mode).toBe('normal')
    expect(second.mode).toBe('nonPrimaryLow')
    expect(second.allowHolistic).toBe(false)
  })

  it('keeps normal detection scheduling for app and system DND', () => {
    const scheduler = createScheduler()
    const appResult = scheduler.update({ at: 1000, baseIntervals, currentMode: 'detect', appDndActive: true })

    expect(appResult.mode).toBe('normal')
    expect(appResult.allowPose).toBe(true)
    expect(appResult.allowObject).toBe(true)
    expect(appResult.allowHolistic).toBe(true)

    const systemScheduler = createScheduler()
    const result = systemScheduler.update({
      at: 1000,
      baseIntervals,
      currentMode: 'detect',
      monitorDnd: true,
      systemDndActive: true
    })

    expect(result.mode).toBe('normal')
    expect(result.reason).toBe('normal')
    expect(result.allowPose).toBe(true)
    expect(result.allowObject).toBe(true)
    expect(result.allowHolistic).toBe(true)
  })

  it('enters postpone low mode while detection is delayed', () => {
    const scheduler = createScheduler()
    const result = scheduler.update({
      at: 1000,
      baseIntervals,
      postponeActive: true
    })

    expect(result.mode).toBe('postponeLow')
  })

  it('keeps normal mode during drink training and recent user operation', () => {
    const scheduler = createScheduler()
    const training = scheduler.update({
      at: 1000,
      baseIntervals,
      currentMode: 'dnd',
      drinkTrainingActive: true
    })
    expect(training.mode).toBe('normal')

    const operationScheduler = createScheduler()
    operationScheduler.markUserOperation(1000)
    const operation = operationScheduler.update({
      at: 5000,
      baseIntervals,
      currentMode: 'dnd'
    })
    expect(operation.mode).toBe('normal')
  })
})
