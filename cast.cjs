// CAST v1. Read geometry for thumbnails or skeletons and curves for playback.
const decoder = new TextDecoder()
const widths = new Map(
  Object.entries({ b: 1, h: 2, i: 4, l: 8, f: 4, d: 8, '2v': 8, '3v': 12, '4v': 16 }),
)
function parseCast(bytes, motion = false) {
  const bones = [],
    curves = []
  let clip

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = (i) => view.getUint32(i, true)
  const str = (i, n) => decoder.decode(bytes.subarray(i, i + n))
  const check = (condition) => {
    if (!condition) throw Error('Invalid or incomplete CAST data')
  }
  check(bytes.length >= 16 && str(0, 4) === 'cast' && u32(4) === 1)
  const meshes = [],
    materials = new Map()
  let up = 'z',
    cursor = 16,
    nodes = 0
  function node(limit, parent, depth) {
    const start = cursor
    check(depth < 6 && ++nodes <= 100000 && start + 24 <= limit)
    const tag = str(start, 4),
      end = start + u32(start + 4)
    check(end >= start + 24 && end <= limit)
    const include = motion
      ? ['root', 'meta', 'modl', 'skel', 'bone', 'anim', 'curv', 'ntif']
      : ['root', 'meta', 'modl', 'mesh', 'matl', 'file']
    if (!include.includes(tag) || (tag === 'anim' && clip)) {
      cursor = end
      return
    }
    const id = view.getBigUint64(start + 8, true)
    const props = Object.create(null),
      files = new Map()
    cursor += 24
    for (let j = 0; j < u32(start + 16); j++) {
      check(cursor + 8 <= end)
      const type = str(cursor, 2).replace(/\0/g, ''),
        len = view.getUint16(cursor + 2, true),
        count = u32(cursor + 4)
      cursor += 8
      check(cursor + len <= end)
      const key = str(cursor, len)
      cursor += len
      if (type === 's') {
        const stop = bytes.subarray(cursor, end).indexOf(0)
        check(stop >= 0)
        props[key] = str(cursor, stop)
        cursor += stop + 1
        continue
      }
      const size = widths.get(type) * count
      check(cursor + size <= end)
      if (motion && ['fr', 'lo', 'p', 'lp', 'lr', 'kb', 'kv', 's'].includes(key)) {
        const Type = {
          b: Uint8Array,
          h: Uint16Array,
          i: Uint32Array,
          f: Float32Array,
          '3v': Float32Array,
          '4v': Float32Array,
        }[type]
        if (Type)
          props[key] = new Type(
            bytes.buffer.slice(bytes.byteOffset + cursor, bytes.byteOffset + cursor + size),
          )
      }
      if (type === 'l' && count) props[key] = view.getBigUint64(cursor, true)
      if (tag === 'mesh' && ['vp', 'vn', 'u0', 'f'].includes(key)) {
        const Type = key === 'f' ? { b: Uint8Array, h: Uint16Array, i: Uint32Array }[type] : Float32Array
        check(Type && (key === 'f' || ['2v', '3v', 'f'].includes(type)))
        // Property values are not necessarily aligned to scalar boundaries.
        props[key] = new Type(
          bytes.buffer.slice(bytes.byteOffset + cursor, bytes.byteOffset + cursor + size),
        )
      }
      cursor += size
    }
    if (tag === 'ntif' && clip && props.kb?.length) clip.events.push({ name: props.n, frames: props.kb })
    if (tag === 'anim') clip = { events: [], fps: props.fr?.[0] || 30, loop: !!props.lo?.[0] }
    if (tag === 'bone' && typeof props.n === 'string')
      bones.push({ name: props.n, parent: props.p?.[0] ?? -1, pos: props.lp, rot: props.lr })
    if (tag === 'curv' && typeof props.nn === 'string' && props.kb?.length && props.kv?.length)
      curves.push({
        name: props.nn,
        channel: props.kp,
        mode: props.m,
        frames: props.kb,
        values: props.kv,
      })
    for (let j = 0; j < u32(start + 20); j++) node(end, files, depth + 1)
    check(cursor === end)
    if (tag === 'meta' && typeof props.up === 'string') up = props.up.toLowerCase()
    if (tag === 'file' && typeof props.p === 'string') parent.set(id, props.p.replaceAll('\\', '/'))
    if (tag === 'matl')
      materials.set(id, {
        name: props.n,
        albedo: files.get(props.albedo ?? props.diffuse ?? props.basecolor),
      })
    if (
      tag === 'mesh' &&
      props.vp instanceof Float32Array &&
      ArrayBuffer.isView(props.f) &&
      props.vp.length &&
      props.f.length
    ) {
      const { vp, vn, u0, f } = props
      check(vp.length % 3 === 0 && f.length % 3 === 0)
      for (const v of vp) check(Number.isFinite(v))
      for (const i of f) check(i < vp.length / 3)
      meshes.push({
        positions: vp,
        normals: vn instanceof Float32Array && vn.length === vp.length ? vn : null,
        uv: u0 instanceof Float32Array && u0.length === (vp.length / 3) * 2 ? u0 : null,
        indices: f,
        material: props.m,
      })
    }
  }
  for (let i = 0; i < u32(8); i++) node(bytes.length, new Map(), 0)
  if (motion) {
    if (clip) check(Number.isFinite(clip.fps) && clip.fps > 0)
    for (const c of curves) {
      const { frames, values } = c
      const stride = values.length / frames.length
      check(Number.isInteger(stride))
      // CAST allows keys in storage order. Interpolants need chronological samples.
      if (!frames.some((f, i) => i > 0 && f < frames[i - 1])) continue
      const order = Array.from(frames.keys()).sort((a, b) => frames[a] - frames[b])
      c.frames = frames.map((_, i) => frames[order[i]])
      c.values = values.map((_, i) => values[order[Math.floor(i / stride)] * stride + (i % stride)])
    }
    return { clip, curves, bones, up }
  }
  if (!meshes.length) throw Error('CAST contains no triangle meshes')
  return { meshes, materials, up }
}

