const { isGaussianHeader } = require('./formats.cjs')

// Standard 3DGS PLY uses log scales, opacity logits and degree-zero SH coefficients.
function plyLayout(bytes) {
  const prefix = new TextDecoder('latin1').decode(bytes.subarray(0, 16384))
  const end = /end_header\r?\n/.exec(prefix)
  const header = prefix.slice(0, end?.index)
  if (!isGaussianHeader(header)) return null
  if (!end || !/^format binary_little_endian 1\.0\s*$/m.test(header))
    throw Error('Gaussian PLY requires binary little-endian vertices')
  const vertex = /^element vertex (\d+)\s*$/m.exec(header)
  if (!vertex) throw Error('Missing Gaussian vertices')
  const fields = header.slice(vertex.index).split(/\r?\nelement /)[0]
  const offsets = Object.create(null)
  let stride = 0
  for (const [, type, name] of fields.matchAll(/^property (\w+) (\w+)/gm)) {
    if (!['float', 'float32'].includes(type)) throw Error('Expected float Gaussian PLY properties')
    offsets[name] = stride
    stride += 4
  }
  const keys = ['x', 'y', 'z', 'opacity', 'scale_0', 'scale_1', 'scale_2',
    'rot_1', 'rot_2', 'rot_3', 'rot_0', 'f_dc_0', 'f_dc_1', 'f_dc_2']
  if (keys.some((k) => offsets[k] === undefined)) throw Error('Missing Gaussian PLY properties')
  return { start: end.index + end[0].length, count: Number(vertex[1]), stride, offsets: keys.map((k) => offsets[k]) }
}

function decodeSplats(bytes, ext, limit) {
  const layout = ext === 'ply' ? plyLayout(bytes) : { start: 0, count: bytes.length / 32, stride: 32 }
  if (!layout) return null
  const { start, count, stride, offsets } = layout
  if (!Number.isSafeInteger(count) || !count || start + count * stride > bytes.length)
    throw Error('Invalid or truncated Gaussian splat file')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const n = Math.min(count, limit)
  const data = new Float32Array(Math.ceil(n / 256) * 256 * 16)
  let used = 0
  for (let i = 0; i < n; i++) {
    const p = start + Math.floor(i * count / n) * stride
    const j = used * 16
    for (let k = 0; k < 3; k++) {
      data[j+k] = view.getFloat32(p + (offsets ? offsets[k] : 4*k), true)
      data[j+4+k] = offsets ? Math.exp(view.getFloat32(p + offsets[4+k], true)) :
        view.getFloat32(p + 12 + 4*k, true)
      data[j+12+k] = offsets ? Math.max(0, Math.min(1, .5 + .28209479 * view.getFloat32(p + offsets[11+k], true))) :
        bytes[p+24+k] / 255
    }
    data[j+3] = offsets ? 1 / (1 + Math.exp(-view.getFloat32(p + offsets[3], true))) : bytes[p+27] / 255
    for (let k = 0; k < 4; k++)
      data[j+8+k] = offsets ? view.getFloat32(p + offsets[7+k], true) : (bytes[p+28+((k+1)%4)]-128)/128
    if (data[j+3] < .004 || Math.min(data[j+4],data[j+5],data[j+6]) < 0) continue
    let valid = true
    for (let k = 0; k < 15; k++) if (!Number.isFinite(data[j+k])) valid = false
    if (valid) used++
  }
  if (!used) throw Error('No visible Gaussian splats')
  return { data, count: used }
}
module.exports = { decodeSplats }
