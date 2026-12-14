const { parentPort, workerData } = require('node:worker_threads')
const fs = require('node:fs/promises')
const { OpenVDBReader } = require('openvdb')

async function sample({ file, resolution }) {
  if ((await fs.stat(file)).size > 256 * 1024 ** 2) throw Error('VDB exceeds the 256 MiB preview limit')
  const reader = new OpenVDBReader()
  await reader.read(await fs.readFile(file))
  const grids = Object.values(reader.grids).filter((g) =>
    !g.isSkipped && g.root && /^Tree_(float|double|half)_/.test(g.gridType) && g.evalActiveVoxelBoundingBox())
  const grid = grids.find((g) => /^density$/i.test(g.gridName)) || grids[0]
  if (!grid) throw Error('No active scalar grid in this VDB')
  const [min, max] = grid.evalActiveVoxelBoundingBox()
  const [lo, hi] = grid.getPreciseWorldBbox()
  const axes = ['x', 'y', 'z']
  const span = axes.map((k) => max[k] - min[k] + 1)
  const world = axes.map((k, i) => Math.abs(hi[k] - lo[k]) || span[i])
  const longest = Math.max(...span)
  if (!Number.isFinite(longest) || longest < 1) throw Error('Invalid VDB bounds')
  const dims = span.map((n) => Math.max(2, Math.round(n * Math.min(1, resolution / longest))))
  const [w, h, d] = dims
  const values = new Float32Array(w * h * d)
  const coords = axes.map((k, i) => Array.from({ length: dims[i] }, (_, n) =>
    min[k] + Math.floor((n + 0.5) * span[i] / dims[i])))
  const level = grid.isLevelSet()
  const p = { x: 0, y: 0, z: 0 }
  let index = 0, peak = 0
  for (p.z of coords[2]) for (p.y of coords[1]) for (p.x of coords[0]) {
    const v = grid.getValue(p)
    const density = level ? -v : Math.max(0, v)
    if (Number.isFinite(density)) {
      values[index] = density
      peak = Math.max(peak, Math.abs(density))
    }
    index++
  }
  if (!peak) throw Error('No visible density in this VDB grid')
  // Preserve the distance gradient across level-set surfaces for smooth normals.
  const data = Uint8Array.from(values, (v) => Math.round(level ? 127.5 * (1 + v / peak) : 255 * v / peak))
  parentPort.postMessage({ data, dims, world, level }, [data.buffer])
}
sample(workerData).catch((e) => parentPort.postMessage({ error: e.message }))
