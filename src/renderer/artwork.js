import { heicImage } from './heic'

async function pdfBitmap(a, small, flipY) {
  const base = new URL('../../node_modules/pdfjs-dist/', location.href).href
  const pdf = await import(base + 'build/pdf.mjs')
  pdf.GlobalWorkerOptions.workerSrc = base + 'build/pdf.worker.mjs'
  const size = a.fileSizes.source
  const range = new pdf.PDFDataRangeTransport(size, new Uint8Array())
  let failed
  const failure = new Promise((_, reject) => { failed = reject })
  range.requestDataRange = async (begin, end) => {
    try {
      const data = new Uint8Array(end - begin)
      for (let i = begin; i < end; i += 8388608)
        data.set(await opd.call('pdfRange', [a.id, i, Math.min(end, i + 8388608)]), i - begin)
      range.onDataRange(begin, data)
    } catch (err) {
      failed(err)
    }
  }
  const job = pdf.getDocument({
    range, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144,
    isEvalSupported: false, useWasm: false, standardFontDataUrl: base + 'standard_fonts/',
    cMapUrl: base + 'cmaps/', cMapPacked: true,
  })
  try {
    const doc = await Promise.race([job.promise, failure])
    const page = await Promise.race([doc.getPage(1), failure])
    const view = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: (small ? 512 : 2048) / Math.max(view.width, view.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await Promise.race([page.render({ canvas, viewport }).promise, failure])
    return createImageBitmap(canvas, flipY ? { imageOrientation: 'flipY' } : {})
  } finally {
    await job.destroy()
  }
}

export function needsPreview(a) {
  return a.type === 'Image' && /^(ai|pdf|tiff?|psd|psb|cdr|kra|ora|heic|heif)$/.test(a.ext)
}

export async function artworkBitmap(a, small, flipY = false) {
  const options = flipY ? { imageOrientation: 'flipY' } : {}
  if (/^hei[cf]$/.test(a.ext)) {
    const response = await fetch('asset-data://' + a.id + '/source')
    const { data, width, height } = await heicImage(await response.arrayBuffer(), new AbortController().signal)
    return createImageBitmap(new ImageData(new Uint8ClampedArray(data.buffer), width, height), options)
  }
  const pdf = ['pdf', 'ai'].includes(a.ext)
  if (pdf && !small && a.fileSizes.source <= 512 * 1024 ** 2) {
    try {
      return await pdfBitmap(a, small, flipY)
    } catch {
      // Some Illustrator documents contain only an embedded JPEG preview.
    }
  }
  const data = await opd.call('artwork', [a.id, small])
  if (data) return createImageBitmap(new Blob([data]), options)
  return pdfBitmap(a, small, flipY)
}
