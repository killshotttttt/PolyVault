const { Worker } = require('node:worker_threads')
const path = require('node:path')

// Keep sparse tree decompression off the UI thread and release the parser heap after each volume.
let queue = Promise.resolve()
function readVolume(file, preview) {
  const job = queue.then(() => new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'vdb-worker.cjs'), {
      workerData: { file, resolution: preview ? 96 : 160 },
      resourceLimits: { maxOldGenerationSizeMb: 768 },
    })
    const timeout = setTimeout(() => {
      reject(Error('OpenVDB preview timed out'))
      worker.terminate()
    }, 45000)
    worker.once('message', (data) => data.error ? reject(Error(data.error)) : resolve(data))
    worker.once('error', reject)
    worker.once('exit', () => {
      clearTimeout(timeout)
      reject(Error('OpenVDB reader stopped'))
    })
  }))
  queue = job.then(() => {}, () => {})
  return job
}
module.exports = { readVolume }
