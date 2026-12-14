# PolyVault community request checklist

[Blender Guru · Why I spent $700,000 on this software](https://www.youtube.com/watch?v=_RLBlFCz3-w) · 14 December 2026

YouTube returned 949 top-level comments and 237 replies. Two entries had no text. The 199 tasks below consolidate repeated ideas and split multi-part suggestions. Praise, unrelated discussion and spam are excluded.

The first group is a suggested build order for PolyVault. Start with read-only duplicate detection. Introduce file changes only after checking dependencies. The order reflects product fit and implementation risk.

Each source opens a YouTube comment. The companion spreadsheet maps every cited comment to its task. Counts reflect linked examples, including questions and replies. They do not measure votes or unique users.

Coverage is a preliminary comparison with the PolyVault guide, catalog, viewer and Blender bridge. No runtime tests were performed. Reports about Polydex are prompts to test PolyVault.

- **New (132)** — Candidate capability or extension. Confirm the gap before building.
- **Partial (7)** — PolyVault covers part of this workflow.
- **Workflow (13)** — An idea inferred from a workflow or example shared by a commenter.
- **Check (11)** — A compatibility, reliability or performance test.
- **Decision (21)** — A product, policy, documentation or funding choice. Some alternatives conflict.
- **Covered (15)** — Existing behavior found in the guide or code. Verify before closing.

[Editable spreadsheet](community-requests.xlsx) · [PolyVault guide](guide.md)

## Suggested first steps

- [x] **PV-001** · Implemented in Settings → General → Find duplicates — Find duplicate files across drives and show paths and space saved before cleanup. Keep deletion optional. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyNq1_HlOI0CqSdHqB4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyEgEiuXFlMaqfavIt4AaABAg)
- [x] **PV-002** · Implemented via the card pencil, F2 and More actions — Rename a source file from its card and show affected references before applying. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwCqo8hWada6OxuBvJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwCqo8hWada6OxuBvJ4AaABAg.AeM0L_W5kE-AeMKC9JJSPT)
- [ ] **PV-003** · New — Move assets between folders in the app while keeping dependent files together. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwEe9SQuv0pK_PVo-l4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwB-_aITnhFi0mh3EN4AaABAg)
- [ ] **PV-004** · Partial — Copy a complete model bundle, including external textures, and verify it opens with the library disconnected. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx4U8BKunQ-GihLBld4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwhMFvIh3uzpQmUA8h4AaABAg)
- [ ] **PV-005** · New — Offer project-relative copy on drop so Blender and render farms use the project copy. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx4U8BKunQ-GihLBld4AaABAg)
- [ ] **PV-006** · New — Build an organized copy of selected folders or the whole library under one destination. Leave originals intact. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzSk3rY5z2TX0E6COx4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwqz-rvfkjjCyHmBq94AaABAg)
- [ ] **PV-007** · New — Preview batch moves and renames under built-in or user-defined naming rules. Flag collisions and allow undo. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwGyMEEoSajr7rYf8h4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxkb_BrDV7CmvIUB6R4AaABAg)
- [ ] **PV-008** · New — Apply a selected organization rule to incoming downloads after opt-in. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyZQ0oNqcqFvilik3p4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxkb_BrDV7CmvIUB6R4AaABAg)
- [ ] **PV-009** · New — Suggest descriptive names for models and maps using local recognition. Require approval before writing. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxEQcLvNMTmC6_A55R4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPJOG_xwlTJT3Tzd54AaABAg)
- [ ] **PV-010** · New — Search inside local ZIP archives and generate previews without unpacking the whole library permanently. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyAztMaH98uVo91TPB4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy9rbHtcxs-m0Uc5_l4AaABAg)
- [ ] **PV-011** · New — Store usage rights per asset and surface nearby license text, screenshots and restrictions. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzVUJqzabt29fOxLAx4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-012** · New — Show original artist, source URL and reusable credit text when importing an asset. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxy8UsYHHJYH_xkXvJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzVUJqzabt29fOxLAx4AaABAg)
- [ ] **PV-013** · New — Sort by creation date alongside the existing modified-date sort. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPJOG_xwlTJT3Tzd54AaABAg)
- [ ] **PV-014** · New — Return useful filename matches for typos and partial spellings. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgySrwtLIy5m6OmVOPx4AaABAg)

## Platforms and installation

