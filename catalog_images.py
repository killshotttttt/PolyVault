"""Build the offline image-similarity index from small public CC0 previews."""
import hashlib
import io
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import tempfile
import threading
import time
import numpy as np
import onnxruntime as ort
import requests
from PIL import Image

root = Path("vision")
cache = Path(tempfile.gettempdir()) / "OpenPolyDex-preview-v1"
cache.mkdir(exist_ok=True)
rows = json.loads((root / "online.json").read_text(encoding="utf8"))
local = threading.local()
def get_preview(row):
    name = row["id"]
    if row["source"] == "Poly Haven":
        url = f"https://cdn.polyhaven.com/asset_img/thumbs/{name}.png?width=128&height=128&format=webp"
    else:
        url = f"https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/128-WEBP/{name}.webp"
    target = cache / hashlib.sha256(url.encode()).hexdigest()
    if not hasattr(local,"client"):
        local.client = requests.Session()
        local.client.headers["User-Agent"]="OpenPolyDex/0.2 (Windows desktop browser)"
    if not target.exists():
        time.sleep(0.32)
        try:
            response = local.client.get(url,timeout=12)
            if response.status_code == 429:
                time.sleep(30)
                return None
            response.raise_for_status()
            Image.open(io.BytesIO(response.content)).verify()
            target.write_bytes(response.content)
        except (requests.RequestException, OSError):
            return None
    return target

def pixels(file):
    source=Image.open(file).convert("RGBA")
    image=Image.new("RGB",source.size,(38,41,46))
    image.paste(source,mask=source.getchannel("A"))
    arr=np.asarray(image.resize((224,224),Image.Resampling.BICUBIC),dtype="float32")/255
    arr=(arr-[.48145466,.4578275,.40821073])/[.26862954,.26130258,.27577711]
    return arr.transpose(2,0,1).astype("float32")

options=ort.SessionOptions()
options.intra_op_num_threads=6
session=ort.InferenceSession(str(root/"clip.onnx"),options,providers=["CPUExecutionProvider"])
vectors=np.zeros((len(rows),512),dtype="<f4")
def encode(chunk):
    result=session.run(None,{"pixel_values":np.stack([pixels(f) for _,f in chunk])})[0]
    result/=np.linalg.norm(result,axis=1,keepdims=True)
    for (i,file),v in zip(chunk,result):
        np.save(str(file)+".npy",v)
        vectors[i]=v
pending=[]
with ThreadPoolExecutor(max_workers=8) as pool:
    tasks=[pool.submit(get_preview,row) for row in rows]
    for i,task in enumerate(tasks):
        file=task.result()
        if file:
            if Path(str(file)+".npy").exists():vectors[i]=np.load(str(file)+".npy")
            else:pending.append((i,file))
        if len(pending)==8:
            encode(pending)
            pending=[]
        if i%500==499:print(i+1, np.count_nonzero(vectors.any(axis=1)),flush=True)
if pending:encode(pending)
print("Indexed",np.count_nonzero(vectors.any(axis=1)),"of",len(rows),flush=True)
vectors.tofile(root/"online-images.bin")

