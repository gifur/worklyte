import { describe, expect, it, vi } from 'vitest'
import DndManager from '../app/dndManager.js'

function createDeferred() {
  let resolve
  const promise = new Promise(r => {
    resolve = r
  })
  return { promise, resolve }
}

class TestDndManager extends DndManager {
  constructor() {
    super({ get: () => false })
    this.calls = 0
    this.deferred = []
  }

  _doNotDisturb() {
    this.calls += 1
    const deferred = createDeferred()
    this.deferred.push(deferred)
    return deferred.promise
  }
}

describe('DndManager polling', () => {
  it('does not start another DND check while the previous check is pending', async () => {
    vi.useFakeTimers()
    try {
      const manager = new TestDndManager()
      const started = vi.fn()
      manager.on('dndStarted', started)

      manager.start()
      await vi.advanceTimersByTimeAsync(1000)
      expect(manager.calls).toBe(1)

      await vi.advanceTimersByTimeAsync(3000)
      expect(manager.calls).toBe(1)

      manager.deferred[0].resolve(true)
      await Promise.resolve()
      expect(started).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(999)
      expect(manager.calls).toBe(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(manager.calls).toBe(2)

      manager.stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignores stale DND check results after monitoring stops', async () => {
    vi.useFakeTimers()
    try {
      const manager = new TestDndManager()
      const started = vi.fn()
      manager.on('dndStarted', started)

      manager.start()
      await vi.advanceTimersByTimeAsync(1000)
      expect(manager.calls).toBe(1)

      manager.stop()
      manager.deferred[0].resolve(true)
      await Promise.resolve()
      await vi.advanceTimersByTimeAsync(3000)

      expect(started).not.toHaveBeenCalled()
      expect(manager.calls).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
