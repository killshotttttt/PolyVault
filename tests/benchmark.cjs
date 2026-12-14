const fs = require('node:fs'),
  path = require('node:path')
module.exports = (win, app) => {
  win.setContentSize(1536, 810)
  const w = win.webContents
  w.on('console-message', (e) => {
    if (e.level > 1 || process.env.OPD_CAST_TEST) console.log(e.message.slice(0, 160))
  })
  w.on('did-finish-load', async () => {
    try {
      if (process.env.OPD_FORMAT_TEST) {
        w.setBackgroundThrottling(false)
        const frames = await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id)
          const wait=async fn=>{
            for(let i=0;i<900;i++){if(fn())return;await new Promise(r=>setTimeout(r,100))}
            throw Error(get('status').textContent+' '+get('error').textContent)
          }
          await wait(()=>get('status').textContent.includes('indexed'))
          const cards=[...document.querySelectorAll('#grid .card')]
          if(!cards.length||cards.some(c=>!c.querySelector('img')))throw Error('Missing thumbnails '+get('status').textContent)
          const frames=[]
          for(const card of cards){
            card.click()
            get('live').click()
            await wait(()=>!get('canvas').hidden&&get('error').textContent!=='Loading…')
            if(get('error').textContent)throw Error(get('error').textContent)
            const c=document.createElement('canvas')
            c.width=c.height=320
            const ctx=c.getContext('2d')
            ctx.drawImage(get('canvas'),0,0,320,320)
            const pixels=ctx.getImageData(0,0,320,320).data
            let changed=0
            for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]-pixels[0])>8)changed++
            if(changed<100)throw Error('Empty preview for '+get('name').textContent)
            frames.push([get('name').textContent,get('description').textContent,c.toDataURL()])
          }
          return frames
        })()`)
        for (const [i, [name, kind, url]] of frames.entries()) {
          console.log(i, name, kind)
          fs.writeFileSync(path.join(app.getPath('temp'), 'pv-format-' + i + '.png'), Buffer.from(url.split(',')[1], 'base64'))
        }
        app.exit(0)
        return
      }
      if (process.env.OPD_DDS_TEST) {
        const info = await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id),wait=async f=>{for(let i=0;i<450;i++){if(f())return;await new Promise(r=>setTimeout(r,100))}throw Error([get('status').textContent,get('error').textContent,get('photoStatus').textContent].join(' / '))}
          await wait(()=>get('status').textContent.includes('indexed'))
          if(get('status').textContent.includes('unavailable'))throw Error(get('status').textContent)
          get('extension').value='dds'
          get('extension').dispatchEvent(new Event('change'))
          document.querySelector('#chips [aria-label="Image"]').click()
          const n=+get('count').textContent
          if(!n||get('extension').value!=='dds')throw Error('Missing DDS filter')
          await wait(()=>document.querySelectorAll('#grid img').length===n&&[...document.querySelectorAll('#grid img')].every(i=>i.naturalWidth))
          get('live').click()
          await wait(()=>!get('canvas').hidden&&!get('error').textContent)
          const source=document.querySelector('#grid .card').id.slice(1)
          const data=new DataTransfer()
          data.items.add(new File([await (await fetch('asset-data://'+source+'/source')).blob()],'image.dds'))
          get('photo').click()
          get('dropPhoto').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}))
          await wait(()=>!get('resultsBar').hidden&&!get('imageSearch').open)
          return [n,get('status').textContent]
        })()`)
        console.log('DDS thumbnails, filter, viewer and search passed', info)
        app.exit(0)
        return
      }
      if (process.env.OPD_CLIP_TEST) {
        const result = await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id),delay=ms=>new Promise(r=>setTimeout(r,ms))
          const wait=async fn=>{for(let i=0;i<300;i++){if(fn())return;await delay(50)}throw Error([get('status').textContent,get('timing').textContent,get('match').textContent].join(' '))}
          await wait(()=>+get('count').textContent>0 && get('status').textContent.includes('indexed'))
          document.querySelector('#chips [aria-label="Animation"]').click()
          await wait(()=>get('match').textContent.includes('matched'))
          await wait(()=>document.querySelectorAll('.clipTile canvas').length===+get('count').textContent)
          const posters=[...document.querySelectorAll('.clipTile canvas')].map(c=>c.toDataURL())
          const tile=document.querySelector('.clipTile canvas'),card=tile.closest('.card')
          card.dispatchEvent(new MouseEvent('mouseenter'))
          await wait(()=>tile.toDataURL()!==posters[0])
          card.dispatchEvent(new MouseEvent('mouseleave'))
          if(tile.toDataURL()!==posters[0])throw Error('Poster not restored')
          const canvas=get('poseView'),first=canvas.toDataURL()
          get('clipPlay').click()
          await wait(()=>+get('seek').value>2)
          get('clipPlay').click()
          if(first===canvas.toDataURL())throw Error('Pose did not change')
          get('seek').value=20;get('seek').dispatchEvent(new Event('input'))
          if(!get('frame').textContent.startsWith('20 /'))throw Error('Scrub failed')
          const info=[get('timing').textContent,get('match').textContent]
          get('rig').value='-1';get('rig').dispatchEvent(new Event('change'))
          if(!get('match').textContent.includes('density'))throw Error('Timeline failed')
          document.querySelector('#chips [aria-label="Model"]').click()
          if(!get('clipPreview').hidden||get('live').disabled)throw Error('Model controls disabled')
          return {first,info,posters}
        })()`)
        fs.writeFileSync(
          path.join(app.getPath('temp'), 'opd-pose.png'),
          Buffer.from(result.first.split(',')[1], 'base64'),
        )
        result.posters.forEach((url, i) =>
          fs.writeFileSync(
            path.join(app.getPath('temp'), 'opd-poster' + i + '.png'),
            Buffer.from(url.split(',')[1], 'base64'),
          ),
        )
        console.log(result.info)
        app.exit(0)
        return
      }
      if (process.env.OPD_CAST_TEST) {
        const result = await w.executeJavaScript(`(async()=>{
          const get=id=>document.getElementById(id)
          for(let i=0;i<300;i++){
            if(get('status').textContent.includes('indexed'))break
            await new Promise(r=>setTimeout(r,100))
          }
          get('extension').value='cast'
          get('extension').dispatchEvent(new Event('change'))
          if(get('extension').value!=='cast'||!document.querySelector('#grid img'))throw Error('CAST thumbnail missing')
          get('live').click()
          for(let i=0;i<300;i++){
            if(!get('error').textContent)break
            await new Promise(r=>setTimeout(r,100))
          }
          if(get('error').textContent||get('canvas').hidden)throw Error('Live preview failed '+get('error').textContent)
          const canvas=get('canvas')
          console.log('CAST texture support',canvas.getContext('webgl2').getSupportedExtensions().filter(n=>/bptc|s3tc/i.test(n)).join(', '))
          const data=canvas.toDataURL()
          get('wire').click()
          if(data===canvas.toDataURL())throw Error('No visible mesh')
          get('wire').click()
          return canvas.toDataURL().split(',')[1]
        })()`)
        fs.writeFileSync(path.join(app.getPath('temp'), 'OPD-cast.png'), Buffer.from(result, 'base64'))
        console.log('CAST thumbnail, filter, live preview and wireframe passed')
        app.exit(0)
        return
      }
      const result = await w.executeJavaScript(`(async()=>{
        const $=id=>document.getElementById(id),sleep=ms=>new Promise(ok=>setTimeout(ok,ms))
        const wait=async fn=>{for(let i=0;i<1200;i++){if(fn())return;await sleep(50)}throw Error($('status').textContent)}
        await wait(()=>+$('count').textContent>0)
        const count=+$('count').textContent
        function query(q){$('query').value=q;$('query').dispatchEvent(new Event('input'))}
        const start=performance.now()
        $('extension').value='glb';$('order').selectedIndex=0;query('champion')
        await wait(()=>[...document.querySelectorAll('#grid img')].filter(x=>x.naturalWidth>0).length>=12)
        const first12=Math.round(performance.now()-start)
        const times=[]
        for(const q of ['a','ar','arc','arch','archer','king','queen','champ','champion','']){
          const t=performance.now();query(q);void $('grid').offsetHeight;times.push(+(performance.now()-t).toFixed(1));await sleep(70)
        }
        query('champion')
        await wait(()=>[...document.querySelectorAll('#grid img')].slice(0,12).every(x=>x.naturalWidth>0))
        await sleep(350)
        const warm=performance.now()
        query('queen');query('champion')
        await wait(()=>[...document.querySelectorAll('#grid img')].filter(x=>x.naturalWidth>0).length>=12)
        const warm12=Math.round(performance.now()-warm)
        await sleep(600)
        return {count,start:Math.round(start),first12,warm12,times}
      })()`)
      console.log('RESULT ' + JSON.stringify(result))
      fs.writeFileSync(path.join(app.getPath('temp'), 'opd-timing.json'), JSON.stringify(result))
      fs.writeFileSync(
        path.join(app.getPath('temp'), 'OPDBench.jpg'),
        (await w.capturePage()).toJPEG(90),
      )
      await w.executeJavaScript(`(async()=>{
        document.getElementById('query').value=''
        document.getElementById('folders').querySelector('button').click()
        document.querySelector('#chips button:nth-child(2)').click()
        const field=document.getElementById('folderQuery')
        field.value='champion';field.dispatchEvent(new Event('input'))
        if(document.getElementById('count').textContent==='0')throw Error('folder filtering failed')
        await new Promise(ok=>setTimeout(ok,800))
      })()`)
      fs.writeFileSync(
        path.join(app.getPath('temp'), 'OPDFolder.jpg'),
        (await w.capturePage()).toJPEG(90),
      )
      app.exit(0)
    } catch (err) {
      console.error(err)
      app.exit(1)
    }
  })
}
