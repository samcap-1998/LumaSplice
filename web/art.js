// Deterministic landscape illustrations. All dimensions are in a 1600 × 900 design space.
export function landscape(index) {
  const canvas = document.createElement('canvas')
  canvas.width = 1920
  canvas.height = 1080
  const g = canvas.getContext('2d')
  g.scale(1.2, 1.2)
  let seed = 113 + index * 777
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function poly(fill, points) {
    g.fillStyle = fill
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x, y)
    g.closePath()
    g.fill()
  }
  function grad(colors, y = 0, h = 900) {
    const f = g.createLinearGradient(0, y, 0, y + h)
    colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c))
    return f
  }
  const palettes = [
    [
      '#405f75',
      '#d08877',
      '#ffbd80',
      '#ffe397',
      '#b0756c',
      '#855364',
      '#493c53',
      '#283249',
      '#111f30',
      '#081522',
    ],
    [
      '#147593',
      '#63c7cf',
      '#fff0c8',
      '#f8dc9f',
      '#71999c',
      '#417b85',
      '#205561',
      '#124059',
      '#103346',
      '#092738',
    ],
    [
      '#343357',
      '#924970',
      '#fa7160',
      '#ffb559',
      '#9c4063',
      '#682e59',
      '#3a2550',
      '#231e3d',
      '#171932',
      '#0c1224',
    ],
    [
      '#08132c',
      '#163359',
      '#166e7e',
      '#6fddbf',
      '#447d91',
      '#275376',
      '#153456',
      '#102c45',
      '#101e34',
      '#071422',
    ],
  ]
  const p = palettes[index],
    sea = index === 1,
    night = index === 3
  g.fillStyle = grad(p.slice(0, 4), -40, 620)
  g.fillRect(0, 0, 1600, 900)
  if (night) {
    for (let i = 0; i < 1200; i++) {
      g.fillStyle = 'rgba(255,255,238,' + rand() + ')'
      g.fillRect(rand() * 1600, rand() * 500, rand() * 3, 2)
    }
    for (let i = 0; i < 1600; i++) {
      const y = 165 + 80 * Math.sin(i / 215) + 16 * Math.cos(i / 71)
      g.fillStyle = grad(['#61fbc100', '#61fbc110', '#61fbc188', '#61fbc100'], y - 340, 400)
      g.fillRect(i, 0, 1, y + 60)
    }
  }
  const sx = [1130, 470, 770, 1170][index],
    sy = [267, 206, 345, 222][index],
    r = [85, 68, 146, 62][index]
  const glow = g.createRadialGradient(sx, sy, r, sx, sy, r * 4)
  glow.addColorStop(0, night ? '#78fadd44' : '#ffe48588')
  glow.addColorStop(1, '#fff4ba00')
  g.fillStyle = glow
  g.fillRect(0, 0, 1600, 800)
  g.fillStyle = night ? '#eefbff' : '#fff1bf'
  g.beginPath()
  g.arc(sx, sy, r, 0, 7)
  g.fill()
  if (!night) {
    for (let i = 0; i < 45; i++) {
      const x = rand() * 1800 - 140,
        y = rand() * 280 + 65,
        w = rand() * 310 + 40
      poly('#fff5d321', [
        [x, y],
        [x + w * 0.23, y - 3],
        [x + w * 0.35, y - rand() * 12],
        [x + w, y + 3],
        [x + w * 0.71, y + 5],
      ])
    }
    for (let i = 0; i < 7; i++) {
      const x = 215 + rand() * 360,
        y = 144 + rand() * 105,
        w = 7 + rand() * 15
      g.beginPath()
      g.moveTo(x - w, y - 5)
      g.quadraticCurveTo(x - 4, y - 4, x, y + 4)
      g.quadraticCurveTo(x + 6, y - 7, x + w, y - 8)
      g.strokeStyle = p[7]
      g.lineWidth = 2.5
      g.stroke()
    }
  }
  function pine(x, y, h, color) {
    g.fillStyle = color
    g.fillRect(x - h * 0.013, y - h, h * 0.026, h * 1.1)
    for (let j = 0; j < 10; j++) {
      const top = y - h + j * h * 0.078,
        w = (0.028 + j * 0.017) * h
      poly(color, [
        [x, top],
        [x - w, top + h * 0.21],
        [x - w * 0.51, top + h * 0.19],
        [x - w * 1.16, top + h * 0.25],
        [x, top + h * 0.21],
        [x + w, top + h * (0.24 + rand() * 0.02)],
        [x + w * 0.49, top + h * 0.17],
        [x + w * 0.9, top + h * 0.21],
      ])
    }
  }
  function ridge(layer, heights, trees = 0) {
    const color = p[4 + layer]
    const points = []
    function segment(x, y, X, Y, d) {
      if (d <= 1) {
        points.push([x, y])
        return
      }
      const mid = (y + Y) / 2 + (rand() - 0.5) * d * 0.42
      segment(x, y, (x + X) / 2, mid, d / 2)
      segment((x + X) / 2, mid, X, Y, d / 2)
    }
    const step = 1600 / (heights.length - 1)
    for (let i = 1; i < heights.length; i++)
      segment((i - 1) * step, heights[i - 1], i * step, heights[i], step)
    points.push([1600, heights.at(-1)])
    poly(color, [...points, [1600, 930], [0, 930]])
    if (trees)
      for (let i = 0; i < points.length; i += Math.max(2, Math.floor(trees / 14))) {
        const [x, y] = points[i]
        if (y < 930) pine(x, y + 6, trees * (0.18 + rand() * 0.82), color)
      }
  }
  ridge(0, [346, 410, 314, 437, 404, 367, 452, 425, 353, 390, 298, 387, 304])
  ridge(1, [425, 356, 444, 487, 456, 530, 440, 391, 445, 346, 410])
  ridge(2, [402, 458, 491, 560, 597, 534, 527, 475, 440, 380, 314])
  if (sea || index === 0) {
    const y = sea ? 499 : 578
    g.fillStyle = grad(
      sea ? ['#98dad2', '#19819b', '#013545'] : ['#fcb77c', '#8b6d79', '#233550'],
      y,
      340,
    )
    g.fillRect(0, y, 1600, 900 - y)
    for (let i = 0; i < 930; i++) {
      const yy = rand() * (900 - y),
        x = i < 400 ? sx + (rand() - 0.5) * (yy + 90) : rand() * 1600
      g.fillStyle = i < 400 ? '#ffedb344' : '#ffffff29'
      g.fillRect(x, y + yy, rand() * 90, rand() * 3)
    }
  }
  if (sea) {
    poly('#16334a', [
      [961, 692],
      [1125, 692],
      [1099, 712],
      [985, 712],
    ])
    poly('#fff4da', [
      [1041, 482],
      [1041, 682],
      [1117, 682],
    ])
    poly('#ffac59', [
      [1034, 515],
      [1034, 679],
      [950, 679],
    ])
    ridge(4, [575, 632, 778, 956, 980, 995, 1000, 950, 832])
  } else {
    ridge(3, [477, 562, 628, 652, 758, 749, 693, 623, 545], 35)
    ridge(4, [594, 612, 726, 812, 888, 814, 772, 691, 591], 66)
    ridge(5, [670, 746, 839, 942, 958, 972, 896, 763, 688], 92)
    for (const [x, y, h] of [
      [5, 735, 445],
      [86, 745, 285],
      [177, 797, 307],
      [308, 863, 252],
      [1530, 740, 346],
      [1440, 780, 235],
      [1328, 855, 249],
      [1599, 726, 437],
    ])
      pine(x, y, h, p[9])
    const x = 1193,
      y = 757
    g.fillStyle = p[9]
    g.fillRect(x - 45, y - 46, 90, 57)
    poly(p[9], [
      [x - 65, y - 42],
      [x + 62, y - 42],
      [x + 15, y - 84],
      [x - 25, y - 84],
    ])
    g.fillRect(x + 22, y - 89, 10, 28)
    g.fillStyle = '#ffc263'
    g.fillRect(x - 26, y - 32, 16, 19)
    g.fillRect(x - 6, y - 32, 14, 19)
    for (const dx of [-42, 36]) {
      g.fillStyle = p[9]
      g.fillRect(x + dx, y, 7, 93)
    }
  }
  const data = g.getImageData(0, 0, 1920, 1080)
  for (let i = 0; i < data.data.length; i += 4) {
    const grain = (rand() - 0.5) * 13
    for (let c = 0; c < 3; c++) data.data[i + c] += grain
  }
  g.putImageData(data, 0, 0)
  return canvas
}
