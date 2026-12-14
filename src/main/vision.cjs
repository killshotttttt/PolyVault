const { nativeImage, app } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const base = path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'vision')
const labels = require(path.join(base, 'labels.json'))
const ort = require(
  app.isPackaged ? path.join(base, 'runtime/node_modules/onnxruntime-node') : 'onnxruntime-node',
)
let model, textModel, tokenizer, online, index, imageIndex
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
async function embed(file) {
  const img =
    typeof file === 'string'
      ? nativeImage.createFromPath(file)
      : nativeImage.createFromBuffer(Buffer.from(file))
  if (img.isEmpty()) throw Error('Missing preview')
  const pixels = img.resize({ width: 224, height: 224, quality: 'best' }).toBitmap()
  const size = 224 * 224,
    input = new Float32Array(size * 3)
  const means = [0.48145466, 0.4578275, 0.40821073],
    stds = [0.26862954, 0.26130258, 0.27577711]
  // Electron's Windows bitmap stores blue before red. CLIP expects planar RGB.
  for (let channel = 0; channel < 3; channel++) {
    for (let i = 0; i < size; i++)
      input[channel * size + i] = (pixels[4 * i + 2 - channel] / 255 - means[channel]) / stds[channel]
  }
  model ??= ort.InferenceSession.create(path.join(base, 'clip.onnx'), {
    executionProviders: ['cpu'],
    intraOpNumThreads: 3,
  })
  const output = await (
    await model
  ).run({ pixel_values: new ort.Tensor('float32', input, [1, 3, 224, 224]) })
  const vector = output.image_embeds.data
  const length = Math.sqrt(dot(vector, vector))
  return vector.map((x) => x / length)
}
const vectorFile = (file) => file + '.clip'
const recentlyUsed = new Map()
function remember(file, vector) {
  if (recentlyUsed.size >= 32000) recentlyUsed.delete(recentlyUsed.keys().next().value)
  recentlyUsed.set(file, vector)
  return vector
}
async function read(file) {
  if (recentlyUsed.has(file)) return recentlyUsed.get(file)
  const data = await fs.readFile(vectorFile(file))
  if (data.length !== 2048) throw Error('Invalid image embedding')
  return remember(
    file,
    new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)),
  )
}
async function classify(file, type, color) {
  const vector = await embed(color || file).catch((err) => {
    if (!color) throw err
    return embed(file)
  })
  await fs.writeFile(vectorFile(file), Buffer.from(vector.buffer))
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
  const query = source ? await read(source) : photo ? await embed(photo) : await describe(text)
  const scored = []
  for (let i = 0; i < entries.length; i += 32) {
    await Promise.all(
      entries.slice(i, i + 32).map(async ([id, file]) => {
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
      const haystack = (row.name + ' ' + row.tags).toLowerCase()
      const bonus = words.filter((w) => haystack.includes(w)).length * 0.05
      const description = dot(query, index.subarray(i * 512, i * 512 + 512))
      const visual = imageIndex && dot(query, imageIndex.subarray(i * 512, i * 512 + 512))
      const score = text
        ? description * 0.6 + (visual || 0) + bonus
        : visual
          ? visual + description * 0.38
          : description * 2
      return [i, score]
    })
    .sort((a, b) => b[1] - a[1])
    .slice(0, 80)
    .map(([i]) => online[i])
  return { local, remote, total: online.length }
}
module.exports = { classify, search, vectorFile }
