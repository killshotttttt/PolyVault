import * as T from 'three'

export async function volumeMesh(asset, preview) {
  const { data, dims, world, level } = await opd.call('volume', [asset.id, preview])
  const density = new T.Data3DTexture(data, ...dims)
  density.format = T.RedFormat
  density.minFilter = density.magFilter = T.LinearFilter
  density.unpackAlignment = 1
  density.needsUpdate = true
  const material = new T.ShaderMaterial({
    transparent: true,
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      density: { value: density },
      level: { value: level },
      steps: { value: preview ? 108 : 180 },
    },
    vertexShader: `
      varying vec3 eye, ray;
      void main() {
        eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        ray = position - eye;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D density;
      uniform bool level;
      uniform float steps;
      varying vec3 eye, ray;
      float field(vec3 p) { return texture(density, p).r; }
      void main() {
        vec3 dir = normalize(ray);
        vec3 a = (-.5 - eye) / dir, b = (.5 - eye) / dir;
        vec3 lo = min(a,b), hi = max(a,b);
        float start = max(0., max(lo.x, max(lo.y,lo.z)));
        float end = min(hi.x, min(hi.y, hi.z));
        float stepSize = 1. / steps;
        vec3 light = normalize(vec3(.6,1.,.45));
        vec4 color = vec4(0.);
        for (float t = start + stepSize * .5; t < end; t += stepSize) {
          vec3 p = eye + dir*t + .5;
          float v = field(p);
          if (v < (level ? .5 : .002)) continue;
          float shade;
          if (level) {
            vec3 e = vec3(stepSize,0.,0.);
            vec3 normal = vec3(field(p-e.xyy)-field(p+e.xyy),
              field(p-e.yxy)-field(p+e.yxy),field(p-e.yyx)-field(p+e.yyx));
            shade = .15 + .85 * max(0.,dot(normal / max(length(normal),.001),light));
          } else {
            float shadow = field(p + light*.025) + field(p + light*.065) + field(p + light*.13);
            shade = .19 + .93 * exp(-1.7 * shadow);
          }
          float alpha = level ? 1. : 1.-exp(-v*stepSize*15.);
          color += (1.-color.a) * alpha * vec4(vec3(.85,.92,1.) * shade,1.);
          if (color.a > .99) break;
        }
        if (color.a < .001) discard;
        gl_FragColor = vec4(color.rgb/color.a,color.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  material.addEventListener('dispose', () => density.dispose())
  const mesh = new T.Mesh(new T.BoxGeometry(), material)
  mesh.scale.fromArray(world)
  return mesh
}
