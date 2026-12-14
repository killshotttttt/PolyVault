// Run only in the isolated PBR smoke profile. Intercept all provider transport.
module.exports = async function retrySmoke(w) {
  const original = globalThis.fetch
  const prompts = []
  const encoded = require('node:fs')
    .readFileSync(require('node:path').join(__dirname, 'fixtures', '98f4.png'))
    .toString('base64')
  globalThis.fetch = async (url, options) => {
    if (
      !url.startsWith('https://aiplatform.googleapis.com/') ||
      options.headers['x-goog-api-key'] !== 'mock-vertex'
    )
      throw Error('Wrong Vertex Express request')
    prompts.push(JSON.parse(options.body).contents[0].parts[0].text)
    if ([2, 8].includes(prompts.length))
      return Response.json({ error: { status: 'RESOURCE_EXHAUSTED' } }, { status: 429 })
    return Response.json({
      candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: encoded } }] } }],
    })
  }
  try {
    await w.executeJavaScript(`(async()=>{
      const get=id=>document.getElementById(id)
      const wait=async predicate=>{
        for(let i=0;i<250;i++){
          if(predicate())return
          await new Promise(r=>setTimeout(r,50))
        }
        throw Error('Retry UI timed out '+get('pbrStatus').textContent)
      }
      await opd.call('saveProvider',{provider:'express',key:'mock-vertex',model:'gemini-nano-banana-3'})
      get('provider').value='express'
      get('pbrCount').value='2'
      get('pbrAI').click()
      await wait(()=>get('pbrStatus').textContent.includes('Retry 1 of 3 in 29s'))
      get('local').click()
      get('create').click()
      if(get('pbrStop').hidden||!get('pbrAI').disabled||get('pbrThumb').hidden)throw Error('Lost running generation')
      get('pbrStop').click()
      await wait(()=>get('pbrChoices').childElementCount===1&&!get('resumeColors').hidden)
      get('resumeColors').click()
      await wait(()=>get('pbrChoices').childElementCount===2&&get('resumeColors').hidden)
      get('mapCloud').click()
      get('buildMaps').click()
      await wait(()=>get('pbrStatus').textContent.includes('AO')&&get('pbrStatus').textContent.includes('Retry 1 of 3'))
      get('pbrStop').click()
      if(get('pbrMaps').childElementCount!==5||!get('buildLabel').textContent.includes('Resume'))throw Error('Lost completed maps')
      get('buildMaps').click()
      await wait(()=>get('pbrMaps').childElementCount===6&&!get('saveMaps').hidden&&!get('pbrBack').disabled)
      get('pbrBack').click()
    })()`)
    if (
      prompts.length !== 9 ||
      new Set(prompts).size !== 7 ||
      prompts[1] !== prompts[2] ||
      prompts[7] !== prompts[8]
    )
      throw Error('Repeated completed request')
    console.log('Vertex countdown, Stop, color and AO resume passed')
  } finally {
    globalThis.fetch = original
  }
}
