const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { pipeline } = require('node:stream/promises')
const revision = '6b7c523703ae26e39be4b03774966f8571c7f523'
const base = 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/' + revision + '/onnx/'
const models = [
  ['clip', 'vision', '583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299'],
  ['text', 'text', '73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a'],
]

async function digest(file) {
  const hash = createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

async function setup() {
  for (const [name, source, expected] of models) {
    const file = path.join(__dirname, '../vision', name + '.onnx')
    if (fs.existsSync(file)) {
      if (await digest(file) !== expected) throw Error('Unexpected model. Move it aside and retry: ' + file)
    } else {
      console.log('Downloading ' + name + '.onnx from Hugging Face')
      const response = await fetch(base + source + '_model_quantized.onnx')
      if (!response.ok) throw Error('Model download failed with HTTP ' + response.status)
      const temp = file + '.' + process.pid + '.part'
      try {
        await pipeline(response.body, fs.createWriteStream(temp))
        if (await digest(temp) !== expected) throw Error('Checksum mismatch for ' + name)
        await fs.promises.rename(temp, file)
      } finally {
        await fs.promises.rm(temp, { force: true })
      }
    }
    console.log('Verified ' + name + '.onnx')
  }
}
setup().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
