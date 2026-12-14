const fs = require('node:fs/promises')
const { createHash } = require('node:crypto')
const { within } = require('./folders.cjs')

function add(map, key, value) {
  if (!map.has(key)) map.set(key, [])
  map.get(key).push(value)
}

function signature(s) {
  return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join(':')
}

async function digest(entry, signal, buffer) {
  signal.throwIfAborted()
  const handle = await fs.open(entry.file, 'r')
  try {
    const hash = createHash('sha256')
    if (signature(await handle.stat({ bigint: true })) !== entry.signature) return null
    while (true) {
      signal.throwIfAborted()
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null)
      if (!bytesRead) break
      hash.update(buffer.subarray(0, bytesRead))
    }
    if (signature(await handle.stat({ bigint: true })) !== entry.signature) return null
    return hash.digest('hex')
  } finally {
    await handle.close()
  }
}

async function findDuplicates(assets, signal, report = () => {}, options = {}) {
  const { folder, ids, fingerprints = new Map(), onGroup = () => {} } = options
  const selected = ids && new Set(ids)
  const targets = new Set(), sizesWanted = new Set()
  // A material and its model may both reference the very same map.
  const paths = new Map()
  for (const asset of assets) {
    for (const [role, file] of Object.entries(asset.maps)) {
      if (folder && !within(folder, file)) continue
      const size = asset.fileSizes?.[role]
      if (selected?.has(asset.id)) {
        targets.add(file)
        sizesWanted.add(size)
      }
      if (!paths.has(file)) paths.set(file, { file, id: asset.id, role, size })
    }
  }
  if (selected && !targets.size) throw Error('Select an indexed asset to compare.')

  const sizes = new Map(), seen = new Set()
  let skipped = 0, checked = 0, reused = 0
  const entries = [...paths.values()].filter((e) =>
    !selected || sizesWanted.has(undefined) || e.size === undefined || sizesWanted.has(e.size))
  // Prefer the requested path if the same inode has several directory entries.
  if (selected) entries.sort((a, b) => Number(targets.has(b.file)) - Number(targets.has(a.file)))
  for (let i = 0; i < entries.length; i += 16) {
    signal.throwIfAborted()
    const batch = await Promise.all(entries.slice(i, i + 16).map(async (entry) => {
      try {
        const s = await fs.lstat(entry.file, { bigint: true })
        if (s.isFile()) return { entry, s }
      } catch {
        // Unavailable files do not prevent reviewing the rest of the folder.
      }
      skipped++
    }))
    for (const row of batch) {
      if (!row || !row.s.size) continue
      const { entry, s } = row
      const identity = s.dev + ':' + s.ino
      if (s.ino && seen.has(identity)) continue
      seen.add(identity)
      add(sizes, Number(s.size), { ...entry, signature: signature(s), linked: s.nlink > 1n })
    }
    report('Checking files', Math.min(i + 16, entries.length), entries.length)
  }
  const candidates = [...sizes].filter(([, list]) =>
    list.length > 1 && (!selected || list.some((e) => targets.has(e.file))))
  candidates.sort(([a], [b]) => b - a)
  const total = candidates.reduce((n, [, list]) => n + list.length, 0)
  const groups = []
  const buffer = Buffer.allocUnsafe(512 * 1024)
  for (const [size, list] of candidates) {
    const matches = new Map()
    for (const entry of list) {
      signal.throwIfAborted()
      report('Comparing contents', checked++, total)
      const cached = fingerprints.get(entry.file)
      let key
      if (cached?.signature === entry.signature && /^[0-9a-f]{64}$/.test(cached.hash)) {
        reused++
        key = cached.hash
      } else {
        key = await digest(entry, signal, buffer).catch(() => null)
        if (key) fingerprints.set(entry.file, { signature: entry.signature, hash: key })
      }
      signal.throwIfAborted()
      if (key) add(matches, key, entry)
      else skipped++
    }
    for (const [hash, files] of matches) {
      if (files.length < 2 || (selected && !files.some((e) => targets.has(e.file)))) continue
      files.sort((a, b) => a.file.localeCompare(b.file))
      const extra = Math.min(files.length - 1, files.filter((f) => !f.linked).length)
      const group = { size, savings: size * extra, hash, files }
      groups.push(group)
      onGroup(group)
    }
  }
  return { groups: groups.sort((a, b) => b.savings - a.savings), skipped, reused, checked }
}

// Only accept paths from a completed scan. Never trust a cached hash for cleanup.
async function recycleCopies(groups, paths, isIndexed, trash) {
  const chosen = new Set(paths)
  const plan = []
  for (const group of groups) {
    const remove = group.files.filter((e) => chosen.has(e.file))
    if (!remove.length) continue
    const keep = group.files.find((e) => !chosen.has(e.file))
    if (!keep || remove.some((e) => e.linked)) throw Error('Keep one copy and leave hard links in place.')
    plan.push({ remove, keep, hash: group.hash })
  }
  if (!chosen.size || plan.reduce((n, g) => n + g.remove.length, 0) !== chosen.size)
    throw Error('Scan again before removing files.')
  const signal = new AbortController().signal
  const buffer = Buffer.allocUnsafe(512 * 1024)
  async function unchanged(entry) {
    const s = await fs.lstat(entry.file, { bigint: true })
    if (!s.isFile() || signature(s) !== entry.signature || !isIndexed(entry))
      throw Error('File changed. Scan again.')
  }
  const moved = [], failed = []
  for (const { remove, keep, hash } of plan) {
    try {
      await unchanged(keep)
      if (await digest(keep, signal, buffer) !== hash) throw Error()
    } catch {
      failed.push(...remove.map((e) => e.file))
      continue
    }
    for (const entry of remove) {
      try {
        await unchanged(entry)
        if (await digest(entry, signal, buffer) !== hash) throw Error()
        await unchanged(keep)
        await unchanged(entry)
        await trash(entry.file)
        moved.push(entry.file)
      } catch {
        failed.push(entry.file)
      }
    }
  }
  return { moved, failed }
}

module.exports = { findDuplicates, recycleCopies }
