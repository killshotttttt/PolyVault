const { parentPort, workerData } = require('node:worker_threads')
const fs = require('node:fs/promises')
const { findDuplicates } = require('./duplicates.cjs')
const { assets, file, scope } = workerData
const controller = new AbortController()
parentPort.on('message', () => controller.abort())

async function run() {
  let fingerprints = new Map()
  try {
    fingerprints = new Map(JSON.parse(await fs.readFile(file, 'utf8')))
  } catch {
    // First scan or damaged cache. Rebuild from the source files.
  }
  const indexed = new Set(assets.flatMap((a) => Object.values(a.maps)))
  for (const path of fingerprints.keys()) if (!indexed.has(path)) fingerprints.delete(path)
  let last = 0, count = 0, savings = 0, pending = [], position
  function report(phase, done, total) {
    position = [phase, done, total]
    if (Date.now() - last < 150) return
    last = Date.now()
    parentPort.postMessage({ progress: { phase, done, total, count, savings, groups: pending } })
    pending = []
  }
  function onGroup(group) {
    count++
    savings += group.savings
    if (count <= 25) pending.push(group)
    if (count === 1) last = 0
    report(...position)
  }
  let result
  try {
    result = await findDuplicates(assets, controller.signal, report, { ...scope, fingerprints, onGroup })
  } finally {
    try {
      await fs.writeFile(file + '.tmp', JSON.stringify([...fingerprints]))
      await fs.rename(file + '.tmp', file)
    } catch {
      if (result) result.cacheError = true
    }
  }
  parentPort.postMessage({ result })
}
run().catch((e) => parentPort.postMessage({ error: controller.signal.aborted ? 'Cancelled' : e.message }))
  .finally(() => parentPort.close())
