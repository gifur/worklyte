import { describe, expect, it } from 'vitest'
import { getAllowedRuntimeStoreKeys, isAllowedRuntimeStoreKey } from '../app/storeAccessPolicy.js'

describe('runtime store access policy', () => {
  it('allows known runtime keys and dated stats keys', () => {
    expect(isAllowedRuntimeStoreKey('worklyte.primaryFace')).toBe(true)
    expect(isAllowedRuntimeStoreKey('worklyte.drinkActionTemplates')).toBe(true)
    expect(isAllowedRuntimeStoreKey('worklyte.onboardingGuideCompleted')).toBe(true)
    expect(isAllowedRuntimeStoreKey('worklyte.updateAutoCheckState')).toBe(true)
    expect(isAllowedRuntimeStoreKey('worklyte.stats.2026-05-26')).toBe(true)
  })

  it('rejects malformed stats keys and unrelated settings keys', () => {
    expect(isAllowedRuntimeStoreKey('worklyte.stats.bad')).toBe(false)
    expect(isAllowedRuntimeStoreKey('autoStartOnBoot')).toBe(false)
    expect(isAllowedRuntimeStoreKey('worklyte.settings.autoStartOnBoot')).toBe(false)
  })

  it('rejects empty and non-string keys', () => {
    expect(isAllowedRuntimeStoreKey('')).toBe(false)
    expect(isAllowedRuntimeStoreKey(null)).toBe(false)
    expect(isAllowedRuntimeStoreKey(undefined)).toBe(false)
    expect(isAllowedRuntimeStoreKey(42)).toBe(false)
  })

  it('only returns allowed keys from store snapshots', () => {
    expect(getAllowedRuntimeStoreKeys({
      'worklyte.primaryFace': {},
      'worklyte.onboardingGuideCompleted': true,
      'worklyte.updateAutoCheckState': { date: '2026-06-07', count: 1 },
      'worklyte.stats.2026-05-26': {},
      autoStartOnBoot: true,
      'worklyte.stats.latest': {}
    })).toEqual([
      'worklyte.primaryFace',
      'worklyte.onboardingGuideCompleted',
      'worklyte.updateAutoCheckState',
      'worklyte.stats.2026-05-26'
    ])
  })
})
