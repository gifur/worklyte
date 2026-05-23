// Simple stateful drink detector: requires sustained detections across frames
export default class DrinkDetector {
  // confirmFrames: number of positive votes required
  // windowSize: sliding window length to count positives within
  // cooldownMs: period after a confirmed detection during which new confirms are ignored
  constructor({ confirmFrames = 3, windowSize = undefined, cooldownMs = 60 * 1000 } = {}) {
    this.confirmFrames = confirmFrames
    this.windowSize = Math.max(windowSize || confirmFrames, confirmFrames)
    this.cooldownMs = cooldownMs
    this._buffer = [] // sliding window of booleans
    this._lastConfirmed = 0
  }

  // Call on each detection tick with boolean `detected`.
  // Returns true when a confirmed drink is detected (and enters cooldown).
  update(detected) {
    const now = Date.now()
    if (now < this._lastConfirmed + this.cooldownMs) {
      // still in cooldown
      this._buffer = []
      return false
    }

    this._buffer.push(!!detected)
    if (this._buffer.length > this.windowSize) this._buffer.shift()

    const positiveCount = this._buffer.reduce((s, v) => s + (v ? 1 : 0), 0)
    if (positiveCount >= this.confirmFrames) {
      this._lastConfirmed = now
      this._buffer = []
      return true
    }

    return false
  }

  reset() {
    this._buffer = []
    this._lastConfirmed = 0
  }
}
