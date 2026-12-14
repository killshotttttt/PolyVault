import { parseCast } from '../shared/cast.cjs'
import { Vector3, Quaternion, NumberKeyframeTrack, QuaternionKeyframeTrack } from 'three'
import { icon } from './icons'
const $ = (id) => document.getElementById(id)
let active, rigKey, rigPromise

const bodyBone =
  /^j_(mainroot|spine(lower|upper)?[0-9_]*|neck(_[0-9]+)?|head|(hip|knee|ankle|ball|clavicle|shoulder|elbow|wrist)_(le|ri))$/i
function indexRig(r) {
  return { ...r, names: [...new Set(r.bones.map((b) => b.name.toLowerCase()))] }
}
const keys = new WeakMap()
function libraryKey(items) {
  if (!keys.has(items))
    keys.set(
      items,
      items
        .filter((a) => a.ext === 'cast' && a.type === 'Model')
        .map((a) => a.key)
        .sort()
        .join(','),
    )
  return keys.get(items)
}
async function matches(key, bones, curves) {
  if (key !== rigKey || !rigPromise) {
    rigKey = key
    rigPromise = opd
      .call('animationRigs')
      .then((list) => list.map(indexRig))
      .catch(() => {
        rigPromise = null
        return []
      })
  }
  const rigs = await rigPromise

  const names = new Set(
    curves.filter((c) => ['rq', 'tx', 'ty', 'tz'].includes(c.channel)).map((c) => c.name.toLowerCase()),
  )
  const choices = (bones.length ? [indexRig({ name: 'Embedded skeleton', bones }), ...rigs] : rigs)
    .map((r) => ({
      ...r,
      count: r.names.filter((n) => names.has(n)).length,
      major: r.names.filter((n) => names.has(n) && bodyBone.test(n)).length,
    }))
    .filter((r) => r.count >= Math.min(names.size, 3) && r.count > 0)
    .sort((a, b) => (b.major >= 8 ? b.major : 0) - (a.major >= 8 ? a.major : 0) || b.count - a.count)

  return { choices, names }
}
function skeleton(rig, curves, up) {
  const human = rig.major >= 8
  if (human) curves = curves.filter((c) => bodyBone.test(c.name))

  const joints = rig.bones.map((b) => ({ ...b, tracks: [], p: new Vector3(), q: new Quaternion() }))
  const byName = new Map(joints.map((j) => [j.name.toLowerCase(), j]))
  const order = [],
    seen = new Set()
  function include(j) {
    if (!j || seen.has(j)) return
    seen.add(j)
    include(joints[j.parent])
    order.push(j)
  }
  for (const c of curves) {
    const j = byName.get(c.name.toLowerCase())
    if (!j || !['rq', 'tx', 'ty', 'tz'].includes(c.channel)) continue
    const rotation = c.channel === 'rq',
      n = rotation ? 4 : 1
    if (c.values.length !== n * c.frames.length) continue
    const Track = rotation ? QuaternionKeyframeTrack : NumberKeyframeTrack
    const track = new Track(c.channel, c.frames, c.values)
    j.tracks.push({
      channel: c.channel,
      absolute: c.mode === 'absolute',
      sample: track.createInterpolant(),
    })
    include(j)
  }
  const delta = new Quaternion()
  return (frame, angle) => {
    const points = new Map()
    for (const j of order) {
      j.p.set(0, 0, 0)
      j.q.identity()
      if (j.pos) j.p.fromArray(j.pos)
      if (j.rot) j.q.fromArray(j.rot)
      for (const t of j.tracks) {
        const v = t.sample.evaluate(frame)
        if (t.channel === 'rq') {
          if (t.absolute) j.q.fromArray(v)
          else j.q.multiply(delta.fromArray(v))
        } else {
          const axis = t.channel[1]
          j.p[axis] = (t.absolute ? 0 : j.p[axis]) + v[0]
        }
      }
      const parent = joints[j.parent]
      if (parent) {
        j.p.applyQuaternion(parent.q).add(parent.p)
        j.q.premultiply(parent.q)
      }
      if (human && !bodyBone.test(j.name)) continue
      if (/(^tag_|_ik|_adjust|^ik_)/i.test(j.name)) continue
      const { x, y, z } = j.p
      points.set(j, {
        x: x * Math.cos(angle) + (up === 'y' ? z : y) * Math.sin(angle),
        y: up === 'y' ? -y : -z,
        depth: (up === 'y' ? z : y) * Math.cos(angle) - x * Math.sin(angle),
        name: human ? j.name.toLowerCase() : null,
        parent: points.get(parent),
      })
    }
    return [...points.values()]
  }
}
function readable(points) {
  return points?.length > 1 && (points[0].name || points.length < 120)
}
function paint(ctx, points) {
  const bounds = (k) => {
    const values = points.map((p) => p[k]).sort((a, b) => a - b),
      skip = Math.floor(values.length * 0.025)
    return [values[skip], values[values.length - 1 - skip]]
  }
  const [left, right] = bounds('x'),
    [top, bottom] = bounds('y')
  const human = points[0]?.name
  const scale = Math.min(
    470 / Math.max(0.01, right - left),
    (human ? 350 : 390) / Math.max(0.01, bottom - top),
  )
  for (const p of points) {
    p.x = 300 + (p.x - (left + right) / 2) * scale
    p.y = 240 + (p.y - (top + bottom) / 2) * scale
  }
  if (human) return mannequin(ctx, points)
  ctx.strokeStyle = '#bdbdbd'
  ctx.lineWidth = 4
  ctx.beginPath()
  for (const p of points)
    if (p.parent) {
      ctx.moveTo(p.parent.x, p.parent.y)
      ctx.lineTo(p.x, p.y)
    }
  ctx.stroke()
  ctx.fillStyle = '#fafafa'
  for (const p of points) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2)
    ctx.fill()
  }
}