- [ ] **PV-015** · New — Ship a Linux desktop build with working file paths, previews and Blender integration. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugzbb3KncbfZ94G3bh54AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzR_787ebVipauhiuh4AaABAg)
- [ ] **PV-016** · New — Distribute an AppImage for Linux. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxBqXdlr6BnRyB_pMV4AaABAg)
- [ ] **PV-017** · New — Let users sign up for Linux release notifications. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyiIq1vpReit6ZDRf94AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugzy_0HjiKDJNnDTLuB4AaABAg)
- [ ] **PV-018** · New — Ship a macOS desktop build. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugw-HsTWlTTRWWR_Ixl4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPUsSGYL3HEHm8-1l4AaABAg)
- [ ] **PV-019** · New — Include Intel Macs in compatibility testing. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzJ65X5aJW-TAfF_C54AaABAg)
- [ ] **PV-020** · New — Offer mobile access to the library. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugyzq3UmTsjI7St5qKN4AaABAg)
- [ ] **PV-021** · New — Publish a WinGet package. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxPYO68mJNLCny1JUF4AaABAg)
- [ ] **PV-022** · New — Distribute through Steam with selectable versions. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzLm_n-bd4Yzc4zty14AaABAg)

## Search and organization

- [ ] **PV-023** · New — Automatically group assets by type, subtype and visual style in the background. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzR_787ebVipauhiuh4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzHBlOfNLlmFFoD4hN4AaABAg)
- [ ] **PV-024** · Partial — Generate searchable descriptive tags beyond the current fixed vocabulary. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxNJrkyx5nUguFqNe54AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwRyPXUP48bUasX7ah4AaABAg)
- [ ] **PV-025** · Workflow — Write local natural-language descriptions for visual search. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugycr-maCxttXJYHt5x4AaABAg)
- [ ] **PV-026** · New — Add structured style, period, setting and collection labels with multiple categories per asset. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgypbCnuunDqMVrdWoN4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwmi9O9J81gsu6JwbB4AaABAg)
- [ ] **PV-027** · Workflow — Save reusable tag groups and apply them in one step. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwmi9O9J81gsu6JwbB4AaABAg)
- [ ] **PV-028** · New — Filter by texture resolution. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgypbCnuunDqMVrdWoN4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxtroEzbQE-81bIyXN4AaABAg)
- [ ] **PV-029** · New — Filter meshes by polygon count. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxtroEzbQE-81bIyXN4AaABAg)
- [ ] **PV-030** · Partial — Expose color as a dedicated filter alongside searchable color tags. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxtroEzbQE-81bIyXN4AaABAg)
- [ ] **PV-031** · New — Search by voice while working in another application. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgywM_-kjIA5N6eJlfl4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwpz4PLkdKvreMSqd54AaABAg)
- [ ] **PV-032** · New — Allow include and exclude rules for subfolders under a watched root. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzMZOl-ngquMlZ031d4AaABAg)
- [ ] **PV-033** · Check — Verify indexing from a drive root. Distinguish inaccessible folders from an empty drive. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxcInrATI6CpEMkOhJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxcInrATI6CpEMkOhJ4AaABAg.AeNUgj0JrcgAeNVdaeKkYK)
- [ ] **PV-034** · Partial — Browse projects by originating application across drives, starting with the existing BLEND filter. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx9x-RILrFZiEOuSAh4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxOE4XZfkfhHLCYTZB4AaABAg)
- [ ] **PV-035** · New — Show Unreal project thumbnails and make old projects searchable. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx9x-RILrFZiEOuSAh4AaABAg)
- [ ] **PV-036** · New — Index After Effects projects with previews. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx9x-RILrFZiEOuSAh4AaABAg)
- [ ] **PV-037** · New — Index Substance Painter projects separately from SBSAR materials. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx9x-RILrFZiEOuSAh4AaABAg)
- [ ] **PV-038** · New — Mark drafts, discarded ideas and final assets so old experiments remain searchable. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-039** · Workflow — Warn when a download or purchase matches an asset already owned. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyXioPipA2TRYVUhOR4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugyl4qcoOGpxpBq98dR4AaABAg)
- [ ] **PV-040** · Workflow — Read embedded operating-system file tags. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwl9O69LrUQ3MEMwWp4AaABAg)
- [ ] **PV-041** · Workflow — Export a printable contact sheet of asset previews. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyNufGj-SRXXnYm2V54AaABAg)
- [ ] **PV-042** · New — Provide a reference library for artwork, inspiration and photo overlays. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugw1LMVpt_qVRVyaMf54AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwCqo8hWada6OxuBvJ4AaABAg.AeM0L_W5kE-AeM7Ej8Akg6)

## Storage and team workflows

