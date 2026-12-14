const test = require('node:test'),
  assert = require('node:assert/strict')
const { group, scan } = require('../src/main/catalog.cjs')
const { create, copyAsset } = require('../src/main/folders.cjs')
const { connect, sharedRoot, syncMetadata } = require('../src/main/sync.cjs')
test('replicas share selected source sets and tags, skip unchanged writes and preserve files on disconnect', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-sync-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const local = await create([root], root, 'Local')
  const a = { roots: [local], meta: {} },
    b = { roots: [], meta: {} }
  connect(a, path.join(root, 'first'))
  connect(b, path.join(root, 'second'))
  for (const role of ['Color', 'Roughness'])
    await fs.writeFile(path.join(local, 'Slate_' + role + '.png'), role)
  const original = (await scan([local])).items[0]
  assert.equal((await scan([sharedRoot(a)])).items.length, 0)
  const dest = await create(a.roots, sharedRoot(a), 'Slate')
  await copyAsset(a.roots, original, dest)
  const published = (await scan([sharedRoot(a)])).items[0]
  a.meta[published.id] = { tags: ['floor'], favorite: true, time: 100 }
  syncMetadata(a, [published])
  await fs.cp(a.sync, b.sync, { recursive: true })
  const received = (await scan(b.roots)).items[0]
  assert.notEqual(received.id, published.id)
  assert.equal(await fs.readFile(received.maps.roughness, 'utf8'), 'Roughness')
  syncMetadata(b, [received])
  assert.deepEqual(b.meta[received.id], a.meta[published.id])
  b.meta[received.id] = { tags: ['floor', 'kitchen'], favorite: false, time: 200 }
  syncMetadata(b, [received])
  await fs.cp(b.sync, a.sync, { recursive: true })
  syncMetadata(a, [published])
  assert.deepEqual(a.meta[published.id], b.meta[received.id])
  const filename = path.join(a.sync, 'OpenPolyDex-tags.json')
  const stamp = (await fs.stat(filename)).mtimeMs
  syncMetadata(a, [published])
  assert.equal((await fs.stat(filename)).mtimeMs, stamp)
  connect(a, null)
  assert.deepEqual(a.roots, [local])
  assert.equal(await fs.readFile(published.maps.color, 'utf8'), 'Color')
})
const fs = require('node:fs/promises'),
  os = require('node:os'),
  path = require('node:path')
