module.exports = (win, app) => {
  // Check the packaged dependency without requesting credentials or contacting Google.
  if (typeof require('google-auth-library').GoogleAuth !== 'function')
    throw Error('Missing Google authentication support')
  const w = win.webContents
  w.setBackgroundThrottling(false)
  const requests = []
  w.session.webRequest.onBeforeRequest({ urls: ['https://*/*', 'http://*/*'] }, (details, done) => {
    requests.push(details.url)
    done({})
  })
  w.on('console-message', (event) => console.log(event.message))
  if (process.env.OPD_DUPLICATE_CAPTURE || process.env.OPD_RENAME_CAPTURE) {
    w.on('console-message', async (event) => {
      const path = event.message === 'Duplicate review capture' ? process.env.OPD_DUPLICATE_CAPTURE :
        event.message === 'Rename review capture' ? process.env.OPD_RENAME_CAPTURE : null
      if (!path) return
      w.invalidate()
      await w.capturePage()
      await new Promise((ok) => setTimeout(ok, 350))
      const shot = await w.capturePage()
      require('node:fs').writeFileSync(path, shot.toPNG())
    })
  }
  w.on('did-finish-load', async () => {
    try {
      if (process.env.OPD_PBR_TEST) {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms))
        async function capture(name) {
          await w.executeJavaScript('document.getAnimations().forEach(a=>a.finish())')
          w.invalidate()
          await wait(400)
          await w.capturePage()
          await wait(200)
          require('node:fs').writeFileSync(
            require('node:path').join(app.getPath('temp'), 'pbr-' + name + '.png'),
            (await w.capturePage()).toPNG(),
          )
        }
        await w.executeJavaScript(`(async()=>{
         const get=id=>document.getElementById(id)
         const wait=async f=>{for(let i=0;i<500;i++){if(f())return;await new Promise(r=>setTimeout(r,100))}throw Error(get('pbrStatus').textContent+' '+get('status').textContent)}
         await wait(()=>get('status').textContent.includes('indexed'))
         get('create').click()
         await wait(()=>document.querySelectorAll('#pbrSamples canvas').length===4)
         get('provider').value='openai'
         get('providerSettings').click()
         await wait(()=>get('credentials').open)
         get('providerKey').value='mock-local-test'
         get('authSave').click()
         await wait(()=>!get('credentials').open)
         const config=await opd.call('providerStatus','openai')
         if(!config.saved||JSON.stringify(config).includes('mock-local-test'))throw Error('Credential leak')
         get('provider').value='vertex'
         get('pbrSamples').firstChild.click()
         await wait(()=>!get('pbrThumb').hidden)
        })()`)
        await capture('input')
        await require('./test-retry.cjs')(w)
        // Intercept the main-process provider call. Never send fixtures or credentials online.
        const mapPrompts = []
        let mapReference
        let calls = 0
        const originalFetch = globalThis.fetch
        globalThis.fetch = async (url, opts) => {
          const editing = calls === 0 || calls >= 4
          if (calls >= 4) {
            const ref = Buffer.from(await opts.body.get('image[]').arrayBuffer())
            if (mapReference && !mapReference.equals(ref)) throw Error('Map reference changed')
            mapReference = ref
            if (calls === 6) {
              calls++
              return new Response('', { status: 429 })
            }
            mapPrompts.push(opts.body.get('prompt'))
          }
          if (
            url !== 'https://api.openai.com/v1/images/' + (editing ? 'edits' : 'generations') ||
            opts.headers.Authorization !== 'Bearer mock-local-test'
          )
            throw Error('Wrong provider request')
          const encoded = require('node:fs')
            .readFileSync(
              require('node:path').join(
                __dirname,
                'fixtures',
                calls++ % 2 ? 'reference.png' : '98f4.png',
              ),
            )
            .toString('base64')
          return Response.json({ data: [{ b64_json: encoded }] })
        }
        try {
          await w.executeJavaScript(`(async()=>{
            const get=id=>document.getElementById(id)
            const wait=async n=>{
              for(let i=0;i<150;i++){
                if(!get('pbrReview').hidden&&get('pbrChoices').childElementCount===n)return
                await new Promise(r=>setTimeout(r,100))
              }
              throw Error('Missing color choices: '+get('pbrStatus').textContent)
            }
            get('provider').value='openai'
            get('pbrCount').value='1'
            get('pbrAI').click()
            await wait(1)
            get('pbrBack').click()
            get('pbrClear').click()
            get('pbrPrompt').value='White marble'
            get('pbrCount').value='3'
            get('pbrAI').click()
            await wait(3)
            get('pbrChoices').lastChild.click()
            if(get('pbrChoices').lastChild.getAttribute('aria-pressed')!=='true')throw Error('Selection failed')
            get('mapCloud').click()
            get('buildMaps').click()
            const finish=async()=>{
              for(let i=0;i<300;i++){
                if(!get('buildMaps').disabled)return
                await new Promise(r=>setTimeout(r,100))
              }
              throw Error('AI generation timeout')
            }
            await finish()
            if(get('pbrMaps').childElementCount!==3||!get('saveMaps').hidden||!get('mapCost').textContent.includes('3 paid'))throw Error('Resume failed '+get('pbrStatus').textContent)
            get('buildMaps').click()
            await finish()
            if(get('pbrMaps').childElementCount!==6||get('saveMaps').hidden)throw Error('Missing AI maps '+get('pbrStatus').textContent)
          })()`)
          await capture('ai')
          await w.executeJavaScript(`(async()=>{
            const get=id=>document.getElementById(id)
            get('pbrBack').click()
            get('pbrPrompt').value=''
            get('pbrSamples').firstChild.click()
            for(let i=0;i<100&&get('pbrThumb').hidden;i++)await new Promise(r=>setTimeout(r,100))
          })()`)
          if (
            calls !== 10 ||
            new Set(mapPrompts).size !== 5 ||
            !mapPrompts.every((p) => p.includes('technical PBR map'))
          )
            throw Error('Unexpected AI requests')
        } finally {
          globalThis.fetch = originalFetch
        }
        await w.executeJavaScript(`(async()=>{
         const get=id=>document.getElementById(id)
         get('useOriginal').click()
         get('pbrName').value=''
         get('buildMaps').click()
         for(let i=0;i<150&&(get('saveMaps').hidden||get('saveMaps').disabled);i++)await new Promise(r=>setTimeout(r,100))
         if(document.querySelectorAll('#pbrMaps img').length!==6||get('materialResult').hidden||get('saveMaps').hidden)throw Error('Map generation failed '+get('pbrStatus').textContent)
        })()`)
        await capture('review')
        const output = await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id)
          const first=get('materialPreview').toDataURL()
          if(!get('generatedName').textContent.startsWith('Material '))throw Error('Missing auto name')
          get('materialFlat').click()
          for(let i=0;i<100&&get('materialPreview').toDataURL()===first;i++)await new Promise(r=>setTimeout(r,50))
          if(get('materialPreview').toDataURL()===first)throw Error('Flat preview did not change')
          get('saveMaps').click()
          for(let i=0;i<300;i++){
            if(get('creator').hidden&&get('name').textContent===get('generatedName').textContent.replaceAll('-',' ')&&get('files').childElementCount===6&&get('still').naturalWidth&&!get('error').textContent)return get('files').textContent
            await new Promise(r=>setTimeout(r,100))
          }
          throw Error([get('name').textContent,get('files').textContent,get('pbrStatus').textContent,get('error').textContent].join(' '))
        })()`)
        if (requests.length) throw Error('Unexpected network request')
        const generated = await w.executeJavaScript(
          `opd.call('snapshot').then(s=>s.items.filter(x=>x.file.includes('Generated')))`,
        )
        const colors = generated.filter((x) => x.type === 'Image'),
          sets = generated.filter((x) => x.type === 'Material')
        if (
          colors.length !== 6 ||
          sets.length !== 3 ||
          sets.some((x) => Object.keys(x.maps).length !== 6)
        )
          throw Error('Wrong generated file counts ' + colors.length + ' ' + sets.length)
        console.log('Auto-saved 6 colors and 3 complete materials', output)
        app.exit(0)
        return
      }
      if (process.env.OPD_PHOTO_FIXTURES) {
        const fs = require('node:fs'),
          path = require('node:path'),
          dir = process.env.OPD_PHOTO_FIXTURES
        const wait = (ms) => new Promise((r) => setTimeout(r, ms))
        for (let i = 0; i < 300; i++) {
          if (
            await w.executeJavaScript(
              "document.getElementById('status').textContent.includes('indexed')",
            )
          )
            break
          await wait(100)
        }
        await w.executeJavaScript("document.getElementById('photo').click()")
        await w.executeJavaScript('document.getAnimations().forEach(a=>a.finish())')
        w.invalidate()
        await wait(550)
        await w.capturePage()
        await wait(250)
        fs.writeFileSync(path.join(dir, 'dialog.png'), (await w.capturePage()).toPNG())
        for (const ext of ['jpg', 'png', 'webp', 'gif', 'avif', 'tiff', 'heic']) {
          const bytes = fs.readFileSync(path.join(dir, 'image.' + ext)).toString('base64')
          const hit = await w.executeJavaScript(`(async()=>{
            const get=id=>document.getElementById(id)
            const data=new DataTransfer()
            data.items.add(new File([Uint8Array.from(atob('${bytes}'),c=>c.charCodeAt(0))],'image.${ext}'))
            get('reference').files=data.files
            get('reference').dispatchEvent(new Event('change'))
            for(let i=0;i<150;i++){
              await new Promise(r=>setTimeout(r,100))
              if(get('photoStatus').textContent)throw Error('${ext} '+get('photoStatus').textContent)
              if(!get('resultsBar').hidden&&!get('imageSearch').open){
                const name=get('name').textContent
                get('clearSimilar').click()
                return name
              }
            }
            throw Error('Search timeout ${ext}')
          })()`)
          console.log(ext, hit)
        }
        app.exit(0)
        return
      }
      if (process.env.OPD_MENU_TEST) {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms))
        for (let i = 0; i < 200; i++) {
          if (
            await w.executeJavaScript(
              "document.getElementById('status').textContent.includes('indexed')",
            )
          )
            break
          await wait(100)
        }
        const fs = require('node:fs'),
          path = require('node:path')
        for (const id of ['extension', 'order', 'rig']) {
          const rect = await w.executeJavaScript(
            `(()=>{
            const select=document.getElementById('${id}')
            if(select.id==='extension'){
              for(let i=0;i<6;i++)select.add(select.options[1].cloneNode(true))
            }
            if(select.id==='rig'){
              document.getElementById('clipPreview').hidden=false
              select.hidden=false
              for(let i=0;i<25;i++)select.add(new Option('An unusually long name for the current preview skeleton '+i))
            }
            select.focus()
            select.showPicker()
            if(!select.matches(':open')||getComputedStyle(select).appearance!=='base-select')throw Error('Menu failed to open')
            return select.getBoundingClientRect().toJSON()
          })()`,
            true,
          )
          await wait(350)
          await w.capturePage()
          w.invalidate()
          await wait(200)
          const page = await w.capturePage()
          fs.writeFileSync(path.join(app.getPath('temp'), 'opd-' + id + '.png'), page.toPNG())
          console.log(id, rect.width)
          if (id === 'order') {
            for (const keyCode of ['Down', 'Return']) {
              w.sendInputEvent({ type: 'keyDown', keyCode })
              w.sendInputEvent({ type: 'keyUp', keyCode })
              await wait(80)
            }
            if (await w.executeJavaScript("document.getElementById('order').selectedIndex!==2"))
              throw Error('Keyboard selection failed')
            continue
          }
          w.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
          w.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
          await wait(100)
          if (await w.executeJavaScript("!!document.querySelector('select:open')"))
            throw Error('Escape failed')
        }
        app.exit(0)
        return
      }
      if (process.env.OPD_MOTION_TEST) {
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        for (let i = 0; i < 300; i++) {
          if (
            await w.executeJavaScript(
              'document.getElementById("status").textContent.includes("indexed")',
            )
          )
            break
          await wait(100)
        }
        w.debugger.attach()
        for (const value of ['no-preference', 'reduce']) {
          await w.debugger.sendCommand('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value }],
          })
          w.invalidate()
          await wait(400)
          const state = await w.executeJavaScript(`(()=>{
            const get=id=>document.getElementById(id)
            if(!get('grid').childElementCount)throw Error('Missing gallery')
            const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
            const before=get('scroll').getAnimations().map(a=>a.playState)
            const click=()=>get('chips').children[1].click()
            click()
            click()
            const effects=get('scroll').getAnimations().length
            const cards=[...get('grid').children].some(card=>card.getAnimations().length)
            const details=document.querySelector('details')
            details.open=false
            const fold=getComputedStyle(details,'::details-content').transitionDuration
            details.open=true
            get('settings').click()
            get('preferences').lastElementChild.click()
            const tabs=getComputedStyle(get('preferences'),'::before').transitionDuration
            const dialog=getComputedStyle(get('options')).transitionDuration
            get('options').close()
            return {effects,cards,fold,tabs,dialog,reduced,before}
          })()`)
          console.log(value, JSON.stringify(state))
          const enabled = value === 'no-preference'
          if (
            state.cards ||
            state.effects !== Number(enabled) ||
            [state.fold, state.tabs, state.dialog].some((time) => parseFloat(time) > 0 !== enabled)
          )
            throw Error('Unexpected animation state')
        }
        w.debugger.detach()
        app.exit(0)
        return
      }
      if (process.env.OPD_THEME_TEST) {
        await w.insertCSS('*{animation:none!important;transition:none!important}')
        const wait = (ms) => new Promise((r) => setTimeout(r, ms))
        async function capture(name) {
          await wait(500)
          await w.executeJavaScript('document.getAnimations().forEach(a=>a.finish())')
          w.invalidate()
          await wait(350)
          const img = await w.capturePage()
          require('node:fs').writeFileSync(
            require('node:path').join(app.getPath('temp'), 'opd-ui-' + name + '.png'),
            img.toPNG(),
          )
          const overflow = await w.executeJavaScript(
            `[...document.querySelectorAll('aside,main,article,#viewerTools,#detail,#creator,#createSteps,.crumbs,#filters,#webFilters,dialog[open],#rail,#folders')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.id||n.tagName)`,
          )
          if (overflow.length) throw Error(name + ' horizontal overflow in ' + overflow.join(', '))
          if (process.platform === 'win32') {
            const bar = await w.executeJavaScript(`(() => {
              const rect = navigator.windowControlsOverlay.getTitlebarAreaRect()
              const settings = document.getElementById('settings').getBoundingClientRect()
              return [rect.right, rect.height, settings.right, innerWidth, getComputedStyle(document.querySelector('header')).appRegion, getComputedStyle(document.getElementById('settings')).appRegion]
            })()`)
            if (
              !bar[1] ||
              bar[2] > bar[0] ||
              bar[0] >= bar[3] ||
              bar[5] !== 'no-drag' ||
              (!name.includes('settings') && bar[4] !== 'drag')
            )
              throw Error(name + ' title bar conflict ' + JSON.stringify(bar))
          }
          console.log('Layout passed: ' + name)
        }
        for (let i = 0; i < 200; i++) {
          if (await w.executeJavaScript('document.querySelectorAll("#grid img").length===9')) break
          await wait(150)
        }
        await w.executeJavaScript(`(()=>{
          const controls=[...document.querySelectorAll('#density input')]
          const widths=controls.map(input=>{
            input.click()
            if(!input.checked || localStorage.getItem('tileSize')!==input.value) throw Error('Size not saved')
            return document.querySelector('#grid .card').offsetWidth
          })
          controls[1].click()
          if(!(widths[0]<widths[1]&&widths[1]<widths[2]))throw Error('Unexpected grid widths '+widths)
        })()`)
        await capture('wide')
        await w.executeJavaScript(
          "document.querySelectorAll('#grid .card')[1].click();document.getElementById('expand').click()",
        )
        await capture('viewer')
        await w.executeJavaScript("document.getElementById('expand').click()")
        await w.executeJavaScript('document.getElementById("settings").click()')
        await capture('settings')
        await w.executeJavaScript('document.getElementById("options").close()')
        win.setSize(1020, 660)
        await capture('small')
        await w.executeJavaScript("document.getElementById('expand').click()")
        await capture('small-viewer')
        await w.executeJavaScript("document.getElementById('expand').click()")
        await w.executeJavaScript('document.getElementById("create").click()')
        await capture('create')
        await w.executeJavaScript('document.getElementById("local").click()')
        await w.executeJavaScript('document.getElementById("settings").click()')
        await capture('small-settings')
        await w.executeJavaScript('document.getElementById("options").close()')
        await w.executeJavaScript('document.getElementById("browse").click()')
        await wait(2800)
        await capture('web')
        app.exit(0)
        return
      }
      const result = await w.executeJavaScript(`(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms))
    const get=id=>document.getElementById(id)
    async function until(test,message){
      for(let i=0;i<500;i++){if(test())return;await wait(100)}
      throw Error(message+' / '+get('status').textContent+' / '+get('error').textContent)
    }
    await until(()=>get('status').textContent.includes('indexed'),'not indexed')
    for(const img of document.querySelectorAll('.card img'))img.loading='eager'
    await wait(800)
    const status=document.querySelector('#status').textContent
    const cards=[...document.querySelectorAll('.card img')].filter(x=>x.naturalWidth).length
    function search(term){get('query').value=term;get('query').dispatchEvent(new Event('input'))}
    search('ceramic vase')
    await until(()=>get('name').textContent==='Fluted vase'&&!get('error').textContent,'CLIP search')
    get('similar').click()
    await until(()=>document.querySelectorAll('.card').length===8,'similarity ranking')
    get('clearSimilar').click()
    search('a ceramic vessel with a narrow neck')
    get('semantic').click()
    await until(()=>!get('resultsBar').hidden,'semantic query')
    if(get('name').textContent!=='Fluted vase')throw Error('unexpected visual result: '+get('name').textContent)
    await until(()=>!get('error').textContent,'vase render')
    get('live').click(); await until(()=>!get('error').textContent,'live model')
    const image=await new Promise(ok=>get('canvas').toBlob(ok))
    get('clearSimilar').click()
    const data=new DataTransfer()
    data.items.add(new File([image],'unrelated-012.png',{type:'image/png'}))
    get('photo').click()
    if(!get('imageSearch').open)throw Error('Image Search did not open')
    const bad=new DataTransfer()
    bad.items.add(new File(['invalid'],'unsupported.txt'))
    get('dropPhoto').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:bad}))
    if(!get('photoStatus').textContent)throw Error('Missing file feedback')
    get('dismissPhoto').click()
    get('photo').click()
    get('dropPhoto').dispatchEvent(new DragEvent('dragover',{bubbles:true,dataTransfer:data}))
    if(!get('imageSearch').classList.contains('dragging'))throw Error('Drop highlight missing')
    get('dropPhoto').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}))
    await until(()=>!get('resultsBar').hidden&&!get('imageSearch').open,'photo query')
    if(get('name').textContent!=='Fluted vase')throw Error('unexpected reverse result: '+get('name').textContent)
    const queryResult=await opd.call('search',{photo:new Uint8Array(await image.arrayBuffer())})
    console.log('Photo results: '+queryResult.remote.slice(0,5).map(a=>a.name).join(', '))
    if(!queryResult.remote.slice(0,20).some(a=>/vase|pottery|ceramic/i.test(a.name+' '+a.tags)))throw Error('online photo retrieval')
    get('clearSimilar').click()
    const moss=await opd.call('search',{text:'mossy rock'})
    console.log('Text results: '+moss.remote.slice(0,5).map(a=>a.name).join(', '))
    if(!moss.remote.slice(0,10).some(a=>/moss/i.test(a.name+' '+a.tags)&&/rock/i.test(a.name+' '+a.tags)))throw Error('online text retrieval')
    search('glazed tile')
    await until(()=>get('name').textContent==='Glazed tile'&&!get('error').textContent,'material')
    get('live').click(); await until(()=>!get('error').textContent,'live material')
    const pixels=()=>get('canvas').toDataURL()
    const originalLight=pixels()
    get('brighter').click()
    if(+get('exposure').value!==1.05||originalLight===pixels())throw Error('Exposure increase failed')
    get('dimmer').click()
    if(+get('exposure').value!==1)throw Error('Exposure decrease failed')
    get('exposure').value='9'
    get('exposure').dispatchEvent(new Event('change'))
    if(+get('exposure').value!==3||!get('brighter').disabled)throw Error('Exposure bounds failed')
    get('reset').click()
    if(+get('exposure').value!==1||get('brighter').disabled)throw Error('Exposure reset failed')
    const first=pixels()
    get('tiling').value='4';get('tiling').dispatchEvent(new Event('change'))
    if(first===pixels())throw Error('unchanged texture')
    const second=pixels()
    get('light').selectedIndex=1;get('light').dispatchEvent(new Event('change'))
    await until(()=>second!==pixels(),'HDRI lighting')
    const third=pixels()
    get('wire').click()
    if(third===pixels())throw Error('unchanged wireframe')
    get('wire').click()
    get('capture').click()
    await until(()=>get('toast').textContent.includes('Saved thumbnail'),'custom thumbnail')
    document.querySelector('#send').click()
    await wait(150)
    const result={status,cards,filtered:document.querySelectorAll('.card').length,selected:get('name').textContent,error:get('error').textContent}
    get('fav').click()
    await until(()=>get('fav').classList.contains('active'),'favorite')
    get('newFolder').click()
    get('subfolder').value='Collection'
    get('organizeSave').click()
    await until(()=>get('heading').textContent==='Collection'&&get('count').textContent==='0','new folder')
    document.querySelector('#types button').click()
    search('Glazed tile')
    if(!get('fav').classList.contains('active'))throw Error('favorite lost after rescan')
    get('copy').click()
    get('destination').selectedIndex=1
    get('organizeSave').click()
    await until(()=>get('heading').textContent==='Collection'&&get('status').textContent==='10 assets indexed','copy')
    search('Glazed tile')
    function checkCollection(stage){
      if(get('heading').textContent!=='Collection'||get('count').textContent!=='1')
        throw Error(stage+' escaped the selected folder')
    }
    checkCollection('typing')
    get('query').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))
    await until(()=>!get('resultsBar').hidden,'folder semantic search')
    checkCollection('semantic search')
    get('clearSimilar').click()
    checkCollection('clearing results')
    if(get('files').children.length!==2)throw Error('incomplete set')
    get('rename').click()
    if(!get('renameRefs').textContent.includes('.png'))throw Error('missing linked map in rename dialog')
    const editName=value=>{
      get('renameStem').value=value
      get('renameStem').dispatchEvent(new Event('input'))
    }
    if(!get('renameSave').disabled||!get('renameThumb').querySelector('img'))throw Error('rename initial state')
    editName('CON')
    if(!get('renameSave').disabled||!get('renameError').textContent.includes('Windows'))throw Error('reserved filename')
    editName('Long-file-name-'.repeat(15))
    get('renameDialog').style.width='380px'
    if(get('renameDialog').scrollWidth>get('renameDialog').clientWidth+1)throw Error('rename overflow')
    get('renameDialog').style.removeProperty('width')
    editName('Jade ceramic_Color')
    if(get('renamePreview').hidden||get('renameResult').textContent!=='Jade ceramic_Color.png'||get('renameSave').disabled)
      throw Error('rename preview')
    if(${!!process.env.OPD_RENAME_CAPTURE}){
      document.getAnimations().forEach(a=>a.finish())
      await wait(350)
      console.log('Rename review capture')
      await wait(1200)
    }
    get('renameReset').click()
    if(!get('renameSave').disabled||!get('renamePreview').hidden||
       get('renameStem').value+get('renameExt').textContent!==get('renameCurrent').textContent)throw Error('reset rename')
    if(!get('renameDialog').dispatchEvent(new Event('cancel',{cancelable:true})))throw Error('rename blocked Escape')
    get('renameCancel').click()
    get('settings').click()
    get('duplicates').click()
    if(get('duplicateScope').value!=='folder')throw Error('expected current folder scope')
    get('duplicateRetry').click()
    await until(()=>!get('duplicateRetry').hidden,'folder scan')
    if(!get('duplicateStatus').textContent.includes('No duplicate'))throw Error('folder scan escaped folder')
    get('duplicateScope').value='asset'
    get('duplicateScope').dispatchEvent(new Event('change'))
    get('duplicateRetry').click()
    get('duplicateClose').click()
    if(get('duplicateDialog').open)throw Error('background scan blocked library')
    await until(()=>!get('duplicateRetry').hidden,'background scan')
    get('settings').click()
    get('duplicates').click()
    get('duplicateRetry').click()
    await until(()=>get('duplicateDialog').open&&!get('duplicateRetry').hidden,'duplicate scan')
    if(!get('duplicateStatus').textContent.includes('cached'))throw Error('missing cached fingerprints')
    if(document.querySelectorAll('#duplicateResults section').length<2||
       !get('duplicateResults').textContent.includes('Collection')||
       !get('duplicateStatus').textContent.includes('potential savings'))throw Error('duplicate results')
    // Stress the actual result layout with a large group and long Windows paths.
    const list=get('duplicateResults')
    const group=list.querySelector('section')
    const boxes=group.querySelectorAll('input')
    boxes[0].click()
    if(!boxes[1].disabled||get('duplicateRecycle').disabled||!group.querySelector('img'))throw Error('copy protection or thumbnail missing')
    if(!get('duplicateSummary').textContent.includes('1 selected')||!group.textContent.includes('Keep'))throw Error('missing cleanup summary')
    if(${!!process.env.OPD_DUPLICATE_CAPTURE}) {
      document.getAnimations().forEach(a=>a.finish())
      await wait(350)
      console.log('Duplicate review capture')
      await wait(1200)
    }
    get('duplicateSelected').click()
    if(list.querySelectorAll('section').length!==1||!list.querySelector('input:checked'))throw Error('review selected groups')
    get('duplicateSelected').click()
    get('duplicateSearch').value='no-such-path-999'
    get('duplicateSearch').dispatchEvent(new Event('input'))
    if(list.querySelector('section')||get('duplicateRecycle').disabled)throw Error('filter lost selection')
    get('duplicateSearch').value=''
    get('duplicateSearch').dispatchEvent(new Event('input'))
    get('duplicateClear').click()
    if(list.querySelector('input:checked')||!get('duplicateRecycle').disabled)throw Error('clear duplicate selection')
    const activeGroup=list.querySelector('section')
    const activeBoxes=activeGroup.querySelectorAll('input')
    activeBoxes[0].click()
    activeBoxes[0].click()
    if(activeBoxes[1].disabled||!get('duplicateRecycle').disabled)throw Error('copy deselection')
    const sample=activeGroup.querySelector('.row')
    for(let i=0;i<12;i++){
      const row=sample.cloneNode(true)
      row.querySelector('p').textContent=['D:', 'Models', 'Collection '+i, 'texture_'.repeat(22)+'color.png'].join(String.fromCharCode(92))
      activeGroup.append(row)
    }
    for(const width of ['760px','460px']){
      get('duplicateDialog').style.width=width
      if(get('duplicateDialog').scrollWidth>get('duplicateDialog').clientWidth+1)throw Error('duplicate dialog overflow')
      if(list.scrollWidth>list.clientWidth)throw Error('duplicate results overflow horizontally')
      let bottom=activeGroup.querySelector('h4').getBoundingClientRect().bottom
      for(const row of activeGroup.querySelectorAll('.row')){
        const rect=row.getBoundingClientRect()
        if(rect.top<bottom-1||row.querySelector('p').clientWidth<list.clientWidth/2||
           row.querySelector('button').getBoundingClientRect().right>rect.right+1)
          throw Error('duplicate file paths must stack with visible reveal buttons')
        bottom=rect.bottom
      }
    }
    get('duplicateDialog').style.removeProperty('width')
    get('duplicateClose').click()
    await until(()=>!get('duplicateDialog').open,'close duplicate results')
    await wait(2200)
    await opd.call('folder',[get('destination').value,'Watched changes'])
    await until(()=>get('folders').textContent.includes('Watched changes'),'watch folder')
    const setup=await opd.call('sync',true)
    const source=setup.items.find(a=>a.name==='Glazed tile'&&setup.cfg.meta[a.id]?.favorite)
    const shared=await opd.call('share',source.id)
    const copy=shared.items.find(a=>a.root===shared.cfg.syncedRoot)
    if(!copy?.maps.roughness||!shared.cfg.meta[copy.id]?.favorite)throw Error('sync copy failed')
    await opd.call('sync',false)
    get('create').click()
    if(get('creator').hidden||document.querySelector('dialog[open]')||!get('create').classList.contains('chosen')||get('grid').offsetWidth)throw Error('Expected Create workspace')
    get('pbrPrompt').value='Keep this draft'
    get('browse').click()
    await until(()=>!get('catalog').hidden&&get('creator').hidden,'online from Create')
    get('create').click()
    if(!get('catalog').hidden||get('pbrPrompt').value!=='Keep this draft')throw Error('Lost Create draft')
    get('local').click()
    if(!get('creator').hidden||!get('grid').offsetWidth)throw Error('Local workspace missing')
    document.querySelector('#types button').click()
    search('Fluted vase')
    await until(()=>get('name').textContent==='Fluted vase','select rename fixture')
    get('fav').click()
    await until(()=>get('fav').classList.contains('active'),'favorite rename fixture')
    get('tag').value='rename-test'
    get('tag').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))
    await until(()=>get('tags').textContent.includes('rename-test'),'tag rename fixture')
    document.querySelector('#grid .renameCard').click()
    if(get('renameStem').value!=='Fluted vase'||get('renameExt').textContent!=='.glb')throw Error('rename dialog')
    editName('Table lamp')
    if(!get('renameSave').disabled||!get('renameError').textContent.includes('already exists'))throw Error('collision warning')
    editName('Blue porcelain')
    get('renameSave').click()
    await until(()=>!get('renameDialog').open&&get('name').textContent==='Blue porcelain','rename')
    if(!get('fav').classList.contains('active')||!get('tags').textContent.includes('rename-test')||
      !get('files').textContent.includes('Blue porcelain.glb'))throw Error('rename lost metadata')
    document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'F2',bubbles:true}))
    if(!get('renameDialog').open||get('renameStem').value!=='Blue porcelain')throw Error('F2 rename')
    get('renameCancel').click()
    return {...result,rename:true,similarity:true,lighting:true,tiling:true,wireframe:true,capture:true,copy:true,watch:true,sync:true,creator:true,photo:true,semantic:true,online:moss.total}
   })()`)
      if (requests.length) throw Error('Unexpected network request during local search')
      const fixture = (name) =>
        require('node:fs')
          .readFileSync(require('node:path').join(__dirname, 'fixtures', name))
          .toString('base64')
      const evidence = await w.executeJavaScript(`(async()=>{
        const get=id=>document.getElementById(id)
        const bytes=encoded=>Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
        const until=async fn=>{
          for(let i=0;i<250;i++){
            if(fn())return
            await new Promise(ok=>setTimeout(ok,100))
          }
          throw Error('Timed out at '+get('status').textContent+' '+get('name').textContent)
        }
        await opd.call('generate',['98f4',{'_Color.png':bytes('${fixture('98f4.png')}')},false])
        get('reload').click()
        await until(()=>get('status').textContent==='11 assets indexed')
        await new Promise(ok=>setTimeout(ok,2300))
        get('query').value='mossy rock'
        get('semantic').click()
        await until(()=>!get('resultsBar').hidden)
        const textHit=document.querySelector('.card .ellipsis').textContent
        get('clearSimilar').click()
        const data=new DataTransfer()
        data.items.add(new File([bytes('${fixture('reference.png')}')],'photo.png',{type:'image/png'}))
        get('reference').files=data.files
        get('reference').dispatchEvent(new Event('change'))
        await until(()=>!get('resultsBar').hidden)
        return {textHit,photoHit:document.querySelector('.card .ellipsis').textContent}
      })()`)
      console.log(
        JSON.stringify({ ...result, ...evidence, networkRequestsBeforeOnline: requests.length }),
      )
      if (evidence.textHit !== '98f4' || evidence.photoHit !== '98f4' || requests.length)
        throw Error('Private retrieval test failed')
      // Exercise the selection and confirmation flow without invoking the OS Recycle Bin.
      const { dialog, shell } = require('electron')
      const confirm = dialog.showMessageBox, trash = shell.trashItem
      const recycled = []
      let prompts = 0
      try {
        dialog.showMessageBox = async () => ({ response: prompts++ === 0 ? 0 : 1 })
        shell.trashItem = async (file) => recycled.push(file)
        if (shell.trashItem === trash || dialog.showMessageBox === confirm) throw Error('Missing cleanup mocks')
        await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id)
          const wait=async fn=>{
            for(let i=0;i<150;i++){if(fn())return;await new Promise(ok=>setTimeout(ok,100))}
            throw Error('Cleanup timeout '+get('duplicateStatus').textContent)
          }
          get('settings').click()
          get('duplicates').click()
          get('duplicateScope').value='pick'
          get('duplicateScope').dispatchEvent(new Event('change'))
          get('duplicateFilter').value='Glazed'
          get('duplicateFilter').dispatchEvent(new Event('input'))
          const choices=document.querySelectorAll('#duplicateChoices input')
          choices[0].click()
          choices[1].click()
          get('duplicateRetry').click()
          await wait(()=>!get('duplicateRetry').hidden)
          document.querySelector('#duplicateResults input').click()
          get('duplicateRecycle').click()
          await wait(()=>!get('duplicateRecycle').disabled)
          get('duplicateRecycle').click()
          await wait(()=>get('duplicateStatus').textContent.includes('1 moved')&&!get('duplicateClose').disabled)
          get('duplicateClose').click()
        })()`)
        if (prompts !== 2 || recycled.length !== 1) throw Error('Unexpected cleanup action')
      } finally {
        dialog.showMessageBox = confirm
        shell.trashItem = trash
      }
      if (process.env.OPD_ONLINE_TEST) {
        const loaded = await w.executeJavaScript(`(async()=>{
          document.getElementById('online').click()
          const hits=[...document.querySelectorAll('#onlineGrid img')].slice(0,8).map(img=>img.alt)
          console.log('Reverse image matches: '+hits.join(', '))
          if(!hits.some(name=>/mossy rock/i.test(name)))throw Error('Expected matching provider image in first results')
          for(let i=0;i<100;i++){
            const images=[...document.querySelectorAll('#onlineGrid img')].filter(img=>img.naturalWidth>0)
            if(images.length>=3)return images.map(img=>img.alt).slice(0,3)
            await new Promise(ok=>setTimeout(ok,150))
          }
          throw Error('Online preview loading failed')
        })()`)
        console.log('Loaded public previews: ' + loaded.join(', '))
      }
      if (process.env.OPD_STORE_TEST) {
        await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id)
          const until=async fn=>{
            for(let i=0;i<400;i++){
              if(fn())return
              await new Promise(ok=>setTimeout(ok,100))
            }
            throw Error('Store timeout '+get('webMessage').textContent+' '+get('webFormat').textContent)
          }
          get('browse').click()
          await until(()=>get('sources').children.length===4&&!get('pageNext').disabled)
          get('pageNext').click()
          if(!get('pageIndex').textContent.startsWith('Page 2 '))throw Error('Page navigation')
          get('pageBack').click()
          await until(()=>[...get('onlineGrid').querySelectorAll('img')].filter(i=>i.naturalWidth).length>=12)
          for(const anim of document.getAnimations())anim.finish()
          await Promise.all([...get('onlineGrid').querySelectorAll('img')].slice(0,12).map(i=>i.decode()))
          await new Promise(ok=>setTimeout(ok,500))
        })()`)
        w.invalidate()
        await new Promise((resolve) => setTimeout(resolve, 500))
        require('node:fs').writeFileSync(
          require('node:path').join(app.getPath('temp'), 'OPDstore.png'),
          (await w.capturePage()).toPNG(),
        )
        await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id)
          const until=async fn=>{
            for(let i=0;i<500;i++){
              if(fn())return
              await new Promise(ok=>setTimeout(ok,100))
            }
            throw Error('Download timeout '+get('webMessage').textContent+' '+get('webFormat').textContent)
          }
          get('sources').children[2].click()
          get('catalogSearch').value='Rock053'
          get('catalogSearch').dispatchEvent(new Event('input'))
          await until(()=>get('webName').textContent==='Rock 053'&&get('webFormat').value)
          get('getAsset').click()
          await until(()=>get('getAsset').textContent==='Show in folder')
          get('openLocal').click()
          await until(()=>get('status').textContent.includes('indexed')&&get('name').textContent.includes('Rock')&&get('description').textContent==='Material')
          if(!get('catalog').hidden||!get('folders').textContent.includes('PolyVault'))throw Error('Download missing from Local')
          const result=await opd.call('refresh')
          if(!result.items.some(a=>a.file.includes('Rock053')))throw Error('Not indexed')
          console.log('Store passed: '+get('webName').textContent+' downloaded and indexed')
        })()`)
      }
      app.exit(
        result.status === '9 assets indexed' &&
          result.cards === 9 &&
          result.filtered === 1 &&
          result.selected === 'Glazed tile' &&
          !result.error
          ? 0
          : 1,
      )
    } catch (e) {
      console.error(e)
      app.exit(1)
    }
  })
}
