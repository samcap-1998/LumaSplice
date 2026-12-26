// All requests are same-origin. Model files must already have been explicitly installed.
import { env, pipeline } from '/models/speech/transformers.mjs'
const root = self.location.origin + '/models/speech/'
env.allowRemoteModels = false
env.allowLocalModels = true
env.localModelPath = root
env.useBrowserCache = false
env.backends.onnx.wasm.wasmPaths = root
env.backends.onnx.wasm.numThreads = 1
let transcriber
self.onmessage = async ({ data: { samples, language } }) => {
  try {
    transcriber ??= await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
      device: 'wasm',
      dtype: 'q8',
    })
    self.postMessage({ phase: '识别语音' })
    const result = await transcriber(samples, {
      task: 'transcribe',
      ...(language === 'auto' ? {} : { language }),
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
    })
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: e.message })
  }
}