test('groups maps by resolution and handles map words in the asset name', () => {
  const sets = group(
    [
      'Metal Pearl_2K_Base_Color.jpg',
      'Metal Pearl_2K_Normal_GL.png',
      'Metal Pearl_2K_Roughness.png',
      'Metal Pearl_4K_Color.png',
      'Metal Pearl_2K_preview.jpg',
    ],
    '',
  )
  assert.equal(sets.length, 2)
  assert.deepEqual(Object.keys(sets[0].maps), ['color', 'normal', 'roughness', 'preview'])
  const [metal] = group(['Brushed metal_Color.png', 'Brushed metal_Metallic.png'], '')
  assert.equal(metal.name, 'Brushed metal')
  assert.equal(metal.maps.metalness, 'Brushed metal_Metallic.png')
})
test('identifies HDRIs, models and sidecars', () => {
  const result = group(
    [
      'sun.exr',
      'sun.jpg',
      'chair.obj',
      'chair_preview.jpg',
      'chair.fbx',
      'chair.mtl',
      'ambient.hdr',
      'book.png',
    ],
    '',
  )
  assert.deepEqual(
    result.map((a) => a.type),
    ['HDRI', 'Model', 'Model', 'HDRI', 'Image'],
  )
  assert.equal(result[0].maps.preview, 'sun.jpg')
  assert.equal(result[1].maps.preview, 'chair_preview.jpg')
})
test('overlapping roots, offline folders and cache invalidation', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const dir = path.join(root, 'stone')
  await fs.mkdir(dir)
  const file = path.join(dir, 'roughness.png')
  await fs.writeFile(file, 'one')
  const a = await scan([root, dir, path.join(root, 'offline')])
  assert.equal(a.items.length, 1)
  assert.equal(a.errors.length, 1)
  await fs.writeFile(file, 'updated')
  const b = await scan([root])
  assert.equal(a.items[0].id, b.items[0].id)
  assert.notEqual(a.items[0].key, b.items[0].key)
})
test('create folders and copy complete PBR sets without clobbering files or crossing roots', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-copy-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const dest = await create([root], root, 'Favorites')
  await assert.rejects(create([root], root, '..'))
  await assert.rejects(create([root], root, 'a/b'))
  await assert.rejects(create([root], os.tmpdir(), 'outside'))
  for (const name of ['Glass_Color.png', 'Glass_Normal.png', 'Glass_preview.png'])
    await fs.writeFile(path.join(root, name), name)
  const result = await scan([root])
  assert.ok(result.dirs.includes(dest))
  const a = result.items[0]
  await fs.writeFile(path.join(dest, 'Glass_Normal.png'), 'mine')
  await assert.rejects(copyAsset([root], a, dest), /already exists/)
  assert.deepEqual(await fs.readdir(dest), ['Glass_Normal.png'])
  assert.equal(await fs.readFile(path.join(dest, 'Glass_Normal.png'), 'utf8'), 'mine')
  const second = await create([root], root, 'New collection')
  assert.equal(await copyAsset([root], a, second), 3)
  assert.equal((await scan([root])).items.length, 3)
  assert.equal(await fs.readFile(a.file, 'utf8'), 'Glass_Color.png')
})

test('links adjacent material maps and declines conflicting resolutions', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-model-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const textures = await create([dir], dir, 'Textures')
  await fs.writeFile(path.join(dir, 'Statue.fbx'), 'model')
  for (const role of ['BaseColor', 'NOR_GL', 'AO_Roughness_Metallic'])
    await fs.writeFile(path.join(textures, 'Statue_2K_' + role + '.png'), role)
  const first = (await scan([dir])).items.find((a) => a.type === 'Model')
  assert.deepEqual(Object.keys(first.maps).sort(), ['color', 'normal', 'orm', 'source'])
  await fs.writeFile(path.join(textures, 'Statue_4K_BaseColor.png'), 'another')
  const second = (await scan([dir])).items.find((a) => a.type === 'Model')
  assert.deepEqual(Object.keys(second.maps), ['source'])
  assert.notEqual(first.key, second.key)
})

const { packages, destination } = require('../src/main/downloads.cjs')
test('archive paths stay inside the destination on Windows', () => {
  for (const name of [
    '../x.jpg',
    'C:/doc.jpg',
    'maps/../../foo.png',
    'aux.jpg',
    '/test.png',
    'a:b.png',
    'x./pic.jpg',
    'maps\\bad.png',
  ])
    assert.throws(() => destination('root', name))
  assert.equal(destination('root', 'maps/color.png'), path.join('root', 'maps', 'color.png'))
})
test('provider choices include dependencies and reject missing or oversized data', () => {
  const file = {
    url: 'https://dl.polyhaven.org/a.gltf',
    size: 1024,
    include: { 'maps/a.jpg': { size: 256 } },
  }
  const list = packages(
    { kind: 'Model' },
    { gltf: { '1k': { gltf: file }, '2k': { gltf: { ...file, size: 5 * 1024 ** 3 } } } },
  )
  assert.equal(list.length, 1)
  assert.equal(list[0].size, 1280)
  assert.equal(list[0].files[1].name, 'maps/a.jpg')
  assert.throws(() => packages({ source: 'ambientCG', id: 'Absent' }, { foundAssets: [] }))
  assert.equal(group(['Blue_Color.sbsar'], 'dir')[0].type, 'Substance')
})

