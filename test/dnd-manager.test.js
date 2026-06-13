import { describe, expect, it, vi } from 'vitest'
import DndManager, { DND_POLL_INTERVAL_MS } from '../app/dndManager.js'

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

class ImmediateDndManager extends DndManager {
  constructor(states) {
    super({ get: () => false })
    this.states = [...states]
  }

  _doNotDisturb() {
    return Promise.resolve(this.states.shift() ?? false)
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
      expect(manager.calls).toBe(1)

      await vi.advanceTimersByTimeAsync(DND_POLL_INTERVAL_MS)
      expect(manager.calls).toBe(1)

      manager.deferred[0].resolve(true)
      await Promise.resolve()
      expect(started).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(DND_POLL_INTERVAL_MS - 1)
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
      expect(manager.calls).toBe(1)

      manager.stop()
      manager.deferred[0].resolve(true)
      await Promise.resolve()
      await vi.advanceTimersByTimeAsync(DND_POLL_INTERVAL_MS)

      expect(started).not.toHaveBeenCalled()
      expect(manager.calls).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('checkNow updates state and emits DND transitions immediately', async () => {
    const manager = new ImmediateDndManager([true, false])
    const started = vi.fn()
    const finished = vi.fn()
    manager.monitorDnd = true
    manager.on('dndStarted', started)
    manager.on('dndFinished', finished)

    await expect(manager.checkNow()).resolves.toBe(true)
    expect(manager.isOnDnd).toBe(true)
    expect(started).toHaveBeenCalledTimes(1)

    await expect(manager.checkNow()).resolves.toBe(false)
    expect(manager.isOnDnd).toBe(false)
    expect(finished).toHaveBeenCalledTimes(1)
  })
})
