const { nativeImage, app } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const fsSync = require('node:fs')
const os = require('node:os')
const { Worker } = require('node:worker_threads')

const base = path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'vision')
const labels = require(path.join(base, 'labels.json'))
const ortPath = app.isPackaged
  ? path.join(base, 'runtime/node_modules/onnxruntime-node')
  : require.resolve('onnxruntime-node')
const ort = require(ortPath)
const workerSource = fsSync.readFileSync(path.join(__dirname, 'vision-worker.cjs'), 'utf8')
const clipModelPath = path.join(base, 'clip.onnx')

// Precompute LUTs for BGRA -> normalized planar RGB conversion.
const means = [0.48145466, 0.4578275, 0.40821073]
const stds = [0.26862954, 0.26130258, 0.27577711]
const lutR = new Float32Array(256)
const lutG = new Float32Array(256)
const lutB = new Float32Array(256)
for (let i = 0; i < 256; i++) {
  lutR[i] = (i / 255 - means[0]) / stds[0]
  lutG[i] = (i / 255 - means[1]) / stds[1]
  lutB[i] = (i / 255 - means[2]) / stds[2]
}

let textModel, tokenizer, online, index, imageIndex

async function describe(text) {
  if (!tokenizer) {
    const { Tokenizer } = require(
      app.isPackaged
        ? path.join(base, 'runtime/node_modules/@huggingface/tokenizers')
        : '@huggingface/tokenizers',
    )
    tokenizer = new Tokenizer(
      require(path.join(base, 'tokenizer.json')),
      require(path.join(base, 'tokenizer_config.json')),
    )
  }
  const ids = tokenizer.encode(text.slice(0, 512)).ids.slice(0, 77)
  ids[ids.length - 1] = 49407
  textModel ??= ort.InferenceSession.create(path.join(base, 'text.onnx'), {
    executionProviders: ['cpu'],
    intraOpNumThreads: 3,
  })
  const tensor = new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length])
  const vector = (await (await textModel).run({ input_ids: tensor })).text_embeds.data
  const length = Math.sqrt(dot(vector, vector))
  return vector.map((x) => x / length)
}

function dot(x, y) {
  let score = 0
  for (let i = 0; i < x.length; i++) score += x[i] * y[i]
  return score
}

function dotAt(query, flat, offset) {
  let score = 0
  for (let i = 0; i < 512; i++) score += query[i] * flat[offset + i]
  return score
}

const IMAGE_PIXELS = 224 * 224
const IMAGE_FLOATS = IMAGE_PIXELS * 3

function preprocess(file) {
  const img =
    typeof file === 'string'
      ? nativeImage.createFromPath(file)
      : nativeImage.createFromBuffer(Buffer.from(file))
  if (img.isEmpty()) throw Error('Missing preview')
  const pixels = img.resize({ width: 224, height: 224, quality: 'good' }).toBitmap()
  const input = new Float32Array(IMAGE_FLOATS)
  const gOff = IMAGE_PIXELS
  const bOff = IMAGE_PIXELS * 2
  // Electron's Windows bitmap stores BGRA. CLIP expects planar RGB.
  for (let i = 0, p = 0; i < IMAGE_PIXELS; i++, p += 4) {
    input[bOff + i] = lutB[pixels[p]]
    input[gOff + i] = lutG[pixels[p + 1]]
    input[i] = lutR[pixels[p + 2]]
  }
  return input
}

// Parallel batched ONNX worker pool with lazy scale-up and idle scale-down.
const maxWorkers = Math.min(4, Math.max(1, Math.floor(os.cpus().length / 4)))
const threadsPerWorker = maxWorkers > 1 ? 2 : 3
const MAX_BATCH = 8
const workers = []
const embedQueue = []
let workerJobId = 0
let flushTimer = null

