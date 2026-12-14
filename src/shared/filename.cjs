function filenameError(stem, ext) {
  if (typeof stem !== 'string' || !stem.trim()) return 'Enter a filename.'
  if (stem !== stem.trim() || /^\.|\.$/.test(stem)) return 'Remove spaces or periods at either end.'
  if (/[<>:"/\\|?*\x00-\x1f]/.test(stem)) return 'Remove invalid characters such as < > : " / \\ | ? *'
  if (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|$)/i.test(stem))
    return 'Windows reserves this name. Choose a different one.'
  if (stem.length + ext.length > 255) return 'Use at most ' + (255 - ext.length) + ' characters.'
  return ''
}
module.exports = { filenameError }