// Read the top mip for BC-compressed textures, including extended DX10 DDS headers.
function readDDS(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = (i) => view.getUint32(i, true)
  if (bytes.length < 128 || u32(0) !== 0x20534444 || u32(4) !== 124) throw Error('Invalid DDS header')
  const height = u32(12),
    width = u32(16),
    fourCC = decoder.decode(bytes.subarray(84, 88))
  if (fourCC === 'DX10' && bytes.length < 148) throw Error('Truncated DX10 header')
  const offset = fourCC === 'DX10' ? 148 : 128
  // Format 4 is the existing renderer's RGBA8 identifier.
  let format =
    offset === 148
      ? {
          28: 4,
          29: 4,
          61: 'gray',
          71: 1,
          72: 1,
          74: 2,
          75: 2,
          77: 3,
          78: 3,
          80: 'bc4',
          83: 'bc5',
          87: 'bgra',
          88: 'bgrx',
          91: 'bgra',
          93: 'bgrx',
          95: 'bc6',
          98: 7,
          99: 7,
        }[u32(128)]
      : { DXT1: 1, DXT3: 2, DXT5: 3, ATI1: 'bc4', BC4U: 'bc4', ATI2: 'bc5', BC5U: 'bc5' }[fourCC]
  if (!u32(84) && u32(88) === 32 && u32(96) === 0xff00) {
    if (u32(92) === 0xff0000 && u32(100) === 255) format = u32(104) ? 'bgra' : 'bgrx'
    if (u32(92) === 255 && u32(100) === 0xff0000) format = u32(104) ? 4 : 'rgbx'
  }
  const pixelBytes = format === 'gray' ? 1 : [4, 'bgra', 'bgrx', 'rgbx'].includes(format) ? 4 : 0
  const length = pixelBytes
    ? width * height * pixelBytes
    : Math.ceil(width / 4) * Math.ceil(height / 4) * ([1, 'bc4'].includes(format) ? 8 : 16)
  if (!format || !width || !height || width > 16384 || height > 16384 || offset + length > bytes.length)
    throw Error('Unsupported DDS texture')
  return { width, height, format, data: bytes.subarray(offset, offset + length) }
}
module.exports = { parseCast, readDDS }
