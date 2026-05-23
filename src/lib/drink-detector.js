// Simple stateful drink detector: requires sustained detections across frames
export default class DrinkDetector {
  constructor({ confirmFrames = 3, cooldownMs = 60 * 1000 } = {}) {
    this.confirmFrames = confirmFrames
    this.cooldownMs = cooldownMs
    this._count = 0
    this._lastConfirmed = 0
  }

  // Call on each detection tick with boolean `detected`.
  // Returns true when a confirmed drink is detected (and enters cooldown).
  update(detected) {
    const now = Date.now()
    if (now < this._lastConfirmed + this.cooldownMs) {
      // still in cooldown
      this._count = 0
      return false
    }

    if (detected) {
      this._count += 1
      if (this._count >= this.confirmFrames) {
        this._lastConfirmed = now
        this._count = 0
        return true
      }
    } else {
      // slight decay to allow short drops
      this._count = Math.max(0, this._count - 1)
    }
    return false
  }

  reset() {
    this._count = 0
    this._lastConfirmed = 0
  }
}