test('Blender bridge install, update and removal leave other startup scripts untouched', async (t) => {
  const { installation } = require('../src/main/bridge.cjs')
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-bridge-'))
  t.after(() => fs.rm(base, { recursive: true, force: true }))
  const dir = path.join(base, 'Blender Foundation', 'Blender', '5.3', 'scripts', 'startup')
  await fs.mkdir(dir, { recursive: true })
  const setup = (action) => installation(base, path.join(__dirname, '../src/blender/openpolydex.py'), '5.3', action)
  assert.equal(setup('install'), 'Installed')
  assert.equal(setup('remove'), 'Not installed')
  const other = path.join(dir, 'openpolydex_bridge.py')
  await fs.writeFile(other, '# foreign')
  assert.throws(() => setup('install'))
  assert.throws(() => setup('remove'))
  assert.equal(await fs.readFile(other, 'utf8'), '# foreign')
})
test('online drag waits for a drop and returns the material rather than its sidecar', async (t) => {
  const { downloadedAsset, onlineDrop } = require('../src/main/bridge.cjs')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-drop-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  for (const name of ['Stone.blend', 'Stone_Color.png', 'Stone_NormalGL.png'])
    await fs.writeFile(path.join(dir, name), 'test')
  let requests = 0
  const file = onlineDrop(
    dir,
    (f, data) => {
      // Publish atomically like the desktop IPC writer so the poll never sees partial JSON.
      const io = require('node:fs')
      io.writeFileSync(f + '.tmp', JSON.stringify(data))
      io.renameSync(f + '.tmp', f)
    },
    async () => {
      requests++
      return downloadedAsset(dir, { kind: 'Material' })
    },
  )
  const read = async () => JSON.parse(await fs.readFile(file, 'utf8'))
  await new Promise((r) => setTimeout(r, 250))
  assert.equal(requests, 0)
  assert.equal((await read()).pending, true)
  await fs.writeFile(file + '.request', '')
  for (let i = 0; i < 40 && (await read()).pending; i++) await new Promise((r) => setTimeout(r, 50))
  assert.equal(requests, 1)
  const item = await read()
  assert.equal(item.type, 'Material')
  assert.ok(item.maps.normal)
})

const { parseCast, readDDS } = require('../src/shared/cast.cjs')
test('CAST models retain unaligned vertex and face data, and reject invalid offsets and indices', () => {
  assert.equal(group(['Bag_LOD0.CAST'], 'root')[0].type, 'Model')
  const { uint, node, prop } = castHelpers()
  const file = (last) =>
    Buffer.concat([
      Buffer.from('cast'),
      uint(1),
      uint(1),
      uint(0),
      node(
        'root',
        [],
        [
          node(
            'modl',
            [],
            [
              node('mesh', [
                prop('vp', '3v', 3, Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer)),
                prop('f', 'b', 3, Buffer.from([0, 1, last])),
              ]),
            ],
          ),
        ],
      ),
    ])
  const { meshes } = parseCast(file(2))
  assert.equal(meshes.length, 1)
  assert.equal(meshes[0].positions[3], 1)
  assert.deepEqual([...meshes[0].indices], [0, 1, 2])
  assert.throws(() => parseCast(file(3)), /Invalid/)
  assert.throws(() => parseCast(file(2).subarray(0, -1)), /Invalid/)
  assert.throws(() => parseCast(file(2).subarray(0, 8)), /Invalid/)
  assert.throws(
    () => parseCast(Buffer.concat([file(2).subarray(0, 16), node('root')])),
    /no triangle meshes/,
  )
})
test('DDS texture data respects DX10 format and size', () => {
  const image = Buffer.alloc(148 + 64)
  image.write('DDS ')
  image.writeUInt32LE(124, 4)
  image.writeUInt32LE(4, 12)
  image.writeUInt32LE(4, 16)
  image.write('DX10', 84)
  for (const [format, bytes] of [
    [72, 8],
    [99, 16],
    [29, 64],
  ]) {
    image.writeUInt32LE(format, 128)
    assert.equal(readDDS(image).data.length, bytes)
    assert.throws(() => readDDS(image.subarray(0, 147 + bytes)))
  }
})

