const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net, nativeImage } = require('electron')
require('electron').nativeTheme.themeSource = 'dark'
const fs = require('node:fs'),
  p = require('node:path'),
  { pathToFileURL } = require('node:url')
const { spawn } = require('node:child_process')
const { scan, seedCastKinds, extractCastBones } = require('./catalog.cjs')
const { directModel, previewOnly } = require('../shared/formats.cjs')
const bridge = require('./bridge.cjs')
const downloads = require('./downloads.cjs')
const vision = require('./vision.cjs')
const resources = app.isPackaged ? process.resourcesPath : app.getAppPath()
let catalog
function listings() {
  if (!catalog) {
    const rows = [
      ...require(p.join(resources, 'vision/online.json')),
      ...require(p.join(resources, 'vision/poliigon.json')),
    ]
    catalog = new Map(rows.map((x) => [x.source + ':' + x.id, x]))
  }
  return catalog
}
function listing(key) {
  const item = listings().get(key)
  if (!item) throw Error('Unknown asset')
  return item
}
const transfers = new Map()

const previews = require('./preview.cjs')
const folders = require('./folders.cjs')
const { connect, syncMetadata, sharedRoot } = require('./sync.cjs')
const home = process.env.OPD_TEST
  ? fs.mkdtempSync(p.join(app.getPath('temp'), 'opd-smoke-'))
  : p.join(app.getPath('home'), '.openpolydex')
// Keep the existing Electron profile across the PolyVault rename.
app.setPath('userData', process.env.OPD_TEST
  ? p.join(app.getPath('temp'), 'opd-test-browser')
  : p.join(app.getPath('appData'), 'OpenPolyDex'))
if (process.env.OPD_TEST)
  app.on('quit', () => {
    for (const watcher of watchers.values()) watcher.close()
    clearTimeout(watchTimer)
    clearTimeout(pending)
    try {
      fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    } catch (error) {
      console.warn('Unable to remove temporary test profile', error.message)
    }
  })
const cache = p.join(home, 'cache'),
  state = p.join(home, 'library.json'),
  script = p.join(app.isPackaged ? process.resourcesPath : p.join(__dirname, '../blender'), 'openpolydex.py')
fs.mkdirSync(cache, { recursive: true })
const read = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback
function write(file, obj) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(obj))
  fs.renameSync(file + '.tmp', file)
}
const sample = p.join(home, 'Studio samples')
const cfg = read(state, {
  roots: [sample],
  meta: {},
  blender: process.env.BLENDER_PATH || '',
})
cfg.downloadRoot ??= p.join(process.env.OPD_TEST ? home : app.getPath('downloads'), 'PolyVault')
cfg.saved ??= {}
cfg.blenderDrag ??= true
const save = () => write(state, cfg)
const snapshot = p.join(home, 'index.json')
function markCache(items, cached) {
  for (const a of items) {
    a.cached = cached.has(a.key + '.jpg')
    a.embedded = a.cached && (vision.hasVector(a.key) || cached.has(a.key + '.jpg.clip'))
  }
}
const thumb = (a) => p.join(cache, a.key + '.jpg')
let win,
  assets = new Map()
