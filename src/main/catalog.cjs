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
function identify(file) {
  const ext = path.extname(file).slice(1).toLowerCase()
  let name = path.parse(file).name,
    role = 'source',
    type
  if (/^(blend|cast|fbx|obj|ply|stl|glb|gltf|usd[acz]?)$/.test(ext)) type = 'Model'
  else if (ext === 'sbsar') type = 'Substance'
  else if (/^(hdr|exr)$/.test(ext)) type = 'HDRI'
  else if (/^(png|jpe?g|webp|tiff?|bmp|avif|dds)$/.test(ext)) type = 'Image'
  else return
  if (type !== 'Model' && type !== 'Substance' && ext !== 'dds') {
    name = name
      .replace(
        /(?:ambient[._ -]?occlusion|ao|occlusion)[._ -]roughness[._ -]metal(?:lic|ness)?/gi,
        'orm',
      )
      .replace(
        /(base|ambient|normal|nor|nrm)[_ -](color|colour|occlusion|dx|gl|opengl|directx)/gi,
        '$1$2',
      )
    let last
    for (const [key, pattern] of Object.entries(roles)) {
      const re = new RegExp('(^|[._ -])(' + pattern + ')(?=$|[._ -])', 'ig')
      for (const match of name.matchAll(re)) {
        if (!last || match.index > last.index) {
          last = match
          role = key
        }
      }
    }
    if (last) {
      name = name.slice(0, last.index) + ' ' + name.slice(last.index + last[0].length)
      type = 'Material'
    }
  }
  name = name.replace(/[._ -]+/g, ' ').trim() || path.basename(path.dirname(file))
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
    // DDS maps are individually browsable, even beside same-stem assets.
    const g =
      item.ext === 'dds'
        ? null
        : names.get(item.name.toLowerCase()) ||
          (item.role === 'preview' && groups.size === 1 ? groups.values().next().value : null)
    if (g && item.type === 'Image' && g.type === 'Material' && !g.maps.color) g.maps.color = item.file
    else if (g && !g.maps.preview) g.maps.preview = item.file
    else {
      const image = { ...item, type: 'Image', maps: { source: item.file } }
      groups.set(item.file, image)
      if (item.ext !== 'dds') names.set(item.name.toLowerCase(), image)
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
async function castKind(a) {
  if (castKinds.has(a.key)) return castKinds.get(a.key)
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
  async function walk(dir, root) {
    if (dirs.has(dir)) return
    dirs.add(dir)
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      errors.push(dir)
      return
    }
    const files = entries
      .filter((e) => e.isFile())
      .map((e) => path.join(dir, e.name))
      .sort()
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
            a.key = hash(
              (a.ext === 'glb' ? 'linked-textures-v2' : '') +
                a.id +
                JSON.stringify(a.maps) +
                stats.map((s) => s.mtimeMs + '-' + s.size),
            )
            if (a.ext === 'cast') {
              try {
                a.type = await castKind(a)
              } catch {
                errors.push(a.file)
              }
              castKinds.set(a.key, a.type)
              // Preserve the source ID, favorites and tags from older library indexes.
              if (a.type === 'Animation') a.key = hash('clip-v1' + a.key)
            }
            items.push(a)
          } catch {
            errors.push(a.file)
          }
        }),
      )
    }
    for (const e of entries)
      if (e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.'))
        await walk(path.join(dir, e.name), root)
  }
  for (const root of roots) await walk(root, root)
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
    if (model.type !== 'Model') continue
    const mat = byDirectory.get(path.join(model.dir, model.name.toLowerCase()))
    if (!mat) continue
    for (const [role, file] of Object.entries(mat.maps)) if (role !== 'preview') model.maps[role] = file
    model.key = hash(model.key + mat.key)
    model.size += mat.size
    model.time = Math.max(model.time, mat.time)
  }
  return { items: [...new Map(items.map((a) => [a.id, a])).values()], errors, dirs: [...dirs] }
}
module.exports = { scan, group, hash }
