import {
  createElement,
  Download,
  HardDrive,
  ScanSearch,
  Plus,
  Minus,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Grid,
  Box,
  Clapperboard,
  Play,
  Pause,
  FolderPlus,
  FolderMinus,
  Layers,
  Image,
  Star,
  Maximize,
  Globe,
  LayoutGrid,
  RefreshCw,
  Search,
  Settings,
  Folder,
  RotateCcw,
  Sun,
  Camera,
  X,
  FolderOpen,
  FileImage,
  GripVertical,
  Mountain,
  Hexagon,
  ArrowUpRight,
  Sparkles,
  FileBox,
  Orbit,
  WandSparkles,
  FolderSync,
  Tags,
  Info,
  Files,
  Ellipsis,
  Copy,
  Pencil,
  ExternalLink,
  Check,
  Library,
  FolderInput,
  SlidersHorizontal,
  Database,
  SearchX,
  PackageOpen,
  CircleCheck,
  Plug,
  FolderSearch,
} from 'lucide'

const shapes = {
  download: Download,
  'hard-drive': HardDrive,
  'scan-search': ScanSearch,
  plus: Plus,
  minus: Minus,
  'chevron-down': ChevronDown,
  'chevron-right': ChevronRight,
  'chevron-left': ChevronLeft,
  grid: Grid,
  box: Box,
  clapperboard: Clapperboard,
  play: Play,
  pause: Pause,
  'folder-plus': FolderPlus,
  'folder-minus': FolderMinus,
  layers: Layers,
  image: Image,
  star: Star,
  maximize: Maximize,
  globe: Globe,
  'layout-grid': LayoutGrid,
  'refresh-cw': RefreshCw,
  search: Search,
  settings: Settings,
  folder: Folder,
  'rotate-ccw': RotateCcw,
  sun: Sun,
  camera: Camera,
  x: X,
  'folder-open': FolderOpen,
  'file-image': FileImage,
  'grip-vertical': GripVertical,
  mountain: Mountain,
  hexagon: Hexagon,
  'arrow-up-right': ArrowUpRight,
  sparkles: Sparkles,
  'file-box': FileBox,
  orbit: Orbit,
  'wand-sparkles': WandSparkles,
  'folder-sync': FolderSync,
  tags: Tags,
  info: Info,
  files: Files,
  ellipsis: Ellipsis,
  copy: Copy,
  pencil: Pencil,
  'external-link': ExternalLink,
  check: Check,
  library: Library,
  'folder-input': FolderInput,
  'sliders-horizontal': SlidersHorizontal,
  database: Database,
  'search-x': SearchX,
  'package-open': PackageOpen,
  'circle-check': CircleCheck,
  plug: Plug,
  'folder-search': FolderSearch,
}
const templates = new Map()

// Reuse the SVG structure when virtual scrolling mounts new cards.
export function icon(name) {
  if (!templates.has(name)) {
    const node = createElement(shapes[name])
    node.classList.add('lucide', 'lucide-' + name)
    node.setAttribute('aria-hidden', 'true')
    node.setAttribute('focusable', 'false')
    templates.set(name, node)
  }
  return templates.get(name).cloneNode(true)
}
export function categoryIcon(label) {
  return icon(
    {
      Texture: 'layers',
      Model: 'box',
      Animation: 'clapperboard',
      HDRI: 'globe',
      Image: 'image',
      Project: 'file-box',
      Substance: 'hexagon',
      Free: 'circle-check',
    }[label],
  )
}
export function mountIcons() {
  for (const marker of document.querySelectorAll('[data-lucide]'))
    marker.replaceWith(icon(marker.dataset.lucide))
  for (const button of document.querySelectorAll('button[title]')) {
    if (!button.textContent.trim()) button.setAttribute('aria-label', button.title)
  }
}