export async function showClip(asset, items) {
  const key = asset ? libraryKey(items) : ''
  if (asset && active?.key === asset.key && key === active.rigs) return
  active?.abort()
  $('clipPreview').hidden = !asset
  active = null
  if (!asset) return
  const controller = new AbortController(),
    signal = controller.signal
  active = controller
  active.key = asset.key
  active.rigs = key
  const canvas = $('poseView'),
    ctx = canvas.getContext('2d'),
    seek = $('seek'),
    play = $('clipPlay'),
    rig = $('rig')
  let frame = 0,
    angle = 1.05,
    pose,
    playing = false,
    request,
    last
  function toggle(on) {
    playing = on
    play.title = on ? 'Pause' : 'Play'
    play.setAttribute('aria-label', play.title)
    play.replaceChildren(icon(on ? 'pause' : 'play'))
    cancelAnimationFrame(request)
    last = performance.now()
    if (on) request = requestAnimationFrame(tick)
  }
  signal.onabort = () => {
    cancelAnimationFrame(request)
    canvas.onpointermove = canvas.onpointerdown = rig.onchange = play.onclick = seek.oninput = null
  }
  ctx.clearRect(0, 0, 600, 480)
  play.disabled = seek.disabled = true
  rig.hidden = true
  $('match').textContent = $('frame').textContent = ''
  $('timing').textContent = 'Reading animation…'
  toggle(false)
  let fps, end, counts
  function draw() {
    seek.value = Math.floor(frame)
    $('frame').textContent = Math.floor(frame) + ' / ' + end
    ctx.clearRect(0, 0, 600, 480)
    const points = pose?.(frame, angle)
    if (readable(points)) paint(ctx, points)
    else {
      const max = Math.max(...counts, 1)
      ctx.fillStyle = '#888'
      counts.forEach((n, i) => ctx.fillRect(30 + 5 * i, 380, 3, (-280 * n) / max))
      ctx.fillStyle = '#fff'
      ctx.fillRect(30 + (535 * frame) / Math.max(1, end), 80, 3, 310)
      ctx.font = '24px sans-serif'
      ctx.fillText('Keyframes', 30, 440)
    }
  }
  function tick(now) {
    if (!playing || signal.aborted) return
    if (!document.hidden && canvas.getClientRects().length) {
      frame = (frame + (Math.max(0, now - last) * fps) / 1000) % (end + 1)
      draw()
    }
    last = now
    request = requestAnimationFrame(tick)
  }
  try {
    const response = await fetch('asset-data://' + asset.id + '/source', { signal })
    const data = new Uint8Array(await response.arrayBuffer())
    if (signal.aborted) return
    const { clip, curves, bones, up } = parseCast(data, true)
    if (clip?.events.length && !curves.length) {
      $('timing').textContent = 'Event markers only · ' + clip.fps + ' FPS'
      $('match').textContent = 'No bone motion in this file.'
      $('send').disabled = true
      ctx.fillStyle = '#ccc'
      ctx.font = '24px sans-serif'
      clip.events
        .slice(0, 10)
        .forEach((e, i) => ctx.fillText(e.name + ' · frame ' + e.frames[0], 30, 60 + i * 38, 540))
      return
    }
    if (!clip || !curves.length) throw Error('No playable keyframes')
    fps = clip.fps
    end = 0
    for (const c of curves) for (const f of c.frames) end = Math.max(f, end)
    counts = new Uint32Array(108)
    for (const c of curves) for (const f of c.frames) counts[Math.floor((f * 107) / Math.max(1, end))]++
    $('timing').textContent =
      end +
      1 +
      ' frames · ' +
      fps.toFixed(2).replace(/\.00$/, '') +
      ' FPS · ' +
      ((end + 1) / fps).toFixed(2) +
      ' s'
    seek.max = end
    play.disabled = seek.disabled = false
    play.onclick = () => toggle(!playing)
    seek.oninput = () => {
      toggle(false)
      frame = +seek.value
      draw()
    }
    canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId)
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) {
        angle += e.movementX * 0.015
        draw()
      }
    }
    draw()
    $('match').textContent = 'Looking for matching skeletons…'
    const { choices, names } = await matches(key, bones, curves)
    if (signal.aborted) return
    rig.length = 0
    rig.append(...choices.map((r, i) => new Option(r.name, i)), new Option('Keyframe timeline', -1))
    rig.hidden = !choices.length
    rig.onchange = () => {
      const r = choices[+rig.value]
      pose = r ? skeleton(r, curves, up) : null
      $('match').textContent =
        r && readable(pose(frame, angle))
          ? 'Approximate preview · ' + r.count + '/' + names.size + ' bones matched'
          : choices.length
            ? 'Keyframe density'
            : 'No matching rig found. Add a compatible CAST model folder for a skeleton preview.'
      draw()
    }
    rig.onchange()
  } catch (e) {
    if (!signal.aborted) $('match').textContent = 'Preview unavailable · ' + e.message
    if (!signal.aborted && play.disabled) $('timing').textContent = ''
  }
}

