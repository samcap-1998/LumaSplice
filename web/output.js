import { length, ratios } from './model.js'
export function plan(p, options = {}) {
  const [w, h] = ratios[p.ratio],
    total = length(p)
  const {
    kind = 'video',
    width = w,
    height = h,
    fps = p.fps,
    codec = 'h264',
    mbps = 50,
    quality = 'high',
    from = 0,
    to = total,
  } = options
  if (
    !['video', 'png', 'wav'].includes(kind) ||
    !['hevc', 'h264', 'prores'].includes(codec) ||
    !['fast', 'high', 'best'].includes(quality)
  )
    throw Error('不支持的输出格式')
  if (
    ![width, height].every((x) => Number.isInteger(x) && x >= 64 && x <= 4096 && x % 2 === 0) ||
    width * height > 4096 * 2160
  )
    throw Error('宽高须为偶数，最大 4096 × 2160 或等面积竖版')
  if (!Number.isInteger(fps) || fps < 1 || fps > 120 || !Number.isFinite(mbps) || mbps < 1 || mbps > 500)
    throw Error('帧率或码率超限')
  if (
    !Number.isFinite(from) ||
    from < 0 ||
    from >= total ||
    !Number.isFinite(to) ||
    to > total ||
    to <= from
  )
    throw Error('请检查时间线入点、出点')
  const frames = kind === 'video' ? Math.ceil((to - from) * fps - 1e-8) : 1
  return {
    kind,
    width,
    height,
    fps,
    codec,
    mbps,
    quality,
    from,
    to,
    frames,
    extension: kind === 'video' ? (codec === 'prores' ? 'mov' : 'mp4') : kind,
  }
}
