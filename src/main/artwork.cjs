const fs = require('node:fs/promises')
const zip = require('./zip-runtime.cjs')

async function read(handle, position, length) {
  const bytes = Buffer.alloc(length)
  if ((await handle.read(bytes, 0, length, position)).bytesRead !== length)
    throw Error('Incomplete artwork')
  return bytes
}

async function pdfRange(a, begin, end) {
  if (!['ai', 'pdf'].includes(a.ext) || !Number.isSafeInteger(begin) ||
      !Number.isSafeInteger(end) || begin < 0 || end <= begin ||
      end > a.fileSizes.source || end - begin > 8 * 1024 ** 2) throw Error('Invalid PDF range')
  const handle = await fs.open(a.file)
  try {
    return await read(handle, begin, end - begin)
  } finally {
    await handle.close()
  }
}

async function archivePreview(file) {
  const z = await zip.openPromise(file, { lazyEntries: true })
  try {
    if (z.entryCount > 50000) throw Error('Too many entries')
    let best, rank = Infinity
    const names = ['previews/page1.png', 'metadata/thumbnails/page1.bmp', 'mergedimage.png',
      'previews/thumbnail.png', 'metadata/thumbnails/thumbnail.bmp', 'preview.png', 'thumbnails/thumbnail.png']
    for await (const entry of z.eachEntry()) {
      const i = names.indexOf(entry.fileName.toLowerCase())
      if (i < 0 || i >= rank || entry.uncompressedSize > 32 * 1024 ** 2) continue
      const chunks = []
      for await (const chunk of await z.openReadStreamPromise(entry)) chunks.push(chunk)
      best = Buffer.concat(chunks)
      rank = i
      if (!i) break
    }
    if (best) return best
    throw Error('No embedded preview')
  } finally {
    z.close()
  }
}

// Legacy CorelDRAW stores a Windows clipboard DIB without a BMP file header.
function corelBitmap(bytes) {
  const i = bytes.indexOf('DISP', 12)
  if (i < 0 || bytes.readUInt32LE(i + 8) !== 8) throw Error('No CorelDRAW bitmap')
  const dib = bytes.subarray(i + 12, i + 8 + bytes.readUInt32LE(i + 4))
  if (dib.readUInt32LE(0) !== 40) throw Error('Unsupported CorelDRAW bitmap')
  const bits = dib.readUInt16LE(14)
  const colors = dib.readUInt32LE(32) || (bits <= 8 ? 2 ** bits : 0)
  const header = Buffer.alloc(14)
  header.write('BM')
  header.writeUInt32LE(14 + dib.length, 2)
  header.writeUInt32LE(54 + 4 * colors, 10)
  return Buffer.concat([header, dib])
}

async function photoshop(handle, small) {
  const header = await read(handle, 0, 30)
  if (header.toString('ascii', 0, 4) !== '8BPS') throw Error('Invalid Photoshop file')
  const large = header.readUInt16BE(4) === 2
  let pos = 30 + header.readUInt32BE(26)
  const length = (await read(handle, pos, 4)).readUInt32BE()
  pos += 4
  const end = pos + length
  let thumb
  for (let blocks = 0; pos + 12 <= end && blocks < 4096; blocks++) {
    const block = await read(handle, pos, 12)
    const id = block.readUInt16BE(4)
    pos += 6 + ((block[6] + 2) & ~1)
    const size = (await read(handle, pos, 4)).readUInt32BE()
    pos += 4
    if ((id === 1036 || id === 1033) && size > 28 && size < 8 * 1024 ** 2) {
      const data = await read(handle, pos + 28, size - 28)
      if (data.length >= 2 && data.readUInt16BE() === 0xffd8) thumb = data
      if (thumb && small) return thumb
    }
    pos += size + (size & 1)
  }
  try {
    const skip = await read(handle, end, large ? 8 : 4)
    const offset = end + skip.length + (large ? Number(skip.readBigUInt64BE()) : skip.readUInt32BE())
    return await composite(handle, header, offset, large, small ? 480 : 2048)
  } catch (error) {
    if (thumb) return thumb
    throw error
  }
}

