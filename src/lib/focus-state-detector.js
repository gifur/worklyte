export default class FocusStateDetector {
  constructor(options = {}) {
    this.confirmFrames = Number(options.confirmFrames) || 3
    this._consecutiveTrue = 0
    this._consecutiveFalse = 0
    this._state = null
  }

  update(isFacing) {
    // isFacing may be true/false/null
    if (isFacing === null || isFacing === undefined) {
      // treat as no-op, do not change counters
      return null
    }
    if (isFacing) {
      this._consecutiveTrue += 1
      this._consecutiveFalse = 0
    } else {
      this._consecutiveFalse += 1
      this._consecutiveTrue = 0
    }

    if (this._consecutiveTrue >= this.confirmFrames && this._state !== true) {
      this._state = true
      return true
    }
    if (this._consecutiveFalse >= this.confirmFrames && this._state !== false) {
      this._state = false
      return false
    }
    return null
  }

  reset() {
    this._consecutiveTrue = 0
    this._consecutiveFalse = 0
    this._state = null
  }

  forceState(state) {
    this._state = !!state
    this._consecutiveTrue = this._state ? this.confirmFrames : 0
    this._consecutiveFalse = this._state ? 0 : this.confirmFrames
    return this._state
  }

  setConfirmFrames(n) {
    this.confirmFrames = Number(n) || this.confirmFrames
  }
}