function spawnWorker() {
  const w = new Worker(workerSource, {
    eval: true,
    workerData: { ortPath, modelPath: clipModelPath, threads: threadsPerWorker },
  })
  w.unref()
  const slot = { worker: w, busy: false, pending: null, idleTimer: null }
  w.on('message', ({ id, vectors, error }) => {
    const job = slot.pending
    if (!job || job.id !== id) return
    slot.pending = null
    slot.busy = false
    if (error) {
      const err = Error(error)
      for (const item of job.items) item.reject(err)
    } else {
      for (let i = 0; i < job.items.length; i++) {
        job.items[i].resolve(vectors.slice(i * 512, (i + 1) * 512))
      }
    }
    scheduleWorkers()
  })
  w.on('error', (err) => {
    const idx = workers.indexOf(slot)
    if (idx >= 0) workers.splice(idx, 1)
    if (slot.pending) {
      for (const item of slot.pending.items) item.reject(err)
      slot.pending = null
    }
    scheduleWorkers()
  })
  w.on('exit', () => {
    clearTimeout(slot.idleTimer)
    const idx = workers.indexOf(slot)
    if (idx >= 0) workers.splice(idx, 1)
    if (slot.pending) {
      const err = Error('CLIP worker exited unexpectedly')
      for (const item of slot.pending.items) item.reject(err)
      slot.pending = null
    }
  })
  workers.push(slot)
  return slot
}

function scheduleWorkers() {
  if (!embedQueue.length) {
    // Reclaim extra workers after 45s idle; keep worker 0 warm.
    for (let i = 1; i < workers.length; i++) {
      const slot = workers[i]
      if (!slot.busy && !slot.idleTimer) {
        slot.idleTimer = setTimeout(() => {
          if (!slot.busy && !embedQueue.length) {
            const idx = workers.indexOf(slot)
            if (idx > 0) {
              workers.splice(idx, 1)
              slot.worker.terminate()
            }
          }
          slot.idleTimer = null
        }, 45000)
        slot.idleTimer.unref()
      }
    }
    return
  }
  // Lazily scale up worker count when a real indexing backlog builds up.
  const desired =
    embedQueue.length >= 24 ? maxWorkers : embedQueue.length >= 12 ? Math.min(2, maxWorkers) : 1
  while (workers.length < desired) spawnWorker()

  for (const slot of workers) {
    if (slot.busy || !embedQueue.length) continue
    clearTimeout(slot.idleTimer)
    slot.idleTimer = null
    const items = embedQueue.splice(0, MAX_BATCH)
    const batch = items.length
    let input
    if (batch === 1) {
      input = items[0].tensor
    } else {
      input = new Float32Array(batch * IMAGE_FLOATS)
      for (let i = 0; i < batch; i++) input.set(items[i].tensor, i * IMAGE_FLOATS)
    }
    const id = ++workerJobId
    slot.busy = true
    slot.pending = { id, items }
    slot.worker.postMessage({ id, batch, input }, [input.buffer])
  }
}

async function embed(file) {
  const tensor = preprocess(file)
  return await new Promise((resolve, reject) => {
    embedQueue.push({ tensor, resolve, reject })
    if (embedQueue.length >= MAX_BATCH) {
      clearTimeout(flushTimer)
      flushTimer = null
      scheduleWorkers()
    } else if (!flushTimer) {
      // Short micro-batch window lets concurrent classify IPC calls coalesce into a batch.
      flushTimer = setTimeout(() => {
        flushTimer = null
        scheduleWorkers()
      }, 4)
    }
  })
}

function close() {
  clearTimeout(flushTimer)
  flushTimer = null
  for (const slot of workers.splice(0)) {
    clearTimeout(slot.idleTimer)
    slot.worker.terminate()
  }
}

// Packed binary embedding store: fixed 2080-byte records = [32B ascii key][2048B float32x512].
const RECORD_BYTES = 32 + 2048
const vectorFile = (file) => file + '.clip'
const keyOf = (file) => {
  const baseName = path.basename(file)
  return baseName.endsWith('.jpg') && baseName.length === 36 ? baseName.slice(0, 32) : null
}

const recentlyUsed = new Map()
const packed = new Map()
let storePath = null
let storeLoaded = null
let writeQueue = Promise.resolve()

function remember(file, vector) {
  if (recentlyUsed.size >= 32000) recentlyUsed.delete(recentlyUsed.keys().next().value)
  recentlyUsed.set(file, vector)
  return vector
}

async function loadStore(cacheDir) {
  const target = path.join(cacheDir, 'embeddings.pak')
  if (storePath === target && storeLoaded) return storeLoaded
  storePath = target
  packed.clear()
  storeLoaded = (async () => {
    try {
      const data = await fs.readFile(target)
      const count = Math.floor(data.length / RECORD_BYTES)
      for (let i = 0; i < count; i++) {
        const start = i * RECORD_BYTES
        const key = data.toString('ascii', start, start + 32)
        const vec = new Float32Array(
          data.buffer.slice(data.byteOffset + start + 32, data.byteOffset + start + RECORD_BYTES),
        )
        packed.set(key, vec)
      }
    } catch (e) {
      if (e.code !== 'ENOENT') console.warn('Unable to read embedding store', e.message)
    }
  })()
  return storeLoaded
}