// Sample rows from the flattened 8-bit image, skipping layer data and unused scanlines.
async function composite(handle, header, offset, large, limit) {
  const height = header.readUInt32BE(14), width = header.readUInt32BE(18)
  const mode = header.readUInt16BE(24), channels = header.readUInt16BE(12)
  const compression = (await read(handle, offset, 2)).readUInt16BE()
  if (!width || !height || Math.max(width, height) > 300000 || channels > 56 ||
      header.readUInt16BE(22) !== 8 || ![1, 3, 4].includes(mode) || channels < mode ||
      compression > 1) throw Error('Unsupported Photoshop composite')
  const step = Math.max(1, Math.ceil(Math.max(width, height) / limit))
  const w = Math.ceil(width / step), h = Math.ceil(height / step)
  const pixels = Buffer.alloc(w * h * mode)
  const stride = large ? 4 : 2
  let pos = offset + 2
  const sizes = compression ? await read(handle, pos, stride * height * mode) : null
  if (compression) pos += stride * height * channels
  const row = Buffer.alloc(width)
  for (let c = 0; c < mode; c++) {
    for (let y = 0; y < height; y++) {
      const size = sizes ? sizes.readUIntBE((c * height + y) * stride, stride) : width
      const start = pos
      pos += size
      if (y % step) continue
      if (size > width * 3 + 128) throw Error('Invalid scanline')
      const data = await read(handle, start, size)
      if (compression) {
        let out = 0
        for (let i = 0; i < size && out < width;) {
          const n = data.readInt8(i++)
          if (n >= 0) {
            out += data.copy(row, out, i, i + n + 1)
            i += n + 1
          } else if (n !== -128) {
            if (i >= size || out + 1 - n > width) throw Error('Invalid PackBits run')
            row.fill(data[i++], out, out + 1 - n)
            out += 1 - n
          }
        }
        if (out !== width) throw Error('Incomplete scanline')
      }
      const line = compression ? row : data
      let dest = (y / step) * w * mode + c
      for (let x = 0; x < width; x += step, dest += mode)
        pixels[dest] = line[x]
    }
  }
  // Photoshop stores inverted CMYK. Combine each inverted ink channel with K.
  if (mode === 4) {
    for (let i = 0, j = 0; i < pixels.length; i += 4) {
      const k = pixels[i + 3] / 255
      for (let c = 0; c < 3; c++) pixels[j++] = Math.round(pixels[i + c] * k)
    }
  }
  const channelsOut = Math.min(mode, 3)
  return require('sharp')(pixels.subarray(0, w * h * channelsOut), {
    raw: { width: w, height: h, channels: channelsOut },
  }).jpeg({ quality: 90 }).toBuffer()
}

// TIFF tag 34377 contains Photoshop image resources, sometimes after the raster.
async function tiffResources(handle) {
  const header = await read(handle, 0, 8)
  const little = header.toString('ascii', 0, 2) === 'II'
  const u16 = (b, i) => little ? b.readUInt16LE(i) : b.readUInt16BE(i)
  const u32 = (b, i) => little ? b.readUInt32LE(i) : b.readUInt32BE(i)
  if (u16(header, 2) !== 42) return
  const pos = u32(header, 4)
  const count = u16(await read(handle, pos, 2), 0)
  const tags = await read(handle, pos + 2, count * 12)
  for (let i = 0; i < tags.length; i += 12)
    if (u16(tags, i) === 34377)
      return read(handle, u32(tags, i + 8), Math.min(u32(tags, i + 4), 4194304))
}

async function embedded(a) {
  const handle = await fs.open(a.file)
  try {
    if (a.ext.startsWith('tif')) {
      const bytes = await tiffResources(handle)
      if (!bytes) return
      const i = bytes.indexOf(Buffer.from('3842494d040c', 'hex'))
      if (i < 0) return
      const pos = i + 6 + ((bytes[i + 6] + 2) & ~1)
      const end = pos + 4 + bytes.readUInt32BE(pos)
      if (end <= bytes.length && bytes.readUInt16BE(pos + 32) === 0xffd8)
        return bytes.subarray(pos + 32, end)
    } else {
      const bytes = await read(handle, 0, Math.min(a.fileSizes.source, 4 * 1024 ** 2))
      const start = bytes.indexOf('<xmpGImg:image>')
      if (start < 0) return
      const end = bytes.indexOf('</xmpGImg:image>', start)
      if (end < 0) return
      const jpg = Buffer.from(bytes.toString('ascii', start + 15, end).replace(/&#x[AD];/gi, ''), 'base64')
      if (jpg.length > 2 && jpg.readUInt16BE() === 0xffd8) return jpg
    }
  } finally {
    await handle.close()
  }
}

async function preview(a, small) {
  if (['ai', 'pdf'].includes(a.ext)) return embedded(a)
  if (['tif', 'tiff'].includes(a.ext)) {
    const size = small ? 512 : 3072
    const thumb = await embedded(a)
    if (small && thumb) return thumb
    return require('sharp')(a.file, { limitInputPixels: 500000000 })
      .resize(size, size, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()
      .catch((error) => {
        if (thumb) return thumb
        throw error
      })
  }
  if (!['cdr', 'psd', 'psb', 'kra', 'ora'].includes(a.ext)) throw Error('Unsupported artwork')
  const handle = await fs.open(a.file)
  try {
    if (['psd', 'psb'].includes(a.ext)) return await photoshop(handle, small)
    if (a.ext === 'cdr' && (await read(handle, 0, 4)).toString() === 'RIFF')
      return corelBitmap(await read(handle, 0, Math.min(1024 ** 2, a.fileSizes.source)))
  } finally {
    await handle.close()
  }
  return archivePreview(a.file)
}
module.exports = { preview, pdfRange }
