import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
export const presets = [
  'Fluted vase',
  'Table lamp',
  'Loop sculpture',
  'Oak stool',
  'Terrazzo',
  'Glazed tile',
  'Brushed metal',
  'Walnut',
  'Studio HDRI',
]
const png = (c) =>
  new Promise((resolve) => c.toBlob(async (b) => resolve(new Uint8Array(await b.arrayBuffer()))))
export async function make(kind, color) {
  if (kind === 8) {
    const w = 512,
      h = 256,
      head = new TextEncoder().encode(
        '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ' + h + ' +X ' + w + '\n',
      )
    const data = new Uint8Array(head.length + w * h * 4)
    data.set(head)
    for (let i = 0; i < w * h; i++) {
      const x = (i % w) / w,
        y = Math.floor(i / w) / h
      const light = ((x > 0.28 && x < 0.42) || (x > 0.68 && x < 0.72)) && y > 0.18 && y < 0.56
      const b = light ? 240 : Math.round(28 + 95 * (1 - y) + 38 * Math.cos(x * 12) ** 8)
      data.set([b, b * 0.95, b * 0.91, light ? 132 : 128], head.length + i * 4)
    }
    return { '.hdr': data }
  }
  if (kind >= 4) {
    const c = document.createElement('canvas')
    c.width = c.height = 1024
    const ctx = c.getContext('2d')
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1024, 1024)
    if (kind === 4)
      for (let i = 0; i < 8000; i++) {
        ctx.fillStyle = ['#363534', '#ecdec4', '#a86542', '#f6efdf', '#898578'][i % 5]
        const x = Math.random() * 1024,
          y = Math.random() * 1024,
          r = 1 + Math.random() ** 4 * 15
        ctx.beginPath()
        for (let j = 0; j < 6; j++) ctx.lineTo(x + r * Math.cos(j), y + r * Math.sin(j) * 0.7)
        ctx.fill()
      }
    if (kind === 5)
      for (let i = 0; i < 64; i++) {
        const x = (i % 8) * 128,
          y = Math.floor(i / 8) * 128
        ctx.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.26 + ')'
        ctx.fillRect(x, y, 128, 128)
        ctx.strokeStyle = '#d7cebc'
        ctx.lineWidth = 4
        ctx.strokeRect(x, y, 128, 128)
        ctx.strokeStyle = '#ffffff47'
        ctx.strokeRect(x + 5, y + 5, 118, 118)
      }
    const image = ctx.getImageData(0, 0, 1024, 1024),
      d = image.data
    for (let y = 0; y < 1024; y++) {
      const line = (Math.random() - 0.5) * 34
      for (let x = 0; x < 1024; x++) {
        const v = y + 6 * Math.sin(x * 0.01227 + y * 0.04) + 2 * Math.sin(x * 0.02454)
        const s =
          (Math.random() - 0.5) * 16 +
          (kind === 7
            ? 18 * Math.sin(v * 0.37) + 9 * Math.sin(v * 2) + line * 0.45
            : kind === 6
              ? line
              : 0)
        for (let j = 0; j < 3; j++) d[(y * 1024 + x) * 4 + j] += s
      }
    }
    ctx.putImageData(image, 0, 0)
    const files = { '_Color.png': await png(c) }
    for (let i = 0; i < d.length; i += 4)
      d[i] = d[i + 1] = d[i + 2] = (kind === 5 ? 46 : kind === 6 ? 67 : 115) + d[i] * 0.22
    ctx.putImageData(image, 0, 0)
    files['_Roughness.png'] = await png(c)
    if (kind === 6) {
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, 1024, 1024)
      files['_Metallic.png'] = await png(c)
    }
    return files
  }
  const group = new T.Group()
  function part(geo, tint, y, metal = 0) {
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ color: tint, metalness: metal, roughness: 0.32, side: T.DoubleSide }),
    )
    m.position.y = y
    group.add(m)
    return m
  }
  function lathe(points, tint, metal = 0) {
    return part(
      new T.LatheGeometry(
        points.map((p) => new T.Vector2(...p)),
        192,
      ),
      tint,
      0,
      metal,
    )
  }
  const cyl = (r, h, y, tint, metal) => part(new T.CylinderGeometry(r, r, h, 96), tint, y, metal)
  if (kind === 0) {
    const v = lathe(
      [
        [0, 0],
        [0.55, 0],
        [0.58, 0.06],
        [0.69, 0.38],
        [0.73, 0.73],
        [0.69, 1.04],
        [0.59, 1.27],
        [0.36, 1.52],
        [0.28, 1.7],
        [0.28, 2],
        [0.22, 2],
        [0.22, 1.7],
        [0.3, 1.52],
        [0.5, 1.2],
        [0.5, 0.1],
        [0, 0.1],
      ],
      color,
    )
    const pos = v.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const k = 1 + 0.036 * Math.cos(32 * Math.atan2(pos.getX(i), pos.getZ(i)))
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k)
    }
    v.geometry.computeVertexNormals()
  } else if (kind === 1) {
    cyl(0.56, 0.12, 0.06, color)
    cyl(0.064, 1.35, 0.78, '#c79854', 0.8)
    lathe(
      [
        [0.94, 1.1],
        [0.94, 1.15],
        [0.89, 1.34],
        [0.76, 1.52],
        [0.57, 1.67],
        [0.32, 1.77],
        [0, 1.8],
      ],
      color,
      0.18,
    )
    part(new T.SphereGeometry(0.29, 48, 32), '#fff1cf', 1.16)
  } else if (kind === 2) {
    part(new T.TorusKnotGeometry(0.76, 0.22, 256, 48, 2, 3), color, 1.3, 0.56)
    cyl(0.68, 0.18, 0, '#393537')
  } else {
    cyl(0.85, 0.16, 1.38, color)
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      const leg = part(new T.CylinderGeometry(0.09, 0.055, 1.35, 24), color, 0.67)
      leg.position.set(0.62 * Math.cos(a), 0.67, 0.62 * Math.sin(a))
      leg.rotation.set(-0.19 * Math.sin(a), 0, 0.19 * Math.cos(a))
    }
    part(new T.TorusGeometry(0.64, 0.035, 16, 80), '#393636', 0.48, 0.65).rotation.x = Math.PI / 2
  }
  return { '.glb': new Uint8Array(await new GLTFExporter().parseAsync(group, { binary: true })) }
}
export async function samples() {
  const colors = [
    '#b96543',
    '#dfa64a',
    '#89aea9',
    '#ba8456',
    '#cbbfae',
    '#458982',
    '#b6ada0',
    '#945830',
    '#ccc',
  ]
  for (const [i, name] of presets.entries())
    await opd.call('generate', [name, await make(i, colors[i]), true])
}
