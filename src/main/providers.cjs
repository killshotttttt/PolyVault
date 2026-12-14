const defaults = {
  vertex: 'gemini-3.1-flash-image',
  express: 'gemini-3.1-flash-image',
  gemini: 'gemini-3.1-flash-image',
  openai: 'gpt-image-2',
  router: 'google/gemini-3.1-flash-image',
}
const variables = {
  express: 'VERTEX_API_KEY',
  gemini: 'GEMINI_API_KEY',
  openai: 'OPENAI_API_KEY',
  router: 'OPENROUTER_API_KEY',
}
function validate(provider, model, project, location) {
  if (
    !Object.hasOwn(defaults, provider) ||
    !/^[a-zA-Z0-9._-]{1,100}(\/[a-zA-Z0-9._-]{1,100})?$/.test(model) ||
    model.includes('..')
  )
    throw Error('Choose an image model ID.')
  if (
    provider === 'vertex' &&
    (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$|^\d{6,20}$/.test(project) ||
      !/^global$|^[a-z]+-[a-z]+[0-9]+$/.test(location))
  )
    throw Error('Enter your Google Cloud project ID and region, or use global.')
}
const mapInstructions = {
  NormalGL:
    'OpenGL tangent-space normal map (+Y up). Encode signed unit vectors as RGB. Neutral flat areas are (128,128,255), with variations in red and green for surface slopes.',
  Roughness:
    'Grayscale perceptual roughness map. White is rough, black is smooth. Vary with the underlying materials, wear and polish, not brightness.',
  Metallic:
    'Grayscale metalness mask. Bare conductive metal is white. Dielectric surfaces, paint, rust, dust and stone are black. Prefer binary values except at transitions.',
  Height:
    'Grayscale displacement height map. Raised features are bright, recesses dark. Preserve both broad relief and fine detail.',
  AO: 'Grayscale ambient occlusion map. Exposed surfaces are white. Only crevices and contact areas darken. No directional shadows.',
}
const retrySeconds = [30, 60, 120]
const timers = require('node:timers/promises')
function retryDelay(response, index) {
  const value = response.headers?.get('retry-after')?.trim()
  const server = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now()
  return Math.max(retrySeconds[index] * 1000, Number.isFinite(server) ? server : 0)
}

async function generateImage(
  { provider, model, project, location, key, prompt, reference, variant, map },
  signal,
  send = fetch,
  onRetry = () => {},
) {
  validate(provider, model, project, location)
  if (!key) throw Error('Configure credentials in Provider settings.')
  if (typeof prompt !== 'string' || prompt.length > 4000 || (!prompt.trim() && !reference))
    throw Error('Describe a material or add a reference.')
  if (reference && (!(reference instanceof Uint8Array) || reference.length > 8 * 1024 * 1024))
    throw Error('Invalid reference image.')
  const image = reference && Buffer.from(reference).toString('base64')
  if (map && (!Object.hasOwn(mapInstructions, map) || !image))
    throw Error('Select a base color before generating maps.')
  const instruction = map
    ? [
        'Convert this exact albedo texture into ONE technical PBR map for the same material.',
        mapInstructions[map],
        'Match the original UV layout pixel for pixel. Preserve scale, orientation and every feature. Square, tileable, edge to edge. No new patterns, labels, borders, lighting, perspective or material renders.',
        prompt,
      ].join(' ')
    : [
        'Create exactly one square tileable PBR base color map. Flat orthographic view of the surface, edge to edge, even diffuse light, no highlights, shadows, perspective, objects, borders, text or collage.',
        image ? 'Extract the material from the reference and apply the requested modifications.' : '',
        'Material request: ' + prompt,
        [
          '',
          'Vary the pattern and distribution.',
          'Try finer details and natural variation.',
          'Try a larger pattern scale.',
          'Explore subtle tonal variation.',
          'Explore irregular spacing and organic details.',
          'Use a denser distribution of surface details.',
          'Use a calmer, more uniform arrangement.',
        ][variant],
      ].join(' ')
  const headers = { 'Content-Type': 'application/json' }
  let url, body, extract
  if (provider === 'openai') {
    headers.Authorization = 'Bearer ' + key
    url = 'https://api.openai.com/v1/images/' + (image ? 'edits' : 'generations')
    const options = { model, prompt: instruction, size: '1024x1024' }
    if (image) {
      delete headers['Content-Type']
      body = new FormData()
      for (const [k, v] of Object.entries(options)) body.append(k, v)
      body.append('image[]', new Blob([reference], { type: 'image/png' }), 'reference.png')
    } else body = JSON.stringify(options)
    extract = (r) => r.data?.[0]?.b64_json
  } else if (provider === 'router') {
    url = 'https://openrouter.ai/api/v1/chat/completions'
    headers.Authorization = 'Bearer ' + key
    const content = [{ type: 'text', text: instruction }]
    if (image) content.push({ type: 'image_url', image_url: { url: 'data:image/png;base64,' + image } })
    body = JSON.stringify({
      model,
      modalities: ['image', 'text'],
      messages: [{ role: 'user', content }],
    })
    extract = (r) => r.choices?.[0]?.message?.images?.[0]?.image_url?.url?.split(',')[1]
  } else {
    let base = 'https://aiplatform.googleapis.com/v1/publishers/google/models/'
    if (provider === 'vertex') {
      headers.Authorization = 'Bearer ' + key
      const prefix = location === 'global' ? '' : location + '-'
      base =
        'https://' +
        prefix +
        'aiplatform.googleapis.com/v1/projects/' +
        project +
        '/locations/' +
        location +
        '/publishers/google/models/'
    } else {
      headers['x-goog-api-key'] = key
      if (provider === 'gemini') base = 'https://generativelanguage.googleapis.com/v1beta/models/'
    }
    url = base + encodeURIComponent(model) + ':generateContent'
    const parts = [{ text: instruction }]
    if (image) parts.push({ inlineData: { mimeType: 'image/png', data: image } })
    body = JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } },
    })
    extract = (r) =>
      r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.mimeType?.startsWith('image/'))
        ?.inlineData.data
  }
  // Only a definite rate-limit rejection is safe to replay. A network failure
  // or an unreadable success could already have incurred a charge.
  let response
  for (let index = 0; ; index++) {
    signal.throwIfAborted()
    response = await send(url, {
      headers,
      body,
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
    })
    if (response.status !== 429 || !['vertex', 'express'].includes(provider)) break
    await response.body?.cancel()
    if (index === retrySeconds.length)
      throw Error('Vertex AI is still rate limited after 3 retries. Resume later.')
    const until = Date.now() + retryDelay(response, index)
    for (;;) {
      signal.throwIfAborted()
      const remaining = Math.max(0, until - Date.now())
      onRetry({ attempt: index + 1, total: retrySeconds.length, seconds: Math.ceil(remaining / 1000) })
      if (!remaining) break
      await timers.setTimeout(Math.min(1000, remaining), undefined, { signal })
    }
  }
  if (!response.ok)
    throw Error(
      {
        400: 'Check the image model and supported inputs.',
        401: 'Check your credentials.',
        403: 'Check project permissions and billing.',
        404: 'Check the model ID and region.',
        429: 'Provider limit reached. Check quota or try later.',
      }[response.status] || 'Provider request failed (' + response.status + ').',
    )
  const encoded = extract(await response.json())
  if (!encoded || encoded.length > 40 * 1024 * 1024)
    throw Error('No usable image returned. Try another prompt or image model.')
  return Buffer.from(encoded, 'base64')
}

