const fs = require('node:fs'),
  io = fs.promises,
  path = require('node:path'),
  crypto = require('node:crypto')
const { pipeline } = require('node:stream/promises')
const { Transform } = require('node:stream')
const { crc32 } = require('node:zlib')
const zip = require('./zip-runtime.cjs')
const hosts = new Set([
  'api.polyhaven.com',
  'dl.polyhaven.org',
  'dl.polyhaven.com',
  'ambientcg.com',
  'acg-download.struffelproductions.com',
  'acg-download.ambientcg.com',
])
const allowed =
  /\.(jpg|jpeg|png|tiff?|exr|hdr|webp|glb|gltf|bin|obj|mtl|fbx|blend|usd[acz]?|sbsar|stl|ply|bmp|avif)$/i
function safePart(name) {
  if (
    !name ||
    /[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(name) ||
    name.startsWith('.') ||
    /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)
  )
    throw Error('Invalid file name from provider')
  return name
}
function destination(dir, relative) {
  const parts = relative.split('/').map(safePart)
  return path.join(dir, ...parts)
}
async function request(url, signal) {
  for (let n = 0; n < 6; n++) {
    const u = new URL(url)
    if (u.protocol !== 'https:' || u.port || !hosts.has(u.hostname))
      throw Error('Unexpected download host: ' + u.hostname)
    const r = await fetch(u, {
      redirect: 'manual',
      headers: { 'User-Agent': 'PolyVault/0.5 (desktop asset browser)' },
      signal,
    })
    if (r.status >= 300 && r.status < 400) {
      url = new URL(r.headers.get('location'), u)
      await r.body?.cancel()
      continue
    }
    if (!r.ok) {
      await r.body?.cancel()
      throw Error('Provider returned HTTP ' + r.status)
    }
    return r
  }
  throw Error('Too many redirects')
}
function packages(asset, data) {
  const result = []
  const add = (label, files, archive = false) => {
    const size = files.reduce((n, f) => n + Number(f.size), 0)
    if (!Number.isSafeInteger(size) || size <= 0 || size > 4 * 1024 ** 3) return
    const id = label.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '')
    if (id && !result.some((r) => r.id === id)) result.push({ id, label, size, files, archive })
  }
  if (asset.source === 'ambientCG') {
    const row = data.foundAssets?.find((a) => a.assetId === asset.id)
    if (!row) throw Error('Asset unavailable')
    for (const folder of Object.values(row.downloadFolders || {})) {
      for (const group of Object.values(folder.downloadFiletypeCategories || {})) {
        for (const f of group.downloads || []) {
          if (!allowed.test(f.fileName) && !f.fileName.endsWith('.zip')) continue
          add(
            f.attribute || f.fileName,
            [
              {
                name: safePart(f.fileName),
                url: 'https://ambientcg.com/get?file=' + encodeURIComponent(f.fileName),
                size: f.size,
              },
            ],
            f.fileName.endsWith('.zip'),
          )
        }
      }
    }
  } else if (asset.kind === 'Material') {
    const maps = {
      Diffuse: 'Color',
      nor_gl: 'NormalGL',
      Rough: 'Roughness',
      Metal: 'Metallic',
      AO: 'AO',
      Displacement: 'Height',
      Alpha: 'Opacity',
      Emission: 'Emission',
    }
    for (const res of Object.keys(data.Diffuse || {}))
      for (const format of ['jpg', 'png']) {
        if (!data.Diffuse[res][format]) continue
        const files = []
        for (const [key, suffix] of Object.entries(maps)) {
          const file = data[key]?.[res]?.[format]
          if (file) files.push({ ...file, name: asset.id + '_' + res + '_' + suffix + '.' + format })
        }
        add(res.toUpperCase() + ' ' + format.toUpperCase() + ' PBR', files)
      }
  } else {
    const kinds = asset.kind === 'Model' ? ['gltf', 'blend', 'fbx'] : ['hdri']
    for (const kind of kinds)
      for (const [res, formats] of Object.entries(data[kind] || {})) {
        for (const [ext, file] of Object.entries(formats)) {
          if (!file.url || !allowed.test('x.' + ext)) continue
          const files = [
            { ...file, name: decodeURIComponent(path.posix.basename(new URL(file.url).pathname)) },
          ]
          for (const [name, part] of Object.entries(file.include || {})) files.push({ ...part, name })
          add(res.toUpperCase() + ' ' + ext.toUpperCase(), files)
        }
      }
  }
  const rank = (o) =>
    (Number(o.label.match(/(\d+)K/i)?.[1]) || 0) * 10 + (/GLTF|JPG|HDR/i.test(o.label) ? 0 : 1)
  return result.sort((a, b) => rank(a) - rank(b))
}
const cache = new Map()
async function variants(asset) {
  const key = asset.source + ':' + asset.id
  if (cache.has(key)) return cache.get(key)
  const url =
    asset.source === 'Poly Haven'
      ? 'https://api.polyhaven.com/files/' + asset.id
      : 'https://ambientcg.com/api/v2/full_json?include=downloadData&limit=1&id=' + asset.id
  const data = await (await request(url, AbortSignal.timeout(25000))).json()
  const list = packages(asset, data)
  if (list.length) cache.set(key, list)
  return list
}
async function extract(file, target, signal) {
  const z = await zip.openPromise(file, { lazyEntries: true })
  let total = 0,
    count = 0
  try {
    if (z.entryCount > 4096) throw Error('Too many archive entries')
    for await (const entry of z.eachEntry()) {
      signal.throwIfAborted()
      const name = entry.fileName
      if (!allowed.test(name) || name.startsWith('__MACOSX/')) continue
      const output = destination(target, name)
      total += entry.uncompressedSize
      if (total > 8 * 1024 ** 3) throw Error('Archive exceeds 8 GB')
      await io.mkdir(path.dirname(output), { recursive: true })
      let checksum = 0
      const input = await z.openReadStreamPromise(entry)
      input.on('data', (chunk) => {
        checksum = crc32(chunk, checksum)
      })
      await pipeline(input, fs.createWriteStream(output, { flags: 'wx' }), { signal })
      if (checksum !== entry.crc32) throw Error('Archive verification failed')
      count++
    }
  } finally {
    z.close()
  }
  if (!count) throw Error('No supported files in this archive')
}
async function download(root, asset, variant, signal, report) {
  const pack = (await variants(asset)).find((v) => v.id === variant)
  if (!pack) throw Error('Choose a supported format')
  const parent = path.join(root, safePart(asset.source), safePart(asset.id))
  const dest = path.join(parent, safePart(pack.id))
  await io.mkdir(parent, { recursive: true })
  if (fs.existsSync(dest)) throw Error('This version already exists. Open it from Local.')
  const temp = await io.mkdtemp(path.join(parent, '.opd-'))
  let received = 0,
    stamp = 0
  try {
    for (const file of pack.files) {
      signal.throwIfAborted()
      if (!pack.archive && !allowed.test(file.name)) throw Error('Unexpected file type')
      const out = destination(temp, file.name)
      await io.mkdir(path.dirname(out), { recursive: true })
      const response = await request(file.url, AbortSignal.any([signal, AbortSignal.timeout(1800000)]))
      const hash = crypto.createHash('md5')
      let n = 0
      const meter = new Transform({
        transform(chunk, _, done) {
          n += chunk.length
          received += chunk.length
          if (n > Number(file.size)) return done(Error('Download exceeds declared size'))
          hash.update(chunk)
          if (Date.now() - stamp > 120) {
            report(received, pack.size, 'Downloading')
            stamp = Date.now()
          }
          done(null, chunk)
        },
      })
      await pipeline(response.body, meter, fs.createWriteStream(out, { flags: 'wx' }), { signal })
      if (n !== Number(file.size) || (file.md5 && hash.digest('hex') !== file.md5))
        throw Error('Download verification failed')
      if (pack.archive) {
        report(received, pack.size, 'Extracting')
        await extract(out, temp, signal)
        await io.unlink(out)
      }
    }
    signal.throwIfAborted()
    await io.rename(temp, dest)
    return dest
  } catch (e) {
    await io.rm(temp, { recursive: true, force: true, maxRetries: 3 })
    throw e
  }
}
module.exports = { download, variants, packages, destination, extract }
