import * as T from 'three'
import { decodeSplats } from '../shared/splats.cjs'

// Bin centers back to front in camera space. Only the compact instance index changes on orbit.
function depthSorter(mesh, data, order) {
  const matrix = new T.Matrix4()
  const bins = new Uint32Array(65536), depths = new Float32Array(order.count)
  const previous = new T.Vector3()
  return (camera) => {
    mesh.updateWorldMatrix(true, false)
    camera.updateMatrixWorld()
    const m = matrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld).elements
    if (previous.x === m[2] && previous.y === m[6] && previous.z === m[10]) return
    previous.set(m[2], m[6], m[10])
    let min = Infinity, max = -Infinity
    for (let i = 0; i < depths.length; i++) {
      const j = i * 16
      depths[i] = data[j]*m[2] + data[j+1]*m[6] + data[j+2]*m[10]
      min = Math.min(min, depths[i])
      max = Math.max(max, depths[i])
    }
    const scale = 65534 / (max - min || 1)
    bins.fill(0)
    for (let i = 0; i < depths.length; i++) {
      depths[i] = Math.floor((depths[i] - min) * scale)
      bins[depths[i] + 1]++
    }
    for (let i = 1; i < bins.length; i++) bins[i] += bins[i-1]
    for (let i = 0; i < depths.length; i++) order.array[bins[depths[i]]++] = i
    order.needsUpdate = true
  }
}

function framingBox(data, count) {
  // Trim distant reconstruction outliers when estimating the initial camera framing.
  const box = new T.Box3()
  for (let axis = 0; axis < 3; axis++) {
    const centers = [], radii = []
    for (let i = 0; i < count; i += Math.ceil(count / 8192)) {
      centers.push(data[16*i+axis])
      radii.push(data[16*i+4+axis])
    }
    centers.sort((a,b) => a-b)
    radii.sort((a,b) => a-b)
    const trim = Math.floor(centers.length * .01)
    const radius = 2 * radii[Math.floor(radii.length / 2)]
    box.min.setComponent(axis, centers[trim] - radius)
    box.max.setComponent(axis, centers[centers.length - 1 - trim] + radius)
  }
  return box
}

export function splatMesh(bytes, ext, preview) {
  const decoded = decodeSplats(bytes, ext, preview ? 100000 : 500000)
  if (!decoded) return null
  const { data, count } = decoded
  const texture = new T.DataTexture(data, 1024, data.length / 4096, T.RGBAFormat, T.FloatType)
  texture.needsUpdate = true
  const geometry = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(2, 2)
  const order = new T.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('splatIndex', order)
  geometry.instanceCount = count
  geometry.boundingBox = framingBox(data, count)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { splats: { value: texture }, viewport: { value: new T.Vector2() } },
    vertexShader: `
      uniform highp sampler2D splats;
      uniform vec2 viewport;
      attribute float splatIndex;
      varying vec2 delta;
      varying vec4 tint;
      void main() {
        int id = int(splatIndex);
        ivec2 uv = ivec2((id % 256) * 4, id / 256);
        vec4 center = texelFetch(splats,uv,0);
        vec4 view = modelViewMatrix * vec4(center.xyz,1.);
        if (view.z >= -.01) { gl_Position = vec4(0.,0.,2.,1.); return; }
        vec3 scale = texelFetch(splats,uv+ivec2(1,0),0).xyz;
        vec4 q = texelFetch(splats,uv+ivec2(2,0),0);
        q = length(q) > .0001 ? normalize(q) : vec4(0.,0.,0.,1.);
        tint = vec4(texelFetch(splats,uv+ivec2(3,0),0).rgb, center.w);
        mat3 skew = mat3(0.,q.z,-q.y, -q.z,0.,q.x, q.y,-q.x,0.);
        mat3 rotation = mat3(1.) + 2.*(q.w*skew + skew*skew);
        mat3 axes = mat3(modelViewMatrix)*rotation*mat3(scale.x,0.,0., 0.,scale.y,0., 0.,0.,scale.z);
        // Project the oriented 3D covariance through the perspective Jacobian.
        float f = -.5 * viewport.y * projectionMatrix[1][1] / view.z;
        vec3 dx = vec3(1.,0.,-view.x/view.z)*axes*f;
        vec3 dy = vec3(0.,1.,-view.y/view.z)*axes*f;
        float a = dot(dx,dx)+.3, b = dot(dx,dy), c = dot(dy,dy)+.3;
        float mid = .5*(a+c), diff = length(vec2(.5*(a-c),b));
        vec2 sd = sqrt(clamp(vec2(mid+diff,mid-diff),.3,65536.));
        float angle = diff < .0001 ? 0. : .5*atan(2.*b,a-c);
        vec2 axis = vec2(cos(angle),sin(angle));
        delta = position.xy*3.;
        vec2 offset = mat2(axis,vec2(-axis.y,axis.x))*(sd*delta);
        gl_Position = projectionMatrix*view;
        gl_Position.xy += offset * 2. * gl_Position.w / viewport;
      }`,
    fragmentShader: `
      varying vec2 delta;
      varying vec4 tint;
      void main() {
        float r = dot(delta,delta);
        if (r > 9.) discard;
        gl_FragColor = vec4(tint.rgb,tint.a*exp(-.5*r));
      }`,
  })
  material.addEventListener('dispose', () => texture.dispose())
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.rotation.x = Math.PI
  mesh.userData.sortSplats = depthSorter(mesh, data, order)
  mesh.onBeforeRender = (renderer) => renderer.getDrawingBufferSize(material.uniforms.viewport.value)
  return mesh
}
