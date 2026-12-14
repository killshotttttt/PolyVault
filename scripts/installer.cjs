const fs = require('node:fs'),
  p = require('node:path'),
  { execFileSync } = require('node:child_process')
const { version } = require('../package.json')
const compiler =
  process.env.MAKENSIS ||
  p.join(process.env.LOCALAPPDATA, 'electron-builder/Cache/nsis/nsis-3.0.4.1/makensis.exe')
const root = 'out/PolyVault-win32-x64'
const files = [],
  dirs = []
for (const name of fs.readdirSync(root, { recursive: true })) {
  if (/[$"\r\n]/.test(name)) throw Error('Invalid package entry')
  const stat = fs.statSync(p.join(root, name))
  if (stat.isDirectory()) dirs.push(name)
  else files.push(name)
}
if (!files.includes('PolyVault.exe') || files.some((n) => /setup.*exe$/i.test(n)))
  throw Error('Invalid package')
fs.mkdirSync('installers', { recursive: true })
fs.writeFileSync(
  'out/remove.nsh',
  '\ufeff' +
    [
      ...files.map((f) => 'Delete "$INSTDIR\\' + f + '"'),
      ...dirs.sort((a, b) => b.length - a.length).map((d) => 'RMDir "$INSTDIR\\' + d + '"'),
    ].join('\r\n'),
)
execFileSync(
  fs.existsSync(compiler) ? compiler : 'makensis.exe',
  ['/NOCD', '/V2', '/DVERSION=' + version, 'scripts/setup.nsi'],
  { stdio: 'inherit' },
)
console.log('Built PolyVault ' + version + ' setup from ' + files.length + ' files')
