import { describe, expect, it } from 'vitest'
import { getOnboardingCameraActionState } from '../src/lib/onboarding-camera-actions.js'

describe('onboarding camera action state', () => {
  it('shows switch camera as the secondary action when multiple cameras exist', () => {
    expect(getOnboardingCameraActionState({
      stepKind: 'camera-check',
      cameraRunning: false,
      cameraCount: 2
    })).toMatchObject({
      nextLabel: '开启摄像头',
      secondaryVisible: true,
      secondaryLabel: '切换摄像头',
      secondaryVariant: 'secondary',
      secondaryAction: 'switch-camera'
    })
  })

  it('keeps next as the primary action when camera preview is running', () => {
    expect(getOnboardingCameraActionState({
      stepKind: 'camera-check',
      cameraRunning: true,
      cameraCount: 2
    })).toMatchObject({
      nextLabel: '下一步',
      secondaryVisible: true,
      secondaryLabel: '切换摄像头'
    })
  })

  it('offers simplified mode and retry after camera failure', () => {
    expect(getOnboardingCameraActionState({
      stepKind: 'camera-check',
      cameraRunning: false,
      cameraCount: 2,
      cameraCheckFailed: true
    })).toMatchObject({
      nextLabel: '重新开启摄像头',
      secondaryVisible: true,
      secondaryLabel: '切换精简模式',
      secondaryVariant: 'danger',
      secondaryAction: 'simplified-mode'
    })
  })

  it('hides the secondary action when a single camera has not failed', () => {
    expect(getOnboardingCameraActionState({
      stepKind: 'camera-check',
      cameraRunning: false,
      cameraCount: 1
    })).toMatchObject({
      nextLabel: '开启摄像头',
      secondaryVisible: false
    })
  })
})
