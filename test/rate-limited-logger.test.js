import { describe, expect, it, vi } from 'vitest'
import { createRateLimitedLogger } from '../src/lib/rate-limited-logger.js'

describe('rate limited logger', () => {
  it('logs first call and suppresses repeated calls within the interval', () => {
    let time = 1000
    const logger = { warn: vi.fn() }
    const limited = createRateLimitedLogger(logger, { now: () => time })

    expect(limited.warn('same-key', 1000, 'message')).toBe(true)
    expect(limited.warn('same-key', 1000, 'message')).toBe(false)

    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith('message')
  })

  it('logs again after the interval with suppressed count', () => {
    let time = 1000
    const logger = { warn: vi.fn() }
    const limited = createRateLimitedLogger(logger, { now: () => time })

    limited.warn('same-key', 1000, 'message')
    limited.warn('same-key', 1000, 'message')
    limited.warn('same-key', 1000, 'message')
    time = 2000
    limited.warn('same-key', 1000, 'message')

    expect(logger.warn).toHaveBeenCalledTimes(2)
    expect(logger.warn).toHaveBeenLastCalledWith('message', '(suppressed 2 similar logs)')
  })

  it('tracks keys independently', () => {
    let time = 1000
    const logger = { info: vi.fn() }
    const limited = createRateLimitedLogger(logger, { now: () => time })

    limited.info('a', 1000, 'a')
    limited.info('b', 1000, 'b')
    limited.info('a', 1000, 'a')

    expect(logger.info).toHaveBeenCalledTimes(2)
    expect(logger.info).toHaveBeenNthCalledWith(1, 'a')
    expect(logger.info).toHaveBeenNthCalledWith(2, 'b')
  })
})