- [ ] **PV-043** · New — Export and restore the index and thumbnails as a ZIP with root path remapping. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxEQcLvNMTmC6_A55R4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugzk4PEYc6GJ5wavVY94AaABAg.AeMqm-AJZCjAeNFHI35Eb6)
- [ ] **PV-044** · New — Back up scattered library folders together and restore them to a new device. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz-rypuhtt2gQ9V0Rp4AaABAg)
- [ ] **PV-045** · Workflow — Deduplicate backup blocks across versions and backup destinations. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwg4vza63qau-YVpYh4AaABAg)
- [ ] **PV-046** · New — Keep a cross-device download history with selective re-download. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugyl4qcoOGpxpBq98dR4AaABAg)
- [ ] **PV-047** · New — Track revisions and restore prior versions without manual filename suffixes. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyiIq1vpReit6ZDRf94AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyTjXfv1xJnE1cGWnl4AaABAg)
- [ ] **PV-048** · New — Compare versions of large binary assets. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx0Nj3bD5fpn5_Oo1F4AaABAg)
- [ ] **PV-049** · New — Connect version history to Git LFS, Lore, Darcs or Subversion. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx0Nj3bD5fpn5_Oo1F4AaABAg)
- [ ] **PV-050** · New — Let multiple workstations reuse one network index without rescanning shared storage. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxC5SLqRXFZrjdC55J4AaABAg)
- [ ] **PV-051** · New — Host the library on a NAS or Docker server with a shared web viewer. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx0E74ScXSfOOoNGGJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyNFNe23xR9GZsWkDV4AaABAg)
- [ ] **PV-052** · Partial — Explore hosted cloud storage alongside existing provider-managed folder sync. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzG3B1kSVvkbILtlm94AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugw84HNz_hB47PH9N1F4AaABAg.AeM6IsOiVSEAeOT7pR7Zdn)
- [ ] **PV-053** · Workflow — Export local metadata and tags as a standalone JSON backup. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy-SM0s-Ma6zCMl9HN4AaABAg)

## Previews and accessibility

- [ ] **PV-054** · New — Prevent flashing when search results refresh. Check rapid typing against WCAG flash thresholds. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzzDuj5b2qISeDjeTx4AaABAg)
- [ ] **PV-055** · New — Offer refresh-rate and animation controls for motion-sensitive users. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzzDuj5b2qISeDjeTx4AaABAg)
- [ ] **PV-056** · New — Choose a contrasting preview background for low-contrast models. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzWfhNgeNk-9PnuZNN4AaABAg)
- [ ] **PV-057** · New — Add a light theme. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyLVHrhF00QpqKYddh4AaABAg)
- [ ] **PV-058** · New — Make orbit controls discoverable and allow remapping mouse and keyboard controls. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx_p_4Uc4RDoTP6-gB4AaABAg.AeM9ejaKxZqAeMASJXB3bI)
- [ ] **PV-059** · New — Use a lower-detail proxy when previewing meshes with millions of vertices. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwtdI9M--jIccssO7V4AaABAg)
- [ ] **PV-060** · Check — Test FBX preview reliability and linked textures across exporters. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwsYtNdXPZz0U8GnBl4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzOiEucAcoUI5ee7fx4AaABAg.AeMb1ZVAAUTAeMoMWAlmW7)
- [ ] **PV-061** · New — Suggest a plausible real-world import scale with a manual override. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzWfhNgeNk-9PnuZNN4AaABAg)
- [ ] **PV-062** · New — Group split printable parts into a complete model preview. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx_p_4Uc4RDoTP6-gB4AaABAg.AeM9ejaKxZqAeMASJXB3bI)
- [ ] **PV-063** · New — Detect print supports and let users hide them in previews. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx_p_4Uc4RDoTP6-gB4AaABAg.AeM9ejaKxZqAeMASJXB3bI)
- [ ] **PV-064** · Workflow — Attach multiple reference screenshots to an asset. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwmi9O9J81gsu6JwbB4AaABAg)
- [ ] **PV-065** · New — Explore more distinctive visual styling. One viewer suggested a doughnut logo. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyCaDywaqGYDnErZap4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPJOG_xwlTJT3Tzd54AaABAg)

## Materials and matching