function castHelpers() {
  const uint = (n) => {
    const b = Buffer.alloc(4)
    b.writeUInt32LE(n)
    return b
  }
  const node = (tag, props = [], children = []) => {
    const payload = Buffer.concat([...props, ...children])
    return Buffer.concat([
      Buffer.from(tag),
      uint(24 + payload.length),
      Buffer.alloc(8),
      uint(props.length),
      uint(children.length),
      payload,
    ])
  }
  const prop = (key, type, n, bytes) =>
    Buffer.concat([
      Buffer.from(type.padEnd(2, '\0')),
      Buffer.from([key.length, 0]),
      uint(n),
      Buffer.from(key),
      bytes,
    ])
  return { uint, node, prop }
}
test('CAST clips keep samples paired and are indexed separately from models', async (t) => {
  const { uint, node, prop } = castHelpers()
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-clips-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const file = (...nodes) =>
    Buffer.concat([Buffer.from('cast'), uint(1), uint(1), uint(0), node('root', [], nodes)])
  const anim = node(
    'anim',
    [],
    [
      node('curv', [
        prop('nn', 's', 1, Buffer.from('hip\0')),
        prop('kp', 's', 1, Buffer.from('tx\0')),
        prop('kb', 'b', 3, Buffer.from([0, 22, 11])),
        prop('kv', 'f', 3, Buffer.from(new Float32Array([1, 3, 2]).buffer)),
      ]),
    ],
  )
  const clip = file(anim)
  const { curves } = parseCast(clip, true)
  assert.deepEqual([...curves[0].frames], [0, 11, 22])
  assert.deepEqual([...curves[0].values], [1, 2, 3])
  assert.throws(() => parseCast(clip.subarray(0, -2), true), /Invalid/)
  await fs.writeFile(path.join(dir, 'walk.cast'), clip)
  await fs.writeFile(path.join(dir, 'actor.cast'), file(anim, node('modl')))
  const { items } = await scan([dir])
  assert.deepEqual(Object.fromEntries(items.map((a) => [path.basename(a.file), a.type])), {
    'walk.cast': 'Animation',
    'actor.cast': 'Model',
  })
})

test('DDS textures stay browsable beside models and material maps', () => {
  const items = group(['Fabric.cast', 'Fabric.dds', 'Fabric_Normal.DDS', 'Fabric_color.png'], 'root')
  assert.deepEqual(
    items.filter((a) => a.type === 'Image').map((a) => a.maps.source),
    ['Fabric.dds', 'Fabric_Normal.DDS'],
  )
  assert.equal(items.find((a) => a.ext === 'cast').maps.preview, undefined)
  assert.equal(items.find((a) => a.type === 'Material').maps.normal, undefined)
})
test('DDS accepts grayscale, two-channel and BGRA headers and rejects truncated blocks', () => {
  const b = Buffer.alloc(192)
  b.write('DDS ')
  b.writeUInt32LE(124, 4)
  b.writeUInt32LE(4, 12)
  b.writeUInt32LE(4, 16)
  for (const [tag, size] of [
    ['ATI1', 8],
    ['ATI2', 16],
    ['DXT5', 16],
  ]) {
    b.write(tag, 84)
    assert.equal(readDDS(b).data.length, size)
    assert.throws(() => readDDS(b.subarray(0, 127 + size)))
  }
  b.writeUInt32LE(0, 84)
  b.writeUInt32LE(32, 88)
  b.writeUInt32LE(0xff0000, 92)
  b.writeUInt32LE(0xff00, 96)
  b.writeUInt32LE(255, 100)
  b.writeUInt32LE(0xff000000, 104)
  assert.equal(readDDS(b).format, 'bgra')
})

