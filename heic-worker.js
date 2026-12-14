// Load the HEIC decoder only when a reference needs it.
import decode from 'heic-decode'

self.onmessage = async ({ data }) => {
  try {
    const image = await decode({ buffer: new Uint8Array(data) })
    self.postMessage(image, [image.data.buffer])
  } catch {
    self.postMessage(null)
  }
}