function providerActions({ safeStorage, file, read, write, onRetry }) {
  let running
  const settings = read(file, {})
  function status(provider) {
    if (!Object.hasOwn(defaults, provider)) throw Error('Unknown provider')
    const entry = settings[provider] || {}
    return {
      model: entry.model || defaults[provider],
      project: entry.project || process.env.GOOGLE_CLOUD_PROJECT || '',
      location: entry.location || 'global',
      saved: !!entry.secret,
      environment: !!process.env[variables[provider]],
    }
  }
  return {
    providerStatus: status,
    saveProvider({ provider, model, project, location, key, forget }) {
      validate(provider, model, project, location)
      let secret = settings[provider]?.secret
      if (forget) secret = undefined
      else if (key && provider !== 'vertex') {
        if (!safeStorage.isEncryptionAvailable())
          throw Error('System encryption unavailable. Use an environment variable.')
        secret = safeStorage.encryptString(key).toString('base64')
      }
      const entry = { model, project, location, secret }
      write(file, { ...settings, [provider]: entry })
      settings[provider] = entry
      return status(provider)
    },
    stopGeneration() {
      running?.abort()
    },
    async generateColor({ provider, prompt, reference, variant, map, requestId }) {
      if (running) throw Error('Generation already running.')
      const info = status(provider)
      validate(provider, info.model, info.project, info.location)
      const job = (running = new AbortController())
      try {
        let key
        if (provider === 'vertex') {
          const { GoogleAuth } = require('google-auth-library')
          try {
            key = await new GoogleAuth({
              scopes: ['https://www.googleapis.com/auth/cloud-platform'],
            }).getAccessToken()
          } catch {
            throw Error(
              'Vertex AI needs Application Default Credentials. Run gcloud auth application-default login or select Vertex Express.',
            )
          }
        } else {
          const encrypted = settings[provider]?.secret
          key = encrypted
            ? safeStorage.decryptString(Buffer.from(encrypted, 'base64'))
            : process.env[variables[provider]]
        }
        return await generateImage(
          { ...info, provider, key, prompt, reference, variant, map },
          job.signal,
          fetch,
          (progress) => onRetry?.({ requestId, ...progress }),
        )
      } finally {
        running = null
      }
    },
  }
}
module.exports = { providerActions, generateImage, defaults }
