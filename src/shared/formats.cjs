const directModel = (ext) => /^(glb|cast|obj|stl|ply|3mf|splat|vdb)$/.test(ext)
const isModel = (ext) => directModel(ext) || /^(blend|fbx|gltf|usd[acz]?)$/.test(ext)
const isArtwork = (ext) => /^(ai|pdf|psd|psb|cdr|ora|kra|gif|ico|heic|heif)$/.test(ext)
const previewOnly = (asset) => isArtwork(asset.ext) || asset.ext === '3mf' || asset.ext === 'splat' || asset.gaussian
const isGaussianHeader = (header) =>
  ['scale_0', 'rot_0', 'opacity', 'f_dc_0'].every((key) => header.includes(' ' + key))
module.exports = { isArtwork, directModel, isModel, previewOnly, isGaussianHeader }