const { generateImage, defaults, providerActions } = require('../src/main/providers.cjs')
test('Image providers route both prompt and reference requests to their own endpoints', async () => {
  const hosts = {
    vertex: 'aiplatform.googleapis.com',
    express: 'aiplatform.googleapis.com',
    gemini: 'generativelanguage.googleapis.com',
    router: 'openrouter.ai',
    openai: 'api.openai.com',
  }
  const b64 = Buffer.from('returned image').toString('base64')
  for (const [provider, model] of Object.entries(defaults)) {
    for (const reference of [undefined, Buffer.from('input')]) {
      const result = await generateImage(
        {
          provider,
          model,
          project: 'demo-project',
          location: 'global',
          key: 'test-credential',
          reference,
          prompt: 'Travertine',
          variant: 0,
        },
        new AbortController().signal,
        async (url, options) => {
          assert.equal(new URL(url).hostname, hosts[provider])
          assert.equal(url.includes('test-credential'), false)
          assert.equal(options.redirect, 'error')
          if (provider === 'vertex') assert.match(url, /projects\/demo-project\/locations\/global/)
          if (provider === 'openai' && reference) {
            assert.match(url, /images\/edits$/)
            assert.equal(await options.body.get('image[]').text(), 'input')
          } else {
            assert.equal(options.body.includes('aW5wdXQ='), !!reference)
            assert.match(options.body, /Travertine/)
          }
          if (['gemini', 'express'].includes(provider))
            assert.equal(options.headers['x-goog-api-key'], 'test-credential')
          else assert.equal(options.headers.Authorization, 'Bearer test-credential')
          const payload =
            provider === 'openai'
              ? { data: [{ b64_json: b64 }] }
              : provider === 'router'
                ? {
                    choices: [
                      { message: { images: [{ image_url: { url: 'data:image/png;base64,' + b64 } }] } },
                    ],
                  }
                : {
                    candidates: [
                      {
                        content: {
                          parts: [{ text: 'ok' }, { inlineData: { mimeType: 'image/png', data: b64 } }],
                        },
                      },
                    ],
                  }
          return { ok: true, json: async () => payload }
        },
      )
      assert.equal(result.toString(), 'returned image')
    }
  }
})
test('Provider credentials are not returned and forgetting a key clears it', () => {
  let state
  const ops = providerActions({
    read: () => ({}),
    write: (_, data) => (state = data),
    safeStorage: { isEncryptionAvailable: () => true, encryptString: () => Buffer.from('encrypted') },
  })
  const options = { model: defaults.gemini, provider: 'gemini', key: 'sensitive-test' }
  const status = ops.saveProvider(options)
  assert.ok(status.saved)
  assert.ok(!JSON.stringify({ status, state }).includes('sensitive-test'))
  assert.equal(ops.saveProvider({ ...options, forget: true }).saved, false)
  assert.throws(() =>
    ops.saveProvider({
      ...options,
      provider: 'vertex',
      project: 'demo-project',
      location: 'malicious.example',
    }),
  )
})
test('Failed generation does not retry or expose the response body', async () => {
  let calls = 0
  await assert.rejects(
    generateImage(
      { provider: 'openai', model: defaults.openai, key: 'test', prompt: 'oak', variant: 0 },
      new AbortController().signal,
      async () => {
        calls++
        return { ok: false, status: 429 }
      },
    ),
    /quota/,
  )
  assert.equal(calls, 1)
})

const vertexRequest = {
  provider: 'vertex',
  project: 'demo-project',
  location: 'global',
  model: 'gemini-nano-banana-3',
  key: 'mock',
  prompt: 'oak',
  variant: 1,
}
const exhausted = (retryAfter) =>
  Response.json(
    { error: { status: 'RESOURCE_EXHAUSTED' } },
    { status: 429, headers: retryAfter ? { 'Retry-After': retryAfter } : {} },
  )
const generated = () =>
  Response.json({
    candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'b2s=' } }] } }],
  })
