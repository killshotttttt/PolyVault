const path = require('node:path')
const fs = require('node:fs/promises')
const { constants } = require('node:fs')
const { filenameError } = require('../shared/filename.cjs')
function within(root, dir) {
  const rel = path.relative(root, dir)
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep)
}
async function validate(roots, dir) {
  for (const root of roots) {
    if (within(root, dir) && within(await fs.realpath(root), await fs.realpath(dir))) return
  }
  throw Error('Choose a folder in the library')
}
async function create(roots, parent, name) {
  await validate(roots, parent)
  if (
    !name ||
    /[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ||
    name.startsWith('.')
  )
    throw Error('Invalid folder name')
  const dir = path.join(parent, name)
  await fs.mkdir(dir)
  return dir
}
async function copyAsset(roots, a, target) {
  await validate(roots, target)
  const pairs = Object.values(a.maps).map((src) => [src, path.join(target, path.basename(src))])
  for (const [, dest] of pairs) {
    try {
      await fs.access(dest)
    } catch (e) {
      if (e.code === 'ENOENT') continue
      throw e
    }
    throw Error('File already exists: ' + path.basename(dest))
  }
  for (const [src, dest] of pairs) await fs.copyFile(src, dest, constants.COPYFILE_EXCL)
  return pairs.length
}
async function renameSource(roots, asset, stem) {
  const { file } = asset
  const dir = path.dirname(file)
  const ext = path.extname(file)
  const error = filenameError(stem, ext)
  if (error) throw Error('Invalid Windows filename. ' + error)
  const dest = path.join(dir, stem + ext)
  if (dest === file) throw Error('Enter a different filename.')
  await validate(roots, file)
  if (!(await fs.lstat(file)).isFile()) throw Error('Refresh the library and select a regular file.')
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const existing = entries.find((e) => e.name !== path.basename(file) &&
    e.name.toLowerCase() === (stem + ext).toLowerCase())
  if (existing) throw Error('A file or folder with that name already exists.')

  // A matching stem can silently turn an image into another asset's preview or map.
  const files = entries.filter((e) => e.isFile()).map((e) => path.join(dir, e.name))
  const { group } = require('./catalog.cjs')
  const after = group(files.map((f) => f === file ? dest : f).sort(), asset.root)
  const renamed = after.find((a) => a.file === dest)
  const retained = new Set(after.map((a) => a.file))
  if (!renamed || group(files.sort(), asset.root).some((a) =>
    a.file !== file && !retained.has(a.file)))
    throw Error('This name would merge separate assets. Choose another name.')

  if (file.toLowerCase() === dest.toLowerCase()) {
    await fs.rename(file, dest)
  } else {
    // Create the new directory entry exclusively, even if a competing writer just arrived.
    await fs.link(file, dest)
    try {
      await fs.unlink(file)
    } catch (error) {
      await fs.unlink(dest)
      throw error
    }
  }
  return renamed
}
module.exports = { create, copyAsset, within, renameSource }
