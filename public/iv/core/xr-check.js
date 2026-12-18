// Solo bajo petición explícita de QA. No accede al entorno físico ni recoge poses.
export function createXRCheck(T, session, ready, query = location.search) {
  const params = new URLSearchParams(query)
  if (
    params.get('qa') !== '1' ||
    params.get('xrCheck') !== '1' ||
    params.get('xrClean') === '1'
  )
    return null
  const plain = new T.Scene()
  plain.background = new T.Color(0x086577)
  const modes = ['normal', 'panorama', 'uniforme']
  let phase = 0
  function intercept(event) {
    if (event.type === 'squeeze' && !event.inputSource?.hand) {
      event.stopImmediatePropagation()
      if (ready()) phase = (phase + 1) % modes.length
    } else if (phase) event.stopImmediatePropagation()
  }
  const events = ['selectstart', 'select', 'selectend', 'squeeze']
  for (const name of events) session.addEventListener(name, intercept, true)
  session.addEventListener(
    'end',
    () => {
      phase = 0
      for (const name of events)
        session.removeEventListener(name, intercept, true)
    },
    { once: true },
  )
  return {
    get mode() {
      return modes[phase]
    },
    get active() {
      if (phase && !ready()) phase = 0
      return phase !== 0
    },
    render(renderer, world, camera, panorama) {
      if (!this.active) return false
      if (phase === 2) {
        renderer.render(plain, camera)
        return true
      }
      // Preservar transformaciones, materiales, cámara y texturas. Aislar solo el
      // camino hasta el panorama y restaurar la escena incluso si falla WebGL.
      const excluded = []
      let node = panorama
      while (node && node !== world) {
        const parent = node.parent
        if (!parent) {
          phase = 0
          return false
        }
        for (const other of parent.children)
          if (other !== node && other.visible) excluded.push(other)
        node = parent
      }
      if (node !== world) {
        phase = 0
        return false
      }
      for (const other of excluded) other.visible = false
      try {
        renderer.render(world, camera)
      } finally {
        for (const other of excluded) other.visible = true
      }
      return true
    },
  }
}
