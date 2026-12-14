const fs = require('node:fs/promises')
const path = require('node:path')
const { within } = require('./folders.cjs')
const extensions = {
  Materials: /^_(Color|NormalGL|Roughness|Metallic|Height|AO)\.png$/,
  Colors: /^ [1-8]\.png$/,
}
function generationStore(cfg, save) {
  const batches = new Map()
  return async function saveGeneration({ id, kind, name, files }) {
    if (!Object.hasOwn(extensions, kind) || typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))
      throw Error('Invalid generation')
    const entries = Object.entries(files)
    if (
      !entries.length ||
      entries.some(
        ([suffix, data]) =>
          !extensions[kind].test(suffix) || !(data instanceof Uint8Array) || !data.length,
      )
    )
      throw Error('Invalid generation files')
    let batch = batches.get(id)
    if (!batch) {
      const root = path.join(cfg.downloadRoot, 'Generated')
      const parent = path.join(root, kind)
      await fs.mkdir(parent, { recursive: true })
      const label = String(name || '')
        .replace(/[^\p{L}\p{N} -]+/gu, ' ')
        .trim()
        .slice(0, 54)
        .trim()
      const date = new Date().toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '-')
      const title = label || (kind === 'Colors' ? 'Variation' : 'Material') + ' ' + date
      const dir = await fs.mkdtemp(path.join(parent, title + ' '))
      batch = { dir, root, kind, title }
      batches.set(id, batch)
    }
    if (batch.kind !== kind) throw Error('Invalid generation type')
    if (!cfg.roots.some((r) => within(r, batch.root))) {
      cfg.roots.push(batch.root)
      try {
        save()
      } catch (error) {
        cfg.roots.pop()
        throw error
      }
    }
    for (const [suffix, data] of entries) {
      const file = path.join(batch.dir, batch.title + suffix)
      try {
        const handle = await fs.open(file, 'wx')
        try {
          await handle.writeFile(data)
        } catch (error) {
          await handle.close()
          await fs.unlink(file)
          throw error
        }
        await handle.close()
      } catch (error) {
        // A retry can include earlier files already committed by this batch.
        if (error.code !== 'EEXIST' || !(await fs.readFile(file)).equals(data)) throw error
      }
    }
    return { dir: batch.dir, name: batch.title }
  }
}
module.exports = { generationStore }
