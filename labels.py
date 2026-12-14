"""Rebuild the bundled CLIP label bank with Python, tokenizers, numpy and onnxruntime."""
import json
import tempfile
from pathlib import Path
import urllib.request
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

base = "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/"
def cached(name, url):
    path = Path(tempfile.gettempdir()) / name
    if not path.exists():
        urllib.request.urlretrieve(base + url, path)
    return str(path)

tokenizer = Tokenizer.from_file(cached("opd-tokenizer.json", "tokenizer.json"))
tokenizer.enable_padding(pad_id=49407)
session = ort.InferenceSession(cached("opd-text.onnx", "onnx/text_model_quantized.onnx"), providers=["CPUExecutionProvider"])
categories = {
    "Model": ("a 3D render of a {} on a plain background", "a photo of a {}", "chair,stool,sofa,armchair,bench,desk,table,bookshelf,cabinet,wardrobe,bed,pillow,rug,curtain,door,window,staircase,house,building,tree,plant,flower,grass,rock,mountain,car,truck,bicycle,motorcycle,boat,airplane,person,animal,bird,robot,computer,television,camera,phone,speaker,clock,table lamp,ceiling light,candle,ceramic vase,bottle,glass,cup,plate,bowl,kitchen appliance,sink,toilet,bathtub,food,fruit,book,shoe,bag,clothing,tool,box,abstract sculpture,statue,geometric shape"),
    "Material": ("a texture of {}", "a 3D material preview sphere made of {}", "wood grain,wood planks,brick,concrete,plaster,marble,terrazzo,granite,stone,gravel,asphalt,ceramic tiles,roof tiles,metal,rust,gold,brass,glass,plastic,rubber,leather,fabric,woven carpet,velvet,paper,water,sand,soil,moss,grass,snow,tree bark,paint,plain solid color"),
    "HDRI": ("a panoramic photo of {}", "an HDRI environment of {}", "a studio with softboxes,an indoor room,a forest,a mountain range,a beach,a city street,a grassy field,a sunset,a clear sky,a cloudy sky,a night sky,a warehouse,a desert")
}
result = {}
for group,(t1,t2,names) in categories.items():
    names = names.split(",")
    for start in range(0,len(names),10):
        batch = names[start:start+10]
        texts = [t.format(name) for name in batch for t in (t1,t2)]
        tokens = np.array([item.ids for item in tokenizer.encode_batch(texts)], dtype=np.int64)
        vectors = session.run(None, {"input_ids": tokens})[0]
        vectors /= np.linalg.norm(vectors,axis=1,keepdims=True)
        vectors = vectors.reshape(len(batch),2,-1).mean(axis=1)
        vectors /= np.linalg.norm(vectors,axis=1,keepdims=True)
        for name,vec in zip(batch,vectors):
            result.setdefault(group,{})[name.removeprefix("a ").removeprefix("an ")] = [round(float(x),6) for x in vec]
Path("vision/labels.json").write_text(json.dumps(result, separators=(",",":")))