- [ ] **PV-066** · New — Support OpenPBR material definitions. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwdlfMWwro_qvWRfht4AaABAg)
- [ ] **PV-067** · New — Invert roughness values to switch between gloss and roughness. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzYr1HMeMcKJR_sloZ4AaABAg)
- [ ] **PV-068** · New — Expose normal-map channel inversion controls. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzYr1HMeMcKJR_sloZ4AaABAg)
- [ ] **PV-069** · New — Suggest matching texture maps using visual similarity when names disagree. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwpZsgacuwxKIgDQGZ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyMTown61_osIZiJ_F4AaABAg.AeMQuPV61pJAeMWjzeRJzO)
- [ ] **PV-070** · New — Use creation timestamps as a secondary grouping signal. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyMTown61_osIZiJ_F4AaABAg.AeMQuPV61pJAeMWjzeRJzO)
- [ ] **PV-071** · Partial — Handle vendor prefixes, resolution suffixes and inconsistent map naming. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzOiEucAcoUI5ee7fx4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyMTown61_osIZiJ_F4AaABAg.AeMQuPV61pJAeMWjzeRJzO)
- [ ] **PV-072** · New — Link related FBX, glTF and BLEND variants while preserving the originals. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy5X0B6Sqf84x0Gtll4AaABAg)
- [ ] **PV-073** · New — Help locate missing textures across sibling downloads and recover complementary rig or material data. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy5X0B6Sqf84x0Gtll4AaABAg)
- [ ] **PV-074** · Check — Test Quixel vegetation that uses split RGB maps beyond standard ORM layouts. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzF8ghRU60IICBfjSR4AaABAg.AeM0azYYI8gAeMCOV2a901)
- [ ] **PV-075** · New — Read KTX2 compressed textures and identify packed channels. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyfHNKoaDHl99smYuV4AaABAg)
- [ ] **PV-076** · Workflow — Show a material summary with channel list, resolution, date and a seamless tiling check. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy-SM0s-Ma6zCMl9HN4AaABAg)

## Creative applications

- [ ] **PV-077** · New — Add a Maya bridge with Blender-style drag and drop. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzDAANEpzPmcISFMfV4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwqk739ygJ_kZU-Tuh4AaABAg)
- [ ] **PV-078** · New — Build a Houdini bridge that creates a file SOP and connects the generated material. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwemu7JM2OKPGpoDut4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwW46IeIQaIJSzb6t94AaABAg)
- [ ] **PV-079** · New — Auto-import into Unreal Engine. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwuKtj-rxjUxb70Xpx4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugw3lR1B8PIxxcMDC1N4AaABAg)
- [ ] **PV-080** · New — Auto-import into Unity. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwuKtj-rxjUxb70Xpx4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyOgi1j0hjeArjBRNt4AaABAg)
- [ ] **PV-081** · New — Browse .unitypackage contents and drag individual assets out. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwx1NcTGGIquJWb-Q94AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyOgi1j0hjeArjBRNt4AaABAg)
- [ ] **PV-082** · New — Add a Godot integration. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzzBjadL1v_8Jt9VPp4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxCjs4LDPVAQO9oSaB4AaABAg)
- [ ] **PV-083** · New — Add a Roblox Studio integration. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx5MSl9LhDC3c_CWAt4AaABAg)
- [ ] **PV-084** · New — Install a dedicated 3ds Max drag-and-drop bridge for the detected version. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyY87PKpWGGI1GIW3t4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyY87PKpWGGI1GIW3t4AaABAg.AeNAa9boGE2AeNGLw9lkvk)
- [ ] **PV-085** · New — Transfer .max libraries into Blender with a supported conversion path. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxgOwLdvGVW4Cnvg4J4AaABAg)
- [ ] **PV-086** · New — Convert Cinema 4D Redshift materials on drop into Blender. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzggCyOqe24fZfy0gx4AaABAg)
- [ ] **PV-087** · New — Convert Cinema 4D Octane materials on drop into Blender. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzggCyOqe24fZfy0gx4AaABAg)
- [ ] **PV-088** · New — Support Octane for Blender as the target renderer. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyZAyzSRTXws6PBFtN4AaABAg)
- [ ] **PV-089** · New — Send stock footage directly to Nuke. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx4U8BKunQ-GihLBld4AaABAg)
- [ ] **PV-090** · New — Integrate with D5 Render. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwK3miecv7rPMUw87l4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwTSzZTsuyhSoWmK4B4AaABAg)
- [ ] **PV-091** · New — Add a ZBrush bridge. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyCv9SSvUj5HKhMn6h4AaABAg)
- [ ] **PV-092** · New — Add a 3DCoat bridge. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyCv9SSvUj5HKhMn6h4AaABAg)
- [ ] **PV-093** · New — Add a Substance integration. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyCv9SSvUj5HKhMn6h4AaABAg)
- [ ] **PV-094** · New — Launch PolyVault automatically alongside Blender. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxo9uivUkCyhcVZapp4AaABAg)
- [ ] **PV-095** · New — Browse PolyVault inside Blender through an editor or Asset Browser library. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxo9uivUkCyhcVZapp4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxmkqa5t0NhknYdYZR4AaABAg)
- [ ] **PV-096** · New — Assemble characters, clothing and environments into one scene from the library. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxT87NkrohCASYVp_Z4AaABAg)
- [ ] **PV-097** · New — Offer automatic retopology as a plugin. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwwYr0DOYx8HpDB8LF4AaABAg)
- [ ] **PV-098** · New — Explore integration with modding tools such as MarioKartToolbox. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwVseDijNKArqxyREF4AaABAg)

