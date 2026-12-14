import { generationPreview } from './viewer'
import { make, presets } from './generate'
import { icon } from './icons'
const $ = (id) => document.getElementById(id)
const call = opd.call
const png = async (canvas) =>
  new Uint8Array(await (await new Promise((ok) => canvas.toBlob(ok))).arrayBuffer())
function square(source, size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const side = Math.min(source.width, source.height)
  ctx.fillStyle = '#777'
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(
    source,
    (source.width - side) / 2,
    (source.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  )
  return c
}
export function setupCreator({
  workspace,
  referenceBitmap,
  selected,
  onSaved,
  downloadRoot,
  onChanged,
}) {
  const page = $('creator'),
    provider = $('provider'),
    status = $('pbrStatus')
  const source = $('pbrSource'),
    review = $('pbrReview'),
    upload = $('pbrInput')
  let original,
    selectedColor,
    files,
    worker,
    job = 0,
    loading = false,
    serial = 0
  const steps = $('createSteps').querySelectorAll('span')
  function updateSteps() {
    const index = !source.hidden ? 0 : $('materialResult').hidden ? 1 : 2
    steps.forEach((step, i) => (step.ariaCurrent = i === index ? 'step' : 'false'))
  }
  const urls = []
  const preview = generationPreview($('materialPreview'))
  let batch,
    flat = false
  const failed = []
  async function persist(output, files) {
    const result = await call('saveGeneration', {
      id: output.id,
      kind: output.kind,
      name: output.name,
      files,
    })
    output.saved = result
    onChanged()
    $('autosaveInfo').textContent = 'Saved in ' + result.dir
  }
  async function autosave(output, files) {
    try {
      await persist(output, files)
    } catch (e) {
      failed.push({ output, files })
      $('retrySave').hidden = false
      $('autosaveInfo').textContent = 'Unsaved files · ' + e.message
      throw Error('Auto-save failed. Retry save before continuing.')
    }
  }
  $('retrySave').onclick = async () => {
    $('retrySave').disabled = true
    try {
      while (failed.length) {
        const { output, files } = failed[0]
        await persist(output, files)
        failed.shift()
      }
      $('retrySave').hidden = true
      status.textContent = ''
      if (batch?.saved && Object.keys(partial).length === 6) await finishMaterial()
      updateMethod()
    } catch (e) {
      status.textContent = e.message
    } finally {
      $('retrySave').disabled = false
    }
  }
  async function renderResult() {
    $('materialFlat').querySelector('span').textContent = flat ? 'Sphere view' : 'Flat view'
    try {
      await preview.show(files, flat)
    } catch {
      status.textContent = 'Saved. The 3D preview is unavailable.'
    }
  }
  $('materialFlat').onclick = () => {
    flat = !flat
    renderResult()
  }
  async function finishMaterial() {
    files = Object.fromEntries(
      Object.entries(partial).map(([name, bytes]) => ['_' + name + '.png', bytes]),
    )
    status.textContent = ''
    $('materialResult').hidden = false
    updateSteps()
    $('generatedName').textContent = batch.saved.name
    $('materialPath').textContent = 'Saved automatically · ' + batch.saved.dir
    $('saveMaps').hidden = false
    $('materialResult').scrollIntoView({ block: 'nearest' })
    flat = false
    await renderResult()
  }
  let currentRequest, colorBatch
  opd.onGenerationRetry(({ requestId, attempt, total, seconds }) => {
    if (currentRequest?.id !== requestId || !loading) return
    status.textContent =
      currentRequest.label +
      ' · Vertex AI rate limit · Retry ' +
      attempt +
      ' of ' +
      total +
      (seconds ? ' in ' + seconds + 's' : ' now…')
  })
  async function generate(label, input) {
    const id = crypto.randomUUID()
    currentRequest = { id, label }
    status.textContent = label + '…'
    try {
      return await call('generateColor', { ...input, requestId: id })
    } finally {
      if (currentRequest?.id === id) currentRequest = null
    }
  }
  const maps = {
    Color: 'Base color',
    NormalGL: 'Normal GL',
    Roughness: 'Roughness',
    Metallic: 'Metallic',
    Height: 'Height',
    AO: 'AO',
  }
  let aiMaps = false,
    partial = {},
    cancelWorker
  function updateMethod() {
    const pending = Object.keys(maps).filter((k) => k !== 'Color' && !partial[k]).length
    $('mapLocal').setAttribute('aria-pressed', String(!aiMaps))
    $('mapCloud').setAttribute('aria-pressed', String(aiMaps))
    $('mapSettings').hidden = !aiMaps
    $('buildLabel').textContent = aiMaps
      ? files
        ? 'Regenerate AI maps'
        : pending > 0 && partial.Color
          ? 'Resume AI maps'
          : 'Generate AI maps'
      : 'Create maps locally'
    $('mapCost').textContent = aiMaps
      ? (files
          ? 'Regenerating sends your selected color map to '
          : 'Sends your selected color map to ') +
        provider.selectedOptions[0].text +
        ' for ' +
        (pending || 5) +
        ' paid request' +
        (pending === 1 ? '' : 's') +
        '. Check alignment in the preview.'
      : 'Estimate the five remaining maps from the selected color on this device. No API charges.'
  }
  function method(ai) {
    if (loading || ai === aiMaps) return
    aiMaps = ai
    clearMaps()
    status.textContent = ''
  }
  $('mapLocal').onclick = () => method(false)
  $('mapCloud').onclick = () => method(true)
  $('mapSettings').onclick = settings
  function clearMaps() {
    files = null
    batch = null
    preview.clear()
    $('materialResult').hidden = true
    updateSteps()
    $('pbrName').disabled = false
    partial = {}
    updateMethod()
    cancelWorker?.()
    worker?.terminate()
    worker = null
    $('buildMaps').disabled = false
    $('saveMaps').hidden = true
    $('pbrMaps').replaceChildren()
    for (const url of urls) URL.revokeObjectURL(url)
    urls.length = 0
  }
  function busy(on) {
    loading = on
    $('create').setAttribute('aria-busy', String(on))
    for (const el of source.querySelectorAll('button,input,select,textarea')) el.disabled = on
    for (const el of review.querySelectorAll('button,select,input[type=checkbox]')) el.disabled = on
    $('pbrName').disabled = on || !!(batch && partial.Color && !files)
    $('useOriginal').disabled = on || !original
    $('pbrStop').hidden = !on
  }
  function stop() {
    if (loading) call('stopGeneration')
    currentRequest = null
    cancelWorker?.()
    updateMethod()
    job++
    busy(false)
    if (colorBatch?.list.length) {
      if (!source.hidden) choices(colorBatch.list)
      else appendChoices(colorBatch.list, $('pbrChoices').childElementCount)
    }
  }
  function setOriginal(canvas) {
    original = canvas
    $('pbrThumb').hidden = !canvas
    $('pbrUpload').hidden = $('pbrHint').hidden = !!canvas
    const img = $('pbrThumb').querySelector('img')
    if (canvas) img.src = square(canvas, 160).toDataURL()
    else img.removeAttribute('src')
    $('pbrPrompt').placeholder = canvas
      ? 'Optional changes for AI, like “add fine cracks”'
      : 'Describe a surface, like weathered copper with pale turquoise patina…'
    $('useOriginal').disabled = !canvas
    status.textContent = ''
  }
  async function add(file) {
    if (!file || loading) return
    const ticket = ++serial
    try {
      const image = await referenceBitmap(file, new AbortController().signal)
      if (ticket === serial && !loading)
        setOriginal(square(image, Math.min(2048, Math.min(image.width, image.height))))
      image.close()
    } catch {
      status.textContent = 'Could not read the image. Try a different reference.'
    }
  }
  const samples = ['#d9cbb4', '#33776e', '#999da1', '#945031']
  async function sample(kind, color) {
    const data = (await make(kind, color))['_Color.png']
    return new File([data], presets[kind] + '.png')
  }
  function showSamples() {
    if ($('pbrSamples').childElementCount) return
    samples.forEach((color, i) => {
      const button = document.createElement('button')
      button.title = presets[i + 4]
      button.setAttribute('aria-label', button.title)
      button.style.backgroundColor = color
      button.onclick = async () => {
        $('pbrMetal').value = i === 2 ? '1' : '0'
        await add(await sample(i + 4, color))
      }
      $('pbrSamples').append(button)
      setTimeout(async () => {
        const img = await createImageBitmap(await sample(i + 4, color))
        button.append(square(img, 80))
        img.close()
      }, i * 80)
    })
  }
  function cost() {
    const n = +$('pbrCount').value
    $('pbrCost').textContent =
      'Generate colors sends your prompt and any attached image to ' +
      provider.selectedOptions[0].text +
      ' (' +
      n +
      ' paid request' +
      (n === 1 ? '' : 's') +
      '). Use original skips this step.'
  }
  provider.value = localStorage.getItem('pbrProvider') || 'vertex'
  provider.onchange = () => {
    localStorage.setItem('pbrProvider', provider.value)
    cost()
  }
  $('pbrCount').onchange = cost
  cost()
  $('create').onclick = () => {
    if (!failed.length && !batch?.saved && !colorBatch?.saved)
      $('autosaveInfo').textContent = 'Auto-save · ' + downloadRoot() + '\\Generated'
    workspace('create')
    updateSteps()
    $('pbrSelected').hidden =
      !['Material', 'Image'].includes(selected()?.type) ||
      !(selected()?.maps.color || selected()?.maps.source)
    busy(loading)
    showSamples()
  }
  $('pbrUpload').onclick = () => upload.click()
  upload.onchange = () => {
    add(upload.files[0])
    upload.value = ''
  }
  $('pbrClear').onclick = () => {
    serial++
    setOriginal(null)
  }
  $('pbrSelected').onclick = async () => {
    const a = selected(),
      role = a.maps.color ? 'color' : 'source'
    try {
      const response = await fetch('asset-data://' + a.id + '/' + role)
      await add(new File([await response.blob()], a.maps[role]))
    } catch {
      status.textContent = 'Reference unavailable.'
    }
  }
  page.ondragover = (e) => {
    e.preventDefault()
    if (!loading && !source.hidden) $('pbrDrop').classList.add('over')
  }
  page.ondragleave = (e) => {
    if (!page.contains(e.relatedTarget)) $('pbrDrop').classList.remove('over')
  }
  page.ondrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    $('pbrDrop').classList.remove('over')
    if (!source.hidden) add(e.dataTransfer.files[0])
  }
  window.addEventListener('paste', (e) => {
    if (
      !page.hidden &&
      !document.querySelector('dialog[open]') &&
      !source.hidden &&
      e.clipboardData.files.length
    ) {
      e.preventDefault()
      add(e.clipboardData.files[0])
    }
  })
  async function settings() {
    const config = await call('providerStatus', provider.value)
    if (page.hidden) return
    const cloud = provider.value === 'vertex'
    $('providerTitle').textContent = provider.selectedOptions[0].text + ' settings'
    $('cloudFields').hidden = !cloud
    $('keyField').hidden = cloud
    $('forgetKey').hidden = !config.saved
    $('authHelp').textContent = cloud
      ? 'Use a Google Cloud project with Vertex AI enabled and billing active. Sign in using gcloud auth application-default login. For an API key, choose Vertex Express instead.'
      : 'Use a key issued by this provider. Saved keys are encrypted for your Windows account and stay outside the library.'
    $('cloudProject').value = config.project
    $('cloudLocation').value = config.location
    $('modelName').value = config.model
    $('providerKey').value = ''
    $('providerKey').placeholder = config.saved
      ? 'Saved · leave blank to keep'
      : config.environment
        ? 'Using environment variable'
        : 'Paste API key'
    $('authError').textContent = ''
    $('credentials').showModal()
  }
  $('providerSettings').onclick = settings
  $('credentials').onclose = () => ($('providerKey').value = '')
  $('authCancel').onclick = () => $('credentials').close()
  async function saveSettings(forget) {
    try {
      if (!forget && provider.value !== 'vertex' && !$('providerKey').value.trim()) {
        const state = await call('providerStatus', provider.value)
        if (!state.saved && !state.environment) throw Error('Enter the provider API key.')
      }
      await call('saveProvider', {
        provider: provider.value,
        model: $('modelName').value.trim(),
        project: $('cloudProject').value.trim(),
        location: $('cloudLocation').value.trim(),
        key: $('providerKey').value.trim(),
        forget,
      })
      $('credentials').close()
      status.textContent = forget ? 'Stored key removed.' : 'Provider settings saved.'
    } catch (e) {
      $('authError').textContent = e.message
    }
  }
  $('authSave').onclick = () => saveSettings(false)
  $('forgetKey').onclick = () => saveSettings(true)
  function choices(list) {
    aiMaps = false
    clearMaps()
    source.hidden = true
    review.hidden = false
    updateSteps()
    $('pbrChoices').replaceChildren()
    appendChoices(list, 0)
  }
  function appendChoices(list, start) {
    const remaining = colorBatch ? colorBatch.n - list.length : 0
    $('resumeColors').hidden = !remaining
    $('resumeColors').textContent = 'Resume colors (' + remaining + ')'
    $('choiceCount').textContent = list.length === 1 ? '1 color map' : list.length + ' color maps'
    list.forEach((canvas, i) => {
      if (i < start) return
      const b = document.createElement('button')
      b.setAttribute('aria-label', 'Color map ' + (i + 1))
      b.append(square(canvas, 320), icon('check'))
      b.onclick = () => {
        if (selectedColor === canvas && b.getAttribute('aria-pressed') === 'true') return
        clearMaps()
        selectedColor = canvas
        for (const el of $('pbrChoices').children) el.setAttribute('aria-pressed', String(el === b))
      }
      $('pbrChoices').append(b)
      if (!i) b.click()
    })
  }
  $('pbrBack').onclick = () => {
    colorBatch = null
    clearMaps()
    review.hidden = true
    source.hidden = false
    updateSteps()
    status.textContent = ''
  }
  $('useOriginal').onclick = () => {
    if (original) {
      colorBatch = null
      status.textContent = ''
      choices([original])
    }
  }
  $('pbrStop').onclick = () => {
    stop()
    status.textContent =
      !source.hidden || aiMaps ? 'Stopped. Submitted requests may still be billed.' : 'Stopped.'
  }
  $('pbrAI').onclick = () => generateColors(false)
  $('resumeColors').onclick = () => generateColors(true)
  async function generateColors(resume) {
    if (failed.length) {
      status.textContent = 'Retry save before generating more colors.'
      return
    }
    const prompt = $('pbrPrompt').value.trim()
    if (!prompt && !original) {
      status.textContent = 'Add a reference or describe a material.'
      return
    }
    serial++
    const ticket = ++job
    if (!resume)
      colorBatch = { id: crypto.randomUUID(), kind: 'Colors', list: [], n: +$('pbrCount').value }
    const output = colorBatch
    const { list, n } = output
    const start = list.length
    busy(true)
    try {
      const config = await call('providerStatus', provider.value)
      if (ticket !== job) return
      if (provider.value === 'vertex' ? !config.project : !config.saved && !config.environment) {
        status.textContent = 'Set up your provider, then click Generate colors.'
        await settings()
        return
      }
      const reference = original ? await png(square(original, 1024)) : null
      for (let i = start; i < n; i++) {
        if (ticket !== job) return
        const bytes = await generate('Generating color map ' + (i + 1) + ' of ' + n, {
          provider: provider.value,
          reference,
          prompt,
          variant: i,
        })
        if (ticket !== job) return
        const bitmap = await createImageBitmap(new Blob([bytes]))
        if (ticket !== job) {
          bitmap.close()
          return
        }
        list.push(square(bitmap, Math.min(2048, bitmap.width, bitmap.height)))
        bitmap.close()
        await autosave(output, { [' ' + (i + 1) + '.png']: await png(list[i]) })
      }
      if (ticket === job) status.textContent = ''
    } catch (e) {
      if (ticket === job) status.textContent = e.message.replace(/^.*?Error: /, '')
    } finally {
      if (ticket === job) {
        busy(false)
        if (resume) appendChoices(list, start)
        else if (list.length) choices(list)
      }
    }
  }
  for (const el of review.querySelectorAll('select,input[type=checkbox]'))
    el.onchange = () => {
      clearMaps()
      status.textContent = ''
    }
  function processMap(canvas, map) {
    return new Promise((resolve, reject) => {
      const n = +$('pbrSize').value
      const pixels = square(canvas, n).getContext('2d').getImageData(0, 0, n, n).data
      worker = new Worker('./pbr-worker.js')
      function finish(error, data) {
        worker.terminate()
        worker = cancelWorker = null
        if (error) reject(Error(error))
        else resolve(data)
      }
      cancelWorker = () => finish('Stopped.')
      worker.onerror = () => finish('Map generation failed.')
      worker.onmessage = ({ data }) => finish(data.error, data.files)
      worker.postMessage(
        {
          map,
          pixels,
          n,
          metal: +$('pbrMetal').value,
          finish: +$('pbrFinish').value,
          relief: +$('pbrRelief').value,
          tile: $('pbrTile').checked,
        },
        [pixels.buffer],
      )
    })
  }
  function previewMap(key, bytes) {
    partial[key] = bytes
    const img = new Image()
    img.src = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
    urls.push(img.src)
    const tile = document.createElement('div')
    tile.append(img, maps[key])
    $('pbrMaps').append(tile)
  }
  async function buildAI(ticket) {
    const config = await call('providerStatus', provider.value)
    if (ticket !== job) return
    if (provider.value === 'vertex' ? !config.project : !config.saved && !config.environment) {
      status.textContent = 'Set up your provider, then click Generate AI maps.'
      await settings()
      return
    }
    if (!partial.Color) {
      const result = await processMap(selectedColor, 'Color')
      if (ticket !== job) return
      previewMap('Color', result['_Color.png'])
      await autosave(batch, result)
      if (ticket !== job) return
    }
    const base = await createImageBitmap(new Blob([partial.Color]))
    const reference = await png(square(base, 1024))
    base.close()
    const surface = $('pbrMetal').selectedOptions[0].text
    const finish = $('pbrFinish').selectedOptions[0].text
    const relief = $('pbrRelief').selectedOptions[0].text
    const prompt = 'Surface: ' + surface + '. Finish: ' + finish + '. Depth: ' + relief + '.'
    const roles = Object.keys(maps).slice(1)
    for (const [i, map] of roles.entries()) {
      if (ticket !== job) return
      if (partial[map]) continue
      const bytes = await generate('Generating ' + maps[map] + ' · ' + (i + 1) + ' of 5', {
        provider: provider.value,
        reference,
        prompt,
        map,
      })
      if (ticket !== job) return
      const bitmap = await createImageBitmap(new Blob([bytes]))
      try {
        if (ticket !== job) return
        const result = await processMap(bitmap, map)
        if (ticket !== job) return
        previewMap(map, result['_' + map + '.png'])
        await autosave(batch, result)
      } finally {
        bitmap.close()
      }
    }
  }
  $('buildMaps').onclick = async () => {
    if (loading) return
    if (failed.length) {
      status.textContent = 'Retry save before generating more maps.'
      return
    }
    if (!aiMaps || files) clearMaps()
    batch ??= { id: crypto.randomUUID(), kind: 'Materials', name: $('pbrName').value.trim() }
    const ticket = ++job
    busy(true)
    status.textContent = aiMaps ? 'Preparing selected color…' : 'Building maps locally…'
    $('pbrStop').scrollIntoView({ block: 'nearest' })
    try {
      if (aiMaps) await buildAI(ticket)
      else {
        const result = await processMap(selectedColor)
        if (ticket !== job) return
        for (const key of Object.keys(maps)) previewMap(key, result['_' + key + '.png'])
        await autosave(batch, result)
      }
      if (ticket !== job || Object.keys(partial).length !== 6) return
      await finishMaterial()
    } catch (e) {
      if (ticket === job) status.textContent = e.message.replace(/^.*?Error: /, '')
    } finally {
      if (ticket === job) {
        busy(false)
        updateMethod()
      }
    }
  }
  $('saveMaps').onclick = async () => {
    await onSaved(batch.saved)
  }
}
