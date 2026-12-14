const { directModel } = require('./formats.cjs')
function lane(a) {
  if (a.type === 'Image') return 0
  if (a.type === 'Model' && !directModel(a.ext)) return 2
  return 1
}

class JobQueue {
  constructor(jobs = [], classify = lane) {
    this.classify = classify
    this.lanes = new Map()
    this.length = 0
    for (const job of jobs) this.push(job)
  }

  push(job) {
    const [asset] = job
    const index = this.classify(asset)
    let bucket = this.lanes.get(index)
    if (!bucket) {
      const pending = new Set()
      // A live iterator skips deleted jobs and sees later additions until exhausted.
      bucket = { pending, order: pending.values(), byAsset: new Map() }
      this.lanes.set(index, bucket)
    }
    bucket.pending.add(job)
    const matches = bucket.byAsset.get(asset)
    if (matches) matches.push(job)
    else bucket.byAsset.set(asset, [job])
    this.length++
  }

  take(index, selected, priority) {
    const bucket = this.lanes.get(index)
    if (!bucket) return
    const { pending, order, byAsset } = bucket
    let matches = byAsset.get(selected)
    if (!matches) {
      for (const asset of priority) {
        matches = byAsset.get(asset)
        if (matches) break
      }
    }
    matches ??= byAsset.get(order.next().value[0])
    const job = matches.shift()
    if (!matches.length) byAsset.delete(job[0])
    pending.delete(job)
    if (!pending.size) this.lanes.delete(index)
    this.length--
    return job
  }

  *[Symbol.iterator]() {
    for (const bucket of this.lanes.values()) yield* bucket.pending
  }
}

module.exports = { JobQueue, lane }
