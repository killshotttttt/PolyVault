"""Build a private, offline-searchable index of public CC0 asset descriptions."""
from pathlib import Path
import re, json, time
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
import requests
from requests.adapters import HTTPAdapter
from urllib3.util import Retry

out=Path('vision')
client=requests.Session()
client.headers['User-Agent']='OpenPolyDex/0.2 (Windows desktop browser)'
client.mount('https://',HTTPAdapter(max_retries=Retry(total=4,backoff_factor=1,status_forcelist=[429,500,502,503,504])))
def get(url):
    r=client.get(url,timeout=45)
    r.raise_for_status()
    return r.json()

assets={}
def add(source,id,name,kind,tags):
    if not re.fullmatch('[a-zA-Z0-9_-]+',id):return
    desc=', '.join(str(x) for x in tags if x and not str(x).isdigit())
    assets[source+id]=dict(source=source,id=id,name=name,kind=kind,tags=desc[:165])

for key,a in get('https://api.polyhaven.com/assets').items():
    add('Poly Haven',key,a['name'],['HDRI','Material','Model'][a['type']],(a.get('tags') or [])+(a.get('categories') or []))
print(len(assets),'Poly Haven',flush=True)
offset=0
while True:
    page=get('https://ambientcg.com/api/v2/full_json?limit=100&offset='+str(offset)+'&include=tagData')
    for a in page['foundAssets']:
        add('ambientCG',a['assetId'],a.get('displayName') or a['assetId'],a.get('dataTypeName') or a['dataType'],a.get('tags') or [])
    offset+=len(page['foundAssets'])
    if offset>=page['numberOfResults'] or not page['foundAssets']:break
    time.sleep(.25)
print(len(assets),'total',flush=True)
rows=list(assets.values())
(out/'online.json').write_text(json.dumps(rows,separators=(',',':')),encoding='utf8')
tokenizer=Tokenizer.from_file(str(out/'tokenizer.json'))
tokenizer.enable_padding(pad_id=49407)
tokenizer.enable_truncation(32)
opts=ort.SessionOptions()
opts.intra_op_num_threads=6
session=ort.InferenceSession(str(out/'text.onnx'),opts,providers=['CPUExecutionProvider'])
with (out/'online.bin').open('wb') as stream:
    for start in range(0,len(rows),32):
        batch=rows[start:start+32]
        texts=[re.sub(r'[0-9_]+',' ',a['name'])+', '+a['kind']+', '+a['tags'] for a in batch]
        tokens=np.array([item.ids for item in tokenizer.encode_batch(texts)],dtype=np.int64)
        vectors=session.run(None,{'input_ids':tokens})[0]
        vectors/=np.linalg.norm(vectors,axis=1,keepdims=True)
        vectors.astype('<f4').tofile(stream)
        if start%1024==0:print(start,flush=True)

