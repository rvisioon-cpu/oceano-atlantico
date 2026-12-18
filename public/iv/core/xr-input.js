// WebXR proporciona articulaciones para gestos y rayos. El visor no necesita
// una mano renderizada. Algunas integraciones todavía añaden esas mallas al vuelo.
export function handOverlay(node) {
  if (!node.isMesh) return false
  if (node.userData?.ivHandModel === true || /^Mano perla\b/i.test(node.name))
    return true
  if (!node.isSkinnedMesh) return false
  const bones = node.skeleton?.bones
  return !!(
    bones?.some((b) => b.name === 'wrist') &&
    bones.some(
      (b) =>
        b.name === 'index-finger-tip' ||
        b.name === 'index-finger-phalanx-proximal',
    )
  )
}

export function guardHands(world) {
  const blocked = new WeakSet()
  const report = { models: 0 }
  function hide(node) {
    if (!handOverlay(node)) return
    node.visible = false
    if (!blocked.has(node)) {
      report.models++
      blocked.add(node)
    }
  }
  const previous = world.onBeforeRender
  function guard(...args) {
    previous?.apply(this, args)
    world.traverseVisible(hide)
  }
  world.onBeforeRender = guard
  return {
    report,
    remove() {
      if (world.onBeforeRender === guard) world.onBeforeRender = previous
    },
  }
}

export function validPose(pose) {
  const p = pose?.transform?.position,
    q = pose?.transform?.orientation
  if (
    !p ||
    !q ||
    !Number.isFinite(p.x) ||
    !Number.isFinite(p.y) ||
    !Number.isFinite(p.z)
  )
    return false
  const norm = q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w
  return Number.isFinite(norm) && Math.abs(1 - norm) < 0.01
}