function asset(id) {
  const a = assets.get(id)
  if (!a) throw Error('Refresh the library')
  return a
}
async function choose(folder = true) {
  if (process.env.OPD_TEST && folder) return p.join(home, 'Test destination')
  const d = await dialog.showOpenDialog(
    win,
    folder
      ? { properties: ['openDirectory', 'createDirectory'] }
      : { properties: ['openFile'], filters: [{ name: 'Blender', extensions: ['exe'] }] },
  )
  return d.filePaths[0]
}
function sync() {
  syncMetadata(cfg, assets.values())
}
const watchers = new Map()
let watchTimer
function watchFolders(errors) {
  const targets = new Set(cfg.watch === false ? [] : cfg.roots)
  if (cfg.sync) targets.add(cfg.sync)
  for (const [dir, watcher] of watchers)
    if (!targets.has(dir)) {
      watcher.close()
      watchers.delete(dir)
    }
  for (const dir of targets) {
    if (watchers.has(dir)) continue
    try {
      const watcher = fs.watch(dir, { recursive: true }, (_, name) => {
        if (name && name.split(p.sep).some((x) => x.startsWith('.opd-'))) return
        if (name && name !== 'OpenPolyDex-tags.json' && /\.(json|tmp|part|crdownload)$/i.test(name))
          return
        clearTimeout(watchTimer)
        watchTimer = setTimeout(() => {
          if (win && !win.isDestroyed()) win.webContents.send('changed')
        }, 1200)
      })
      watcher.on('error', () => {
        watcher.close()
        watchers.delete(dir)
      })
      watchers.set(dir, watcher)
    } catch {
      errors.push('Cannot watch ' + dir)
    }
  }
}
app.on('before-quit', () => {
  for (const watcher of watchers.values()) watcher.close()
  closeBlenderWorkers()
  vision.close()
})
async function refresh() {
  const { items, errors, dirs } = await scan(cfg.roots)
  for (const group of Object.values(cfg.saved))
    for (const [variant, dir] of Object.entries(group)) if (!fs.existsSync(dir)) delete group[variant]
  assets = new Map(items.map((a) => [a.id, a]))
  try {
    sync()
  } catch (e) {
    errors.push(e.message)
  }
  watchFolders(errors)
  save()
  write(snapshot, { castKinds: true, roots: cfg.roots, items, dirs })
  const [, cachedFiles] = await Promise.all([vision.loadStore(cache), fs.promises.readdir(cache)])
  markCache(items, new Set(cachedFiles))
  return { items, cfg, errors, sample, dirs }
}
const conversions = new Map()
const rigCache = new Map()
// Factory-startup instances must not synchronize the user's installed extension wheels.
const helperEnv = { ...process.env, BLENDER_USER_EXTENSIONS: p.join(home, 'helper-extensions') }
fs.mkdirSync(helperEnv.BLENDER_USER_EXTENSIONS, { recursive: true })
const blenderWorkers = []
const blenderQueue = []
const MAX_BLENDER_WORKERS = 2
let blenderExecutable = ''
function closeBlenderWorkers() {
  for (const w of blenderWorkers.splice(0)) {
    clearTimeout(w.idleTimer)
    clearTimeout(w.jobTimer)
    try {
      w.child.kill()
    } catch {}
  }
  while (blenderQueue.length) {
    const task = blenderQueue.shift()
    task.fail(Error('Blender conversion cancelled'))
  }
}
function spawnBlenderWorker(exe) {
  const child = spawn(
    exe,
    [
      '-b',
      '--factory-startup',
      '--disable-autoexec',
      '--python-exit-code',
      '1',
      '-P',
      script,
      '--',
      '--worker',
    ],
    { env: helperEnv, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  )
  const slot = { child, exe, busy: false, pending: null, buf: '', idleTimer: null, jobTimer: null }
  function drop(err) {
    clearTimeout(slot.idleTimer)
    clearTimeout(slot.jobTimer)
    const idx = blenderWorkers.indexOf(slot)
    if (idx >= 0) blenderWorkers.splice(idx, 1)
    if (slot.pending) {
      const task = slot.pending
      slot.pending = null
      task.fail(err)
    }
    pumpBlenderWorkers()
  }
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    slot.buf += chunk
    let nl
    while ((nl = slot.buf.indexOf('\n')) >= 0) {
      const line = slot.buf.slice(0, nl).trim()
      slot.buf = slot.buf.slice(nl + 1)
      if (!line.startsWith('OPD_WORKER_RESULT:') || !slot.pending) continue
      clearTimeout(slot.jobTimer)
      slot.jobTimer = null
      const task = slot.pending
      slot.pending = null
      slot.busy = false
      try {
        const res = JSON.parse(line.slice('OPD_WORKER_RESULT:'.length))
        if (res.ok) task.ok()
        else task.fail(Error('Blender could not convert ' + task.name))
      } catch {
        task.fail(Error('Blender could not convert ' + task.name))
      }
      pumpBlenderWorkers()
    }
  })
  child.on('error', () => drop(Error('Blender failed to start')))
  child.on('exit', () => drop(Error('Blender worker exited')))
  blenderWorkers.push(slot)
  return slot
}
function pumpBlenderWorkers() {
  if (!blenderQueue.length) {
    for (const slot of blenderWorkers) {
      if (!slot.busy && !slot.idleTimer) {
        slot.idleTimer = setTimeout(() => {
          if (!slot.busy && !blenderQueue.length) {
            const idx = blenderWorkers.indexOf(slot)
            if (idx >= 0) blenderWorkers.splice(idx, 1)
            try {
              slot.child.stdin.end()
            } catch {}
          }
          slot.idleTimer = null
        }, 60000)
        slot.idleTimer.unref()
      }
    }
    return
  }
  if (blenderExecutable !== cfg.blender) {
    for (const w of blenderWorkers.splice(0)) {
      clearTimeout(w.idleTimer)
      clearTimeout(w.jobTimer)
      try {
        w.child.kill()
      } catch {}
    }
    blenderExecutable = cfg.blender
  }
  const desired = Math.min(MAX_BLENDER_WORKERS, blenderQueue.length + blenderWorkers.filter((w) => w.busy).length)
  while (blenderWorkers.length < desired) spawnBlenderWorker(cfg.blender)
  for (const slot of blenderWorkers) {
    if (slot.busy || !blenderQueue.length) continue
    clearTimeout(slot.idleTimer)
    slot.idleTimer = null
    const task = blenderQueue.shift()
    slot.busy = true
    slot.pending = task
    slot.jobTimer = setTimeout(() => {
      try {
        slot.child.kill()
      } catch {}
    }, 180000)
    try {
      slot.child.stdin.write(JSON.stringify({ job: task.job, out: task.temp }) + '\n')
    } catch {
      try {
        slot.child.kill()
      } catch {}
    }
  }
}
function runBlenderJob(name, job, temp) {
  return new Promise((ok, fail) => {
    blenderQueue.push({ name, job, temp, ok, fail })
    pumpBlenderWorkers()
  })
}
function convert(a) {
  if (!conversions.has(a.key))
    conversions.set(
      a.key,
      buildModel(a).finally(() => conversions.delete(a.key)),
    )
  return conversions.get(a.key)
}
async function buildModel(a) {
  const out = p.join(cache, a.key + '.glb')
  if (!fs.existsSync(out)) {
    if (!fs.existsSync(cfg.blender)) throw Error('Locate Blender in Settings first')
    const job = out + '.json'
    write(job, a)
    const temp = out + '.building.glb'
    await runBlenderJob(a.name, job, temp)
    await fs.promises.rename(temp, out)
  }
  return out
}
let duplicateScan, duplicateResult
let recycling = false
const actions = {
  async findDuplicates({ folder, ids } = {}) {
    if (duplicateScan || recycling) throw Error('A duplicate operation is already running.')
    if (folder && !cfg.roots.some((root) => folders.within(root, folder))) throw Error('Choose an indexed folder.')
    duplicateResult = null
    const { Worker } = require('node:worker_threads')
    const worker = new Worker(p.join(__dirname, 'duplicate-worker.cjs'), {
      workerData: {
        assets: Array.from(assets.values(), ({ id, maps, fileSizes }) => ({ id, maps, fileSizes })),
        file: p.join(home, 'fingerprints.json'),
        scope: { folder, ids },
      },
    })
    duplicateScan = worker
    try {
      return await new Promise((resolve, reject) => {
        worker.on('message', ({ progress, result, error }) => {
          if (progress) {
            if (!win.isDestroyed()) win.webContents.send('duplicate-progress', progress)
          } else if (result) {
            duplicateResult = result.groups
            resolve(result)
          } else if (error === 'Cancelled') resolve(null)
          else reject(Error(error))
        })
        worker.once('error', reject)
        worker.once('exit', () => reject(Error('Duplicate worker stopped.')))
      })
    } finally {
      duplicateScan = null
    }
  },
  cancelDuplicates() {
    duplicateScan?.postMessage('cancel')
  },
  async recycleDuplicates(paths) {
    if (!duplicateResult || recycling || !Array.isArray(paths) || !paths.length)
      throw Error('Run a duplicate scan first.')
    recycling = true
    try {
      const answer = await dialog.showMessageBox(win, {
        type: 'warning', buttons: ['Cancel', 'Move to Recycle Bin'], defaultId: 0, cancelId: 0,
        message: 'Move ' + paths.length + ' selected files to the Recycle Bin?',
        detail: 'Projects that use these paths may lose links. Synced folders may propagate removals.\n\n' +
          paths.slice(0, 8).join('\n') + (paths.length > 8 ? '\n…' : ''),
      })
      if (answer.response !== 1) return null
      const groups = duplicateResult
      duplicateResult = null
      return await require('./duplicates.cjs').recycleCopies(groups, paths,
        ({ id, role, file }) => assets.get(id)?.maps[role] === file &&
          cfg.roots.some((root) => folders.within(root, file)),
        (file) => shell.trashItem(file))
    } finally {
      recycling = false
    }
  },
  revealDuplicate({ id, role, file }) {
    if (asset(id).maps[role] !== file || typeof file !== 'string') throw Error('Scan again to refresh paths')
    shell.showItemInFolder(file)
  },
  saveGeneration: require('./generations.cjs').generationStore(cfg, save),
  ...require('./providers.cjs').providerActions({
    onRetry(progress) {
      if (!win.isDestroyed()) win.webContents.send('generation-retry', progress)
    },
    safeStorage: require('electron').safeStorage,
    file: p.join(home, 'providers.json'),
    read,
    write,
  }),
  async init() {
    if (!fs.existsSync(script)) throw Error('Blender script missing')
    return !fs.existsSync(state) && !fs.existsSync(sample)
  },
  async generate([name, files, starter]) {
    const dir = starter ? sample : await choose()
    if (!dir) return
    if (!/^[\w -]{1,70}$/.test(name)) throw Error('Use letters, numbers, spaces or dashes')
    fs.mkdirSync(dir, { recursive: true })
    for (const suffix of Object.keys(files)) {
      if (!/^(_[a-z]+\.png|\.glb|\.hdr)$/i.test(suffix)) throw Error('Invalid format')
      if (fs.existsSync(p.join(dir, name + suffix)))
        throw Error('File exists. Choose a different asset name.')
    }
    for (const [suffix, data] of Object.entries(files)) {
      fs.writeFileSync(p.join(dir, name + suffix), Buffer.from(data), { flag: 'wx' })
    }
    if (!cfg.roots.includes(dir)) cfg.roots.push(dir)
    if (!starter) save()
    return true
  },
  async snapshot() {
    try {
      const data = JSON.parse(await fs.promises.readFile(snapshot, 'utf8'))
      if (!data.castKinds) return
      if (JSON.stringify(data.roots) !== JSON.stringify(cfg.roots)) return
      seedCastKinds(data.items)
      const [, cachedFiles] = await Promise.all([vision.loadStore(cache), fs.promises.readdir(cache)])
      markCache(data.items, new Set(cachedFiles))
      assets = new Map(data.items.map((a) => [a.id, a]))
      return { ...data, cfg, errors: [], sample }
    } catch {
      return
    }
  },
  refresh,
  watch(value) {
    cfg.watch = !!value
    return refresh()
  },
  bridgeVersions() {
    const root = p.join(app.getPath('appData'), 'Blender Foundation', 'Blender')
    return fs.existsSync(root)
      ? fs
          .readdirSync(root)
          .filter((v) => /^(4\.[2-9]|[5-9]\.\d+)$/.test(v))
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      : []
  },
  bridge([version, action]) {
    if (process.env.OPD_TEST) throw Error('Bridge settings disabled during tests')
    return bridge.installation(app.getPath('appData'), script, version, action)
  },
  blenderDrag(value) {
    cfg.blenderDrag = !!value
    save()
  },
  async folder([parent, name]) {
    return folders.create(cfg.roots, parent, name)
  },
  copy([id, target]) {
    return folders.copyAsset(cfg.roots, asset(id), target)
  },
  async rename({ id, key, stem }) {
    const source = asset(id)
    if (source.key !== key) throw Error('The asset changed. Reopen Rename to review its files.')
    const renamed = await folders.renameSource(cfg.roots, source, stem)
    if (cfg.meta[id]) {
      cfg.meta[renamed.id] = { ...cfg.meta[id], time: Date.now() }
      delete cfg.meta[id]
    }
    try {
      const result = await refresh()
      const current = assets.get(renamed.id)
      // Keep a user-framed thumbnail only when the same files still make up the asset.
      if (current && current.type === source.type && current.time === source.time &&
          current.size === source.size && Object.keys(current.maps).length === Object.keys(source.maps).length &&
          Object.entries(source.maps).every(([role, file]) =>
            current.maps[role] === (file === source.file ? renamed.file : file))) {
        try {
          await fs.promises.copyFile(thumb(source), thumb(current))
          current.cached = true
        } catch {
          // A missing preview is regenerated by the normal queue.
        }
      }
      return { ...result, renamedId: renamed.id }
    } catch (error) {
      throw Error('File renamed, but the library could not refresh. Rescan folders. ' + error.message)
    }
  },
  async add() {
    const dir = await choose()
    if (dir && !cfg.roots.includes(dir)) cfg.roots.push(dir)
    return refresh()
  },
  async remove(dir) {
    if (dir === cfg.syncedRoot) connect(cfg, null)
    cfg.roots = cfg.roots.filter((r) => r !== dir)
    return refresh()
  },
  async sync(enable) {
    const dir = enable ? (process.env.OPD_TEST ? p.join(home, 'Sync replica') : await choose()) : null
    if (!enable || dir) connect(cfg, dir)
    return refresh()
  },
  async share(id) {
    const a = asset(id)
    const dir = sharedRoot(cfg)
    if (!dir || !cfg.roots.includes(dir)) throw Error('Reconnect your sync folder in Settings')
    const target = await folders.create(
      [dir],
      dir,
      a.name.replace(/[<>:"/\\|?*]/g, '-') + '-' + a.id.slice(0, 8),
    )
    await folders.copyAsset([dir], a, target)
    const [copy] = (await scan([target])).items.filter((x) => x.type === a.type)
    if (copy && cfg.meta[id]) cfg.meta[copy.id] = { ...cfg.meta[id], time: Date.now() }
    return refresh()
  },
  async blender() {
    const file = await choose(false)
    if (file && p.basename(file).toLowerCase() === 'blender.exe') cfg.blender = file
    save()
    return cfg.blender
  },
  reveal(id) {
    shell.showItemInFolder(asset(id).file)
  },
  addon() {
    shell.showItemInFolder(script)
  },
  async linkedImage([id, uri]) {
    const a = asset(id)
    if (!['glb', 'cast'].includes(a.ext) || typeof uri !== 'string') throw Error('Unsupported resource')
    const relative = a.ext === 'cast' ? uri : decodeURIComponent(uri)
    if (
      p.isAbsolute(relative) ||
      relative.includes(':') ||
      !/[.](png|jpe?g|webp|avif|dds|tga)$/i.test(relative)
    )
      throw Error('Expected a relative image')
    const file = p.resolve(a.dir, relative)
    if (!folders.within(a.root, file)) throw Error('Outside library')
    const [root, resolved] = await Promise.all([
      fs.promises.realpath(a.root),
      fs.promises.realpath(file),
    ])
    if (!folders.within(root, resolved)) throw Error('Outside library')
    return resolved
  },
  async animationRigs() {
    const candidates = [...assets.values()].filter((a) => a.type === 'Model' && a.ext === 'cast')
    const rigs = []
    for (let i = 0; i < candidates.length; i += 16) {
      await Promise.all(
        candidates.slice(i, i + 16).map(async (a) => {
          try {
            let bones = rigCache.get(a.key)
            if (!bones) {
              bones = await extractCastBones(a.file)
              rigCache.set(a.key, bones)
            }
            if (bones.length) rigs.push({ id: a.id, name: a.name, bones })
          } catch {}
        }),
      )
    }
    return rigs
  },
  publicAssets() {
    return [...listings().values()]
  },
  async variants(key) {
    const item = listing(key)
    if (item.source === 'Poliigon') return []
    return (await downloads.variants(item)).map(({ id, label, size }) => ({ id, label, size }))
  },
  async setDestination() {
    const folder = await choose()
    if (folder) {
      cfg.downloadRoot = folder
      save()
    }
    return cfg.downloadRoot
  },
  cancelDownload(key) {
    transfers.get(key)?.abort()
  },
  async fetchAsset([key, variant]) {
    const item = listing(key)
    if (item.source === 'Poliigon' || transfers.has(key)) throw Error('Unavailable download')
    const control = new AbortController(),
      root = cfg.downloadRoot
    transfers.set(key, control)
    try {
      const dir = await downloads.download(
        root,
        item,
        variant,
        control.signal,
        (bytes, total, phase) => {
          if (!win.isDestroyed()) win.webContents.send('transfer', { key, bytes, total, phase })
        },
      )
      cfg.saved[key] ??= {}
      cfg.saved[key][variant] = dir
      if (!cfg.roots.some((r) => folders.within(r, root))) cfg.roots.push(root)
      save()
      return dir
    } finally {
      transfers.delete(key)
    }
  },
  showDownload([key, variant]) {
    const dir = cfg.saved[key]?.[variant]
    if (dir && fs.existsSync(dir)) return shell.openPath(dir)
    throw Error('Download folder unavailable')
  },
  artwork([id, small]) {
    return require('./artwork.cjs').preview(asset(id), small)
  },
  pdfRange([id, begin, end]) {
    return require('./artwork.cjs').pdfRange(asset(id), begin, end)
  },
  volume([id, preview]) {
    const a = asset(id)
    if (a.ext !== 'vdb') throw Error('Select an OpenVDB file.')
    return require('./volume.cjs').readVolume(a.file, preview)
  },
  async preview([id, preview]) {
    const a = asset(id)
    let embedded
    if (preview && !a.maps.preview && a.ext === 'blend')
      embedded = await previews.embeddedPreview(a.file)
    if (
      !embedded &&
      (!preview || !a.maps.preview) &&
      a.type === 'Model' &&
      !directModel(a.ext)
    )
      await convert(a)
    return previews.render(a, preview, embedded)
  },
  cache([id, data]) {
    return fs.promises.writeFile(thumb(asset(id)), Buffer.from(data))
  },
  classify(id) {
    const a = asset(id)
    return vision.classify(thumb(a), a.type, a.type === 'Material' ? a.maps.color : null)
  },
  search({ id, photo, text, folder }) {
    return vision.search(
      { source: id ? thumb(asset(id)) : null, photo, text },
      [...assets.values()]
        .filter((x) => x.id !== id && (!folder || folders.within(folder, x.dir)))
        .map((x) => [x.id, thumb(x)]),
    )
  },
  online(key) {
    const item = listing(key)
    if (item.source === 'Poliigon') return shell.openExternal('https://www.poliigon.com' + item.url)
    return shell.openExternal(
      (item.source === 'Poly Haven' ? 'https://polyhaven.com/a/' : 'https://ambientcg.com/a/') + item.id,
    )
  },
  meta([id, m]) {
    asset(id)
    cfg.meta[id] = { ...m, time: Date.now() }
    scheduleSave()
    return cfg.meta[id]
  },
  send([id, launch]) {
    const a = asset(id),
      file = p.join(home, 'selected.json')
    if (previewOnly(a)) throw Error('Blender import is unavailable for this preview format.')
    write(file, a)
    if (launch) {
      if (!fs.existsSync(cfg.blender)) throw Error('Locate Blender in Settings first')
      const job = p.join(cache, a.key + '.json')
      write(job, a)
      const child = spawn(
        cfg.blender,
        ['--factory-startup', '--disable-autoexec', '-P', script, '--', job],
        { env: helperEnv, detached: true, stdio: 'ignore' },
      )
      child.on('error', () => dialog.showErrorBox('Blender', 'Launch failed'))
      child.unref()
    }
  },
}
let pending
function flush() {
  if (!pending) return
  clearTimeout(pending)
  pending = null
  save()
  try {
    sync()
  } catch (e) {
    dialog.showErrorBox('Metadata sync failed', e.message)
  }
}
function scheduleSave() {
  pending ??= setTimeout(flush, 1500)
}
app.on('before-quit', flush)
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'asset-data',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
  { scheme: 'thumb', privileges: { standard: true, secure: true } },
])
app.whenReady().then(() => {
  protocol.handle('asset-data', async (req) => {
    try {
      const url = new URL(req.url),
        a = asset(url.hostname),
        role = url.pathname.slice(1)
      const file =
        role === 'linked'
          ? await actions.linkedImage([a.id, url.searchParams.get('uri')])
          : role === 'convert'
            ? await convert(a)
            : a.maps[role]
      if (typeof file !== 'string') throw Error('Missing file')
      const response = await net.fetch(pathToFileURL(file).href)
      return new Response(response.body, {
        headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' },
      })
    } catch {
      return new Response(null, { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } })
    }
  })
  protocol.handle('thumb', (req) => {
    const key = new URL(req.url).hostname
    if (!/^[a-f0-9]{32}$/.test(key)) return new Response(null, { status: 404 })
    return net.fetch(pathToFileURL(p.join(cache, key + '.jpg')).href)
  })
  ipcMain.handle('op', (_, name, arg) => (Object.hasOwn(actions, name) ? actions[name](arg) : null))
  ipcMain.on('online-drag', (e, key, variant) => {
    if (e.sender !== win.webContents || !cfg.blenderDrag) return
    const item = listings().get(key)
    if (!item || item.source === 'Poliigon' || item.kind === 'Substance') return
    const file = bridge.onlineDrop(
      cache,
      write,
      async () => {
        const saved = cfg.saved[key] || {}
        let choice = variant || Object.keys(saved).find((id) => fs.existsSync(saved[id]))
        let dir = Object.hasOwn(saved, choice) ? saved[choice] : null
        if (!dir || !fs.existsSync(dir)) {
          const options = await actions.variants(key)
          choice ||= options[0]?.id
          if (!options.some((v) => v.id === choice)) throw Error('Select a supported download format')
          const notify = (phase) => {
            if (!win.isDestroyed()) win.webContents.send('drop-state', { key, variant: choice, phase })
          }
          if (transfers.has(key)) throw Error('Download in progress. Drag again when ready.')
          notify('start')
          try {
            dir = await actions.fetchAsset([key, choice])
            notify('saved')
          } catch (err) {
            notify('failed')
            throw err
          }
        }
        return bridge.downloadedAsset(dir, item)
      },
      item,
    )
    e.sender.startDrag({
      file,
      icon: nativeImage.createFromPath(p.join(__dirname, '../assets/app.png')).resize({ width: 64 }),
    })
  })
  ipcMain.on('drag', (e, id, role) => {
    if (e.sender !== win.webContents || !assets.has(id)) return
    const a = asset(id),
      icon = fs.existsSync(thumb(a))
        ? nativeImage.createFromPath(thumb(a)).resize({ width: 72 })
        : nativeImage.createFromPath(p.join(__dirname, '../assets/app.png')).resize({ width: 64 })
    if (role && Object.hasOwn(a.maps, role)) {
      e.sender.startDrag({ file: a.maps[role], icon })
      return
    }
    if (cfg.blenderDrag && a.type !== 'Substance' && !previewOnly(a)) {
      const file = p.join(cache, a.key + '.opdasset')
      write(file, a)
      e.sender.startDrag({ file, icon })
      return
    }
    e.sender.startDrag({
      file: a.file,
      files: Object.entries(a.maps)
        .filter(([k]) => k !== 'preview')
        .map(([, v]) => v),
      icon,
    })
  })
  app.setAppUserModelId('PolyVault.Desktop')
  win = new BrowserWindow({
    icon: p.join(__dirname, '../assets/app.ico'),
    width: 1440,
    height: 920,
    minWidth: 1020,
    minHeight: 660,
    backgroundColor: '#0a0a0a',
    // Let Windows handle caption buttons, Snap Layouts and system gestures.
    ...(process.platform === 'win32' && {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#0a0a0a', symbolColor: '#c9c9c9', height: 60 },
    }),
    autoHideMenuBar: true,
    show: !process.env.OPD_TEST,
    webPreferences: { preload: p.join(__dirname, 'preload.cjs'), sandbox: true },
  })
  if (!app.isPackaged)
    win.on('page-title-updated', (e) => {
      e.preventDefault()
      win.setTitle('PolyVault · Development')
    })
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  if (process.env.OPD_TEST && process.env.OPD_BENCH) {
    cfg.roots = [process.env.OPD_BENCH]
    save()
    require('../../tests/benchmark.cjs')(win, app)
  } else if (process.env.OPD_TEST) require('../../tests/smoke.cjs')(win, app)
  win.once('closed', () => {
    actions.cancelDuplicates()
    actions.stopGeneration()
    for (const t of transfers.values()) t.abort()
    previews.close()
    closeBlenderWorkers()
    vision.close()
  })
  win.loadFile(p.join(__dirname, '../renderer/index.html'))
})
app.on('window-all-closed', () => app.quit())
