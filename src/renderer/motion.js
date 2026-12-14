// Animate user actions only, never each tile in a virtualized grid.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const running = new Map()
reduced.addEventListener('change', () => {
  if (reduced.matches) for (const effect of running.values()) effect.cancel()
})

function play(node, frames, duration) {
  if (!node) return
  running.get(node)?.cancel()
  if (node.hidden || reduced.matches) return
  const effect = node.animate(frames, { duration, easing: 'cubic-bezier(.2,.7,.2,1)' })
  running.set(node, effect)
  effect.onfinish = effect.oncancel = () => {
    if (running.get(node) === effect) running.delete(node)
  }
}

export function revealPreview(node) {
  play(
    node,
    [
      { opacity: 0.55, transform: 'scale(.985)' },
      { opacity: 1, transform: 'none' },
    ],
    180,
  )
}

export function setupMotion() {
  for (const id of ['still', 'webImage']) {
    const image = document.getElementById(id)
    image.addEventListener('load', () => {
      if (image.dataset.revealed === image.currentSrc) return
      image.dataset.revealed = image.currentSrc
      revealPreview(image)
    })
  }
  // Capture the clicked control before the filter rebuilds its navigation.
  function results(event) {
    const source = event.target.closest(
      '#chips button,#types button,#folders button:first-child,#home,#extension,#order,#sources button,#webChips button,#webReset,#webSort,#pageBack,#pageNext',
    )
    if (!source || event.target.closest('.disclosure')) return
    if ((source.tagName === 'SELECT') !== (event.type === 'change')) return
    const step = source.id === 'pageNext' ? 1 : source.id === 'pageBack' ? -1 : 0
    const scroller = document.getElementById(source.closest('#catalog') ? 'webScroll' : 'scroll')
    play(
      scroller,
      [
        { opacity: 0.72, transform: step ? 'translateX(' + step * 7 + 'px)' : 'translateY(3px)' },
        { opacity: 1, transform: 'none' },
      ],
      155,
    )
  }
  document.addEventListener('click', results, true)
  document.addEventListener('change', results, true)
}

export function favoritePulse(node) {
  play(
    node,
    [{ transform: 'scale(.88)' }, { transform: 'scale(1.14)', offset: 0.48 }, { transform: 'none' }],
    220,
  )
}
