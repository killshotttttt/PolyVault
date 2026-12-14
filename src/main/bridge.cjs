const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { scan } = require('./catalog.cjs')

function installation(appData, script, version, action) {
  if (!/^(4\.[2-9]|[5-9]\.\d+)$/.test(version)) throw Error('Unsupported Blender version')
  const root = path.join(appData, 'Blender Foundation', 'Blender', version)
  if (!fs.existsSync(root)) throw Error('Start this Blender version once first')
  const file = path.join(root, 'scripts', 'startup', 'openpolydex_bridge.py')
  const marker = '# OpenPolyDex managed drag bridge\n'
  const content = marker + fs.readFileSync(script, 'utf8')
  let old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  if (old && !old.startsWith(marker)) throw Error('A different bridge already exists at ' + file)
  if (action === 'install') {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
    old = content
  } else if (action === 'remove' && old) {
    fs.unlinkSync(file)
    old = ''
  }
  return old === content ? 'Installed' : old ? 'Update available' : 'Not installed'
}

async function downloadedAsset(dir, item) {
  const { items } = await scan([dir])
  const type =
    {
      '3D Model': 'Model',
      'Plain Image': 'Image',
      Atlas: 'Material',
      Decal: 'Material',
      Terrain: 'Material',
      'HDRI Element': 'HDRI',
      Brush: 'Image',
    }[item.kind] || item.kind
  const a =
    items.find((x) => x.type === type) || (type === 'Material' && items.find((x) => x.type === 'Image'))
  if (!a) throw Error('No compatible Blender file. Try another format.')
  return a
}

// Only a successful Blender drop creates the request marker. Escaping a drag costs no bandwidth.
function onlineDrop(cache, write, resolve, item = {}) {
  const file = path.join(cache, randomUUID() + '.opdasset')
  const type = item.kind === '3D Model' ? 'Model' : item.kind === 'HDRI Element' ? 'HDRI' :
    ['Model','HDRI','Image'].includes(item.kind) ? item.kind : 'Material'
  write(file, { pending: true, type, name:item.name })
  const marker = file + '.request'
  const expiry = Date.now() + 120000
  const timer = setInterval(async () => {
    if (!fs.existsSync(marker)) {
      if (Date.now() > expiry) {
        clearInterval(timer)
        fs.rmSync(file, { force: true })
      }
      return
    }
    clearInterval(timer)
    let data
    try {
      fs.unlinkSync(marker)
      data = await resolve()
    } catch (e) {
      data = {error:e.message}
    }
    // Windows may lock the destination while Blender polls the pending descriptor.
    for(let attempt=0;attempt<8;attempt++){
      try {
        write(file,data)
        break
      } catch(e) {
        if(!['EPERM','EBUSY','EACCES'].includes(e.code)||attempt===7){
          console.error('Could not publish Blender drop',e.message)
          break
        }
        await new Promise(done=>setTimeout(done,25*(attempt+1)))
      }
    }
    setTimeout(() => fs.rmSync(file, { force: true }), 300000).unref()
  }, 150)
  timer.unref()
  return file
}
module.exports = { installation, downloadedAsset, onlineDrop }
