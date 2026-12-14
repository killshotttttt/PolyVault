import { icon } from './icons'

function formatSize(bytes) {
  const unit = Math.min(4, Math.floor(Math.log2(bytes || 1) / 10))
  return (bytes / 1024 ** unit).toLocaleString(undefined, { maximumFractionDigits: 2 }) +
    ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][unit]
}

export function setupDuplicates($, el, library, refresh, toast) {
  const dialog = $('duplicateDialog')
  const status = $('duplicateStatus')
  const results = $('duplicateResults')
  const start = $('duplicateRetry')
  const scope = $('duplicateScope')
  const recycle = $('duplicateRecycle')
  const picked = new Set(), checked = new Map()
  const search = $('duplicateSearch'), sort = $('duplicateSort'), selectedOnly = $('duplicateSelected')
  const progress = $('duplicateProgress')
  let running = false, cleaning = false, context, complete = false
  let groups = [], filtered = [], shown = 0
  const more = el('button', 'Show more groups')

  function updateSelection() {
    recycle.disabled = !checked.size || running || cleaning
    recycle.hidden = $('duplicateClear').hidden = !checked.size
    $('duplicateClear').disabled = cleaning
    const bytes = [...checked.values()].reduce((n, value) => n + value, 0)
    $('duplicateSummary').textContent = checked.size
      ? checked.size.toLocaleString() + ' selected · ' + formatSize(bytes)
      : running ? 'You can keep browsing during the scan.' :
        groups.length ? 'Select copies to recycle. One copy must stay.' : ''
    selectedOnly.disabled = !checked.size || cleaning
    selectedOnly.textContent = checked.size ? 'Selected (' + checked.size + ')' : 'Selected only'
    if (!checked.size) selectedOnly.setAttribute('aria-pressed', 'false')
  }

  function clear() {
    complete = false
    $('duplicateIntro').hidden = false
    $('duplicateTools').hidden = true
    search.value = ''
    sort.value = 'savings'
    filtered = []
    $('duplicateNew').hidden = true
    groups = []
    shown = 0
    results.replaceChildren()
    checked.clear()
    updateSelection()
    status.textContent = ''
    start.textContent = 'Start scan'
  }

  function choices() {
    const query = $('duplicateFilter').value.trim().toLowerCase()
    const list = $('duplicateChoices')
    list.replaceChildren()
    for (const a of library().items) {
      if (query && !a.file.toLowerCase().includes(query)) continue
      const label = el('label', '')
      const input = el('input')
      input.type = 'checkbox'
      input.checked = picked.has(a.id)
      input.onchange = () => {
        if (input.checked) picked.add(a.id)
        else picked.delete(a.id)
        clear()
        describe()
      }
      label.append(input, a.file)
      list.append(label)
      if (list.childElementCount === 50) {
        list.append(el('p', 'Showing the first 50 matches. Filter to narrow the list.'))
        break
      }
    }
    if (!list.childElementCount) list.append(el('p', 'No matching assets.'))
  }
  $('duplicateFilter').oninput = choices

  function describe() {
    const picking = scope.value === 'pick'
    $('duplicatePicker').hidden = !picking || running || complete
    start.disabled = cleaning || (picking && !picked.size)
    $('duplicateContext').textContent = {
      all: library().items.length.toLocaleString() + ' indexed assets · The first full scan may take a while.',
      folder: context.folder + ' · Includes subfolders',
      asset: context.selected?.file || '',
      pick: picked.size + ' selected · Compare their files with the entire library',
    }[scope.value]
  }

  function configure(preferred) {
    const { folder, selected } = library()
    for (const id of picked) if (!library().activeIds.has(id)) picked.delete(id)
    context = { folder, selected }
    scope.querySelector('[value="folder"]').disabled = !folder
    scope.querySelector('[value="asset"]').disabled = !selected
    if ((preferred === 'asset' && !selected) || (preferred === 'folder' && !folder)) preferred = null
    scope.value = preferred || (folder ? 'folder' : selected ? 'asset' : 'all')
    clear()
    describe()
    if (scope.value === 'pick') choices()
  }
  scope.onchange = () => configure(scope.value)
  $('duplicateNew').onclick = () => configure()

  function open(single) {
    $('options').close()
    if (!running && !cleaning && (single || !complete)) configure(single ? 'asset' : undefined)
    if (!dialog.open) dialog.showModal()
  }
  $('duplicates').onclick = () => open(false)
  $('checkCopies').onclick = () => open(true)

  function appendGroup({ files, size, savings }) {
    const section = el('section', '')
    const heading = el('h4', '')
    heading.append(icon('files'), el('span', files.length.toLocaleString() + ' identical files'),
      el('span', formatSize(size) + ' each', 'duplicateEach'), el('span', '', 'grow'),
      el('span', savings ? 'Save up to ' + formatSize(savings) : 'Hard links', 'duplicateSavings'))
    section.append(heading)
    const boxes = []
    function markCopies() {
      const last = boxes.filter((b) => !b.box.checked).length === 1
      for (const { box, file, state } of boxes) {
        const protectedCopy = file.linked || (last && !box.checked)
        box.disabled = running || protectedCopy
        state.textContent = file.linked ? 'Linked' : box.checked ? 'Recycle' : last ? 'Keep' : ''
        box.title = file.linked ? 'Hard links are protected' : protectedCopy ?
          'Keep at least one copy' : 'Select this copy for recycling'
      }
    }
    for (const file of files) {
      const row = el('div', '', 'row')
      const box = el('input')
      box.type = 'checkbox'
      box.checked = checked.has(file.file)
      box.setAttribute('aria-label', 'Recycle ' + file.file)
      const state = el('span', '', 'duplicateState')
      boxes.push({ box, file, state })
      box.onchange = () => {
        if (box.checked) checked.set(file.file, size)
        else checked.delete(file.file)
        markCopies()
        const reviewing = selectedOnly.getAttribute('aria-pressed') === 'true'
        updateSelection()
        if (reviewing && !files.some((f) => checked.has(f.file))) filterGroups()
      }
      row.append(box)
      const asset = library().activeIds.get(file.id)
      const preview = el('div', '', 'duplicatePreview')
      preview.append(icon('file-image'))
      row.append(preview)
      if (asset?.cached) {
        const img = el('img')
        img.loading = 'lazy'
        img.src = 'thumb://' + asset.key + '/preview?' + (asset.version || 0)
        img.alt = ''
        img.title = 'Asset preview · ' + asset.name
        img.onerror = () => preview.replaceChildren(icon('file-image'))
        preview.replaceChildren(img)
      }
      const reveal = el('button', '')
      reveal.append(icon('folder-open'))
      reveal.title = 'Show in folder'
      reveal.setAttribute('aria-label', 'Show in folder · ' + file.file)
      reveal.onclick = async () => {
        try {
          await opd.call('revealDuplicate', { id: file.id, role: file.role, file: file.file })
        } catch {
          status.textContent = 'Library changed. Scan again to refresh file paths.'
        }
      }
      const path = el('p', '')
      const split = Math.max(file.file.lastIndexOf('/'), file.file.lastIndexOf('\\')) + 1
      path.append(el('b', file.file.slice(split)), el('span', file.file.slice(0, split)))
      path.title = file.file
      row.append(path, state, reveal)
      section.append(row)
    }
    markCopies()
    results.append(section)
  }

  function next() {
    more.remove()
    const end = Math.min(filtered.length, shown + 25)
    while (shown < end) appendGroup(filtered[shown++])
    if (shown < filtered.length) {
      more.textContent = 'Show more · ' + shown.toLocaleString() + ' of ' + filtered.length.toLocaleString()
      results.append(more)
    }
  }
  more.onclick = next
  function filterGroups() {
    const query = search.value.toLowerCase().trim()
    const review = selectedOnly.getAttribute('aria-pressed') === 'true'
    filtered = groups.filter(({ files }) =>
      (!review || files.some((f) => checked.has(f.file))) &&
      (!query || files.some((f) => f.file.toLowerCase().includes(query))))
    if (sort.value === 'copies') filtered.sort((a, b) => b.files.length - a.files.length)
    if (sort.value === 'name') {
      const names = new Map(filtered.map((g) => [g, g.files[0].file.split(/[\\/]/).pop()]))
      filtered.sort((a, b) => names.get(a).localeCompare(names.get(b)))
    }
    shown = 0
    results.replaceChildren()
    results.scrollTop = 0
    if (groups.length && !filtered.length) results.append(el('p', 'No groups match this filter.'))
    next()
  }
  search.oninput = sort.onchange = filterGroups
  selectedOnly.onclick = () => {
    selectedOnly.setAttribute('aria-pressed', selectedOnly.getAttribute('aria-pressed') !== 'true')
    search.value = ''
    filterGroups()
  }
  $('duplicateClear').onclick = () => {
    checked.clear()
    updateSelection()
    filterGroups()
  }

  opd.onDuplicateProgress((data) => {
    if (!running) return
    const { phase, done, total, count, savings } = data
    progress.max = total || 1
    progress.value = done
    status.textContent = phase + ' · ' + done.toLocaleString() + ' of ' + total.toLocaleString() +
      (count ? ' · ' + count + ' groups · ' + formatSize(savings) : '')
    for (const group of data.groups) appendGroup(group)
  })

  function busy() {
    progress.hidden = !running
    $('duplicateIntro').hidden = running || complete || !!status.textContent
    $('duplicateTools').hidden = !groups.length
    $('duplicateTools').inert = cleaning
    scope.disabled = running || cleaning
    start.hidden = running
    $('duplicateNew').hidden = !complete || cleaning
    $('duplicateStop').hidden = !running
    $('duplicateClose').textContent = running ? 'Run in background' : 'Close'
    $('duplicateClose').disabled = cleaning
    $('settings').classList.toggle('scanning', running)
    $('duplicates').querySelector('span').textContent = running ? 'View scan progress' :
      complete ? 'Review duplicates' : 'Find duplicates'
    describe()
    updateSelection()
  }

  start.onclick = async () => {
    if (running || cleaning) return
    const request = scope.value === 'folder' ? { folder: context.folder } :
      scope.value === 'asset' ? { ids: [context.selected.id] } :
      scope.value === 'pick' ? { ids: [...picked] } : {}
    clear()
    running = true
    progress.removeAttribute('value')
    busy()
    status.textContent = 'Checking indexed files…'
    try {
      const result = await opd.call('findDuplicates', request)
      running = false
      results.replaceChildren()
      if (!result) {
        status.textContent = 'Scan cancelled.'
        return
      }
      complete = true
      groups = result.groups
      const bytes = groups.reduce((sum, g) => sum + g.savings, 0)
      status.replaceChildren()
      if (groups.length) {
        const metric = (value, label) => {
          const block = el('div', '', 'duplicateMetric')
          block.append(el('b', value), el('span', label))
          return block
        }
        status.append(metric(groups.length.toLocaleString(), groups.length === 1 ? 'group' : 'groups'),
          metric(formatSize(bytes), 'potential savings'))
      } else status.append(icon('circle-check'), 'No duplicate files found.')
      const note = (result.reused ? result.reused.toLocaleString() + ' cached' : '') +
        (result.skipped ? ' · ' + result.skipped + ' skipped' : '') +
        (result.cacheError ? ' · Could not save fingerprints' : '')
      if (note) status.append(el('span', note.replace(/^ · /, ''), 'duplicateNote'))
      start.textContent = 'Scan again'
      filterGroups()
      if (!dialog.open) toast('Duplicate scan finished · ' + groups.length + ' groups. Review in Settings.')
    } catch (error) {
      results.replaceChildren()
      status.textContent = error.message.split('Error: ').pop()
    } finally {
      running = false
      busy()
    }
  }
  $('duplicateStop').onclick = () => opd.call('cancelDuplicates')
  dialog.oncancel = (event) => {
    if (cleaning) event.preventDefault()
  }

  recycle.onclick = async () => {
    if (!checked.size || cleaning || running) return
    cleaning = true
    busy()
    results.inert = true
    const summary = [...status.childNodes]
    status.textContent = 'Verifying copies before cleanup…'
    try {
      const result = await opd.call('recycleDuplicates', [...checked.keys()])
      if (!result) {
        status.replaceChildren(...summary)
        return
      }
      clear()
      status.textContent = result.moved.length + ' moved to the Recycle Bin. ' +
        (result.failed.length ? result.failed.length + ' skipped or unavailable. ' : '') + 'Scan again to update results.'
      for (const path of result.failed) results.append(el('p', path))
      if (result.moved.length) await refresh()
    } catch (error) {
      status.textContent = error.message.split('Error: ').pop()
    } finally {
      cleaning = false
      results.inert = false
      busy()
    }
  }
}
