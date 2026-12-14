import createDecoder from '../../node_modules/texture2ddecoder-wasm/wasm/texture2ddecoder.js'
import wasmBinary from '../../node_modules/texture2ddecoder-wasm/wasm/texture2ddecoder.wasm'
import { readDDS } from '../shared/cast.cjs'
let decoder
async function initialize() {
  const url = URL.createObjectURL(new Blob([wasmBinary], { type: 'application/wasm' }))
  try {
    return await createDecoder({ locateFile: () => url })
  } finally {
    URL.revokeObjectURL(url)
  }
}
async function decode(bytes) {
  const { width, height, format, data } = readDDS(bytes)
  if (width * height > 8192 ** 2) throw Error('DDS preview exceeds 64 megapixels')
  let pixels
  if (format === 'gray') {
    pixels = new Uint8Array(width * height * 4)
    for (let i = 0; i < data.length; i++) {
      pixels.fill(data[i], i * 4, i * 4 + 3)
      pixels[i * 4 + 3] = 255
    }
  } else if ([4, 'bgra', 'bgrx', 'rgbx'].includes(format)) {
    pixels = data.slice()
  } else {
    decoder ??= initialize()
    const api = await decoder
    const method = { 1: 'bc1', 2: 'bc3', 3: 'bc3', 7: 'bc7' }[format] || format
    pixels = api['decode_' + method](data, width, height)
    if (!pixels || pixels.length !== width * height * 4) throw Error('Unable to decode DDS')
    pixels = pixels.slice() // Copy out of the shared WebAssembly heap before transferring.
    // BC2 shares BC3 color blocks but stores explicit 4-bit alpha.
    if (format === 2) {
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const block = (Math.floor(y / 4) * Math.ceil(width / 4) + Math.floor(x / 4)) * 16
          const alpha = data[block + (y % 4) * 2 + ((x % 4) >> 1)]
          pixels[(y * width + x) * 4 + 3] = ((alpha >> ((x % 2) * 4)) & 15) * 17
        }
    }
  }
  // Decoder output and legacy BGRA textures store blue first.
  if (format === 4 || format === 'gray') return { width, height, data: pixels }
  const swap = format !== 'rgbx'
  for (let i = 0; i < pixels.length; i += 4) {
    if (format === 'bc4') pixels[i] = pixels[i + 1] = pixels[i + 2]
    else if (swap) {
      const b = pixels[i]
      pixels[i] = pixels[i + 2]
      pixels[i + 2] = b
    }
    if (format === 'rgbx' || format === 'bgrx') pixels[i + 3] = 255
  }
  return { width, height, data: pixels }
}
self.onmessage = async ({ data: { id, bytes } }) => {
  try {
    const image = await decode(bytes)
    self.postMessage({ id, image }, [image.data.buffer])
  } catch (e) {
    self.postMessage({ id, error: e.message })
  }
}
