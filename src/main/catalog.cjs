const fs = require('node:fs/promises'),
  path = require('node:path'),
  crypto = require('node:crypto')
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 32)
const roles = {
  color: 'basecolor|basecolour|albedo|diffuse|diff|colou?r|col|alb',
  normal:
    'normalgl|normalopengl|normal|normals|normalmap|norm|nrmgl|nrm|nor|norgl|normal16|nrm16|normalgl16',
  normalDX: 'normaldx|nrmdx|nordx|normaldirectx|normaldx16',
  roughness: 'roughness|rgh|rough|roughnessmap',
  gloss: 'glossiness|gloss',
  metalness: 'metalness|metallic|metal|mtl',
  ao: 'ambientocclusion|occlusion|ao',
  height: 'height|displacement|disp|bump|disp16|displacement16|height16',
  opacity: 'alpha|opacity|mask',
  emission: 'emission|emissive|emit',
  orm: 'orm|arm|occlusionroughnessmetallic',
  preview: 'preview|thumb|thumbnail|render|sphere',
}
const tokenToRole = new Map()
for (const [key, pattern] of Object.entries(roles)) {
  for (const token of pattern.split('|')) {
    if (token === 'colou?r') {
      tokenToRole.set('color', key)
      tokenToRole.set('colour', key)
    } else tokenToRole.set(token, key)
  }
}
const rolePattern = new RegExp(
  '(^|[._ -])(' + Object.values(roles).join('|') + ')(?=$|[._ -])',
  'ig',
)
const { isArtwork, isModel, isGaussianHeader } = require('../shared/formats.cjs')
const hdriExt = /^(hdr|exr)$/
const imageExt = /^(png|jpe?g|webp|tiff?|bmp|avif|dds)$/
const ormAlias = /(?:ambient[._ -]?occlusion|ao|occlusion)[._ -]roughness[._ -]metal(?:lic|ness)?/gi
const pairAlias = /(base|ambient|normal|nor|nrm)[_ -](color|colour|occlusion|dx|gl|opengl|directx)/gi
const separators = /[._ -]+/g

