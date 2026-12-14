const { parentPort, workerData } = require('node:worker_threads')
const ort = require(workerData.ortPath)

const sessionPromise = ort.InferenceSession.create(workerData.modelPath, {
  executionProviders: ['cpu'],
  intraOpNumThreads: workerData.threads,
})

parentPort.on('message', async ({ id, batch, input }) => {
  try {
    const session = await sessionPromise
    const tensor = new ort.Tensor('float32', input, [batch, 3, 224, 224])
    const output = await session.run({ pixel_values: tensor })
    const raw = output.image_embeds.data
    const dim = 512
    const normalized = new Float32Array(batch * dim)
    for (let b = 0; b < batch; b++) {
      const off = b * dim
      let sum = 0
      for (let i = 0; i < dim; i++) {
        const v = raw[off + i]
        sum += v * v
      }
      const inv = 1 / Math.sqrt(sum)
      for (let i = 0; i < dim; i++) normalized[off + i] = raw[off + i] * inv
    }
    parentPort.postMessage({ id, vectors: normalized }, [normalized.buffer])
  } catch (err) {
    parentPort.postMessage({ id, error: String(err?.message || err) })
  }
})
