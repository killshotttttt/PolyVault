// Edge pairs converge at the border. Interior texels retain the original pattern.
function blendEdges(d, n) {
  const band = Math.round(n * 0.065)
  function blend(a, b, t) {
    for (let c = 0; c < 3; c++) {
      const delta = (d[b + c] - d[a + c]) * t
      d[a + c] += delta
      d[b + c] -= delta
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < band; j++) {
      const t = 0.25 * (1 + Math.cos((Math.PI * j) / band))
      blend(4 * (i * n + j), 4 * (i * n + n - 1 - j), t)
      blend(4 * (j * n + i), 4 * ((n - 1 - j) * n + i), t)
    }
}
function derive({ pixels, n, metal, relief, finish, tile }) {
  if (tile) blendEdges(pixels, n)
  const size = n * n,
    light = new Float32Array(size),
    height = new Float32Array(size)
  for (let i = 0; i < size; i++)
    light[i] = (0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2]) / 255
  const at = (x, y) => ((y + n) % n) * n + ((x + n) % n)
  const average = (a, x, y, d) =>
    (a[at(x - d, y)] + a[at(x + d, y)] + a[at(x, y - d)] + a[at(x, y + d)]) * 0.25
  const out = { Color: pixels }
  for (const name of ['NormalGL', 'Roughness', 'Metallic', 'Height', 'AO'])
    out[name] = new Uint8ClampedArray(size * 4)
  function gray(map, k, value) {
    map[k] = map[k + 1] = map[k + 2] = 255 * value
    map[k + 3] = 255
  }
  for (let i = 0; i < size; i++) {
    const x = i % n,
      y = Math.floor(i / n)
    const smooth = average(light, x, y, 1)
    height[i] = 0.55 * light[i] + 0.45 * smooth
    if (relief < 0) height[i] = 1 - height[i]
    gray(out.Height, 4 * i, height[i])
    gray(out.Metallic, 4 * i, metal)
    gray(out.Roughness, 4 * i, finish + (0.5 - light[i]) * 0.23 + Math.abs(light[i] - smooth) * 0.5)
  }
  for (let i = 0; i < size; i++) {
    const x = i % n,
      y = Math.floor(i / n),
      k = i * 4
    const dx = (height[at(x - 1, y)] - height[at(x + 1, y)]) * Math.abs(relief)
    const dy = (height[at(x, y + 1)] - height[at(x, y - 1)]) * Math.abs(relief)
    const factor = 127.5 / Math.hypot(dx, dy, 1)
    out.NormalGL[k] = 127.5 + dx * factor
    out.NormalGL[k + 1] = 127.5 + dy * factor
    out.NormalGL[k + 2] = 127.5 + factor
    out.NormalGL[k + 3] = 255
    const around = (average(height, x, y, 2) + average(height, x, y, 6) + average(height, x, y, 15)) / 3
    gray(out.AO, k, 1 - Math.max(0, around - height[i]) * 1.6)
  }
  return out
}
// Keep imported data maps at the requested output size and normalize OpenGL vectors.
function prepareMap({ pixels, n, tile, map }) {
  if (tile) blendEdges(pixels, n)
  for (let i = 0; i < pixels.length; i += 4) {
    if (map === 'NormalGL') {
      const x = pixels[i] - 128,
        y = pixels[i + 1] - 128,
        z = Math.max(1, pixels[i + 2] - 128)
      const scale = 127 / Math.hypot(x, y, z)
      pixels[i] = 128 + x * scale
      pixels[i + 1] = 128 + y * scale
      pixels[i + 2] = 128 + z * scale
    } else if (map !== 'Color') {
      pixels[i] =
        pixels[i + 1] =
        pixels[i + 2] =
          0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
    }
    pixels[i + 3] = 255
  }
  return { [map]: pixels }
}
self.onmessage = async ({ data }) => {
  try {
    const { n } = data
    const canvas = new OffscreenCanvas(n, n),
      ctx = canvas.getContext('2d')
    const files = {}
    for (const [name, pixels] of Object.entries(data.map ? prepareMap(data) : derive(data))) {
      ctx.putImageData(new ImageData(pixels, n, n), 0, 0)
      const blob = await canvas.convertToBlob({ type: 'image/png' })
      files['_' + name + '.png'] = new Uint8Array(await blob.arrayBuffer())
    }
    self.postMessage(
      { files },
      Object.values(files).map((b) => b.buffer),
    )
  } catch {
    self.postMessage({ error: 'Could not build maps. Try a smaller resolution.' })
  }
}