function identify(file) {
  const ext = path.extname(file).slice(1).toLowerCase()
  let name = path.parse(file).name,
    role = 'source',
    type
  if (isModel(ext)) type = 'Model'
  else if (ext === 'sbsar') type = 'Substance'
  else if (hdriExt.test(ext)) type = 'HDRI'
  else if (isArtwork(ext)) return { file, ext, name, role, type: 'Image' }
  else if (imageExt.test(ext)) type = 'Image'
  else return
  if (type !== 'Model' && type !== 'Substance' && ext !== 'dds') {
    name = name.replace(ormAlias, 'orm').replace(pairAlias, '$1$2')
    rolePattern.lastIndex = 0
    let match,
      lastIndex = -1,
      lastLen = 0,
      lastToken = ''
    while ((match = rolePattern.exec(name)) !== null) {
      if (match.index > lastIndex) {
        lastIndex = match.index
        lastLen = match[0].length
        lastToken = match[2]
      }
    }
    if (lastIndex >= 0) {
      role = tokenToRole.get(lastToken.toLowerCase())
      name = name.slice(0, lastIndex) + ' ' + name.slice(lastIndex + lastLen)
      type = 'Material'
    }
  }
  name = name.replace(separators, ' ').trim() || path.basename(path.dirname(file))
  return { file, ext, name, role, type }
}
function group(files, root) {
  const groups = new Map(),
    extras = []
  for (const file of files) {
    const item = identify(file)
    if (!item) continue
    if (item.role === 'preview' || item.type === 'Image') {
      extras.push(item)
      continue
    }
    const key = item.type === 'Material' ? item.name.toLowerCase() : file
    if (!groups.has(key) || groups.get(key).maps[item.role])
      groups.set(groups.has(key) ? file : key, { ...item, maps: { [item.role]: file } })
    else groups.get(key).maps[item.role] = file
  }
  const names = new Map()
  for (const g of groups.values())
    if (!names.has(g.name.toLowerCase())) names.set(g.name.toLowerCase(), g)
  for (const item of extras) {
    // Keep original artwork and its same-stem exports separately searchable.
    const standalone = item.ext === 'dds' || isArtwork(item.ext)
    const g =
      standalone
        ? null
        : names.get(item.name.toLowerCase()) ||
          (item.role === 'preview' && groups.size === 1 ? groups.values().next().value : null)
    if (g && item.type === 'Image' && g.type === 'Material' && !g.maps.color) g.maps.color = item.file
    else if (g && !g.maps.preview) g.maps.preview = item.file
    else {
      const image = { ...item, type: 'Image', maps: { source: item.file } }
      groups.set(item.file, image)
      if (!standalone) names.set(item.name.toLowerCase(), image)
    }
  }
  return [...groups.values()].map(({ maps, type, name, file }) => {
    file = maps.source || maps.color || file
    const dir = path.dirname(file)
    return {
      maps,
      type,
      name,
      file,
      dir,
      root,
      ext: path.extname(file).slice(1).toLowerCase(),
      id: hash(type + file),
    }
  })
}
// Skip entire payloads by node size. A typical clip needs just the first disk page.
const castKinds = new Map()
function seedCastKinds(items) {
  for (const a of items || [])
    if (a?.ext === 'cast' && a.key && (a.type === 'Model' || a.type === 'Animation'))
      castKinds.set(a.key, a.type)
}
async function castKind(a) {
  if (castKinds.has(a.key)) return castKinds.get(a.key)
  const clipKey = hash('clip-v1' + a.key)
  if (castKinds.get(clipKey) === 'Animation') return 'Animation'
  const file = await fs.open(a.file, 'r')
  try {
    const data = Buffer.alloc(4096)
    const { bytesRead } = await file.read(data, 0, data.length, 0)
    if (bytesRead < 40 || data.toString('ascii', 0, 4) !== 'cast' || data.readUInt32LE(4) !== 1)
      return 'Model'
    async function header(offset) {
      if (offset + 24 <= bytesRead) return data.subarray(offset, offset + 24)
      const b = Buffer.alloc(24)
      if ((await file.read(b, 0, 24, offset)).bytesRead !== 24) throw Error('Incomplete CAST node')
      return b
    }
    let offset = 16,
      animation = false
    for (let r = 0; r < Math.min(data.readUInt32LE(8), 128); r++) {
      const root = await header(offset)
      const end = offset + root.readUInt32LE(4)
      if (root.toString('ascii', 0, 4) !== 'root' || root.readUInt32LE(16) !== 0 || end <= offset) break
      let cursor = offset + 24
      for (let i = 0; i < Math.min(root.readUInt32LE(20), 1024) && cursor + 24 <= end; i++) {
        const child = await header(cursor),
          size = child.readUInt32LE(4)
        if (size < 24 || cursor + size > end) break
        const tag = child.toString('ascii', 0, 4)
        if (tag === 'modl') return 'Model'
        if (tag === 'anim') animation = true
        cursor += size
      }
      offset = end
    }
    return animation ? 'Animation' : 'Model'
  } finally {
    await file.close()
  }
}
async function scan(roots) {
  const dirs = new Set()
  const items = [],
    errors = []
  async function walkRoot(root) {
    if (dirs.has(root)) return
    dirs.add(root)
    const pending = [root]
    let head = 0,
      active = 0
    await new Promise((done) => {
      function schedule() {
        while (active < 32 && head < pending.length) {
          const dir = pending[head++]
          active++
          visit(dir).finally(() => {
            active--
            if (head < pending.length) schedule()
            else if (active === 0) done()
          })
        }
        if (active === 0 && head >= pending.length) done()
      }
      async function visit(dir) {
        let entries
        try {
          entries = await fs.readdir(dir, { withFileTypes: true })
        } catch {
          errors.push(dir)
          return
        }
        const files = []
        for (const e of entries) {
          if (e.isFile()) files.push(path.join(dir, e.name))
          else if (e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.')) {
            const sub = path.join(dir, e.name)
            if (!dirs.has(sub)) {
              dirs.add(sub)
              pending.push(sub)
            }
          }
        }
        if (head < pending.length && active < 32) schedule()
        if (!files.length) return
        files.sort()
        // ambientCG ships a preview image and material-only Blender/USD projects beside the maps.
        const assetDir = path.dirname(dir)
        const provider = path.basename(path.dirname(assetDir))
        const preview =
          provider === 'ambientCG' &&
          files.find((f) => path.basename(f) === path.basename(assetDir) + '.png')
        const grouped = group(preview && files.length > 1 ? files.filter((f) => f !== preview) : files, root)
        if (preview && !grouped.length) grouped.push(...group([preview], root))
        for (const item of grouped)
          if (preview && item.file !== preview && ['Model', 'Material'].includes(item.type))
            item.maps.preview ??= preview
        for (let start = 0; start < grouped.length; start += 16) {
          await Promise.all(
            grouped.slice(start, start + 16).map(async (a) => {
              try {
                const stats = await Promise.all(Object.values(a.maps).map((f) => fs.stat(f)))
                a.time = Math.max(...stats.map((s) => s.mtimeMs))
                a.size = stats.reduce((n, s) => n + s.size, 0)
                a.fileSizes = Object.fromEntries(Object.keys(a.maps).map((role, i) => [role, stats[i].size]))
                a.key = hash(
                  (a.ext === 'glb' ? 'linked-textures-v2' : '') +
                    a.id +
                    JSON.stringify(a.maps) +
                    stats.map((s) => s.mtimeMs + '-' + s.size),
                )
                if (a.ext === 'ply') {
                  const handle = await fs.open(a.file, 'r')
                  try {
                    const bytes = Buffer.alloc(16384)
                    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
                    const header = bytes.toString('latin1', 0, bytesRead).split('end_header')[0]
                    if (isGaussianHeader(header)) {
                      a.gaussian = true
                      a.key = hash('gaussian-v1' + a.key)
                    }
                  } finally {
                    await handle.close()
                  }
                }
                if (a.ext === 'cast') {
                  const rawKey = a.key
                  try {
                    a.type = await castKind(a)
                  } catch {
                    errors.push(a.file)
                  }
                  castKinds.set(rawKey, a.type)
                  // Preserve the source ID, favorites and tags from older library indexes.
                  if (a.type === 'Animation') {
                    a.key = hash('clip-v1' + rawKey)
                    castKinds.set(a.key, a.type)
                  }
                }
                items.push(a)
              } catch {
                errors.push(a.file)
              }
            }),
          )
        }
      }
      schedule()
    })
  }
  for (const root of roots) await walkRoot(root)
  // Link only unambiguous PBR sets. Keep the material independently searchable.
  const byDirectory = new Map()
  for (const a of items) {
    if (a.type !== 'Material' || !a.maps.color) continue
    const dir = /^(textures?|maps|materials?)$/i.test(path.basename(a.dir)) ? path.dirname(a.dir) : a.dir
    const clean = a.name.replace(/\s+\d+k$/i, '').toLowerCase()
    const key = path.join(dir, clean)
    byDirectory.set(key, byDirectory.has(key) ? null : a)
  }
  for (const model of items) {
    if (model.type !== 'Model' || model.gaussian || ['vdb', 'splat', '3mf'].includes(model.ext)) continue
    const mat = byDirectory.get(path.join(model.dir, model.name.toLowerCase()))
    if (!mat) continue
    for (const [role, file] of Object.entries(mat.maps)) {
      if (role === 'preview') continue
      model.maps[role] = file
      model.fileSizes[role] = mat.fileSizes[role]
    }
    model.key = hash(model.key + mat.key)
    model.size += mat.size
    model.time = Math.max(model.time, mat.time)
  }
  return { items: [...new Map(items.map((a) => [a.id, a])).values()], errors, dirs: [...dirs] }
}
const castWidths = { b: 1, h: 2, i: 4, l: 8, f: 4, d: 8, '2v': 8, '3v': 12, '4v': 16 }
async function extractCastBones(filePath) {
  const { parseCast } = require('../shared/cast.cjs')
  const fh = await fs.open(filePath, 'r')
  try {
    const { size: fileSize } = await fh.stat()
    if (fileSize < 40) return []
    const head = Buffer.alloc(16)
    if ((await fh.read(head, 0, 16, 0)).bytesRead !== 16) return []
    if (head.toString('ascii', 0, 4) !== 'cast' || head.readUInt32LE(4) !== 1) return []
    const skelNodes = []
    const hdrBuf = Buffer.alloc(24)
    async function readExact(buf, offset, length) {
      if (offset + length > fileSize) return false
      return (await fh.read(buf, 0, length, offset)).bytesRead === length
    }
    async function skipProps(offset, propCount, limit) {
      let cursor = offset
      const propHdr = Buffer.alloc(8)
      for (let j = 0; j < propCount; j++) {
        if (!(await readExact(propHdr, cursor, 8))) return -1
        const type = propHdr.toString('ascii', 0, 2).replace(/\0/g, '')
        const len = propHdr.readUInt16LE(2)
        const count = propHdr.readUInt32LE(4)
        cursor += 8 + len
        if (cursor > limit) return -1
        if (type === 's') {
          const probe = Buffer.alloc(Math.min(512, limit - cursor))
          let found = -1
          while (cursor < limit) {
            const want = Math.min(probe.length, limit - cursor)
            if (!(await readExact(probe, cursor, want))) return -1
            const idx = probe.subarray(0, want).indexOf(0)
            if (idx >= 0) {
              found = cursor + idx + 1
              break
            }
            cursor += want
          }
          if (found < 0) return -1
          cursor = found
        } else {
          const w = castWidths[type]
          if (!w) return -1
          cursor += w * count
          if (cursor > limit) return -1
        }
      }
      return cursor
    }
    async function walkNode(offset, limit, depth) {
      if (depth > 4 || offset + 24 > limit) return limit
      if (!(await readExact(hdrBuf, offset, 24))) return limit
      const tag = hdrBuf.toString('ascii', 0, 4)
      const size = hdrBuf.readUInt32LE(4)
      const propCount = hdrBuf.readUInt32LE(16)
      const childCount = hdrBuf.readUInt32LE(20)
      const end = offset + size
      if (size < 24 || end > limit) return limit
      if (tag === 'skel') {
        const raw = Buffer.alloc(size)
        if (await readExact(raw, offset, size)) skelNodes.push(raw)
        return end
      }
      if (tag === 'root' || tag === 'modl') {
        let cursor = offset + 24
        if (propCount) cursor = await skipProps(cursor, propCount, end)
        if (cursor >= 0) {
          for (let c = 0; c < childCount && cursor + 24 <= end; c++)
            cursor = await walkNode(cursor, end, depth + 1)
        }
      }
      return end
    }
    let cursor = 16
    const roots = head.readUInt32LE(8)
    for (let r = 0; r < roots && cursor + 24 <= fileSize; r++)
      cursor = await walkNode(cursor, fileSize, 0)
    if (!skelNodes.length) return []
    const payload = Buffer.concat(skelNodes)
    const envelope = Buffer.alloc(16 + 24 + payload.length)
    envelope.write('cast', 0, 'ascii')
    envelope.writeUInt32LE(1, 4)
    envelope.writeUInt32LE(1, 8)
    envelope.writeUInt32LE(0, 12)
    envelope.write('root', 16, 'ascii')
    envelope.writeUInt32LE(24 + payload.length, 20)
    envelope.writeUInt32LE(0, 32)
    envelope.writeUInt32LE(skelNodes.length, 36)
    payload.copy(envelope, 40)
    return parseCast(envelope, true).bones
  } finally {
    await fh.close()
  }
}
module.exports = { scan, group, hash, seedCastKinds, extractCastBones }
