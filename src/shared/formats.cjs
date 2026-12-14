const directModel = (ext) => /^(glb|cast|obj|stl|ply|3mf|splat|vdb)$/.test(ext)
const isModel = (ext) => directModel(ext) || /^(blend|fbx|gltf|usd[acz]?)$/.test(ext)
const previewOnly = (asset) => asset.ext === '3mf' || asset.ext === 'splat' || asset.gaussian
const isGaussianHeader = (header) =>
  ['scale_0', 'rot_0', 'opacity', 'f_dc_0'].every((key) => header.includes(' ' + key))
module.exports = { directModel, isModel, previewOnly, isGaussianHeader }
