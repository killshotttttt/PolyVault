const path = require('node:path')
const fs = require('node:fs/promises')
const { constants } = require('node:fs')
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
module.exports = { create, copyAsset, within }
