import { decodeDDS, ddsBitmap } from './dds'
import { parseCast, readDDS } from '../shared/cast.cjs'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import { TGALoader } from 'three/addons/loaders/TGALoader.js'
import { TIFFLoader } from 'three/addons/loaders/TIFFLoader.js'

async function readAsset(a, role) {
  if (a.buffers?.[role]) return a.buffers[role]
  const response = await fetch('asset-data://' + a.id + '/' + role)
  if (!response.ok) throw Error('File unavailable: ' + a.name)
  return new Uint8Array(await response.arrayBuffer())
}
async function texture(a, key) {
  const file = a.maps[key],
    data = await readAsset(a, key)
  let t
  if (/\.dds$/i.test(file)) t = await decodeDDS(data)
  else if (/\.hdr$/i.test(file)) t = new HDRLoader().parse(data.buffer)
  else if (/\.exr$/i.test(file)) t = new EXRLoader().parse(data.buffer)
  else if (/\.tiff?$/i.test(file)) t = new TIFFLoader().parse(data.buffer)
  else {
    const url = URL.createObjectURL(new Blob([data]))
    try {
      return await new T.TextureLoader().loadAsync(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const tex = new T.DataTexture(
    t.data,
    t.width,
    t.height,
    t.format || T.RGBAFormat,
    t.type || T.UnsignedByteType,
  )
  tex.flipY = t.flipY ?? !/\.exr$/i.test(file)
  tex.needsUpdate = true
  tex.magFilter = tex.minFilter = T.LinearFilter
  return tex
}
async function material(a) {
  const m = new T.MeshStandardMaterial({ roughness: 0.55 })
  for (const [key, slot] of Object.entries({
    color: 'map',
    normal: 'normalMap',
    normalDX: 'normalMap',
    height: 'bumpMap',
    ao: 'aoMap',
    roughness: 'roughnessMap',
    metalness: 'metalnessMap',
    opacity: 'alphaMap',
    emission: 'emissiveMap',
    orm: 'aoMap',
    gloss: 'roughnessMap',
  })) {
    if (!a.maps[key] || (m[slot] && key !== 'orm')) continue
    const t = await texture(a, key)
    if (key === 'gloss') {
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          T.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g', '(1.0-texelRoughness.g)'),
        )
      }
    }
    if (key === 'color' || key === 'emission') t.colorSpace = T.SRGBColorSpace
    if (key === 'emission') m.emissive.set(0xffffff)
    if (key === 'opacity') m.transparent = true
    if (key === 'normalDX') m.normalScale.y = -1
    if (key === 'orm') m.roughnessMap = m.metalnessMap = t
    m[slot] = t
  }
  if (m.metalnessMap) m.metalness = 1
  if (m.roughnessMap) m.roughness = 1
  m.bumpScale = 0.045
  return m
}
async function castTexture(a, path, renderer) {
  const bytes = await readAsset(a, 'linked?uri=' + encodeURIComponent(path))
  let texture
  if (/\.dds$/i.test(path)) {
    const { width, height, data, format } = readDDS(bytes)
    const compressed = {
      1: T.RGBA_S3TC_DXT1_Format,
      2: T.RGBA_S3TC_DXT3_Format,
      3: T.RGBA_S3TC_DXT5_Format,
      7: T.RGBA_BPTC_Format,
    }[format]
    const extension =
      format === 7 ? 'EXT_texture_compression_bptc' : 'WEBGL_compressed_texture_s3tc_srgb'
    if (compressed && renderer.extensions.has(extension)) {
      texture = new T.CompressedTexture([{ width, height, data }], width, height, compressed)
      texture.minFilter = T.LinearFilter
    } else {
      const pixels = format === 4 ? data : (await decodeDDS(bytes)).data
      texture = new T.DataTexture(pixels, width, height)
    }
  } else if (/\.tga$/i.test(path)) {
    const header = new DataView(bytes.buffer)
    if (header.getUint16(12, true) * header.getUint16(14, true) > 4096 ** 2) throw Error('TGA too large')
    const { width, height, data } = new TGALoader().parse(bytes.buffer)
    texture = new T.DataTexture(data, width, height)
  } else {
    const url = URL.createObjectURL(new Blob([bytes]))
    try {
      texture = await new T.TextureLoader().loadAsync(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  if (texture.isDataTexture) {
    texture.generateMipmaps = true
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.magFilter = T.LinearFilter
  }
  texture.flipY = false
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

async function castModel(a, bytes, renderer) {
  const { meshes, materials, up } = parseCast(bytes)
  const group = new T.Group(),
    maps = new Map()
  if (up === 'z') group.rotation.x = -Math.PI / 2
  for (const part of meshes) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(part.positions, 3))
    geo.setIndex(new T.BufferAttribute(part.indices, 1))
    if (part.normals) geo.setAttribute('normal', new T.BufferAttribute(part.normals, 3))
    else geo.computeVertexNormals()
    if (part.uv) geo.setAttribute('uv', new T.BufferAttribute(part.uv, 2))
    const { name, albedo } = materials.get(part.material) || {}
    if (albedo && part.uv && !maps.has(albedo)) {
      // Missing external images must not prevent geometry previews.
      try {
        maps.set(albedo, await castTexture(a, albedo, renderer))
      } catch (error) {
        maps.set(albedo, null)
        console.warn('CAST texture:', error.message)
      }
    }
    const material = new T.MeshStandardMaterial({
      name: name || '',
      map: maps.get(albedo) || null,
      side: T.DoubleSide,
      roughness: 0.8,
    })
    group.add(new T.Mesh(geo, material))
  }
  return group
}

async function model(a, renderer) {
  const native = ['glb', 'cast', 'obj', 'stl', 'ply'].includes(a.ext)
  const bytes = await readAsset(a, native ? 'source' : 'convert')
  if (a.ext === 'cast') return castModel(a, bytes, renderer)
  if (a.ext === 'obj') return new OBJLoader().parse(new TextDecoder().decode(bytes))
  if (['stl', 'ply'].includes(a.ext)) {
    const geo = (a.ext === 'ply' ? new PLYLoader() : new STLLoader()).parse(bytes.buffer)
    if (!geo.attributes.normal) geo.computeVertexNormals()
    return new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ vertexColors: !!geo.attributes.color, side: T.DoubleSide }),
    )
  }
  const manager = new T.LoadingManager(),
    urls = new Map()
  if (a.ext === 'glb' && bytes.length >= 20) {
    const size = new DataView(bytes.buffer).getUint32(12, true)
    const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + size)))
    // Some converted GLBs carry the original diffuse name only in the material extras.
    const diffuse = new Map()
    for (const mat of json.materials || []) {
      const name = mat.extras?.supercellShader?.variables?.textures?.diffuseTex2D
      if (typeof name === 'string' && !mat.pbrMetallicRoughness?.baseColorTexture)
        diffuse.set(name.replace(/\.sctx$/i, '.png'), null)
    }
    for (const name of diffuse.keys()) {
      try {
        const data = await readAsset(a, 'linked?uri=' + encodeURIComponent(name))
        const url = URL.createObjectURL(new Blob([data]))
        urls.set(name, url)
        const map = await new T.TextureLoader().loadAsync(url)
        map.colorSpace = T.SRGBColorSpace
        map.flipY = true
        diffuse.set(name, map)
      } catch {}
    }
    manager.diffuse = diffuse
    const refs = new Set(
      (json.images || []).map((img) => img.uri).filter((uri) => uri && !uri.startsWith('data:')),
    )
    await Promise.all(
      [...refs].map(async (uri) => {
        try {
          const data = await readAsset(a, 'linked?uri=' + encodeURIComponent(uri))
          urls.set(uri, URL.createObjectURL(new Blob([data])))
        } catch {
          /* Leave missing textures unassigned. */
        }
      }),
    )
    manager.setURLModifier((url) => urls.get(url) || url)
  }
  try {
    const obj = (await new GLTFLoader(manager).parseAsync(bytes.buffer, '')).scene
    if (manager.diffuse?.size || /\.model\.glb$/i.test(a.file))
      obj.traverse((o) => {
        const name = o.material?.userData?.supercellShader?.variables?.textures?.diffuseTex2D
        if (typeof name !== 'string') return
        if (!o.material.map)
          o.material.map = manager.diffuse.get(name.replace(/\.sctx$/i, '.png')) || null
        else if (/\.model\.glb$/i.test(a.file) && /^GLSLShader_/i.test(o.material.name)) {
          o.material.map.repeat.y = -1
          o.material.map.offset.y = 1
        }
      })
    return obj
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url)
  }
}
export function studio(canvas) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  r.toneMapping = T.ACESFilmicToneMapping
  const room = new RoomEnvironment(),
    pm = new T.PMREMGenerator(r),
    env = pm.fromScene(room, 0.04)
  room.dispose()
  pm.dispose()
  const camera = new T.PerspectiveCamera(35, 1, 0.01, 100)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minDistance = 1.2
  controls.maxDistance = 12
  const draw = () => r.render(scene, camera)
  const scene = new T.Scene()
  scene.environment = env.texture
  scene.environmentIntensity = 0.82
  scene.background = new T.Color('#191919')
  const light = new T.DirectionalLight(0xfff2df, 2.2)
  light.position.set(4, 6, 4)
  scene.add(light)
  const rim = new T.DirectionalLight(0xbcdfff, 2)
  rim.position.set(-3, 2, -4)
  scene.add(rim)
  controls.addEventListener('change', draw)
  let current,
    customLight,
    lightRequest = 0,
    frame,
    flatView = false,
    seq = 0
  function dispose(obj) {
    obj?.traverse((o) => {
      o.geometry?.dispose()
      for (const m of [o.material].flat().filter(Boolean)) {
        Object.values(m).forEach((v) => {
          if (v?.isTexture) {
            v.image?.close?.()
            v.dispose()
          }
        })
        m.dispose()
      }
    })
    if (obj) scene.remove(obj)
  }
  function clear() {
    seq++
    dispose(current)
    current = null
    draw()
  }
  function reset() {
    camera.position.set(2.4, 1.45, 4).setLength(3.95)
    if (flatView) camera.position.set(0, 0, 3.8)
    controls.target.set(0, 0, 0)
    controls.update()
    draw()
  }
  function resize(w, h) {
    r.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    draw()
  }
  async function show(a, flat = false) {
    clear()
    const ticket = seq
    let obj
    if (a.type === 'Model') {
      obj = await model(a, r)
      if (a.maps.color) {
        const meshes = []
        obj.traverse((o) => {
          if (o.isMesh && !Array.isArray(o.material) && !o.material?.map && o.geometry.attributes.uv)
            meshes.push(o)
        })
        if (meshes.length) {
          const pbr = await material(a)
          for (const mesh of meshes) {
            mesh.material?.dispose()
            mesh.material = pbr
          }
        }
      }
    } else if (a.type === 'Material') {
      obj = new T.Mesh(
        flat ? new T.BoxGeometry(2, 2, 0.05) : new T.SphereGeometry(1, 128, 96),
        await material(a),
      )
    } else {
      const map = await texture(a, 'source')
      if (a.type === 'Image') map.colorSpace = T.SRGBColorSpace
      const aspect = map.image.width / map.image.height
      obj = new T.Mesh(
        a.type === 'HDRI' && !flat
          ? new T.SphereGeometry(1, 96, 64)
          : new T.PlaneGeometry(2, 2 / aspect),
        new T.MeshBasicMaterial({
          map,
          side: T.DoubleSide,
          toneMapped: a.type === 'HDRI',
          transparent: true,
        }),
      )
    }
    if (seq !== ticket) {
      dispose(obj)
      return
    }
    const box = new T.Box3().setFromObject(obj)
    const size = box.getSize(new T.Vector3())
    if (!size.length()) {
      dispose(obj)
      throw Error('No visible geometry')
    }
    const scale = a.type === 'Model' ? 2.85 / size.length() : 2 / Math.max(size.x, size.y, size.z)
    obj.position.sub(box.getCenter(new T.Vector3()))
    current = new T.Group()
    current.add(obj)
    current.scale.setScalar(scale)
    scene.add(current)
    flatView = flat || a.type === 'Image'
    reset()
    draw()
  }
  return {
    show,
    clear,
    reset,
    resize,
    spin(enabled) {
      cancelAnimationFrame(frame)
      controls.autoRotate = enabled
      if (!enabled) return
      let prev = performance.now()
      function tick(now) {
        controls.update(Math.min(0.1, (now - prev) / 1000))
        prev = now
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    },
    tile(value) {
      current?.traverse((o) => {
        for (const map of Object.values(o.material || {}))
          if (map?.isTexture) {
            map.wrapS = map.wrapT = T.RepeatWrapping
            map.repeat.set(value, value)
            map.needsUpdate = true
          }
      })
      draw()
    },
    async illuminate(a) {
      const id = ++lightRequest
      const tex = a ? await texture(a, 'source') : null
      if (id !== lightRequest) {
        tex?.dispose()
        return
      }
      customLight?.dispose()
      customLight = tex
      if (tex) tex.mapping = T.EquirectangularReflectionMapping
      light.visible = rim.visible = !tex
      scene.environment = tex || env.texture
      draw()
    },
    capture(a) {
      if (!current) throw Error('Wait for the viewer to load')
      const size = r.getSize(new T.Vector2())
      const image = document.createElement('canvas')
      image.width = image.height = 640
      try {
        resize(640, 640)
        image.getContext('2d').drawImage(canvas, 0, 0)
      } finally {
        resize(size.x, size.y)
      }
      return finish(image, a)
    },
    expose(v) {
      r.toneMappingExposure = v
      draw()
    },
    wire(v) {
      current?.traverse((o) => {
        for (const m of [o.material].flat()) if (m) m.wireframe = v
      })
      draw()
    },
  }
}
const worker = document.createElement('canvas')
let renderer
export async function thumbnail(a, preview = false, embedded) {
  const role =
    preview && a.maps.preview
      ? 'preview'
      : a.type === 'Image' && !/^(tiff?|exr|hdr)$/.test(a.ext)
        ? 'source'
        : null
  if (embedded || role) {
    try {
      const c = document.createElement('canvas')
      c.width = c.height = 360
      const ctx = c.getContext('2d')
      const img = embedded
        ? await createImageBitmap(
            new ImageData(new Uint8ClampedArray(embedded.pixels), embedded.width, embedded.height),
            { imageOrientation: 'flipY' },
          )
        : /\.dds$/i.test(a.maps[role])
          ? await ddsBitmap(await readAsset(a, role))
          : await createImageBitmap(new Blob([await readAsset(a, role)]))
      const scale = 360 / Math.max(img.width, img.height)
      ctx.fillStyle = '#1c1d21'
      ctx.fillRect(0, 0, 360, 360)
      ctx.drawImage(
        img,
        (360 - img.width * scale) / 2,
        (360 - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      )
      img.close()
      return finish(c, a)
    } catch (err) {
      if (a.type === 'Image') throw err
    }
  }
  if (!renderer) {
    renderer = studio(worker)
    renderer.resize(360, 360)
  }
  try {
    await renderer.show(a)
    return await finish(worker, a)
  } finally {
    renderer.clear()
  }
}
async function finish(canvas, a) {
  const c = document.createElement('canvas')
  c.width = c.height = 48
  const ctx = c.getContext('2d')
  ctx.drawImage(canvas, 0, 0, 48, 48)
  const d = ctx.getImageData(0, 0, 48, 48).data
  let r = 0,
    g = 0,
    b = 0,
    n = 0
  for (let i = 0; i < d.length; i += 4) {
    if (Math.abs(d[i] - 28) + Math.abs(d[i + 1] - 29) + Math.abs(d[i + 2] - 33) < 9) continue
    r += d[i]
    g += d[i + 1]
    b += d[i + 2]
    n++
  }
  const color = new T.Color().setRGB(
    r / (n || 1) / 255,
    g / (n || 1) / 255,
    b / (n || 1) / 255,
    T.SRGBColorSpace,
  )
  const hsl = color.getHSL({}, T.SRGBColorSpace)
  const hue =
    hsl.s < 0.13
      ? 'neutral'
      : [
          'red',
          'orange',
          'yellow',
          'green',
          'green',
          'teal',
          'cyan',
          'blue',
          'blue',
          'purple',
          'pink',
          'red',
        ][Math.round(hsl.h * 12) % 12]
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  await opd.call('cache', [a.id, new Uint8Array(await blob.arrayBuffer())])
  return [hue, hsl.l < 0.34 ? 'dark' : hsl.l > 0.68 ? 'light' : 'midtone']
}

// Reuse the library lighting, controls and material shader before indexing finishes.
export function generationPreview(canvas) {
  let view
  return {
    clear() {
      view?.clear()
    },
    async show(files, flat = false) {
      const roles = {
        '_Color.png': 'color',
        '_NormalGL.png': 'normal',
        '_Roughness.png': 'roughness',
        '_Metallic.png': 'metalness',
        '_Height.png': 'height',
        '_AO.png': 'ao',
      }
      const maps = {},
        buffers = {}
      for (const [suffix, data] of Object.entries(files)) {
        const role = roles[suffix] || 'source'
        maps[role] = suffix
        buffers[role] = data
      }
      const ext = maps.source?.slice(1) || 'png'
      view ??= studio(canvas)
      view.resize(512, 512)
      await view.show(
        {
          type: ext === 'glb' ? 'Model' : ext === 'hdr' ? 'HDRI' : 'Material',
          ext,
          file: maps.source,
          maps,
          buffers,
        },
        flat,
      )
    },
  }
}