const flush = () => new Promise((ok) => setImmediate(ok))
test('Vertex retries only the rejected request, using fresh signals and the longer server delay', async (t) => {
  const now = Date.UTC(2026, 1, 1)
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now })
  for (const image of [vertexRequest, { ...vertexRequest, reference: Buffer.from('base'), map: 'AO' }]) {
    const calls = [],
      updates = []
    const start = Date.now()
    const response = generateImage(
      image,
      new AbortController().signal,
      async (url, opts) => {
        calls.push({ time: Date.now() - start, body: opts.body, signal: opts.signal })
        return [
          exhausted(),
          exhausted('72'),
          exhausted(new Date(start + 240000).toUTCString()),
          generated(),
        ][calls.length - 1]
      },
      (data) => updates.push(data),
    )
    await flush()
    for (const [i, seconds] of [30, 72, 138].entries()) {
      assert.deepEqual(updates.at(-1), { attempt: i + 1, total: 3, seconds })
      t.mock.timers.tick(seconds * 1000 - 1000)
      await flush()
      assert.equal(updates.at(-1).seconds, 1)
      assert.equal(calls.length, i + 1)
      t.mock.timers.tick(1000)
      await flush()
    }
    assert.equal((await response).toString(), 'ok')
    assert.deepEqual(
      calls.map((c) => c.time),
      [0, 30000, 102000, 240000],
    )
    assert.equal(new Set(calls.map((c) => c.body)).size, 1)
    assert.equal(new Set(calls.map((c) => c.signal)).size, 4)
  }
})
test('Vertex exhausts three retries at 30, 60, 120 seconds and Stop aborts the wait', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const calls = []
  const send = async () => {
    calls.push(Date.now())
    return exhausted('2')
  }
  const failure = assert.rejects(
    generateImage(vertexRequest, new AbortController().signal, send),
    /after 3 retries/,
  )
  await flush()
  for (const seconds of [30, 60, 120]) {
    t.mock.timers.tick(seconds * 1000)
    await flush()
  }
  await failure
  assert.deepEqual(calls, [0, 30000, 90000, 210000])
  const job = new AbortController()
  const cancelled = assert.rejects(generateImage(vertexRequest, job.signal, send), {
    name: 'AbortError',
  })
  await flush()
  job.abort()
  await cancelled
  t.mock.timers.tick(500000)
  await flush()
  assert.equal(calls.length, 5)
})
test('No replay on network uncertainty, unsuccessful parsing, non-429 or non-Vertex responses', async () => {
  for (const [provider, result] of [
    ['vertex', new Error('network')],
    ['vertex', Response.json({})],
    ['vertex', new Response('', { status: 503 })],
    ['vertex', new Response('', { status: 403 })],
    ['gemini', exhausted()],
  ]) {
    let count = 0
    await assert.rejects(
      generateImage(
        { ...vertexRequest, provider },
        new AbortController().signal,
        async () => {
          count++
          if (result instanceof Error) throw result
          return result
        },
        () => {
          count++
          throw Error('Unexpected countdown')
        },
      ),
    )
    assert.equal(count, 1)
  }
})

test('Generated sets follow download settings, preserve partial work and never overwrite another batch', async (t) => {
  const { generationStore } = require('../src/main/generations.cjs')
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-save-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const cfg = { downloadRoot: root, roots: [] }
  let saves = 0
  const store = generationStore(cfg, () => saves++)
  const batch = {
    id: crypto.randomUUID(),
    kind: 'Materials',
    name: 'Stone',
    files: { '_Color.png': Buffer.from('original') },
  }
  const first = await store(batch)
  assert.equal(path.dirname(first.dir), path.join(root, 'Generated', 'Materials'))
  assert.deepEqual(await store(batch), first)
  await assert.rejects(store({ ...batch, files: { '_Color.png': Buffer.from('other') } }), /EEXIST/)
  await store({ ...batch, files: { '_AO.png': Buffer.from('ambient') } })
  const second = await store({ ...batch, id: crypto.randomUUID() })
  assert.notEqual(first.dir, second.dir)
  assert.equal(saves, 1)
  assert.equal((await scan(cfg.roots)).items.length, 2)
  cfg.downloadRoot = path.join(root, 'new')
  const third = await store({ ...batch, id: crypto.randomUUID(), name: '' })
  assert.ok(third.dir.startsWith(cfg.downloadRoot))
  assert.match(third.name, /^Material /)
  await assert.rejects(store({ ...batch, files: { '../oops': Buffer.from('other') } }))
  assert.equal(await fs.readFile(path.join(first.dir, 'Stone_Color.png'), 'utf8'), 'original')
})

