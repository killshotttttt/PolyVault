import { JobQueue, lane } from '../shared/jobs.cjs'
import { filenameError } from '../shared/filename.cjs'
import { isModel, previewOnly } from '../shared/formats.cjs'
import { ddsBitmap } from './dds'
import { showClip, clipTile } from './animation'
const renderable = (a) => !['Substance', 'Animation'].includes(a.type)
import { setupMotion, revealPreview, favoritePulse } from './motion'
import { icon, mountIcons, categoryIcon } from './icons'
import { samples } from './generate'
import { studio } from './viewer'
import { setupDuplicates } from './duplicates'
const $ = (id) => document.getElementById(id)
const call = opd.call
const types = {
  'All assets': 'layout-grid',
  Favorites: 'star',
  Substance: 'layers',
  Model: 'box',
  Animation: 'clapperboard',
  Material: 'layers',
  HDRI: 'globe',
  Image: 'image',
}
const basename = (f) => f.split(/[\\/]/).pop()
const within = (file, dir) => file === dir || file.startsWith(dir + (dir.endsWith('\\') ? '' : '\\'))
const bytes = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB')
function text(id, value) {
  const element = $(id)
  ;(element.querySelector(':scope > [data-label]') || element).textContent = value
}
const el = (tag, value, cls) => {
  const e = document.createElement(tag)
  e.textContent = value
  if (cls) e.className = cls
  return e
}
let timer
let confirmResolve
function confirmAction({ iconName = 'info', title, path, message, note, confirmLabel = 'Confirm' }) {
  const dlg = $('confirmDialog')
  if (confirmResolve) {
    const prev = confirmResolve
    confirmResolve = null
    if (dlg.open) dlg.close()
    prev(false)
  }
  $('confirmTitle').replaceChildren(icon(iconName), title)
  $('confirmTarget').hidden = !path
  if (path) text('confirmPath', path)
  text('confirmMessage', message)
  $('confirmNote').hidden = !note
  if (note) text('confirmNote', note)
  text('confirmOk', confirmLabel)
  return new Promise((resolve) => {
    confirmResolve = resolve
    const finish = (ok) => {
      if (!confirmResolve) return
      const done = confirmResolve
      confirmResolve = null
      if (dlg.open) dlg.close()
      done(ok)
    }
    $('confirmOk').onclick = () => finish(true)
    $('confirmCancel').onclick = () => finish(false)
    dlg.onclose = () => finish(false)
    dlg.showModal()
    $('confirmCancel').focus()
  })
}
setupDuplicates($, el, () => ({ folder, selected, items, activeIds }), refresh, toast)
function toast(s) {
  text('toast', s)
  $('toast').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => ($('toast').hidden = true), 4600)
}
window.onunhandledrejection = (e) => {
  console.error(e.reason)
  toast(e.reason.message)
}
let viewerInstance
const viewer = new Proxy(
  {},
  {
    get(_, method) {
      return (...args) => {
        if (!viewerInstance && method === 'clear') return
        viewerInstance ??= studio($('canvas'))
        return viewerInstance[method](...args)
      }
    },
  },
)
new ResizeObserver(() => {
  const s = $('stage')
  if (viewerInstance && s.clientWidth) viewer.resize(s.clientWidth * 1.5, s.clientHeight * 1.5)
}).observe($('stage'))
let cfg,
  dirs = [],
  items = [],
  visible = [],
  selected,
  filter = 'All assets',
  folder = '',
  flat = false,
  wire = false,
  queue = new JobQueue(),
  errors = [],
  serial = 0
const meta = (a) => cfg.meta[a.id] || {}
let ranking
const tags = (a) => [
  ...new Set([
    ...(meta(a).tags || []),
    ...(meta(a).auto || []),
    ...(meta(a).visual || []).filter((t) => !meta(a).hidden?.includes(t)),
  ]),
]
const expandedDirs = new Set()
const parentDir = (dir) => dir.slice(0, dir.lastIndexOf('\\'))
const children = new Map(),
  counts = new Map()
let navKey = '',
  sorted = [],
  sortKey = -1,
  activeIds = new Map()
