const fs = require('node:fs')
const path = require('node:path')
const { within } = require('./folders.cjs')
function sharedRoot(cfg) {
  return cfg.sync && path.join(cfg.sync, 'OpenPolyDex Assets')
}
function connect(cfg, location) {
  if (cfg.syncedRoot) cfg.roots = cfg.roots.filter((root) => root !== cfg.syncedRoot)
  cfg.syncedRoot = null
  cfg.sync = location
  if (!location) return
  const dir = sharedRoot(cfg)
  fs.mkdirSync(dir, { recursive: true })
  if (!cfg.roots.includes(dir)) {
    cfg.roots.unshift(dir)
    cfg.syncedRoot = dir
  }
}
function syncMetadata(cfg, items) {
  if (!cfg.sync) return
  const file = path.join(cfg.sync, 'OpenPolyDex-tags.json')
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '{}'
  const shared = JSON.parse(before)
  if (!shared || typeof shared !== 'object' || Array.isArray(shared)) throw Error('Invalid sync file')
  const sharedFolder = sharedRoot(cfg)
  for (const a of items) {
    const root = within(sharedFolder, a.file) ? sharedFolder : a.root
    const key = path.basename(root) + '/' + path.relative(root, a.file).split(path.sep).join('/')
    const local = cfg.meta[a.id],
      remote = shared[key]
    if (remote?.time > (local?.time || 0)) {
      for (const field of ['auto', 'tags', 'visual', 'hidden']) {
        if (
          remote[field] !== undefined &&
          (!Array.isArray(remote[field]) || remote[field].some((t) => typeof t !== 'string'))
        )
          throw Error('Invalid synced tags for ' + key)
      }
      cfg.meta[a.id] = remote
    } else if (local) shared[key] = local
  }
  const after = JSON.stringify(shared)
  if (before !== after) {
    const temp = file + '.' + process.pid + '.tmp'
    fs.writeFileSync(temp, after)
    fs.renameSync(temp, file)
  }
}
module.exports = { syncMetadata, connect, sharedRoot }
