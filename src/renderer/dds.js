let worker,
  serial = 0
const jobs = new Map()
export function decodeDDS(bytes) {
  return new Promise((resolve, reject) => {
    if (!worker) {
      worker = new Worker('./dds-runtime.js', { type: 'module' })
      worker.onmessage = ({ data: { id, image, error } }) => {
        const job = jobs.get(id)
        jobs.delete(id)
        if (error) job.reject(Error(error))
        else job.resolve(image)
      }
      worker.onerror = () => {
        for (const job of jobs.values()) job.reject(Error('DDS decoder unavailable'))
        jobs.clear()
        worker.terminate()
        worker = null
      }
    }
    const id = ++serial
    jobs.set(id, { resolve, reject })
    worker.postMessage({ id, bytes }, [bytes.buffer])
  })
}
export async function ddsBitmap(bytes) {
  const { width, height, data } = await decodeDDS(bytes)
  return createImageBitmap(new ImageData(new Uint8ClampedArray(data.buffer), width, height))
}
