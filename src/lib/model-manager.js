import { getErrorMessage } from './diagnostics-ui.js'

const LOCAL_SCRIPT_PATHS = {
  faceMesh: '../node_modules/@mediapipe/face_mesh/face_mesh.js',
  holistic: '../node_modules/@mediapipe/holistic/holistic.js',
  tfCore: '../node_modules/@tensorflow/tfjs-core/dist/tf-core.min.js',
  tfConverter: '../node_modules/@tensorflow/tfjs-converter/dist/tf-converter.min.js',
  tfCpu: '../node_modules/@tensorflow/tfjs-backend-cpu/dist/tf-backend-cpu.min.js',
  tfWebgl: '../node_modules/@tensorflow/tfjs-backend-webgl/dist/tf-backend-webgl.min.js',
  cocoSsd: '../node_modules/@tensorflow-models/coco-ssd/dist/coco-ssd.min.js',
  poseDetection: '../node_modules/@tensorflow-models/pose-detection/dist/pose-detection.min.js'
}

export function createModelManager({
  win = window,
  log = console,
  setDiagnosticStatus = () => {},
  onFaceResults = () => {},
  onHolisticResults = () => {},
  timeoutMs = 15000
} = {}) {
  const scriptLoadPromises = new Map()
  let mediaPipeSolutionInitPromise = Promise.resolve()
  const state = {
    faceMesh: null,
    poseDetector: null,
    holistic: null,
    objectDetector: null,
    modelsLoaded: false,
    faceLoadPromise: null,
    poseUnavailable: false,
    holisticUnavailable: false,
    objectUnavailable: false,
    poseLoadPromise: null,
    holisticLoadPromise: null,
    objectLoadPromise: null,
    tfRuntimeLoadPromise: null
  }

  function loadLocalScript(src) {
    const resolvedSrc = new URL(src, win.location.href).toString()
    if (Array.from(win.document.scripts).some(script => script.src === resolvedSrc)) return Promise.resolve()
    if (scriptLoadPromises.has(resolvedSrc)) return scriptLoadPromises.get(resolvedSrc)
    const promise = new Promise((resolve, reject) => {
      const script = win.document.createElement('script')
      script.src = resolvedSrc
      script.async = false
      script.onload = () => resolve()
      script.onerror = () => reject(new Error(`Failed to load local script: ${src}`))
      win.document.head.appendChild(script)
    }).finally(() => {
      scriptLoadPromises.delete(resolvedSrc)
    })
    scriptLoadPromises.set(resolvedSrc, promise)
    return promise
  }

  function withTimeout(promise, label) {
    let timeoutId = null
    const timeout = new Promise((_, reject) => {
      timeoutId = win.setTimeout(() => {
        reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`))
      }, timeoutMs)
    })
    return Promise.race([promise, timeout]).finally(() => {
      if (timeoutId !== null) win.clearTimeout(timeoutId)
    })
  }

  function runMediaPipeSolutionInit(fn) {
    const previous = mediaPipeSolutionInitPromise
    const current = previous.catch(() => {}).then(fn)
    const queued = current.finally(() => {
      if (mediaPipeSolutionInitPromise === queued) {
        mediaPipeSolutionInitPromise = Promise.resolve()
      }
    })
    mediaPipeSolutionInitPromise = queued
    return current
  }

  async function ensureTensorFlowRuntimeLoaded() {
    if (state.tfRuntimeLoadPromise) return state.tfRuntimeLoadPromise
    state.tfRuntimeLoadPromise = (async () => {
      if (!win.tf) await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.tfCore), 'TensorFlow.js core script loading')
      await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.tfConverter), 'TensorFlow.js converter script loading')
      await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.tfCpu), 'TensorFlow.js CPU backend loading')
      await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.tfWebgl), 'TensorFlow.js WebGL backend loading')
      await withTimeout(win.tf.ready(), 'TensorFlow.js ready')
      await withTimeout(win.tf.setBackend('webgl'), 'TensorFlow.js WebGL backend setup')
      await withTimeout(win.tf.ready(), 'TensorFlow.js WebGL ready')
      return win.tf
    })().finally(() => {
      state.tfRuntimeLoadPromise = null
    })
    return state.tfRuntimeLoadPromise
  }

  async function loadFaceMesh() {
    if (state.faceMesh) return state.faceMesh
    if (state.faceLoadPromise) return state.faceLoadPromise
    setDiagnosticStatus('faceMesh', 'loading', '人脸模型加载中')
    state.faceLoadPromise = (async () => {
      try {
        return await runMediaPipeSolutionInit(async () => {
        if (!win.FaceMesh) await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.faceMesh), 'FaceMesh script loading')
        if (!win.FaceMesh) {
          throw new Error('FaceMesh script did not expose window.FaceMesh')
        }
        state.faceMesh = new win.FaceMesh({
          locateFile: (file) => new URL(`../node_modules/@mediapipe/face_mesh/${file}`, win.location.href).toString()
        })

        state.faceMesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: false,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        })

        state.faceMesh.onResults(onFaceResults)
        await withTimeout(state.faceMesh.initialize(), 'FaceMesh initialization')
        state.modelsLoaded = true
        setDiagnosticStatus('faceMesh', 'ready', '人脸模型已加载')
        return state.faceMesh
        })
      } catch (err) {
        state.faceMesh = null
        state.modelsLoaded = false
        setDiagnosticStatus('faceMesh', 'unavailable', `人脸模型加载失败：${getErrorMessage(err)}`)
        log.warn && log.warn('[FACE] FaceMesh unavailable; presence and blink detection disabled', err)
        return null
      } finally {
        state.faceLoadPromise = null
      }
    })()
    return state.faceLoadPromise
  }

  async function ensureObjectDetectorLoaded() {
    if (state.objectDetector || state.objectUnavailable) return state.objectDetector
    if (state.objectLoadPromise) return state.objectLoadPromise
    setDiagnosticStatus('object', 'loading', '杯具识别模型加载中')
    state.objectLoadPromise = (async () => {
      try {
        await ensureTensorFlowRuntimeLoaded()
        if (!win.cocoSsd) await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.cocoSsd), 'COCO-SSD script loading')
        if (!win.cocoSsd) throw new Error('COCO-SSD script did not expose window.cocoSsd')
        log.info && log.info('[OBJECT] Loading optional COCO-SSD object detector')
        const modelServerUrl = await win.electronAPI.getModelServerUrl()
        const localModelUrl = `${modelServerUrl}/assets/models/ssdlite-mobilenet-v2/model.json`
        log.info && log.info('[OBJECT] Loading SSD model from local server:', localModelUrl)
        state.objectDetector = await withTimeout(win.cocoSsd.load({
          modelUrl: localModelUrl,
          base: 'lite_mobilenet_v2'
        }), 'COCO-SSD model loading')
        log.info && log.info('[OBJECT] COCO-SSD object detector loaded successfully')
        setDiagnosticStatus('object', 'ready', '杯具识别模型已加载')
        return state.objectDetector
      } catch (err) {
        state.objectDetector = null
        state.objectUnavailable = true
        setDiagnosticStatus('object', 'unavailable', `杯具识别不可用：${getErrorMessage(err)}`)
        log.warn && log.warn('[OBJECT] COCO-SSD unavailable; drink cup assistance disabled', err)
        return null
      } finally {
        state.objectLoadPromise = null
      }
    })()
    return state.objectLoadPromise
  }

  async function ensurePoseModelLoaded() {
    if (state.poseDetector || state.poseUnavailable) return state.poseDetector
    if (state.poseLoadPromise) return state.poseLoadPromise
    setDiagnosticStatus('pose', 'loading', '姿态模型加载中')
    state.poseLoadPromise = (async () => {
      try {
        log.info && log.info('[POSE] Initializing TensorFlow backend for MoveNet pose detection')
        await ensureTensorFlowRuntimeLoaded()
        if (!win.poseDetection) await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.poseDetection), 'Pose detection script loading')
        if (!win.poseDetection) throw new Error('Pose detection library not loaded')
        const modelServerUrl = await win.electronAPI.getModelServerUrl()
        const localModelUrl = `${modelServerUrl}/assets/models/movenet/model.json`
        log.info && log.info('[POSE] Loading MoveNet model from local server:', localModelUrl)
        state.poseDetector = await withTimeout(win.poseDetection.createDetector(
          win.poseDetection.SupportedModels.MoveNet,
          {
            modelType: win.poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
            modelUrl: localModelUrl
          }
        ), 'MoveNet model loading')
        log.info && log.info('[POSE] MoveNet pose detector loaded successfully from local server')
        setDiagnosticStatus('pose', 'ready', '姿态模型已加载')
        return state.poseDetector
      } catch (err) {
        state.poseDetector = null
        state.poseUnavailable = true
        setDiagnosticStatus('pose', 'unavailable', `姿态检测不可用：${getErrorMessage(err)}`)
        log.error && log.error('[POSE] Failed to initialize MoveNet pose detector', err)
        return null
      } finally {
        state.poseLoadPromise = null
      }
    })()
    return state.poseLoadPromise
  }

  async function ensureHolisticModelLoaded() {
    if (state.holistic || state.holisticUnavailable) return state.holistic
    if (state.holisticLoadPromise) return state.holisticLoadPromise
    setDiagnosticStatus('holistic', 'loading', '个性化喝水模型加载中')
    state.holisticLoadPromise = (async () => {
      try {
        return await runMediaPipeSolutionInit(async () => {
        if (!win.Holistic) await withTimeout(loadLocalScript(LOCAL_SCRIPT_PATHS.holistic), 'Holistic script loading')
        if (!win.Holistic) {
          log.warn && log.warn('[HOLISTIC] MediaPipe Holistic is not available; personalized drink detection disabled')
          state.holisticUnavailable = true
          setDiagnosticStatus('holistic', 'unavailable', '个性化喝水模型不可用：Holistic 脚本未加载')
          return null
        }
        state.holistic = new win.Holistic({
          locateFile: (file) => new URL(`../node_modules/@mediapipe/holistic/${file}`, win.location.href).toString()
        })
        state.holistic.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          refineFaceLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        })
        state.holistic.onResults(onHolisticResults)
        await withTimeout(state.holistic.initialize(), 'Holistic initialization')
        log.info && log.info('[HOLISTIC] MediaPipe Holistic initialized')
        setDiagnosticStatus('holistic', 'ready', '个性化喝水模型已加载')
        return state.holistic
        })
      } catch (err) {
        state.holistic = null
        state.holisticUnavailable = true
        setDiagnosticStatus('holistic', 'unavailable', `个性化喝水不可用：${getErrorMessage(err)}`)
        log.warn && log.warn('[HOLISTIC] Failed to initialize MediaPipe Holistic', err)
        return null
      } finally {
        state.holisticLoadPromise = null
      }
    })()
    return state.holisticLoadPromise
  }

  return {
    state,
    loadFaceMesh,
    ensureObjectDetectorLoaded,
    ensurePoseModelLoaded,
    ensureHolisticModelLoaded
  }
}
