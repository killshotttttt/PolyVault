# Building PolyVault

## Run from source

Use Windows x64 with Git and Node.js 22.20 or newer. Open PowerShell and run the following commands.

```powershell
git clone https://github.com/killshotttttt/PolyVault.git
cd PolyVault
npm ci
npm run models
npm start
```

The models command downloads about 154 MB from Hugging Face on first use and checks both SHA-256 hashes. Local search runs on your computer. No API key is required to browse, search or generate local maps.

To build a Windows installer, install NSIS 3 and run `npm run installer`. The build puts the setup executable in `installers`. See the development notes below for additional tests and packaging options.

## Tests and packaging

Run `npm test` for scanner tests and `npm run smoke` for a hidden Electron test with a temporary sample library. Close the packaged app before running `npm run package` to rebuild the portable app under `out`. Use `npm run installer` to build setup with NSIS 3 (set MAKENSIS to the compiler path if needed). Set OPD_ONLINE_TEST and OPD_STORE_TEST to 1 before smoke testing to check remote previews and download a small real material to a temporary library. Run catalog_poliigon.py with requests and Beautiful Soup to rebuild public listing metadata.

Both quantized encoders use the [Xenova ONNX conversion of OpenAI CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523). See `vision/LICENSE.txt`. To change the automatic tag vocabulary, edit and run `labels.py` with Python, numpy, tokenizers and onnxruntime. Run `catalog_online.py`, then `catalog_images.py`, with those dependencies, requests and Pillow to refresh the public catalog snapshot before packaging. The reverse search fixtures are the CC0 previews for ambientCG Rock053 and Poly Haven mossy_rock.