## Extensibility

- [ ] **PV-099** · New — Publish a documented connector API and open the extension system to community plugins. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxBEpbInOxu6rDTiux4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzMZOl-ngquMlZ031d4AaABAg)
- [ ] **PV-100** · New — Allow plugins to register custom importers, previewers and export formats. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyHIUcHgK0Rastmk5d4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwBOMpllWICACKdGgF4AaABAg)
- [ ] **PV-101** · New — Let studios configure shader creation when dropping assets into a game engine. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzMZOl-ngquMlZ031d4AaABAg)
- [ ] **PV-102** · New — Expose asset-store integration hooks for studio pipelines. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzMZOl-ngquMlZ031d4AaABAg)
- [ ] **PV-103** · New — Offer a local MCP interface for agent-assisted browsing and actions. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxVYdGwkyw5_kqdN494AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzNbQ8vFtT4G9Q6TzJ4AaABAg)
- [ ] **PV-104** · Workflow — Connect to custom ComfyUI workflows. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy-SM0s-Ma6zCMl9HN4AaABAg)
- [ ] **PV-105** · Workflow — Evaluate pgvector for semantic retrieval in a server deployment. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwpz4PLkdKvreMSqd54AaABAg)

## 3D formats and specialist libraries

- [x] **PV-106** · Implemented in Model previews — Preview OpenVDB volumes such as clouds. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwZDfVlV_fyRevaIVd4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwZDfVlV_fyRevaIVd4AaABAg.AeOjFkxqKMqAeOs7mD7Fl4)
- [x] **PV-107** · Implemented in Model previews — Render Gaussian splats. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwynhPj1Kd5ooP4APh4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwZDfVlV_fyRevaIVd4AaABAg.AeOjFkxqKMqAeOs7mD7Fl4)
- [x] **PV-108** · Implemented in Model previews — Index and preview 3MF print files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy9rbHtcxs-m0Uc5_l4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzhTJlMVAeRugHzO194AaABAg)
- [ ] **PV-109** · New — Extract thumbnails from ZBrush ZTL tools. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyILnXXMzEEj2N9UDp4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyW3BQq2OAe3V4dA8x4AaABAg)
- [ ] **PV-110** · New — Show thumbnails for ZBrush project files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyJg8Mu8vNHB9grGQ54AaABAg)
- [ ] **PV-111** · New — Index DAZ Studio library formats. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz7yS1Pz0IJAs4V54p4AaABAg)
- [ ] **PV-112** · New — Catalog and preview IES light profiles. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx-mz5rxzYc6-plBuZ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyC4y8Gmejvrn4vj4B4AaABAg)
- [ ] **PV-113** · New — Catalog light gobos. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyC4y8Gmejvrn4vj4B4AaABAg)
- [ ] **PV-114** · New — Catalog alpha masks as standalone creative assets. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyC4y8Gmejvrn4vj4B4AaABAg)
- [ ] **PV-115** · New — Preview Blender and ZBrush brushes. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxzEuGXLVEJkxmLfHV4AaABAg.AeMJ3VjzsbIAeMJEnCpmGd) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwpqqCz4arbr5k5MdR4AaABAg)
- [ ] **PV-116** · New — Read NIF models for game modding. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwBOMpllWICACKdGgF4AaABAg)
- [ ] **PV-117** · New — Read Blockbench .bbmodel files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwBHDusa2hgfaA6t3x4AaABAg)
- [ ] **PV-118** · New — Preview Mine-imator and Modelbench .miobject and .mimodel files, including alpha ordering. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwBHDusa2hgfaA6t3x4AaABAg)
- [ ] **PV-119** · Workflow — Export models to community Minecraft schematic formats. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyHIUcHgK0Rastmk5d4AaABAg)
- [ ] **PV-120** · Workflow — Organize tabletop maps and tokens and check Foundry VTT handoff. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy9XSFByVbs8oQuVRd4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy9XSFByVbs8oQuVRd4AaABAg.AeNjbIsCllLAeNkjjeEGQX)

