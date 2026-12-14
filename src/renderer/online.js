import { icon, categoryIcon } from './icons'
export function setupOnline({
  workspace,
  chooseFolder,
  $,
  call,
  text,
  el,
  toast,
  bytes,
  refresh,
  config,
  matches,
  redraw,
}) {
  const key = (a) => a.source + ':' + a.id
  const external = (a) => a.source === 'Poliigon'
  const group = (a) =>
    ({
      '3D Model': 'Model',
      'Plain Image': 'Image',
      Material: 'Texture',
      Atlas: 'Texture',
      Decal: 'Texture',
      Terrain: 'Texture',
      Brush: 'Image',
      'HDRI Element': 'HDRI',
    })[a.kind] || a.kind
  const thumb = (a) =>
    a.thumb ||
    (a.source === 'Poly Haven'
      ? 'https://cdn.polyhaven.com/asset_img/thumbs/' + a.id + '.png?width=256&height=256&format=webp'
      : 'https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-PNG/' +
        a.id +
        '.png')
  const message = (e) => e.message.split('Error: ').pop()
  const jobs = new Map(),
    limit = 80
  let catalog,
    base,
    provider = '',
    kind = '',
    free = false,
    page = 0,
    results = [],
    current,
    serial = 0
  const button = (label, fn, active) => {
    const b = el('button', label, active ? 'active' : '')
    b.onclick = fn
    return b
  }
  const home = $('local').onclick
  $('local').onclick = () => {
    if ($('catalog').hidden && $('creator').hidden) return home()
    workspace('local')
    redraw(false)
  }
  $('browse').onclick = async () => {
    workspace('browse')
    if (!catalog) {
      const rows = await call('publicAssets')
      if ($('catalog').hidden) return
      const lists = Object.values(Object.groupBy(rows, (a) => a.source))
      catalog = []
      for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++)
        for (const l of lists) if (l[i]) catalog.push(l[i])
    }
    open(catalog, false)
  }
  $('online').onclick = () => open(matches(), true)
  function open(rows, ranked) {
    workspace('browse')
    base = rows
    $('catalogInfo').hidden = !ranked
    reset()
  }
  function reset() {
    kind = provider = $('catalogSearch').value = ''
    free = false
    $('webSort').selectedIndex = 0
    filter()
  }
  $('webReset').onclick = reset
  $('catalogSearch').oninput = $('webSort').onchange = filter
  function filter() {
    const terms = $('catalogSearch').value.toLowerCase().trim().split(/\s+/)
    const counts = new Map()
    const subset = base.filter((a) => {
      if ((kind && group(a) !== kind) || (free && external(a) && !a.free)) return false
      const haystack = (a.searchText ??= (
        a.name +
        ' ' +
        a.tags +
        ' ' +
        a.id +
        ' ' +
        a.kind +
        ' ' +
        a.source
      ).toLowerCase())
      if (!terms.every((t) => haystack.includes(t))) return false
      counts.set(a.source, (counts.get(a.source) || 0) + 1)
      return true
    })
    const sources = $('sources')
    sources.replaceChildren()
    for (const name of ['', 'Poly Haven', 'ambientCG', 'Poliigon']) {
      const b = button(
        name || 'All providers',
        () => {
          provider = name
          filter()
        },
        provider === name,
      )
      b.prepend(
        icon(
          { 'Poly Haven': 'mountain', ambientCG: 'layers', Poliigon: 'hexagon' }[name] || 'layout-grid',
        ),
      )
      b.append(el('small', (name ? counts.get(name) || 0 : subset.length).toLocaleString()))
      sources.append(b)
    }
    results = subset.filter((a) => !provider || a.source === provider)
    const dir = $('webSort').selectedIndex
    if (dir) results.sort((a, b) => (dir === 1 ? 1 : -1) * a.name.localeCompare(b.name))
    $('webChips').replaceChildren(
      ...['Texture', 'Model', 'HDRI', 'Image', 'Substance'].map((k) =>
        button(
          k,
          () => {
            kind = kind === k ? '' : k
            filter()
          },
          kind === k,
        ),
      ),
      button(
        'Free',
        () => {
          free = !free
          filter()
        },
        free,
      ),
    )
    for (const b of $('webChips').children) b.prepend(categoryIcon(b.textContent))
    text('webTitle', provider || 'All online assets')
    text('webCount', results.length.toLocaleString())
    render(0)
  }
  function render(n) {
    page = n
    const grid = $('onlineGrid')
    grid.replaceChildren()
    $('webScroll').scrollTop = 0
    $('pageBack').disabled = !page
    $('pageNext').disabled = (page + 1) * limit >= results.length
    text(
      'pageIndex',
      results.length ? 'Page ' + (page + 1) + ' of ' + Math.ceil(results.length / limit) : '',
    )
    $('webEmpty').hidden = !!results.length
    for (const a of results.slice(n * limit, (n + 1) * limit)) {
      const card = el('button', '', 'card'),
        img = el('img')
      img.draggable = false
      if (!external(a) && a.kind !== 'Substance') {
        card.draggable = true
        card.ondragstart = (e) => {
          e.preventDefault()
          if (!config().blenderDrag) return toast('Enable Blender drag in Settings')
          if (jobs.get(key(a))?.active) return toast('Wait for the download to finish')
          opd.onlineDrag(key(a), a === current ? format.value : '')
        }
      }
      img.loading = grid.childElementCount < 15 ? 'eager' : 'lazy'
      img.decoding = 'async'
      img.onerror = () => {
        img.alt = 'Preview unavailable'
      }
      img.referrerPolicy = 'no-referrer'
      img.alt = a.name
      img.src = thumb(a)
      const caption = el('div', '', 'caption')
      caption.append(el('div', a.name, 'ellipsis'), el('small', a.source + ' · ' + group(a)))
      card.append(img, caption)
      card.title =
        a.name + (card.draggable ? ' · Drag into Blender. Select first to choose a format.' : '')
      if (external(a) && !a.free) card.append(el('span', 'Licensed', 'license'))
      card.onclick = () => inspect(a, card)
      grid.append(card)
    }
    current = null
    serial++
    $('webInspect').hidden = !results.length
    grid.firstChild?.click()
  }
  $('pageBack').onclick = () => render(page - 1)
  $('pageNext').onclick = () => render(page + 1)
  const format = $('webFormat'),
    get = $('getAsset')
  function status() {
    $('openLocal').hidden = true
    if (!current || external(current)) return
    const k = key(current),
      job = jobs.get(k)
    const folder = config().saved[k]?.[format.value]
    $('openLocal').hidden = !folder
    const type = group(current)
    $('openLocal').onclick = () => {
      workspace('local')
      chooseFolder(folder, type === 'Texture' ? 'Material' : type)
    }
    format.disabled = !!job?.active
    get.disabled = !format.value && !job?.active
    get.textContent = job?.active
      ? 'Cancel download'
      : config().saved[k]?.[format.value]
        ? 'Show in folder'
        : 'Download'
    get.prepend(icon(job?.active ? 'x' : folder ? 'folder-open' : 'download'))
    text('webMessage', job?.status || '')
  }
  format.onchange = status
  async function inspect(a, card) {
    const ticket = ++serial
    current = a
    $('onlineGrid').querySelector('.selected')?.classList.remove('selected')
    card.classList.add('selected')
    $('webInspect').parentNode.scrollTop = 0
    text('providerLabel', a.source)
    text('webName', a.name)
    text(
      'webType',
      a.kind +
        '  ·  ' +
        (external(a) ? (a.free ? 'Free on Poliigon' : 'Provider license') : 'CC0 · Free'),
    )
    $('webImage').alt = a.name
    $('webImage').src = thumb(a)
    $('webTags').replaceChildren(
      ...a.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6)
        .map((t) =>
          button(t, () => {
            $('catalogSearch').value = t
            filter()
          }),
        ),
    )
    $('openProvider').replaceChildren('View on ' + a.source, icon('arrow-up-right'))
    $('openProvider').classList.toggle('primary', external(a))
    format.hidden = get.hidden = $('formatLabel').hidden = external(a)
    format.length = 0
    status()
    if (external(a)) {
      text('webMessage', 'Sign in and download on Poliigon. Add the saved folder in Local to index it.')
      return
    }
    format.add(new Option('Checking formats…', ''))
    try {
      await new Promise((resolve) => setTimeout(resolve, 150))
      if (ticket !== serial) return
      const list = await call('variants', key(a))
      if (ticket !== serial) return
      format.length = 0
      format.append(...list.map((v) => new Option(v.label + ' · ' + bytes(v.size), v.id)))
      const existing = jobs.get(key(a))?.variant || list.find((v) => config().saved[key(a)]?.[v.id])?.id
      if (existing) format.value = existing
      status()
      if (!list.length) text('webMessage', 'See the provider site for available files.')
    } catch (e) {
      if (ticket !== serial) return
      format.length = 0
      format.append(new Option('Formats unavailable', ''))
      text('webMessage', message(e) + ' · Select the asset to retry.')
    }
  }
  $('openProvider').onclick = () => call('online', key(current))
  function transfers() {
    const active = [...jobs.values()].filter((j) => j.active).length
    $('downloadCount').hidden = !active
    text('downloadCount', active)
    if (!$('transferDialog').open) return
    const rows = $('transferRows')
    rows.replaceChildren()
    for (const [k, j] of [...jobs].reverse()) {
      const row = el('section'),
        info = el('div', j.name)
      info.append(el('small', j.status))
      row.append(info)
      if (j.active) row.append(button('Cancel', () => cancel(k)))
      else if (j.done) row.append(button('Show folder', () => call('showDownload', [k, j.variant])))
      rows.append(row)
    }
    if (!jobs.size) rows.append(el('p', 'No downloads this session.'))
  }
  function cancel(k) {
    jobs.get(k).cancelled = true
    return call('cancelDownload', k)
  }
  opd.onDropState(async ({ key: k, variant, phase }) => {
    if (phase === 'start') {
      const a = base.find((row) => key(row) === k)
      jobs.set(k, { name: a?.name || k, variant, active: true, status: 'Downloading for Blender…' })
    } else {
      const job = jobs.get(k)
      if (job) {
        job.active = false
        job.done = phase === 'saved'
        job.status = job.done
          ? 'Saved to library'
          : job.cancelled
            ? 'Cancelled'
            : 'Blender download failed'
      }
      if (phase === 'saved') await refresh()
    }
    status()
    transfers()
  })
  opd.onTransfer((data) => {
    const job = jobs.get(data.key)
    if (!job?.active) return
    job.status =
      data.phase + ' · ' + Math.floor((data.bytes * 100) / data.total) + '% of ' + bytes(data.total)
    if (current && key(current) === data.key) status()
    transfers()
  })
  get.onclick = async () => {
    const a = current,
      k = key(a),
      variant = format.value
    if (jobs.get(k)?.active) return cancel(k)
    if (config().saved[k]?.[variant]) return call('showDownload', [k, variant])
    const job = { name: a.name, variant, active: true, status: 'Starting download…' }
    jobs.set(k, job)
    status()
    transfers()
    try {
      await call('fetchAsset', [k, variant])
      job.done = true
      job.status = 'Saved · Indexing files…'
      await refresh()
      job.status = 'Saved to library'
      toast(a.name + ' saved to Local')
    } catch (e) {
      job.status = job.cancelled ? 'Cancelled' : message(e)
    } finally {
      job.active = false
      status()
      transfers()
    }
  }
  $('downloads').onclick = $('destinationSettings').onclick = () => {
    text('downloadPath', config().downloadRoot)
    $('transferDialog').showModal()
    transfers()
  }
  $('choosePath').onclick = $('chooseDownload').onclick = async () => {
    const folder = await call('setDestination')
    config().downloadRoot = folder
    text('downloadPath', folder)
    text('settingsPath', folder)
  }
}