// Draw the major segments in depth order. Facial and helper controls stay out of the silhouette.
function mannequin(ctx, points) {
  const joints = new Map(points.map((p) => [p.name, p]))
  const parts = []
  function part(a, b, width, tip = width) {
    if (!a || !b) return
    parts.push({ a, b, width, tip, z: (a.depth + b.depth) / 2 })
  }
  const get = (n) => joints.get('j_' + n)
  const root = get('mainroot'),
    chest = get('spine4') || get('spineupper'),
    head = get('head')
  const middle = get('spineupper') || get('spinelower')
  part(root, middle, 31, 25)
  part(middle, chest, 26, 39)
  part(chest, head, 13)
  for (const side of ['_le', '_ri']) {
    const limb = (name) => get(name + side)
    part(chest, limb('shoulder'), 24, 19)
    part(limb('shoulder'), limb('elbow'), 17, 12)
    part(limb('elbow'), limb('wrist'), 13, 9)
    part(limb('wrist'), limb('wrist'), 12)
    part(root, limb('hip'), 23, 21)
    part(limb('hip'), limb('knee'), 22, 15)
    part(limb('knee'), limb('ankle'), 15, 10)
    part(limb('ankle'), limb('ball'), 12, 11)
  }
  if (head) part(head, { ...head, y: head.y - 13 }, 24, 25)
  if (!parts.length) return
  ctx.save()
  ctx.fillStyle = '#0006'
  ctx.beginPath()
  ctx.ellipse(300, 436, 119, 12, 0, 0, Math.PI * 2)
  ctx.fill()
  for (const { a, b, width: w, tip: t } of parts.sort((a, b) => b.z - a.z)) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy)
    ctx.save()
    ctx.translate(a.x, a.y)
    ctx.rotate(Math.atan2(dy, dx))
    const fill = ctx.createLinearGradient(0, -w, 0, w)
    fill.addColorStop(0, '#fafafa')
    fill.addColorStop(0.38, '#c9ced5')
    fill.addColorStop(1, '#636974')
    ctx.fillStyle = fill
    ctx.strokeStyle = '#15171caa'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, w, Math.PI / 2, Math.PI * 1.5)
    ctx.arc(len, 0, t, -Math.PI / 2, Math.PI / 2)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

