import { bandNames, gradeRanges } from './model.js'

const clamp = (x) => Math.max(0, Math.min(1, x))
const bands = Object.entries(bandNames)
const curve = (x, points) => {
  x = clamp(x)
  if (!points) return x
  const i = Math.min(3, Math.floor(x * 4)),
    f = x * 4 - i
  return (points[i] + f * (points[i + 1] - points[i])) / 100
}
// Compile the grade once per change to a 33³ RGB lookup texture, in SDR display space.
export function evaluate(c, R, G, B) {
  const ev = 2 ** (c.exposure / 2.2),
    temp = c.temperature * 0.002,
    tint = c.tint * 0.0016
  let r = R * ev * (1 + temp + tint * 0.5),
    g = G * ev * (1 - tint),
    b = B * ev * (1 - temp + tint * 0.5)
  const y = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b),
    low = 1 - y
  const delta =
    0.0032 * (c.shadows * 4 * y * low ** 3 + c.highlights * 4 * y ** 3 * low) +
    0.0016 * (c.whites * y ** 4 + c.blacks * low ** 4)
  const tone = (v) => curve((v + delta) * (1 - 0.002 * c.fade) + 0.0014 * c.fade, c.tones.master)
  r = curve(tone(r), c.tones.r)
  g = curve(tone(g), c.tones.g)
  b = curve(tone(b), c.tones.b)
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    diff = mx - mn
  if (diff > 1e-6) {
    const hue =
      ((mx === r ? (g - b) / diff : mx === g ? (b - r) / diff + 2 : (r - g) / diff + 4) * 60 + 360) % 360
    let dh = 0,
      ds = 0,
      dl = 0
    for (const [name, center] of bands) {
      const props = c.bands[name]
      if (!props) continue
      const d = Math.abs(hue - center),
        weight = Math.max(0, 1 - Math.min(d, 360 - d) / (name === 'orange' ? 30 : 45))
      dh += weight * props[0]
      ds += weight * props[1]
      dl += weight * props[2]
    }
    const natural = (mx + mn) / 2,
      sat = diff / (1 - Math.abs(2 * natural - 1))
    const l = clamp(natural + dl * 0.003 * sat),
      s = clamp(sat * (1 + ds * 0.01 + c.vibrance * 0.01 * (1 - sat)))
    const a = s * Math.min(l, 1 - l),
      channel = (n) => {
        const k = (n + (hue + dh + 360) / 30) % 12
        return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
      }
    r = channel(0)
    g = channel(8)
    b = channel(4)
  }
  return [R + (r - R) * c.gradeMix, G + (g - G) * c.gradeMix, B + (b - B) * c.gradeMix]
}
const N = 33
function lut(c) {
  const data = new Uint8Array(N ** 3 * 4)
  let i = 0
  for (let b = 0; b < N; b++)
    for (let g = 0; g < N; g++)
      for (let r = 0; r < N; r++) {
        const color = evaluate(c, r / (N - 1), g / (N - 1), b / (N - 1))
        for (let j = 0; j < 3; j++) data[i++] = Math.round(255 * color[j])
        data[i++] = 255
      }
  return data
}
function pipeline(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) return
  const program = gl.createProgram()
  function attach(type, src) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, '#version 300 es\n' + src)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  attach(
    gl.VERTEX_SHADER,
    'out vec2 uv; void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}',
  )
  attach(
    gl.FRAGMENT_SHADER,
    'precision highp float; precision highp sampler3D; uniform sampler2D src; uniform sampler3D cube; in vec2 uv; out vec4 color; void main(){vec4 p=texture(src,uv);color=vec4(texture(cube,(p.rgb*32.+0.5)/33.).rgb,p.a);}',
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('调色着色器不可用')
  gl.useProgram(program)
  const image = gl.TEXTURE_2D,
    volume = gl.TEXTURE_3D
  for (const [i, target] of [image, volume].entries()) {
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(target, gl.createTexture())
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
      gl.texParameteri(target, param, gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(program, i ? 'cube' : 'src'), i)
  }
  let last
  return (src, data) => {
    if (last !== data) {
      gl.activeTexture(gl.TEXTURE1)
      gl.texImage3D(volume, 0, gl.RGBA8, N, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
      last = data
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.texImage2D(image, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
// Eight cached tables bound memory while allowing transitions between different grades.
const tables = new Map()
let surface, draw
const fields = Object.keys(gradeRanges).filter((k) => k !== 'gradeMix')
export function grade(src, c) {
  if (
    !c.gradeMix ||
    (!fields.some((k) => c[k]) && !Object.keys(c.bands).length && !Object.keys(c.tones).length)
  )
    return src
  const key = JSON.stringify([fields.map((k) => c[k]), c.gradeMix, c.bands, c.tones])
  if (!tables.has(key)) {
    if (tables.size >= 8) tables.delete(tables.keys().next().value)
    tables.set(key, lut(c))
  }
  const data = tables.get(key)
  if (!surface) {
    surface = document.createElement('canvas')
    try {
      draw = pipeline(surface)
    } catch {
      surface = document.createElement('canvas')
    }
  }
  const w = src.videoWidth || src.width,
    h = src.videoHeight || src.height
  if (!w || !h) return src
  if (surface.width !== w || surface.height !== h) {
    surface.width = w
    surface.height = h
  }
  if (draw) draw(src, data)
  else {
    const g = surface.getContext('2d', { willReadFrequently: true })
    g.clearRect(0, 0, w, h)
    g.drawImage(src, 0, 0)
    const pixels = g.getImageData(0, 0, w, h),
      d = pixels.data
    for (let i = 0; i < d.length; i += 4) {
      const u = (d[i] * 32) / 255,
        v = (d[i + 1] * 32) / 255,
        z = (d[i + 2] * 32) / 255
      const a = Math.min(31, u | 0),
        b = Math.min(31, v | 0),
        e = Math.min(31, z | 0)
      const j = 4 * (a + N * (b + N * e))
      for (let k = 0; k < 3; k++) {
        const mix = (p, q, t) => p + (q - p) * t
        const row = (x) => mix(data[x], data[x + 4], u - a)
        const plane = (x) => mix(row(x), row(x + 4 * N), v - b)
        d[i + k] = mix(plane(j + k), plane(j + k + 4 * N * N), z - e)
      }
    }
    g.putImageData(pixels, 0, 0)
  }
  return surface
}
