export function getOnboardingCameraActionState({
  stepKind = '',
  cameraRunning = false,
  cameraCount = 0,
  cameraCheckFailed = false
} = {}) {
  if (stepKind !== 'camera-check') {
    return {
      nextVisible: stepKind !== 'complete',
      nextLabel: '下一步',
      secondaryVisible: false,
      secondaryLabel: '',
      secondaryVariant: 'secondary',
      secondaryAction: ''
    }
  }

  if (cameraCheckFailed && !cameraRunning) {
    return {
      nextVisible: true,
      nextLabel: '重新开启摄像头',
      secondaryVisible: true,
      secondaryLabel: '切换精简模式',
      secondaryVariant: 'danger',
      secondaryAction: 'simplified-mode'
    }
  }

  const hasMultipleCameras = cameraCount >= 2
  return {
    nextVisible: true,
    nextLabel: cameraRunning ? '下一步' : '开启摄像头',
    secondaryVisible: hasMultipleCameras,
    secondaryLabel: hasMultipleCameras ? '切换摄像头' : '',
    secondaryVariant: 'secondary',
    secondaryAction: hasMultipleCameras ? 'switch-camera' : ''
  }
}

export default getOnboardingCameraActionState