## Online libraries

- [ ] **PV-121** · New — Search Fab assets. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugw3lR1B8PIxxcMDC1N4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwpz4PLkdKvreMSqd54AaABAg)
- [ ] **PV-122** · New — Connect Quixel Megascans online libraries. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugw3lR1B8PIxxcMDC1N4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwpz4PLkdKvreMSqd54AaABAg)
- [ ] **PV-123** · New — Search Sketchfab with free and paid results distinguished. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwdg7iIp9Ou5hswcGJ4AaABAg)
- [ ] **PV-124** · New — Search SketchUp model libraries. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwdg7iIp9Ou5hswcGJ4AaABAg)
- [ ] **PV-125** · New — Add TurboSquid results. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwdg7iIp9Ou5hswcGJ4AaABAg)
- [ ] **PV-126** · New — Add CGTrader results. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwpz4PLkdKvreMSqd54AaABAg)
- [ ] **PV-127** · New — Connect BlenderKit. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzuF7fYgx7WextL80N4AaABAg)
- [ ] **PV-128** · New — Search DaFont for fonts. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwpz4PLkdKvreMSqd54AaABAg)
- [ ] **PV-129** · Decision — Check provider permissions and preserve links that support free libraries such as Poly Haven. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwpy22ikG__Af3EqHl4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzvA8oCJU41jefVyYZ4AaABAg)

## Other media

- [ ] **PV-130** · New — Index and search local sound effects, music and sample libraries. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwpqqCz4arbr5k5MdR4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgycwLfSbcVpzNqHkFV4AaABAg)
- [ ] **PV-131** · New — Browse stock video clips with playback. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx4U8BKunQ-GihLBld4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwvJWLnLmwhPlcsVcJ4AaABAg)
- [ ] **PV-132** · New — Search video by scene content and action using automatic tags. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyJD5eDQTtHzT3nZ1p4AaABAg.AeMB9aCsw7eAeN_KeTXcjq) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzCIHjOeePS8KgA5q94AaABAg)
- [ ] **PV-133** · New — Preview fonts and drag a typeface onto Blender text. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwCqo8hWada6OxuBvJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwpqqCz4arbr5k5MdR4AaABAg)
- [ ] **PV-134** · New — Index and preview SVG artwork and icons. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxSM-44jraL_wBpsnR4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxEQcLvNMTmC6_A55R4AaABAg)
- [ ] **PV-135** · New — Preview EPS illustrations. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxEQcLvNMTmC6_A55R4AaABAg)
- [ ] **PV-136** · New — Preview Photoshop PSD files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyXxs7f22s3w9llDed4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugycr-maCxttXJYHt5x4AaABAg)
- [ ] **PV-137** · New — Preview Illustrator AI files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyXxs7f22s3w9llDed4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugycr-maCxttXJYHt5x4AaABAg)
- [ ] **PV-138** · New — Preview InDesign INDD files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugycr-maCxttXJYHt5x4AaABAg)
- [ ] **PV-139** · New — Support RAW photography previews. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzdgyqqpyeoCXkubJF4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy5MlwJxg7vBm9GRit4AaABAg)
- [ ] **PV-140** · Partial — Extend existing image search to photo and illustration collections. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxEQcLvNMTmC6_A55R4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugycr-maCxttXJYHt5x4AaABAg)
- [ ] **PV-141** · New — Support pixel-art libraries. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxzEuGXLVEJkxmLfHV4AaABAg.AeMJ3VjzsbIAeMJEnCpmGd)
- [ ] **PV-142** · New — Index PDFs and office documents. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzgYzQyrjW0bQ2SzFF4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugycr-maCxttXJYHt5x4AaABAg)
- [ ] **PV-143** · New — Recognize receipts and invoices and associate matching payments. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-144** · New — Extend search to notes, software projects and electronics projects. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzT3qm25SRCHPgBvQh4AaABAg)

## CAD and production

- [ ] **PV-145** · New — Provide SolidWorks viewing for office teams. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyDoOR1YZpZmHMUF7V4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-146** · New — Support Rhino workflows. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-147** · New — Support FreeCAD workflows. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-148** · New — Support Siemens NX workflows. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-149** · New — Support CATIA workflows. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-150** · New — Insert CAD assets as reusable blocks or assembly components. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-151** · New — Track material, thickness and manufacturing variants per part. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-152** · New — Show which products, industries and machines use a component. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-153** · New — Attach suppliers, prices and last-updated dates with supplier price updates. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-154** · New — Track customers, NDA restrictions and client categories for each design. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)
- [ ] **PV-155** · New — Associate technical documents, certifications and patents by jurisdiction. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzISHXCjskogr4fWsd4AaABAg)