const pending = []
let loading = 0
function pump() {
  while (loading < 2 && pending.length) {
    const job = pending.shift()
    if (!job.holder.isConnected) continue
    loading++
    renderTile(job)
      .catch(() => {
        job.holder.textContent = 'Preview unavailable'
      })
      .finally(() => {
        loading--
        setTimeout(pump, 0)
      })
  }
}
export function clipTile(holder, asset, items) {
  holder.classList.add('clipTile')
  holder.replaceChildren(icon('clapperboard'))
  pending.push({ holder, asset, key: libraryKey(items) })
  queueMicrotask(pump)
}
async function renderTile({ holder, asset, key }) {
  const response = await fetch('asset-data://' + asset.id + '/source')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (!holder.isConnected) return
  const { clip, curves, bones, up } = parseCast(bytes, true)
  if (!curves.length) {
    holder.append(clip?.events.length ? 'Event markers' : 'No keyframes')
    return
  }
  const { choices } = await matches(key, bones, curves)
  if (!holder.isConnected) return
  const end = curves.reduce((max, c) => Math.max(max, c.frames.at(-1)), 0)
  const pose = choices.length ? skeleton(choices[0], curves, up) : null
  const canvas = document.createElement('canvas'),
    badge = document.createElement('small')
  canvas.width = 360
  canvas.height = 288
  const ctx = canvas.getContext('2d')
  ctx.scale(0.6, 0.6)
  badge.textContent = ((end + 1) / clip.fps).toFixed(2) + ' s'
  const bins = new Uint32Array(60)
  for (const c of curves) for (const f of c.frames) bins[Math.floor((f * 59) / Math.max(end, 1))]++
  const peak = Math.max(...bins)
  function draw(frame) {
    ctx.clearRect(0, 0, 600, 480)
    const points = pose?.(frame, 1.05)
    if (readable(points)) paint(ctx, points)
    else {
      ctx.fillStyle = '#a3aab4'
      bins.forEach((n, i) => ctx.fillRect(60 + i * 8, 325, 5, (-190 * n) / peak))
      ctx.fillStyle = '#fff'
      ctx.fillRect(60 + (frame * 480) / Math.max(end, 1), 115, 4, 220)
      ctx.font = '25px sans-serif'
      ctx.fillText('Keyframes', 60, 378)
    }
  }
  const poster = end * 0.38
  draw(poster)
  holder.replaceChildren(canvas, badge)
  const card = holder.parentElement
  let request, start, last
  function animate(now) {
    if (!card.isConnected || !card.getClientRects().length) {
      draw(poster)
      return
    }
    if (now - last >= 33) {
      draw((((now - start) * clip.fps) / 1000) % (end + 1))
      last = now
    }
    request = requestAnimationFrame(animate)
  }
  card.onmouseenter = () => {
    cancelAnimationFrame(request)
    start = performance.now()
    last = 0
    request = requestAnimationFrame(animate)
  }
  card.onmouseleave = () => {
    cancelAnimationFrame(request)
    draw(poster)
  }
  if (card.matches(':hover')) card.onmouseenter()
}
