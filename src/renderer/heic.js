export async function heicImage(buffer, signal) {
  const worker = new Worker('./heic-runtime.js')
  try {
    return await new Promise((resolve, reject) => {
      signal.onabort = () => reject(signal.reason)
      worker.onerror = () => reject(Error('HEIC decoding failed'))
      worker.onmessage = ({ data }) => (data ? resolve(data) : reject(Error('Invalid HEIC')))
      worker.postMessage(buffer, [buffer])
    })
  } finally {
    worker.terminate()
    signal.onabort = null
  }
}