## Trust and product decisions

- [ ] **PV-156** · New — Show AI provenance signals such as embedded watermarks, with an unknown state when evidence is inconclusive. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxv-aRDKCIu-J7KUIJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxBtT-D5J7xEkrlY3B4AaABAg)
- [ ] **PV-157** · Decision — Explain data collection, training, upload rights, retention and generated-output ownership before sending files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugzw6F_YbMSPV1lsmf14AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyyJCeSB8RrnLRkxhF4AaABAg)
- [ ] **PV-158** · Decision — Keep generative tools optional and separate from everyday browsing. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwiXw27c2BWRV-hY5Z4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzLdPXNGtCNs3qxt0h4AaABAg)
- [ ] **PV-159** · Decision — Consider opt-in server-side thumbnail tagging. Weigh it against explicit local-privacy requests. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxEcM-y43ReK9X_Prl4AaABAg)
- [ ] **PV-160** · Decision — Keep basic use account-free. One viewer suggested separate basic and paid installers. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyLVHrhF00QpqKYddh4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwFldYcu0E21SPCdPl4AaABAg)
- [ ] **PV-161** · Decision — Publish source with clear licensing and a community contribution path. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwuHYvnmZ_XkBtgOOx4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgygKgLlupUwmn0IbK14AaABAg)
- [ ] **PV-162** · Decision — Offer an open local recognition model alongside optional enhanced models. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyZbsBpIrzABacsxZt4AaABAg)
- [ ] **PV-163** · Decision — Keep local features available without recurring fees and reserve subscriptions for hosted services. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxomnYtzwzVb0JIo7x4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz5N2ZNqUxxRS8QK1R4AaABAg)
- [ ] **PV-164** · Decision — Offer a one-time purchase or perpetual license if paid features are introduced. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx-e8_WYm0hxUQfR2p4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxxFrFL84yaZmYHyOB4AaABAg)
- [ ] **PV-165** · Decision — Let owners retain their version with optional paid upgrades or a year of updates. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz5N2ZNqUxxRS8QK1R4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz_q3vBmbHyZMpjj5V4AaABAg)
- [ ] **PV-166** · Decision — Offer individual feature or integration purchases. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyxocLC4AX19cxp4S14AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz0QirmrwMpTSdSPsV4AaABAg)
- [ ] **PV-167** · Decision — Consider a one-time plan with a periodic download allowance. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyCv9SSvUj5HKhMn6h4AaABAg)
- [ ] **PV-168** · Decision — Accept donations or crowdfund development. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugxa0XrNJp9LGcaRhNp4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy1giPKyNwaLYIhVpB4AaABAg)
- [ ] **PV-169** · Decision — Fund an open core through paid support. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugyk7aq3vBM1424OSsh4AaABAg)
- [ ] **PV-170** · Decision — Consider sidebar advertising as an alternative source of funding. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzGcTIL-ILNBQEdZMh4AaABAg)
- [ ] **PV-171** · Decision — Consider marketplace commissions to fund free core search. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz4fWSO3zJgFlTpK0p4AaABAg)
- [ ] **PV-172** · Decision — Consider a paid edition for professionals alongside hobbyist access. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzRUh5oB2BwwmVDyq14AaABAg.AeNXNwTD8S2AeOwX2KQa8R) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxjepLKXrHgg3bmV4t4AaABAg)
- [ ] **PV-173** · Decision — Keep website claims aligned with actual feature access and download limits. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyYpBKB6Q4NUFHwAmF4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPwzDgMUVwi1EoWRB4AaABAg)
- [ ] **PV-174** · Decision — Clarify long-term access to free functionality and avoid locking users into a library. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzVSKlBx8L4ykhsLZF4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzvA8oCJU41jefVyYZ4AaABAg)
- [ ] **PV-175** · Decision — Publish a file compatibility and software licensing reference. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyOfrTVD2iIopRWEZF4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwOPOPIgN-zUO5E3Hd4AaABAg)
- [ ] **PV-176** · Decision — Provide a short interface demo and a guide to choosing asset libraries. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwM1pFVeLjvtHeKvPl4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxzEuGXLVEJkxmLfHV4AaABAg)

