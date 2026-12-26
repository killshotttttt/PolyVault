const fs = require('node:fs')
const z = require('node:zlib')
const { BrowserWindow, ipcMain } = require('electron')
const path = require('node:path')
// Blender stores a bottom-up RGBA thumbnail in a TEST block near the start of the file.
function extract(data) {
  if (data.toString('ascii', 0, 7) !== 'BLENDER' || data[8] !== 118) return
  const header = data[7] === 45 ? 24 : 20
  let p = 12
  while (p + header + 8 <= data.length) {
    const size = data.readUInt32LE(p + 4)
    if (data.toString('ascii', p, p + 4) === 'TEST') {
      const start = p + header,
        w = data.readUInt32LE(start),
        h = data.readUInt32LE(start + 4)
      if (!w || !h || w > 1024 || h > 1024 || size !== w * h * 4 + 8 || start + size > data.length)
        return
      return { width: w, height: h, pixels: Buffer.from(data.subarray(start + 8, start + size)) }
    }
    p += header + size
  }
}
async function embeddedPreview(file) {
  const input = fs.createReadStream(file, { highWaterMark: 65536 })
  let stream = input
  try {
    const first = await new Promise((resolve, reject) => {
      input.once('readable', () => resolve(input.read(4)))
      input.once('error', reject)
    })
    if (!first) return
    input.unshift(first)
    if (first.readUInt32LE(0) === 0xfd2fb528) stream = input.pipe(z.createZstdDecompress())
    else if (first.readUInt16LE(0) === 0x8b1f) stream = input.pipe(z.createGunzip())
    if (stream !== input) input.on('error', (err) => stream.destroy(err))
    const chunks = []
    let length = 0
    for await (const chunk of stream) {
      chunks.push(chunk)
      length += chunk.length
      if (length < 140) continue
      const block = extract(Buffer.concat(chunks))
      if (block) return block
      if (length >= 320 * 1024) break
    }
  } catch {
  } finally {
    input.destroy()
    stream.destroy()
  }
}
let worker,
  ready,
  ticket = 0
const pending = new Map()
function start() {
  const w = (worker = new BrowserWindow({
    show: false,
    width: 400,
    height: 400,
    webPreferences: {
      sandbox: true,
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  }))
  ready = w.loadFile(path.join(__dirname, '../renderer/render.html'))
  w.webContents.on('render-process-gone', () => {
    if (!w.isDestroyed()) w.destroy()
  })
  w.once('closed', () => {
    if (worker !== w) return
    worker = null
    for (const job of pending.values()) job.reject(Error('Preview process interrupted'))
    pending.clear()
  })
}
ipcMain.on('result', (e, { ticket, auto, error }) => {
  if (!worker || e.sender !== worker.webContents) return
  const job = pending.get(ticket)
  if (!job) return
  pending.delete(ticket)
  if (error) job.reject(Error(error))
  else job.resolve(auto)
})
async function render(a, preview, embedded) {
  if (!worker) start()
  await ready
  const id = ++ticket
  let timeout
  try {
    return await new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      timeout = setTimeout(() => worker?.destroy(), 60000)
      worker.webContents.send('render', { a, preview, embedded, ticket: id })
    })
  } finally {
    clearTimeout(timeout)
    pending.delete(id)
  }
}
let serial = Promise.resolve()
function enqueue(a, preview, embedded) {
  const sidecar = preview && a.maps.preview && !/\.(tiff?|exr|hdr)$/i.test(a.maps.preview)
  if (embedded || sidecar || (a.type === 'Image' && !/^(tiff?|exr|hdr|ai|pdf)$/.test(a.ext)))
    return render(a, preview, embedded)
  const result = serial.then(() => render(a, preview, embedded))
  serial = result.catch(() => {})
  return result
}
module.exports = { render: enqueue, embeddedPreview, close: () => worker?.destroy() }