function indexFolders() {
  counts.clear()
  children.clear()
  navKey = ''
  sortKey = -1
  for (const path of dirs) {
    const parent = parentDir(path)
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent).push(path)
  }
  for (const a of items) {
    for (let dir = a.dir; dir; dir = parentDir(dir)) {
      counts.set(dir, (counts.get(dir) || 0) + 1)
      if (!dir.includes('\\')) break
    }
  }
}
function chooseFolder(path) {
  folder = path
  filter = 'All assets'
  $('folderQuery').value = ''
  $('query').value = ''
  $('extension').value = ''
  for (let dir = path; dir && dir.includes('\\'); dir = parentDir(dir)) expandedDirs.add(dir)
  if (ranking) $('clearSimilar').click()
  else redraw()
}
function navigation() {
  const key = JSON.stringify([folder, filter, ...expandedDirs])
  if (navKey === key) return
  navKey = key
  const searchLabel = folder ? 'Search in ' + basename(folder) : 'Search all assets'
  $('query').placeholder = searchLabel + '\u2026'
  $('query').setAttribute('aria-label', searchLabel)
  for (const name of ['types', 'folders', 'chips']) $(name).replaceChildren()
  function nav(parent, label, symbol, count, active, fn) {
    const b = el('button')
    b.append(icon(symbol))
    b.append(el('span', label), el('small', count))
    b.classList.toggle('active', active)
    b.onclick = fn
    parent.append(b)
    return b
  }
  nav($('types'), 'All assets', 'layout-grid', items.length, !folder && filter === 'All assets', () =>
    chooseFolder(''),
  )
  nav(
    $('types'),
    'Favorites',
    'star',
    items.filter((a) => meta(a).favorite).length,
    filter === 'Favorites',
    () => {
      chooseFolder('')
      filter = 'Favorites'
      redraw()
    },
  )
  for (const [type, label] of Object.entries({
    Material: 'Texture',
    Model: 'Model',
    Animation: 'Animation',
    HDRI: 'HDRI',
    Project: 'Project',
    Image: 'Image',
  })) {
    const b = el('button', label, filter === type ? 'active' : '')
    b.onclick = () => {
      filter = filter === type ? 'All assets' : type
      redraw()
    }
    b.title = label
    b.setAttribute('aria-label', label)
    b.setAttribute('aria-pressed', String(filter === type))
    b.replaceChildren(categoryIcon(label), el('span', label))
    $('chips').append(b)
  }
  function branch(dir, depth) {
    const row = el('div', '', 'row')
    const open = expandedDirs.has(dir)
    const b = nav(
      row,
      basename(dir) || dir,
      open ? 'chevron-down' : 'chevron-right',
      counts.get(dir) || 0,
      folder === dir,
      (e) => {
        if (e.target.closest('.disclosure') || folder === dir) {
          open ? expandedDirs.delete(dir) : expandedDirs.add(dir)
          navigation()
          return
        }
        chooseFolder(dir)
      },
    )
    const arrow = b.firstElementChild
    arrow.classList.add('disclosure')
    if (!children.get(dir)?.length) arrow.setAttribute('hidden', '')
    arrow.after(icon(open ? 'folder-open' : 'folder'))
    b.title = dir
    b.style.paddingLeft = 8 + Math.min(depth, 7) * 14 + 'px'
    if (!depth) {
      const remove = el('button')
      remove.append(icon('x'))
      remove.title = 'Remove from library only'
      remove.onclick = async () => {
        const ok = await confirmAction({
          iconName: 'folder-minus',
          title: 'Remove folder from library?',
          path: dir,
          message: 'PolyVault will stop indexing this folder and remove its entries from your library.',
          note: 'Files will stay untouched on disk.',
          confirmLabel: 'Remove folder',
        })
        if (ok) refresh('remove', dir)
      }
      row.append(remove)
    }
    $('folders').append(row)
    if (open) for (const child of children.get(dir) || []) if (child !== dir) branch(child, depth + 1)
  }
  for (const dir of cfg.roots) branch(dir, 0)
}
$('local').onclick = $('home').onclick = () => chooseFolder('')
$('integration').onclick = () => settings('blender')
$('folderQuery').oninput = () => redraw()
const artworkLabels = {
  ai: 'Adobe Illustrator', psd: 'Adobe Photoshop', psb: 'Adobe Photoshop',
  cdr: 'CorelDRAW', pdf: 'PDF document', kra: 'Krita', ora: 'OpenRaster',
}
function kindLabel(a) {
  if (Object.hasOwn(artworkLabels, a.ext)) return artworkLabels[a.ext]
  if (a.gaussian || a.ext === 'splat') return 'Gaussian splat'
  if (a.ext === 'vdb') return 'OpenVDB volume'
  if (a.ext === '3mf') return '3MF print model'
  return a.type
}
function matches(a, key) {
  if (key === 'Project') return a.ext === 'blend'
  return key === 'All assets' || (key === 'Favorites' ? meta(a).favorite : a.type === key)
}
function previewError(a) {
  if (a.ext === 'cast' && a.error?.includes('no triangle meshes')) return 'CAST · No mesh data'
  return 'Preview unavailable'
}
function showThumb(card, a) {
  const holder = card.firstChild
  if (a.type === 'Animation') {
    clipTile(holder, a, items)
    return
  }
  if (a.type === 'Substance') {
    holder.textContent = 'SBSAR'
    return
  }
  if (a.cached) {
    const img = el('img')
    img.src = 'thumb://' + a.key + '/preview?' + (a.version || 0)
    img.loading = 'eager'
    img.draggable = false
    holder.replaceWith(img)
  } else if (a.error) {
    holder.textContent = previewError(a)
    holder.title = a.error
  }
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
function redraw(resetScroll = true) {
  if (resetScroll === true || resetScroll instanceof Event) $('scroll').scrollTop = 0
  navigation()
  text(
    'heading',
    folder ? basename(folder) : filter + (['Favorites', 'All assets'].includes(filter) ? '' : 's'),
  )
  const terms = ($('query').value + ' ' + $('folderQuery').value).toLowerCase().trim().split(/\s+/),
    ext = $('extension').value
  if (sortKey !== $('order').selectedIndex) {
    sortKey = $('order').selectedIndex
    sorted = items
      .slice()
      .sort(
        [
          (a, b) => collator.compare(a.name, b.name),
          (a, b) => b.time - a.time,
          (a, b) => b.size - a.size,
        ][sortKey],
      )
  }
  visible = sorted.filter(
    (a) =>
      matches(a, filter) &&
      (!folder || within(a.dir, folder)) &&
      (!ext || Object.values(a.maps).some((f) => f.toLowerCase().endsWith('.' + ext))) &&
      terms.every(
        (t) =>
          !t ||
          (a.searchText ??= [a.name, a.file, a.type, kindLabel(a), ...tags(a)].join(' ').toLowerCase()).includes(t),
      ),
  )
  if (ranking)
    visible = visible
      .filter((a) => ranking.has(a.id))
      .sort((a, b) => ranking.get(a.id) - ranking.get(b.id))
  text('count', visible.length)
  $('empty').hidden = !!visible.length
  drawWindow(true)
  if (!visible.includes(selected) || resetScroll instanceof Event) select(visible[0])
}
let windowKey, scrollFrame
function layout() {
  const width = $('grid').clientWidth
  const cols = Math.max(1, Math.floor((width + 16) / (tileSize + 16)))
  const stride = (width + 16) / cols + 49
  return { cols, stride }
}
function drawWindow(force = false, offset) {
  if (!$('catalog').hidden || !$('creator').hidden) return
  const grid = $('grid'),
    scroller = $('scroll')
  const { cols, stride } = layout()
  const total = Math.ceil(visible.length / cols)
  const row = Math.floor((offset ?? scroller.scrollTop) / stride)
  const start = Math.max(0, Math.min(total - 1, row) - 3)
  const end = Math.min(total, row + Math.ceil(scroller.clientHeight / stride) + 4)
  const key = [cols, start, end, stride].join('-')
  if (!force && key === windowKey) return
  windowKey = key
  grid.style.paddingTop = start * stride + 'px'
  grid.style.paddingBottom = (total - end) * stride + 'px'
  const toKeep = new Set(visible.slice(start * cols, end * cols).map((a) => 'a' + a.id))
  for (const card of [...grid.children]) if (!toKeep.has(card.id)) card.remove()
  const slice = visible.slice(start * cols, end * cols)
  const focus = visible.slice(row * cols, (row + Math.ceil(scroller.clientHeight / stride) + 1) * cols)
  prioritize([...focus, ...slice])
  let pointer = grid.firstElementChild
  for (const a of slice) {
    let existing = $('a' + a.id)
    if (existing && existing.dataset.key === a.key) {
      if (a.cached && existing.firstChild.tagName !== 'IMG') showThumb(existing, a)
      existing.classList.toggle('selected', a === selected)
      existing.querySelector('button').classList.toggle('active', !!meta(a).favorite)
      if (existing !== pointer) grid.insertBefore(existing, pointer)
      pointer = existing.nextElementSibling
      continue
    }
    if (existing) {
      if (pointer === existing) pointer = existing.nextElementSibling
      existing.remove()
    }
    const card = el('div', '', 'card')
    card.id = 'a' + a.id
    card.dataset.key = a.key
    card.title = a.name + (cfg.blenderDrag && a.type !== 'Substance' && !previewOnly(a) ? ' · Drag into Blender' : '')
    card.classList.toggle('selected', selected === a)
    card.draggable = true
    card.ondragstart = (e) => {
      e.preventDefault()
      opd.drag(a.id)
    }
    card.onclick = () => select(activeIds.get(a.id))
    card.ondblclick = expand
    const cap = el('div', '', 'caption'),
      sub = el('small')

    sub.append(
      kindLabel(a) +
        '  ·  ' +
        a.ext.toUpperCase() +
        (a.type === 'Material' ? '  ·  ' + Object.keys(a.maps).length + ' files' : ''),
    )
    cap.append(el('div', a.name, 'ellipsis'), sub)
    const star = el('button')
    star.append(icon('star'))
    star.title = 'Favorite'
    star.classList.toggle('active', !!meta(a).favorite)
    star.onclick = (e) => {
      e.stopPropagation()
      favorite(activeIds.get(a.id))
    }
    const blank = el('div', '', 'placeholder')
    blank.append(icon(types[a.type]))
    const rename = el('button', '', 'renameCard')
    rename.append(icon('pencil'))
    rename.title = 'Rename source file (F2)'
    rename.setAttribute('aria-label', 'Rename ' + basename(a.file))
    rename.onclick = (event) => {
      event.stopPropagation()
      openRename(activeIds.get(a.id))
    }
    card.append(blank, cap, star, rename)
    grid.insertBefore(card, pointer)
    showThumb(card, a)
  }
}
function scheduleWindow() {
  cancelAnimationFrame(scrollFrame)
  scrollFrame = requestAnimationFrame(() => drawWindow())
}
$('scroll').addEventListener('scroll', scheduleWindow)
new ResizeObserver(scheduleWindow).observe($('scroll'))
async function update(a, patch) {
  delete a.searchText
  const value = { ...meta(a), ...patch }
  cfg.meta[a.id] = value
  await call('meta', [a.id, value])
  if (selected === a) details(a)
}
async function favorite(a) {
  navKey = ''
  await update(a, { favorite: !meta(a).favorite })
  redraw(false)
  if (meta(a).favorite) {
    favoritePulse($('a' + a.id)?.querySelector('button svg'))
    if (a === selected) favoritePulse($('fav').querySelector('svg'))
  }
}
function details(a) {
  $('similar').disabled = !a.embedded || !renderable(a)
  text('name', a.name)
  $('name').title = a.name
  $('description').replaceChildren(icon(types[a.type]), kindLabel(a))
  text(
    'properties',
    a.ext.toUpperCase() + '  ·  ' + bytes(a.size) + '  ·  ' + new Date(a.time).toLocaleDateString(),
  )
  text('fileLabel', 'Files (' + Object.keys(a.maps).length + ')')
  const dirClean = a.dir.replace(/[\\/]+$/, '')
  const dirSplit = Math.max(dirClean.lastIndexOf('\\'), dirClean.lastIndexOf('/'))
  const dirParent = dirSplit > 0 ? dirClean.slice(0, dirSplit) : ''
  text('revealFolder', dirSplit > 0 ? dirClean.slice(dirSplit + 1) : a.dir)
  text('revealParent', dirParent.endsWith(':') ? dirParent + '\\' : dirParent)
  $('reveal').title = 'Show in folder · ' + a.dir
  $('reveal').setAttribute('aria-label', 'Show in folder · ' + a.dir)
  $('revealQuick').title = 'Show in folder · ' + a.dir
  $('revealQuick').setAttribute('aria-label', 'Show in folder · ' + a.dir)
  $('fav').classList.toggle('active', !!meta(a).favorite)
  $('tags').replaceChildren()
  for (const t of tags(a)) {
    const b = el('button', t)
    b.title = 'Remove tag ' + t
    b.append(icon('x'))
    b.onclick = async () => {
      await update(a, {
        auto: (meta(a).auto || []).filter((x) => x !== t),
        tags: (meta(a).tags || []).filter((x) => x !== t),
        hidden: [...(meta(a).hidden || []), t],
      })
      redraw()
    }
    $('tags').append(b)
  }
  $('files').replaceChildren(
    ...Object.entries(a.maps).map(([role, path]) => {
      const line = el('div', (role === 'source' ? '' : role + ' · ') + basename(path), 'ellipsis')
      const label = el('span', line.textContent, 'ellipsis')
      line.replaceChildren(
        icon(role === 'source' ? types[a.type] : 'file-image'),
        label,
        icon('grip-vertical'),
      )
      line.title = 'Drag this file · ' + path
      line.draggable = true
      line.ondragstart = (e) => {
        e.preventDefault()
        opd.drag(a.id, role)
      }
      return line
    }),
  )
}
async function select(a) {
  if (selected) $('a' + selected.id)?.classList.remove('selected')
  selected = a
  if (a?.type !== 'Animation') showClip(null)
  $('detail').hidden = !a
  if (!a) {
    document.body.classList.remove('expanded')
    viewer.clear()
    return
  }
  $('a' + a.id)?.classList.add('selected')
  details(a)
  $('send').disabled = a.type === 'Substance' || !!previewOnly(a)
  for (const id of ['live', 'launch', 'expand', 'render', 'previewMode']) $(id).disabled = !renderable(a)
  if (previewOnly(a)) $('launch').disabled = true
  $('wire').disabled = !!a.gaussian || ['splat', 'vdb'].includes(a.ext)
  flat = false
  wire = false
  $('tiling').hidden = a.type !== 'Material'
  $('tiling').value = '1'
  toggleViewerTool('wire', false)
  toggleViewerTool('flat', false)
  $('flat').hidden = !['Material', 'HDRI'].includes(a.type)
  $('tag').value = ''
  if (!renderable(a)) document.body.classList.remove('expanded')
  if (document.body.classList.contains('expanded')) await live()
  else still()
}
function still() {
  const isClip = selected?.type === 'Animation'
  $('stage').hidden = isClip
  for (const id of ['previewMode', 'live']) $(id).hidden = isClip
  showClip(isClip ? selected : null, items)
  $('detail').classList.remove('interactive')
  $('live').classList.remove('active')
  $('previewMode').classList.add('active')
  $('canvas').hidden = true
  $('still').hidden = !selected?.cached
  if (selected?.cached)
    $('still').src = 'thumb://' + selected.key + '/preview?' + (selected.version || 0)
  text(
    'error',
    selected?.type === 'Substance'
      ? 'Substance archive · open from Files'
      : selected?.cached
        ? ''
        : selected?.error
          ? previewError(selected)
          : 'Preparing preview…',
  )
  if (viewerInstance) {
    viewer.spin(false)
    viewer.clear()
    toggleViewerTool('spin', false)
  }
}
async function live() {
  if (!selected || !renderable(selected)) return
  $('detail').classList.add('interactive')
  $('live').classList.add('active')
  $('previewMode').classList.remove('active')
  $('still').hidden = true
  $('canvas').hidden = false
  viewer.resize($('stage').clientWidth * 1.5, $('stage').clientHeight * 1.5)
  await inspect()
}
$('live').onclick = live
$('previewMode').onclick = still

async function inspect() {
  const a = selected
  text('error', 'Loading…')
  try {
    await viewer.show(a, flat)
    if (selected === a && !$('canvas').hidden) {
      if (a.type === 'Material') viewer.tile(+$('tiling').value)
      viewer.wire(wire)
      revealPreview($('canvas'))
      text('error', '')
    }
  } catch (e) {
    if (selected === a) text('error', e.message)
    console.error(e)
  }
}
// Independently schedule lightweight images, WebGL, Blender and ML. Visible cards always lead.
let priority = [],
  tagQueue = new JobQueue([], () => 3),
  epoch = 0,
  totalJobs = 0,
  busy = 0
function prioritize(slice) {
  priority = [...new Set(slice)].filter(renderable)
  if (queue.length) queueMicrotask(processQueue)
}
function progress() {
  const left = queue.length + tagQueue.length + busy
  $('progress').style.width = left
    ? Math.max(1, 100 * (1 - left / Math.max(left, totalJobs))) + '%'
    : '0'
  if (left) {
    text(
      'status',
      queue.length ? 'Previews · ' + queue.length + ' left' : 'Visual index · ' + left + ' left',
    )
    return
  }
  const failed = items.filter((a) => a.error).length
  const untagged = items.filter((a) => a.tagError).length
  text(
    'status',
    items.length +
      ' assets indexed' +
      (failed ? ' · ' + failed + ' unavailable' : '') +
      (untagged ? ' · ' + untagged + ' tagging errors' : '') +
      (errors.length ? ' · ' + errors.length + ' unreadable paths' : ''),
  )
  $('status').title = errors.join('\n')
  if ($('query').value) redraw(false)
}
const slots = [0, 0, 0, 0]
const slotLimits = [6, 2, 2, 16]
async function runJob(index, job) {
  const [a, preview] = job
  const generation = epoch
  slots[index]++
  busy++
  try {
    if (index === 3) {
      const visual = await call('classify', a.id)
      if (generation !== epoch) return
      a.embedded = true
      await update(a, { visual })
    } else {
      const auto = await call('preview', [a.id, preview])
      if (generation !== epoch) return
      a.cached = true
      a.version = Date.now()
      a.error = null
      const card = $('a' + a.id)
      if (card) showThumb(card, a)
      if (a === selected && $('canvas').hidden) still()
      tagQueue.push([a])
      await update(a, { auto })
    }
  } catch (err) {
    if (generation === epoch) {
      if (index === 3) a.tagError = true
      else {
        a.error = err.message
        const card = $('a' + a.id)
        if (card) showThumb(card, a)
        if (selected === a && $('canvas').hidden) still()
      }
      console.warn(a.name, err.message)
    }
  } finally {
    slots[index]--
    busy--
    processQueue()
  }
}
function processQueue() {
  const urgent = busy > 0 || queue.length ? priority.some((a) => !a.cached && !a.error) : false
  for (let index = 0; index < 4; index++) {
    if (urgent && (index === 3 || !priority.some((a) => !a.cached && !a.error && lane(a) === index)))
      continue
    const jobs = index === 3 ? tagQueue : queue
    while (slots[index] < slotLimits[index]) {
      const job = jobs.take(index, selected, priority)
      if (!job) break
      runJob(index, job)
    }
  }
  if (!busy && (queue.length || tagQueue.length)) {
    priority = []
    processQueue()
    return
  }
  progress()
}
async function refresh(action = 'refresh', arg) {
  const token = ++serial
  text('status', 'Scanning folders…')
  let result
  try {
    result = await call(action, arg)
  } catch (e) {
    text('status', 'Operation failed · ' + items.length + ' assets indexed')
    throw e
  }
  if (token !== serial || !result) return
  ;({ items, cfg, errors, dirs } = result)
  activeIds = new Map(items.map((a) => [a.id, a]))
  indexFolders()
  if (folder && !dirs.includes(folder)) folder = ''
  for (let dir = folder; dir && dir.includes('\\'); dir = parentDir(dir)) expandedDirs.add(dir)
  $('newFolder').disabled = !dirs.length
  $('share').hidden = !cfg.sync
  const oldLight = $('light').value
  $('light').length = 0
  $('light').append(new Option('Studio light', ''))
  for (const a of items.filter((a) => a.type === 'HDRI')) $('light').add(new Option(a.name, a.id))
  if (oldLight) {
    $('light').value = oldLight
    if ($('light').selectedIndex < 0) $('light').selectedIndex = 0
    $('light').onchange()
  }
  const ext = $('extension'),
    old = ext.value
  const allFormats = new Option('All formats', '')
  allFormats.prepend(icon('files'))
  ext.replaceChildren(allFormats)
  for (const e of [
    ...new Set(items.flatMap((a) => Object.values(a.maps).map((f) => f.split('.').pop().toLowerCase()))),
  ].sort()) {
    const option = new Option(e.toUpperCase(), e)
    const glyph =
      e === 'blend'
        ? 'file-box'
        : isModel(e)
          ? 'box'
          : /^(hdr|exr)$/.test(e)
            ? 'globe'
            : e === 'sbsar'
              ? 'layers'
              : 'file-image'
    option.prepend(icon(glyph))
    ext.add(option)
  }
  ext.value = old
  if (ext.selectedIndex < 0) ext.selectedIndex = 0
  if (result.renamedId && ranking?.has(arg.id)) {
    ranking.set(result.renamedId, ranking.get(arg.id))
    ranking.delete(arg.id)
  }
  const retained = activeIds.get(result.renamedId || selected?.id)
  selected = retained
  redraw(action !== 'refresh')
  if (result.renamedId && retained) {
    if (!visible.includes(retained)) {
      $('query').value = $('folderQuery').value = ''
      if (!matches(retained, filter)) filter = 'All assets'
      redraw()
    }
    const { cols, stride } = layout()
    $('scroll').scrollTop = Math.floor(visible.indexOf(retained) / cols) * stride
    drawWindow(true)
    select(retained)
  } else if (retained && retained === selected) {
    details(selected)
    if ($('canvas').hidden) still()
  }
  if (action === 'snapshot') return
  epoch++
  queue = new JobQueue()
  tagQueue = new JobQueue([], () => 3)
  for (const a of items) {
    if (!a.cached && renderable(a)) queue.push([a, true])
    if (a.cached && (!a.embedded || !meta(a).visual)) tagQueue.push([a])
  }
  totalJobs = queue.length + tagQueue.length
  processQueue()
}
function expand() {
  if (!selected || !renderable(selected)) return
  if (document.body.classList.toggle('expanded') && $('canvas').hidden) live()
}
$('expand').onclick = expand
let onlineMatches = [],
  request = 0
async function visualSearch(input, label) {
  const scope = folder
  const ticket = ++request
  text('semantic', 'Searching…')
  let result
  try {
    result = await call('search', { ...input, folder: scope })
  } finally {
    if (ticket === request) text('semantic', 'Search')
  }
  if (ticket !== request || folder !== scope) return
  const { local: ids, remote, total } = result
  onlineMatches = remote
  text(
    'catalogInfo',
    'Top matches for “' +
      label +
      '” across ' +
      total.toLocaleString() +
      ' public assets. Select an asset to see download options.',
  )
  $('folderQuery').value = ''
  ranking = new Map(ids.map((id, i) => [id, i]))
  filter = 'All assets'
  $('query').value = ''
  $('extension').value = ''
  $('order').disabled = true
  $('resultsBar').hidden = false
  text('clearSimilar', label.slice(0, 48))
  $('scroll').scrollTop = 0
  selected = undefined
  redraw()
}
$('similar').onclick = () => visualSearch({ id: selected.id }, 'Similar to ' + selected.name)
$('semantic').onclick = () => {
  const query = $('query').value.trim()
  if (query) return visualSearch({ text: query }, query)
  $('query').focus()
  toast('Describe an asset, then press Enter. Or use the camera for photo search.')
}
$('query').onkeydown = (e) => {
  if (e.key === 'Enter') $('semantic').click()
}
import { TIFFLoader } from 'three/addons/loaders/TIFFLoader.js'
const photoDialog = $('imageSearch')
let photoJob
function dragHighlight(on) {
  photoDialog.classList.toggle('dragging', on)
  text(
    'photoPrompt',
    photoJob ? 'Finding similar assets…' : on ? 'Drop to search' : 'Drag & drop an image here',
  )
}
function openPhoto() {
  if (photoDialog.open) return
  text('photoStatus', '')
  dragHighlight(false)
  photoDialog.showModal()
}
$('photo').onclick = openPhoto
$('choosePhoto').onclick = () => $('reference').click()
$('dismissPhoto').onclick = () => photoDialog.requestClose()
// Cancel immediately. A delayed close event could otherwise cancel the next image.
photoDialog.oncancel = () => {
  if (photoJob) {
    photoJob.abort()
    photoJob = null
    request++
    text('semantic', 'Search')
    $('choosePhoto').disabled = false
  }
  dragHighlight(false)
}
import { heicImage } from './heic'
async function referenceBitmap(file, signal) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (ext === 'dds') return ddsBitmap(new Uint8Array(await file.arrayBuffer()))
  if (!['heic', 'heif', 'tiff', 'tif'].includes(ext)) return createImageBitmap(file)
  const buffer = await file.arrayBuffer()
  signal.throwIfAborted()
  const { data, width, height } = ext.startsWith('he')
    ? await heicImage(buffer, signal)
    : new TIFFLoader().parse(buffer)
  return createImageBitmap(
    new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), width, height),
  )
}
async function photoSearch(file) {
  if (!file || photoJob) return
  openPhoto()
  if (
    !/\.(jpe?g|png|gif|webp|avif|heic|heif|dds|tiff?)$/i.test(file.name) &&
    !/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)
  ) {
    text('photoStatus', 'Choose a supported image file.')
    return
  }
  const job = (photoJob = new AbortController())
  $('choosePhoto').disabled = true
  text('photoStatus', '')
  dragHighlight(false)
  let searching = false
  try {
    const bitmap = await referenceBitmap(file, job.signal)
    const c = document.createElement('canvas')
    c.width = c.height = 224
    const ctx = c.getContext('2d')
    const s = 224 / Math.max(bitmap.width, bitmap.height)
    ctx.fillStyle = '#26292e'
    ctx.fillRect(0, 0, 224, 224)
    ctx.drawImage(
      bitmap,
      (224 - bitmap.width * s) / 2,
      (224 - bitmap.height * s) / 2,
      bitmap.width * s,
      bitmap.height * s,
    )
    bitmap.close()
    const png = await new Promise((resolve) => c.toBlob(resolve))
    const photo = new Uint8Array(await png.arrayBuffer())
    if (job.signal.aborted) return
    searching = true
    if (!$('local').classList.contains('chosen')) $('local').click()
    await visualSearch({ photo }, 'Reference photo')
    if (!job.signal.aborted) photoDialog.close()
  } catch (err) {
    if (!job.signal.aborted) console.warn('Reference search failed', err.message)
    if (!job.signal.aborted)
      text(
        'photoStatus',
        searching ? 'Search failed. Please try again.' : 'Could not read this image. Try another file.',
      )
  } finally {
    if (job === photoJob) {
      photoJob = null
      $('choosePhoto').disabled = false
      dragHighlight(false)
    }
  }
}
$('reference').onchange = (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  return photoSearch(file)
}
window.addEventListener('dragover', (e) => {
  e.preventDefault()
  if (photoDialog.open && e.dataTransfer.types.includes('Files')) {
    e.dataTransfer.dropEffect = photoJob ? 'none' : 'copy'
    dragHighlight(photoDialog.contains(e.target) && !photoJob)
  }
})
photoDialog.ondragleave = (e) => {
  if (!photoDialog.contains(e.relatedTarget)) dragHighlight(false)
}
window.addEventListener('drop', (e) => {
  e.preventDefault()
  if (!$('creator').hidden || (document.querySelector('dialog[open]') && !photoDialog.open)) return
  dragHighlight(false)
  photoSearch(e.dataTransfer.files[0])
})
photoDialog.onpaste = (e) => {
  const file = e.clipboardData.files[0]
  if (file) {
    e.preventDefault()
    photoSearch(file)
  }
}
import { setupOnline } from './online'
function workspace(page) {
  const creating = page === 'create'
  const online = page === 'browse'
  document.body.classList.toggle('creating', creating)
  document.body.classList.toggle('online', online)
  $('creator').hidden = !creating
  $('catalog').hidden = !online
  for (const id of ['local', 'browse', 'create']) {
    $(id).classList.toggle('chosen', id === page)
    $(id).ariaCurrent = id === page ? 'page' : 'false'
  }
}
workspace('local')
setupOnline({
  workspace,
  chooseFolder: (dir, kind) => {
    chooseFolder(dir)
    const item = visible.find((a) => a.type === kind)
    if (item) select(item)
  },
  $,
  call,
  text,
  el,
  toast,
  bytes,
  refresh,
  config: () => cfg,
  matches: () => onlineMatches,
  redraw,
})
$('clearSimilar').onclick = () => {
  ranking = null
  $('resultsBar').hidden = true
  $('order').disabled = false
  redraw()
}
$('query').oninput = () => {
  if ($('query').value) {
    filter = 'All assets'
    $('folderQuery').value = ''
  }
  request++
  text('semantic', 'Search')
  if (ranking) $('clearSimilar').click()
  else redraw(new Event('input'))
}
$('order').onchange = $('extension').onchange = redraw
const densities = [...$('density').querySelectorAll('input')]
let tileSize = Number(localStorage.getItem('tileSize'))
if (!densities.some((input) => +input.value === tileSize)) tileSize = 178
$('grid').style.setProperty('--size', tileSize + 'px')
for (const [index, input] of densities.entries()) {
  input.checked = +input.value === tileSize
  const count = 4 - index
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  const step = 16 / count
  for (let i = 0; i < count * count; i++) {
    const rect = document.createElementNS(svg.namespaceURI, 'rect')
    rect.setAttribute('x', (i % count) * step + 0.8)
    rect.setAttribute('y', Math.floor(i / count) * step + 0.8)
    rect.setAttribute('width', step - 1.6)
    rect.setAttribute('height', step - 1.6)
    rect.setAttribute('rx', step * 0.15)
    rect.setAttribute('fill', 'currentColor')
    svg.append(rect)
  }
  input.after(svg)
}
$('density').onchange = (e) => {
  // Keep the first visible asset in view when the row length changes.
  const before = layout()
  const first = Math.floor($('scroll').scrollTop / before.stride) * before.cols
  tileSize = +e.target.value
  localStorage.setItem('tileSize', String(tileSize))
  $('grid').style.setProperty('--size', tileSize + 'px')
  const after = layout()
  const offset = Math.floor(first / after.cols) * after.stride
  drawWindow(true, offset)
  $('scroll').scrollTop = offset
}
$('add').onclick = () => refresh('add')
$('reload').onclick = async () => {
  const button = $('reload')
  if (button.ariaBusy === 'true') return
  button.ariaBusy = 'true'
  try {
    await refresh()
  } finally {
    button.ariaBusy = 'false'
  }
}
let changed
function onChanged() {
  clearTimeout(changed)
  changed = setTimeout(() => {
    if (
      !$('creator').hidden ||
      document.querySelector('dialog[open]') ||
      document.activeElement === $('tag')
    )
      return onChanged()
    refresh()
  }, 450)
}
opd.onChange(onChanged)
const renameDialog = $('renameDialog')
function openRename(source) {
  if (!source || renameDialog.open) return
  const name = basename(source.file)
  const stem = $('renameStem')
  const ext = name.slice(name.lastIndexOf('.'))
  const original = name.slice(0, -ext.length)
  const save = $('renameSave')
  const reset = $('renameReset')
  stem.value = original
  text('renameCurrent', name)
  text('renamePath', source.dir)
  text('renameExt', ext)
  const thumb = $('renameThumb')
  thumb.replaceChildren(icon(types[source.type] || 'file-image'))
  if (source.cached) {
    const img = el('img')
    img.alt = ''
    img.src = 'thumb://' + source.key + '/preview?' + (source.version || 0)
    img.onerror = () => img.replaceWith(icon('file-image'))
    thumb.replaceChildren(img)
  }
  const refs = []
  const siblings = new Set()
  const prefix = source.file.slice(0, -name.length)
  function addRef(role, path) {
    const row = el('div', '', 'row')
    const file = el('p', '')
    file.append(el('b', basename(path)))
    const dir = path.slice(0, -basename(path).length)
    if (dir !== prefix) file.append(el('span', dir))
    file.title = path
    row.append(el('span', role, 'renameRole'), file)
    refs.push(row)
  }
  for (const [role, path] of Object.entries(source.maps))
    if (path !== source.file) addRef(role, path)
  for (const item of items) {
    for (const [role, path] of Object.entries(item.maps)) {
      if (path === source.file) {
        if (item.id !== source.id) addRef('Used as ' + role + ' by', item.file)
      } else if (path.startsWith(prefix) && !/[\\/]/.test(path.slice(prefix.length))) {
        siblings.add(path.slice(prefix.length).toLowerCase())
      }
    }
  }
  $('renameRefs').replaceChildren(...refs)
  $('renameRelated').hidden = !refs.length
  $('renameRelated').open = !!refs.length
  text('renameCount', refs.length)
  text('renameWarning', refs.length
    ? 'Only this file will change. Related files may separate in the library. External project links may need updating.'
    : 'The file stays in this folder. External project links may need updating.')

  function preview(message = '') {
    const filename = stem.value + ext
    const changed = stem.value !== original
    const error = message || filenameError(stem.value, ext) ||
      (siblings.has(filename.toLowerCase()) ? 'A file with that name already exists in this folder.' : '')
    text('renameError', error)
    stem.setAttribute('aria-invalid', String(!!error))
    $('renamePreview').hidden = !!error || !changed
    text('renameResult', filename)
    reset.disabled = !changed
    save.disabled = !changed || !!error
  }
  stem.oninput = () => preview()
  reset.onclick = () => {
    stem.value = original
    preview()
    stem.select()
  }
  preview()
  $('renameForm').onsubmit = async (event) => {
    event.preventDefault()
    if (stem.disabled || save.disabled) return
    stem.disabled = save.disabled = reset.disabled = $('renameCancel').disabled = true
    text('renameSave', 'Renaming…')
    try {
      await refresh('rename', { id: source.id, key: source.key, stem: stem.value })
      renameDialog.close()
      toast('Renamed to ' + stem.value + ext)
    } catch (error) {
      preview(error.message.split('Error: ').pop())
      save.disabled = false
      progress()
    } finally {
      text('renameSave', 'Rename')
      stem.disabled = $('renameCancel').disabled = false
      if (renameDialog.open) stem.focus()
    }
  }
  renameDialog.showModal()
  stem.select()
}
$('rename').onclick = () => openRename(selected)
$('renameCancel').onclick = () => renameDialog.close()
renameDialog.oncancel = (event) => {
  if ($('renameStem').disabled) event.preventDefault()
}
function organize(copy) {
  const source = selected
  $('destination').length = 0
  $('destination').append(...dirs.map((d) => new Option(d, d)))
  $('destination').value = folder || source?.dir || dirs[0]
  $('subfolder').hidden = copy
  $('subfolder').value = ''
  text('organizeTitle', copy ? 'Copy ' + source.name : 'New subfolder')
  text('destinationLabel', copy ? 'Destination' : 'Parent folder')
  text(
    'copyInfo',
    copy
      ? 'Copies the listed source files only. External model dependencies may need to be copied separately. Existing files are never overwritten.'
      : 'Creates a folder on disk.',
  )
  text('organizeSave', copy ? 'Copy files' : 'Create folder')
  $('organizeSave').onclick = async () => {
    try {
      const dest = $('destination').value
      if (copy) await call('copy', [source.id, dest])
      folder = copy ? dest : await call('folder', [dest, $('subfolder').value.trim()])
      $('organize').close()
      filter = 'All assets'
      $('folderQuery').value = ''
      $('query').value = ''
      $('extension').value = ''
      if (ranking) $('clearSimilar').click()
      await refresh()
    } catch (e) {
      text('copyInfo', e.message)
    }
  }
  $('organize').showModal()
}
$('newFolder').onclick = () => organize(false)
$('copy').onclick = () => organize(true)
function toggleViewerTool(id, on) {
  $(id).classList.toggle('active', on)
  $(id).ariaPressed = String(on)
}
const exposure = $('exposure')
let exposureValue = 1
function setExposure(value) {
  const step = Number(exposure.step)
  const bounded = Math.max(+exposure.min, Math.min(+exposure.max, value))
  exposureValue = Number((Math.round(bounded / step) * step).toFixed(2))
  exposure.value = exposureValue.toFixed(2)
  $('dimmer').disabled = exposureValue <= +exposure.min
  $('brighter').disabled = exposureValue >= +exposure.max
  viewer.expose(exposureValue)
}
$('dimmer').onclick = () => setExposure(exposureValue - Number(exposure.step))
$('brighter').onclick = () => setExposure(exposureValue + Number(exposure.step))
exposure.onfocus = () => exposure.select()
exposure.onchange = () =>
  setExposure(Number.isFinite(exposure.valueAsNumber) ? exposure.valueAsNumber : exposureValue)
