let segmenter, loading
export async function models(group) {
  const response = await fetch('/api/models' + (group ? '/' + group : ''), {
    method: group ? 'POST' : 'GET',
    headers: { 'X-Luma': '1' },
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}
export function ready() {
  return Boolean(segmenter)
}
export async function initPortrait(install = false) {
  if (segmenter) return
  if (!loading)
    loading = (async () => {
      if (!(await models(install ? 'portrait' : null)).portrait.ready)
        throw Error('请先在智能工具中载入人像模型')
      const { ImageSegmenter } = await import('/models/portrait/vision.mjs')
      const root = location.origin + '/models/portrait/'
      segmenter = await ImageSegmenter.createFromOptions(
        {
          wasmLoaderPath: root + 'vision_wasm_internal.js',
          wasmBinaryPath: root + 'vision_wasm_internal.wasm',
        },
        {
          baseOptions: { modelAssetPath: root + 'selfie.tflite', delegate: 'CPU' },
          runningMode: 'IMAGE',
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        },
      )
    })().finally(() => (loading = null))
  return loading
}
const cache = new WeakMap()
function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
export function cutout(src, c) {
  if (!segmenter) return src
  const w = src.videoWidth || src.width,
    h = src.videoHeight || src.height
  if (!w || !h) return src
  const key = [src.currentTime, w, h, c.matteThreshold, c.matteSoftness].join('/')
  let record = cache.get(src)
  if (record?.key === key) return record.out
  const factor = Math.min(1, 1920 / Math.max(w, h))
  const out = record?.out || canvas(1, 1)
  const ctx = out.getContext('2d')
  out.width = Math.round(w * factor)
  out.height = Math.round(h * factor)
  ctx.drawImage(src, 0, 0, out.width, out.height)
  const small = record?.small || canvas(256, 256)
  small.getContext('2d').drawImage(src, 0, 0, 256, 256)
  segmenter.segment(small, (result) => {
    const mask = result.confidenceMasks.at(-1),
      alpha = mask.getAsFloat32Array()
    const surface = record?.surface || canvas(mask.width, mask.height)
    const gx = surface.getContext('2d'),
      im = gx.createImageData(mask.width, mask.height)
    const soft = Math.max(0.001, c.matteSoftness)
    for (let i = 0; i < alpha.length; i++) {
      const v = Math.max(0, Math.min(1, 0.5 + (alpha[i] - c.matteThreshold) / soft))
      im.data[i * 4 + 3] = v * v * (3 - 2 * v) * 255
    }
    gx.putImageData(im, 0, 0)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(surface, 0, 0, out.width, out.height)
    ctx.globalCompositeOperation = 'source-over'
    cache.set(src, { key, out, small, surface })
  })
  return out
}