const { JobQueue } = require('../src/shared/jobs.cjs')
test('preview workers honor selection, changing viewport order and independent FIFO lanes', () => {
  const [a, b, c, d] = Array.from({ length: 4 }, () => ({ type: 'Image' }))
  const web = { type: 'Model', ext: 'glb' }
  const blender = { type: 'Model', ext: 'fbx' }
  const jobs = new JobQueue([a, web, b, blender, c, d].map((asset) => [asset, true]))
  assert.equal(jobs.take(0, c, [b, d])[0], c)
  assert.equal(jobs.take(0, web, [web, d, b])[0], d)
  assert.equal(jobs.take(1, a, [b])[0], web)
  assert.equal(jobs.take(1, a, []), undefined)
  assert.equal(jobs.take(2, b, [a])[0], blender)
  assert.equal(jobs.take(0, null, [c])[0], a)
  assert.equal(jobs.take(0, null, [c])[0], b)
  assert.equal(jobs.length, 0)
})

test('tag queue accepts repeated assets, new arrivals and refill after draining', () => {
  const a = {}, b = {}, c = {}
  const jobs = new JobQueue([[a], [b], [a]], () => 3)
  assert.equal(jobs.take(3, a, [b])[0], a)
  assert.equal(jobs.take(3, null, [])[0], b)
  jobs.push([c])
  assert.equal(jobs.take(3, null, [])[0], a)
  assert.equal(jobs.take(3, null, [])[0], c)
  jobs.push([b])
  assert.equal(jobs.take(3, null, [])[0], b)
  assert.equal(jobs.length, 0)
})

test('manual previews precede pending automatic requests for the same asset', () => {
  const a = { type: 'Image' }, b = { type: 'Image' }
  const pending = new JobQueue([[b, true], [a, true]])
  const jobs = new JobQueue([[a, false], ...pending])
  assert.deepEqual(jobs.take(0, a, []), [a, false])
  assert.deepEqual(jobs.take(0, null, []), [b, true])
  assert.deepEqual(jobs.take(0, null, []), [a, true])
})

test('extractCastBones skips large mesh payloads and extracts skeleton hierarchy', async (t) => {
  const { extractCastBones } = require('../src/main/catalog.cjs')
  const { uint, node, prop } = castHelpers()
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'opd-rig-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const bigMesh = node('mesh', [
    prop('vp', '3v', 10000, Buffer.alloc(10000 * 12)),
    prop('f', 'i', 3000, Buffer.alloc(3000 * 4)),
  ])
  const skel = node(
    'skel',
    [],
    [
      node('bone', [prop('n', 's', 1, Buffer.from('j_mainroot\0'))]),
      node('bone', [
        prop('n', 's', 1, Buffer.from('j_head\0')),
        prop('p', 'i', 1, uint(0)),
      ]),
    ],
  )
  const castFile = Buffer.concat([
    Buffer.from('cast'),
    uint(1),
    uint(1),
    uint(0),
    node('root', [], [node('modl', [prop('n', 's', 1, Buffer.from('hero\0'))], [bigMesh, skel])]),
  ])
  const filePath = path.join(dir, 'hero.cast')
  await fs.writeFile(filePath, castFile)
  const bones = await extractCastBones(filePath)
  assert.deepEqual(
    bones.map((b) => [b.name, b.parent]),
    [
      ['j_mainroot', -1],
      ['j_head', 0],
    ],
  )
})