exposure.onblur = () => { exposure.value = exposureValue.toFixed(2) }
exposure.onkeydown = (e) => {
  if (e.key === 'Enter') exposure.blur()
  if (e.key === 'Escape') {
    e.stopPropagation()
    exposure.value = exposureValue.toFixed(2)
    exposure.blur()
  }
}
$('reset').onclick = () => {
  viewer.reset()
  setExposure(1)
}
$('wire').onclick = () => {
  wire = !wire
  viewer.wire(wire)
  toggleViewerTool('wire', wire)
}
$('flat').onclick = () => {
  flat = !flat
  toggleViewerTool('flat', flat)
  inspect()
}
$('spin').onclick = () => {
  const on = !$('spin').classList.contains('active')
  toggleViewerTool('spin', on)
  viewer.spin(on)
}
$('tiling').onchange = () => viewer.tile(+$('tiling').value)
$('light').onchange = async () => {
  try {
    await viewer.illuminate(items.find((a) => a.id === $('light').value))
  } catch (e) {
    $('light').value = ''
    await viewer.illuminate()
    toast(e.message)
  }
}
$('capture').onclick = async () => {
  const a = selected
  if (!a.cached) return toast('Wait for the first thumbnail or use Render thumbnail')
  const auto = await viewer.capture(a)
  a.version = Date.now()
  const card = $('a' + a.id)
  if (card) showThumb(card, a)
  const visual = await call('classify', a.id)
  await update(a, { auto, visual })
  toast('Saved thumbnail for ' + a.name)
}
$('fav').onclick = () => favorite(selected)
$('tag').onkeydown = async (e) => {
  if (e.key !== 'Enter') return
  const extra = e.target.value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  e.target.value = ''
  await update(selected, { tags: [...(meta(selected).tags || []), ...extra] })
  redraw()
}
const revealSelected = () => selected && call('reveal', selected.id)
$('reveal').onclick = revealSelected
$('revealQuick').onclick = revealSelected
$('launch').onclick = () => call('send', [selected.id, true])
$('send').onclick = async () => {
  await call('send', [selected.id, false])
  toast('In Blender, choose File → Import → Import from PolyVault')
}
$('render').onclick = () => {
  queue = new JobQueue([[selected, false], ...queue])
  processQueue()
}
$('batch').onclick = () => {
  const shown = new Set(visible)
  const batch = new JobQueue()
  for (const a of visible) if (renderable(a)) batch.push([a, false])
  for (const job of queue) if (!shown.has(job[0])) batch.push(job)
  queue = batch
  $('options').close()
  processQueue()
}
function showPreferences(page) {
  for (const tab of $('preferences').children) {
    const active = tab.dataset.page === page
    tab.classList.toggle('active', active)
    tab.setAttribute('aria-pressed', String(active))
    $(tab.dataset.page).hidden = !active
  }
  if (page === 'blender') setupBridge()
  $('options').scrollTop = 0
}
for (const tab of $('preferences').children) tab.onclick = () => showPreferences(tab.dataset.page)
function settings(page = 'general') {
  text('settingsPath', cfg.downloadRoot)
  $('blenderDrag').checked = !!cfg.blenderDrag
  $('watch').checked = cfg.watch !== false
  text('path', cfg.blender || 'Choose blender.exe')
  text(
    'syncpath',
    (cfg.sync || 'Choose a folder managed by your sync provider.') +
      ' Tags, relative paths and favorites sync automatically. Use Copy to synced assets to share selected source files. Only connect a trusted folder.',
  )
  text('sync', cfg.sync ? 'Disconnect folder' : 'Choose sync folder')
  showPreferences(page)
  if (!$('options').open) $('options').showModal()
}
$('settings').onclick = () => settings()
$('share').onclick = async () => {
  const a = selected
  const count = Object.keys(a.maps).length
  const ok = await confirmAction({
    iconName: 'folder-sync',
    title: 'Copy to synced folder?',
    path: cfg.sync,
    message: `Copy ${count} listed ${count === 1 ? 'file' : 'files'} for ${a.name} into your synced folder?`,
    note: 'Your sync provider may upload these files. External dependencies are excluded.',
    confirmLabel: 'Copy files',
  })
  if (!ok) return
  await refresh('share', a.id)
  toast('Copied to OpenPolyDex Assets')
}
$('watch').onchange = () => refresh('watch', $('watch').checked)
$('sync').onclick = async () => {
  await refresh('sync', !cfg.sync)
  settings('syncing')
}
$('locate').onclick = async () => {
  cfg.blender = await call('blender')
  text('path', cfg.blender || 'Choose blender.exe')
}
$('addon').onclick = () => call('addon')
$('blenderDrag').onchange = (e) => call('blenderDrag', (cfg.blenderDrag = e.target.checked))
async function setupBridge() {
  const versions = await call('bridgeVersions')
  $('bridgeVersion').replaceChildren(...versions.map((v) => new Option('Blender ' + v, v)))
  $('bridgeControls').hidden = !versions.length
  if (versions.length) return bridgeStatus()
  text('bridgeStatus', 'Open Blender 4.2 or newer once, or install openpolydex.py from disk.')
}
async function bridgeStatus(action) {
  try {
    const state = await call('bridge', [$('bridgeVersion').value, action])
    $('installBridge').textContent = state === 'Installed' ? 'Reinstall bridge' : 'Install bridge'
    $('removeBridge').hidden = state === 'Not installed'
    text('bridgeStatus', state + (action ? ' · Restart Blender to apply changes.' : ''))
    if (action === 'install') {
      $('blenderDrag').checked = true
      await call('blenderDrag', (cfg.blenderDrag = true))
    }
  } catch (err) {
    text('bridgeStatus', err.message)
  }
}
$('bridgeVersion').onchange = () => bridgeStatus()
$('installBridge').onclick = () => bridgeStatus('install')
$('removeBridge').onclick = () => bridgeStatus('remove')
import { setupCreator } from './creator'
async function showCreated({ dir }) {
  clearTimeout(changed)
  if (!$('local').classList.contains('chosen')) $('local').click()
  if (ranking) $('clearSimilar').click()
  $('folderQuery').value = ''
  $('extension').value = ''
  $('query').value = ''
  await refresh()
  chooseFolder(dir)
}
setupCreator({
  workspace,
  referenceBitmap,
  selected: () => selected,
  onSaved: showCreated,
  downloadRoot: () => cfg.downloadRoot,
  onChanged,
})
window.onkeydown = (e) => {
  if (document.querySelector('dialog[open]')) return
  if (e.key === 'Escape' && document.body.classList.contains('expanded')) {
    document.body.classList.remove('expanded')
    still()
  }
  if (!$('creator').hidden) return
  if (e.ctrlKey && ['k', 'f'].includes(e.key)) {
    e.preventDefault()
    const input = $($('catalog').hidden ? 'query' : 'catalogSearch')
    input.focus()
    input.select()
  }
  if (!$('catalog').hidden) return
  if (e.key === 'F2' && selected && !e.target.closest('input, textarea, select')) {
    e.preventDefault()
    openRename(selected)
  }
  if ((e.target === document.body || e.target.closest('#grid')) && e.code === 'Space') {
    e.preventDefault()
    if (selected?.type === 'Animation') $('clipPlay').click()
    else expand()
  }
  if (
    e.target === document.body &&
    e.key === 'Tab' &&
    selected?.type === 'Material' &&
    document.body.classList.contains('expanded')
  ) {
    e.preventDefault()
    $('tiling').value = $('tiling').value === '1' ? '4' : '1'
    $('tiling').onchange()
    if (!flat) $('flat').click()
  }
  if (e.target === document.body && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    const a = visible[visible.indexOf(selected) + (e.key === 'ArrowRight' ? 1 : -1)]
    if (a) {
      if (!$('a' + a.id)) {
        const { cols, stride } = layout()
        $('scroll').scrollTop = Math.floor(visible.indexOf(a) / cols) * stride
        drawWindow(true)
      }
      select(a)
      $('a' + a.id)?.scrollIntoView({ block: 'nearest' })
    }
  }
}
async function start() {
  mountIcons()
  setupMotion()
  if (await call('init')) await samples()
  else await refresh('snapshot')
  await refresh()
}
start()