## Reliability checks from Polydex reports

- [ ] **PV-177** · Check — Verify release download links. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgxY-244VnnSrDFkKfx4AaABAg)
- [ ] **PV-178** · Check — Test the Windows 11 installer and address unsigned publisher and antivirus warnings. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzhXtA3NGYEllKOYPB4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzOch7JVdUScj9hFSR4AaABAg)
- [ ] **PV-179** · Check — Test startup after a fresh install and provide accessible crash diagnostics. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy8SaMSYBzD1dAa-mJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy8SaMSYBzD1dAa-mJ4AaABAg.AeMWfVwLWtLAeN4Np9nJ6I)
- [ ] **PV-180** · Check — Stress-test initial indexing, cancellation, recovery and clean shutdown after a failure. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwqk739ygJ_kZU-Tuh4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwnrulKD1oeqMsdlJN4AaABAg)
- [ ] **PV-181** · Check — Keep scan and render progress understandable when the total changes. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzVFGF0vBHWql3iBaJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzVFGF0vBHWql3iBaJ4AaABAg.AeNY53ALGQjAeOsi7HUo1j)
- [ ] **PV-182** · Check — Confirm preview rendering finishes and idle CPU usage falls after indexing. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwZlAPq2_UiTgPy0DJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzVFGF0vBHWql3iBaJ4AaABAg)
- [ ] **PV-183** · Check — Test local database searches for the reported query failure and surface recovery options. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugzx3LDTBh5GsUXWFK14AaABAg)
- [ ] **PV-184** · Check — Benchmark large libraries on HDDs and network drives, including multi-terabyte collections. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzulmTmwpZqIYFQZIZ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPw1PoHWsOcPFiRDJ4AaABAg)

## Already documented or visible in PolyVault

- [ ] **PV-185** · Covered — Apply manual tags and search by tag. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzuFC0OmABTd755oz54AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyqlmaJcjYnyX8qZLl4AaABAg)
- [ ] **PV-186** · Covered — Cache preview images and use existing thumbnails when available. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwIK2ow9cJCBZydpJJ4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwzT0KPdW2TM5wpM3F4AaABAg)
- [ ] **PV-187** · Covered — Watch indexed folders and refresh changed assets. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwIBRpQxVVS5NsbWd14AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyILPEDjNbnaISpY854AaABAg)
- [ ] **PV-188** · Covered — Search by reference image. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzCp6Qgbjzq48FkLnl4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugw1fjeWA-4Do8OXCF94AaABAg)
- [ ] **PV-189** · Covered — Run semantic search locally without a paid plan. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzRUh5oB2BwwmVDyq14AaABAg.AeNXNwTD8S2AeNXTqjcuff) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugz4fWSO3zJgFlTpK0p4AaABAg)
- [ ] **PV-190** · Covered — Add a mounted network folder. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyNFNe23xR9GZsWkDV4AaABAg)
- [ ] **PV-191** · Covered — Drag assets into Blender with the bridge. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyDNf7iREvZsW-_iXV4AaABAg)
- [ ] **PV-192** · Covered — Recognize packed ORM maps and route the channels to Blender. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzwoBMPvr-cH-TsnyN4AaABAg)
- [ ] **PV-193** · Covered — Browse STL models. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy9rbHtcxs-m0Uc5_l4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx_p_4Uc4RDoTP6-gB4AaABAg)
- [ ] **PV-194** · Covered — Recognize BLEND files. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgysdrvVjGdkTWg4Tw54AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzWHPEwapo6u1zkkSt4AaABAg)
- [ ] **PV-195** · Covered — Sort by modified date. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPJOG_xwlTJT3Tzd54AaABAg)
- [ ] **PV-196** · Covered — Filter by type or extension and search using folder names. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgwurAtVJJIhQ7Iyqtt4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugx0ZtwGJuw7U6rEyL94AaABAg)
- [ ] **PV-197** · Covered — Create PBR maps from an existing color image. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugy-SM0s-Ma6zCMl9HN4AaABAg)
- [ ] **PV-198** · Covered — Generate thumbnails, inspect models in 3D and manage folders locally. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgyPwzDgMUVwi1EoWRB4AaABAg) · [Source 2](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=UgzFp22LS_UZXgvGX3F4AaABAg)
- [ ] **PV-199** · Covered — Save the current 3D viewing angle as the card thumbnail. [Source 1](https://www.youtube.com/watch?v=_RLBlFCz3-w&lc=Ugwemu7JM2OKPGpoDut4AaABAg)
