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

## Project layout

- `src/` contains the Electron main process, renderer, shared code, Blender bridge and app icons.
- `tests/` contains unit tests, Electron smoke tests and sample fixtures.
- `scripts/` contains the Windows installer, release checks and catalog tools.
- `vision/` contains the search indexes, tokenizer and downloaded models.

## Tests and packaging

Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm test` | Build the app and run unit tests |
| `npm run smoke` | Test Electron with a temporary sample library |
| `npm run package` | Rebuild the portable app in `out/` |
| `npm run installer` | Build the Windows installer with NSIS 3 |
| `.\scripts\verify-setup.ps1` | Check installation, shortcuts, online downloads and removal in a temporary profile |

Close the packaged app before rebuilding it. Set `MAKENSIS` to the compiler path if needed. To test online previews and download a small material during a smoke test, set `OPD_ONLINE_TEST` and `OPD_STORE_TEST` to `1`.

## Format preview checks

For a focused Electron test, set `OPD_BENCH` to the absolute path of a small sample folder and `OPD_FORMAT_TEST` to `1`, then run `npm run smoke`. The test checks visible card thumbnails and nonblank interactive renders, and writes frames to the temporary directory. Use a folder small enough to fit in the grid. Clear both environment variables to run the default smoke test.

Useful samples include the [OpenVDB reader examples](https://github.com/mjurczyk/openvdb/tree/main/src/docs/examples/public/assets), [Three.js 3MF examples](https://github.com/mrdoob/three.js/tree/dev/examples/models/3mf) and [SPLAT data](https://huggingface.co/cakewalk/splat-data). Include both mesh and Gaussian PLY files to verify routing.

## Search data

Run `scripts/catalog_poliigon.py` with requests and Beautiful Soup to rebuild public listing metadata.

Both quantized encoders use the [Xenova ONNX conversion of OpenAI CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523). See `vision/LICENSE.txt`. To change the automatic tag vocabulary, edit and run `scripts/labels.py` with Python, numpy, tokenizers and onnxruntime. Run `scripts/catalog_online.py`, then `scripts/catalog_images.py`, with those dependencies, requests and Pillow to refresh the public catalog snapshot before packaging. The reverse search fixtures are the CC0 previews for ambientCG Rock053 and Poly Haven mossy_rock.
