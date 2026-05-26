import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createDescriptorFromLandmarks,
  compareDescriptors,
  savePrimaryFace,
  getPrimaryFace,
  clearPrimaryFace
} from '../src/lib/face-lock.js'

describe('face-lock utilities', () => {
  it('creates a descriptor of expected length from landmarks', () => {
    const overlay = { width: 200, height: 200 }
    // create 468 landmarks-like array with predictable positions
    const landmarks = Array.from({ length: 468 }).map((_, i) => ({ x: (i % 10) / 10, y: Math.floor(i / 10) / 50 }))
    const desc = createDescriptorFromLandmarks(landmarks, overlay)
    // pickLandmarkIndices returns 8 indices -> descriptor length should be 16
    expect(desc).toHaveLength(16)
    // values should be finite numbers
    desc.forEach(v => expect(Number.isFinite(v)).toBe(true))
  })

  it('compareDescriptors returns correct Euclidean distance', () => {
    const a = [0, 0, 1]
    const b = [0, 0, 0]
    expect(compareDescriptors(a, b)).toBeCloseTo(1)
    // mismatched lengths -> Infinity
    expect(compareDescriptors([1, 2], [1])).toBe(Infinity)
  })

  describe('persistence helpers (mock electronAPI)', () => {
    beforeEach(() => {
      global.window = global.window || {}
      global.window.electronAPI = {
        setRuntimeStoreItem: vi.fn(async (k, v) => v),
        getRuntimeStoreItem: vi.fn(async (k) => ({ descriptor: [1, 2, 3], meta: { createdAt: 'now' } })),
        deleteRuntimeStoreItem: vi.fn(async (k) => true)
      }
    })

    it('savePrimaryFace calls setRuntimeStoreItem and returns payload', async () => {
      const payload = await savePrimaryFace([0.1, 0.2], { name: 'unit' })
      expect(global.window.electronAPI.setRuntimeStoreItem).toHaveBeenCalledWith('worklyte.primaryFace', expect.objectContaining({ descriptor: [0.1, 0.2] }))
      expect(payload).toHaveProperty('descriptor')
      expect(payload.meta).toHaveProperty('createdAt')
    })

    it('getPrimaryFace returns stored value via getRuntimeStoreItem', async () => {
      const r = await getPrimaryFace()
      expect(global.window.electronAPI.getRuntimeStoreItem).toHaveBeenCalledWith('worklyte.primaryFace')
      expect(r).toHaveProperty('descriptor')
    })

    it('clearPrimaryFace calls deleteRuntimeStoreItem and returns true on success', async () => {
      const r = await clearPrimaryFace()
      expect(global.window.electronAPI.deleteRuntimeStoreItem).toHaveBeenCalledWith('worklyte.primaryFace')
      expect(r).toBe(true)
    })
  })
})
