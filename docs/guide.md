# PolyVault user guide

## Installation

1. Close any running copy of PolyVault. Leave your library folders where they are.
2. Download the Windows installer from [Releases](https://github.com/killshotttttt/PolyVault/releases/latest) and double-click it. This unsigned build is for 64-bit Windows. Windows may warn about an unknown publisher. Only continue if you trust the build.
3. Follow the installer and click **Finish**. Setup installs for your Windows account in `%LOCALAPPDATA%\Programs\PolyVault` and adds desktop and Start menu shortcuts. Use those shortcuts from now on.
4. To remove the program, use **Settings → Apps → Installed apps → PolyVault → Uninstall**. Settings, cached thumbnails, and downloaded assets are kept separately. The older portable folder is left alone.

## First launch

Existing OpenPolyDex profiles, download folders and sync paths are retained. Update the Blender bridge from the integration panel to see the new import menu name.

On first launch, the app creates nine procedural samples under your user profile in `.openpolydex/Studio samples`. It stores your library settings, favorites, tags and thumbnail cache under `.openpolydex`. Removing a library folder only removes its index entry.

1. Choose **Add folder** and select a trusted local or mounted network folder. The scanner walks subfolders, skipping hidden dot directories and symbolic links. Click a root in the sidebar to browse its subfolders. Automatic refresh is on by default. Use the refresh icon on drives that lack file notifications.
2. Focus search with **Ctrl K** or **Ctrl F**. Combine words from the path, asset name, type or tags. Filter by format or category and use the star to save favorites.
3. Click a card for a cached preview. Select **3D** below the preview to load an interactive scene. Double-click a card or press **Space** for a larger viewer. In this view press **Tab** to toggle material tiling. Drag to orbit, scroll to zoom and press **Esc** to return. Use the inspector for wireframe, exposure, flat material and HDRI views. Open **More actions** for full scene launch, copying and rendering. Drag cards out to software that accepts native file drops.
4. Preview images are preferred when available. Use **Render thumbnail** to replace one or **Settings → Render all visible results** to rebuild the current search. Large model conversions can take time.
5. Choose **New subfolder** to create a directory. **Copy asset to folder** copies the source files listed in the inspector to any indexed directory. Include external model dependencies separately.

## Rename a source file

Hover over a local card and click the pencil, select an asset and press **F2**, or choose **More actions → Rename source file**. Review the path, related maps and other indexed assets using the file. Enter the new name without its extension and choose **Rename**. The file stays in its folder. Tags and favorites follow the new name.

Only the primary file is renamed. Changing a material map's name can split its set. PolyVault blocks name collisions and checks for asset merges in the same folder. It cannot inspect or rewrite references inside external projects. Regular renames require a filesystem that supports hard links, such as NTFS.

## Find duplicates

Open **Settings → General → Library maintenance → Find duplicates**. Select a scope and click **Start scan**. For a quick check, select a local card and choose **More actions → Find copies of this asset**.

- **Within current folder** compares files only inside the folder selected in Local and its subfolders.
- **Selected asset vs library** looks for copies anywhere in the index. **Choose assets vs library** lets you filter by path and check several assets together.
- **Entire library** compares all nonempty indexed files. This can take time on the first run. **Run in background** leaves the scan running while you browse. Return through Settings to see progress, cancel or review the results. **New scan** uses your latest folder or selection.

PolyVault matches individual files, including maps and previews, by size and SHA-256. A matching texture does not imply that two models are identical. The thumbnail represents the parent asset. Unchanged files reuse local fingerprints on repeat scans. The scan still checks file metadata. Results appear during comparison and are sorted by estimated savings on completion.

Filter groups by filename or folder and sort by potential savings, copy count or filename. Click the folder icon beside a file to reveal it in Explorer. Check a copy to mark it **Recycle**. When only one copy remains, it is marked **Keep**. The footer totals all selected files, including those hidden by a filter. Choose **Selected** to review those groups or **Clear** to deselect everything.

Select only copies you can safely remove. PolyVault protects hard links, requires a remaining copy and rechecks the contents before sending selected files to the Recycle Bin. Changed or unavailable files are skipped. Removing a file can break existing project references or propagate through synced folders. No project paths are rewritten. Space is reclaimed when the Recycle Bin is emptied.

## Browsing

**Local** opens the library. Use the plus sign next to Folders to connect a folder. Expand the arrows to browse nested folders. The type buttons, extension menu and folder search can be combined. The top search field searches across roots. **Online** browses the public collections and loads remote thumbnails. **Create** opens the PBR workspace. Switch to Local or Online to browse while generation continues. Return to Create to check progress or stop it. Your draft stays in this window until you reload or quit.

## Create PBR textures

1. Open **Create**. Choose a sample, paste or drop a photo, or select a local image or material before opening Create and click **Use selected image**. The reference is center-cropped to a square.
2. **Use original** skips color generation. Choose **Local** in the second step for a completely offline workflow. To generate a new surface, type a description and click **Generate colors**. For an edit, include both a reference and a description.
3. For AI, choose a provider and use the gear to configure its image model and credentials. Choose 1–8 initial color maps. **Generate colors** sends the prompt and optional 1024 px reference once per color map. Requests may incur charges, including requests already submitted when you stop. Check the provider’s pricing and image retention policy.
4. Choose a color map, resolution, metal type, finish, and relief. **Blend edges** softens the join between opposite edges. Choose **Local** or **AI**. **Generate AI maps** sends the selected base color to the same provider for five separate paid requests. Review the results for alignment. If a request fails, resume with the current selection and settings to keep completed maps. A name is optional. Once the maps are built, drag the sphere to inspect the surface or switch to **Flat view**. **View in library** opens the saved material so you can drag it into Blender.
5. The six PNGs contain color, OpenGL normal, roughness, metallic, height, and ambient occlusion. Local auxiliary maps are estimates derived on this computer. Height follows luminance, so try inverted relief when recesses are light. In local mode the metal setting produces a uniform mask. 2K output can upscale a smaller source.

### Where generations go

PolyVault automatically saves each generated color option under `Generated/Colors` in your configured download folder. Each material gets a separate folder under `Generated/Materials`. AI maps are saved individually as they finish. Locally built maps are saved together. You can change the download folder in Settings. Blank names get a timestamp, and repeating a name keeps both versions.

If a write fails, keep the app open and click **Retry save** after fixing the storage issue. This retries the file write without another AI request. Saved files survive a restart, but the current selection, unfinished requests and unsaved files stay in memory only.

### Vertex AI rate limits

For Vertex AI and Vertex Express, HTTP 429 pauses only the rejected request. The countdown shows up to three retries after 30, 60 and 120 seconds. A longer Retry-After delay takes precedence. Stop cancels the wait. After stopping or exhausting retries, use **Resume colors** for a partial batch or **Resume AI maps** for a partial material. Keep the current input, selection and settings to reuse the completed work. Other errors are not retried automatically.

### Provider setup

- **Vertex AI** uses [Application Default Credentials](https://cloud.google.com/docs/authentication/set-up-adc-local-dev-environment). Enable billing and the Vertex AI API for your project and grant your account access. Install the Google Cloud CLI and run `gcloud auth application-default login`. In the gear dialog enter your Google Cloud project ID and location. The default is global and the model is `gemini-3.1-flash-image`.
- **Vertex Express** accepts a [Vertex AI express mode key](https://cloud.google.com/vertex-ai/generative-ai/docs/start/express-mode/overview) or `VERTEX_API_KEY`. **Gemini API** accepts a Google AI Studio key or `GEMINI_API_KEY`. Use the option that matches the credential issuer.
- **OpenAI** uses an OpenAI API key or `OPENAI_API_KEY` and the [Images API](https://developers.openai.com/api/docs/guides/image-generation). **OpenRouter** uses an OpenRouter key or `OPENROUTER_API_KEY` with an image-capable multimodal model.
- Keys entered in the gear dialog are encrypted using Electron safeStorage and saved separately in `%USERPROFILE%\.openpolydex\providers.json`. Saved keys take precedence over environment variables. **Forget key** removes the saved copy. Do not put keys into the model or project field, which are stored in plain text.

The last scanned index loads before the next filesystem scan. Missing previews nearest the viewport render first in a separate process. The inspector initially shows the saved image. AI indexing follows previews and can take longer on large libraries.

## Visual search and inspection

Type a phrase such as **mossy rock** and press **Enter** or **Search**. Typing alone filters filenames and tags. Pressing Enter ranks indexed previews by visual relevance, even for files with meaningless names. Click the image search icon beside the Search button. Drop an image into the dialog, paste one from the clipboard, or click **Choose Image**. JPG, PNG, GIF, WebP, AVIF, HEIC, TIFF and DDS are supported. Animated images use the first frame. Wait for indexing to finish for complete results.

**Online matches** shows the top 80 results from a bundled snapshot of 5,359 CC0 assets from [Poly Haven](https://polyhaven.com/) and [ambientCG](https://ambientcg.com/). The app compares your text or photo to the providers’ preview images, descriptions and tags locally. Opening this gallery requests the matching thumbnails from provider servers and reveals which thumbnails were requested. Your photo, query and local files stay on your machine. Search covers these two providers.

**Online** browses a bundled snapshot of 12,939 listings including 7,580 from Poliigon. Search by name, tag or ID and narrow by provider, type or Free. Select a card to see formats and sizes fetched from the provider. Choose **Download**, then **View in Local** or **Show in folder**. The header download icon shows session progress, cancellation and folder settings. The default is Downloads\PolyVault. Pick a dedicated folder since the app indexes its contents. The app checks file sizes and available checksums before publishing a download. Supported packages are limited to 4 GiB compressed and 8 GiB unpacked. Substance archives can be located and copied but have no interactive preview.

**Poliigon** opens its official listing for account access, licenses and downloads. Add your saved folder with the plus button in Local. Availability and prices may change after the catalog snapshot. Opening Online requests previews and format details from the providers. Downloading requests the selected files.

The bundled CLIP model runs locally on the CPU. It scores candidate labels against preview images and flat material color maps. Uncertain predictions are skipped. Tags can be wrong. Click a tag to dismiss it, or add your own with Enter. **Find similar assets** ranks other indexed assets by image similarity. Click the green search chip to exit.

In the inspector, use the turntable button to rotate the view. Select an indexed HDRI in the lighting dropdown to see reflections on a model or material. For materials, choose a texture repeat from 1× to 8×. These changes affect the viewer only. The camera button saves a square 640-pixel thumbnail from the current view. **Render thumbnail** restores the default studio framing.

## Blender 4.2 or newer

Choose **Settings → Locate Blender** and select `blender.exe`.

- **Open in new Blender scene** launches a fresh instance using factory settings. It loads a model, applies a material to a sphere, or sets the world environment. Save the new scene yourself.
- Choose **Blender → Install bridge** for your Blender version, enable card dragging and restart Blender. This places a separate Python file in your Blender user scripts/startup folder. Use **Remove** here before uninstalling the app if you want to remove the bridge. Avoid installing the same script twice through Preferences.
- Drag the whole card into the **3D Viewport** in Object Mode. Release the card, then move the yellow grid and corner guides and click to place the model. The guide uses approximate bounds for glTF, GLB and small OBJ files and a fixed screen-size guide otherwise. For textures, hover the eyedropper over a mesh and click to replace its active material. Shift-click repeats placement. Esc or right-click ends the tool and keeps confirmed placements. An HDRI replaces the world. Use Ctrl+Z to undo. In an active **Shader Editor**, an image adds an image node and a material adds a separate shader network without replacing existing output connections.
- Each model gets a selected **AssetName_Empty** parent. Use G, R or S on it to move, rotate or scale the full hierarchy. The bottom center of the geometry lands on the clicked surface, with the model’s up axis aligned to the surface normal. File imports use the 3D cursor. Online placements show temporary Empties until the model is ready. Cancelling removes pending Empties.
- For Poly Haven or ambientCG, select a format before dragging or use the default. Blender requests the file only after the drop. Esc cancels the import. Use Downloads in PolyVault to stop the transfer too. Poliigon assets must be downloaded through the provider first. Substance archives require separate software.
- Individual files in the inspector drag as ordinary files. Disable Blender card dragging to restore ordinary card drags. The **Blender** button under a local preview also prepares an item for **File → Import → Import from PolyVault**.
- Models can pick up a uniquely named matching PBR set alongside the file or in a Textures, Materials or Maps subdirectory. Multiple matching resolutions disable automatic association. Meshes with multiple material slots are left alone.

## CAST animations

Choose **Animation** to browse animation-only CAST files. Hover over a card to play its preview. Body clips with matching joints show an approximate mannequin. Play or scrub the first clip, drag the skeleton to rotate it, or choose a different preview rig. Space toggles playback when the library has focus. PolyVault matches bone names across indexed CAST models. The skeleton is approximate, with rotation and translation tracks only. A matching name does not guarantee the same rest pose or proportions. Without a match, the timeline displays keyframe density. Files with both a model and animation stay under **Model**.

In Blender Object Mode, select a compatible armature, its skinned mesh, or its PolyVault Empty with one armature. Drag the animation card into the viewport with the bridge enabled, or use **Blender** and then **File → Import → Import from PolyVault**. Dropping directly on a skinned mesh targets its rig. Cast Support creates a new Action and sets the scene frame rate and range. Save your work before importing. The previous Action is kept in the file.

## DDS textures

Choose **Image** and select **DDS** under **All formats**. DDS maps stay separate even when named like material channels. You can use them as image-search references. The app previews the first surface at the highest mip level, up to 8192 × 8192 pixels in total. It handles common DXT1/3/5, BC4/5 UNORM, BC6H unsigned, BC7 and 32-bit RGBA/BGRA files. HDR channels are displayed in 8-bit color. Blender receives the original file, so its own DDS decoder determines import compatibility.

## CAST models

Choose **Model** and select **CAST** under Extension. PolyVault reads CAST v1 triangle meshes, normals, UVs and linked base-color images directly for thumbnails and 3D previews. Keep the original folder structure, including _images. Copying the model file alone does not copy those dependencies. Supported DDS maps can also be decoded locally when GPU compression is unavailable. Missing or unsupported textures fall back to a plain material. Skeleton-only models have no mesh preview.

For Blender, install **Cast Support** (io_scene_cast) for that Blender version and use the latest PolyVault bridge. The Cast add-on handles the original model, including supported armatures and skinning. Use trusted models only.

## Volumes, Gaussian splats and 3MF

Add the containing folder or rescan it. Choose **Model** and select **VDB**, **SPLAT**, **PLY** or **3MF** in the extension menu. Search for **Gaussian splat** to find both splat formats together. Click **3D** to orbit and zoom, or use the camera button to save a custom thumbnail.

- **OpenVDB** previews one active scalar grid per file, preferring density. Fog volumes use grayscale shading and level sets use surface shading. Each file is viewed separately. Preview resolution is capped at 96 voxels along the longest axis for thumbnails and 160 for interactive viewing. The source file limit is 256 MiB. Vector and particle grids, simulation playback and full material shading are outside this preview. Update the Blender bridge before importing a volume. Blender reads the original VDB.
- **Gaussian splats** support 32-byte SPLAT records and standard binary little-endian 3DGS PLY vertices with float positions, log scales, rotations, opacity and DC color. The viewer samples up to 100,000 splats for thumbnails or 500,000 in 3D. It uses base color without view-dependent harmonics. Compressed PLY, SPZ and KSPLAT are unsupported. Ordinary mesh PLY files still use the mesh loader.
- **3MF** previews meshes, build components, supported colors and embedded textures. Slicer settings, supports and printer-specific extensions may be missing. The unpacked archive limit is 256 MiB.

Gaussian and 3MF previews accept source files up to 512 MiB. Dragging these cards passes the original file to other applications. Their Blender bridge actions are disabled.

## Recognition and limits

- The library recognizes CAST, GLB, glTF, OBJ, FBX, PLY, STL, BLEND, USD variants, HDR, EXR and common image formats. Some previews use a background Blender conversion. External references, compressed GLB files, point clouds, procedural shaders and missing textures can affect previews. The direct OBJ preview shows geometry without its MTL. Blender imports use the original files. Only open trusted assets.
- Use matching names such as `Oak_2K_Color.png`, `Oak_2K_NormalGL.png`, `Oak_2K_Roughness.png` and `Oak_2K_preview.jpg` in one folder. The scanner uses filename patterns. It can misclassify unusual naming schemes, especially EXR maps without a role suffix.
- Color and brightness tags supplement predictions from a fixed vocabulary.
- Optional sync uses a trusted folder managed by your existing provider. Choose it in Settings on both computers. PolyVault watches `OpenPolyDex Assets` for shared files and exchanges tags, relative paths and favorites through `OpenPolyDex-tags.json`. Choose **Copy to synced assets** to publish the listed files for a selected asset. Edit that copy to share future changes. The original stays independent. Disconnecting leaves copies in place. Match root folder names and relative paths across machines for local assets. The newest metadata timestamp wins. Avoid concurrent edits. Cached previews and folder settings stay local.
- This implementation has no hosted cloud storage or text-to-3D service. It targets Windows.

### Artwork and print files

Add a folder or refresh an existing one. Choose **Image**, filter by extension, or search by filename, folder, tag or application name (Illustrator, Photoshop, CorelDRAW or Krita). Visual search uses the generated thumbnails. Text inside documents and individual layers is not indexed.

PDF and PDF-compatible Illustrator files show the first page or embedded preview. PSD and PSB use an embedded thumbnail or a flattened 8-bit grayscale, RGB or CMYK composite with raw or PackBits compression. CMYK colors are approximate. CDR, KRA and ORA use saved previews, which can be small. GIF, ICO, HEIC and HEIF are also cataloged. A file without a readable preview can still be found by name.