function hasVector(key) {
  return packed.has(key)
}

function appendPacked(cacheDir, key, vector) {
  if (!key || key.length !== 32) return Promise.resolve()
  const target = storePath || path.join(cacheDir, 'embeddings.pak')
  storePath = target
  packed.set(key, vector)
  const record = Buffer.allocUnsafe(RECORD_BYTES)
  record.write(key, 0, 32, 'ascii')
  Buffer.from(vector.buffer, vector.byteOffset, 2048).copy(record, 32)
  const op = writeQueue.then(() => fs.appendFile(target, record))
  writeQueue = op.catch(() => {})
  return op
}

async function read(file) {
  const key = keyOf(file)
  if (key && packed.has(key)) return packed.get(key)
  if (recentlyUsed.has(file)) return recentlyUsed.get(file)
  const data = await fs.readFile(vectorFile(file))
  if (data.length !== 2048) throw Error('Invalid image embedding')
  const vec = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
  if (key) appendPacked(path.dirname(file), key, vec).catch(() => {})
  return remember(file, vec)
}

async function classify(file, type, color) {
  const vector = await embed(color || file).catch((err) => {
    if (!color) throw err
    return embed(file)
  })
  const key = keyOf(file)
  if (key) await appendPacked(path.dirname(file), key, vector)
  else await fs.writeFile(vectorFile(file), Buffer.from(vector.buffer, vector.byteOffset, 2048))
  remember(file, vector)
  const choices = labels[type] || Object.assign({}, ...Object.values(labels))
  const ranking = Object.entries(choices)
    .map(([name, v]) => [name, dot(v, vector)])
    .sort((a, b) => b[1] - a[1])
  const [name, score] = ranking[0]
  const confidence = 1 / ranking.reduce((sum, [, s]) => sum + Math.exp((s - score) * 100), 0)
  if (process.env.OPD_TEST && !process.env.OPD_BENCH)
    console.log(type, name, score.toFixed(3), confidence.toFixed(2))
  if (confidence < (type === 'Model' ? 0.5 : 0.34) || score < 0.185) return []
  return [name]
}

async function search({ source, photo, text }, entries) {
  if (entries.length) await loadStore(path.dirname(entries[0][1]))
  else if (source) await loadStore(path.dirname(source))
  const query = source ? await read(source) : photo ? await embed(photo) : await describe(text)
  const scored = []
  const missing = []
  for (const [id, file] of entries) {
    const key = keyOf(file)
    const cached = (key && packed.get(key)) || recentlyUsed.get(file)
    if (cached) scored.push([id, dot(query, cached)])
    else missing.push([id, file])
  }
  for (let i = 0; i < missing.length; i += 32) {
    await Promise.all(
      missing.slice(i, i + 32).map(async ([id, file]) => {
        try {
          scored.push([id, dot(query, await read(file))])
        } catch {
          /* not indexed yet */
        }
      }),
    )
  }
  const local = scored.sort((a, b) => b[1] - a[1]).map(([id]) => id)
  online ??= require(path.join(base, 'online.json'))
  if (!index) {
    const data = await fs.readFile(path.join(base, 'online.bin'))
    if (data.byteLength !== online.length * 512 * 4) throw Error('Catalog index is incomplete')
    index = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
  }
  if (!imageIndex) {
    try {
      const data = await fs.readFile(path.join(base, 'online-images.bin'))
      if (data.byteLength === online.length * 512 * 4)
        imageIndex = new Float32Array(
          data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
        )
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  const words =
    text
      ?.toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 2) || []
  const remote = online
    .map((row, i) => {
      const haystack = (row._haystack ??= (row.name + ' ' + row.tags).toLowerCase())
      let hits = 0
      for (const w of words) if (haystack.includes(w)) hits++
      const bonus = hits * 0.05
      const off = i * 512
      const description = dotAt(query, index, off)
      const visual = imageIndex ? dotAt(query, imageIndex, off) : 0
      const score = text
        ? description * 0.6 + visual + bonus
        : imageIndex
          ? visual + description * 0.38
          : description * 2
      return [i, score]
    })
    .sort((a, b) => b[1] - a[1])
    .slice(0, 80)
    .map(([i]) => online[i])
  return { local, remote, total: online.length }
}

module.exports = { classify, search, vectorFile, loadStore, hasVector, close }
