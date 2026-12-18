// Acabados dibujados localmente. El selector, la cabina y la Isla comparten la tecla.
export function surface(w, h, scale = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const c = canvas.getContext('2d')
  c.scale(scale, scale)
  return c
}
export function gradient(g, ...colors) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}
export const horizontal = (c, w, ...colors) =>
  gradient(c.createLinearGradient(0, 0, w, 0), ...colors)
export const vertical = (c, h, ...colors) =>
  gradient(c.createLinearGradient(0, 0, 0, h), ...colors)
export function box(c, x, y, w, h, r, fill, edge, sw = 1) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
  if (edge) {
    c.lineWidth = sw
    c.strokeStyle = edge
    c.stroke()
  }
}
export function disk(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}
export function type(
  c,
  str,
  x,
  y,
  font,
  color,
  width,
  tracking = 0,
  align = 'center',
) {
  c.save()
  c.font = font
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  if ('letterSpacing' in c) c.letterSpacing = tracking + 'px'
  c.fillText(str, x, y, width)
  c.restore()
}
export function grain(c, w, h, amount = 0.1, seed = 372) {
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  c.save()
  for (let j = 0; j < h * 4; j++) {
    c.fillStyle = rand() > 0.49 ? '#fffcf4' : '#110904'
    c.globalAlpha = amount * rand()
    c.fillRect(
      -w * 0.24 + rand() * w,
      j * 0.25,
      w * (0.06 + rand() * 0.85),
      0.38 + rand() * 0.32,
    )
  }
  c.restore()
}
export function bolt(c, x, y, r) {
  c.save()
  c.translate(x, y)
  c.rotate(x % 2 ? 0.6 : -0.7)
  disk(c, 0, 0.6, r + 1, '#ffeddc99')
  disk(c, 0, 0, r + 0.5, '#2c211b')
  disk(c, 0, 0, r, vertical(c, r, '#f6ead7', '#8f8071'))
  box(c, -r * 0.73, -r * 0.12, r * 1.46, r * 0.25, 0.2, '#382c26')
  c.restore()
}
export function keycap(c, x, y, r, code, t, lit = false, focus = false) {
  c.save()
  c.translate(x, y)
  c.scale(r/40, r/40)
  const edge = gradient(c.createLinearGradient(-32,-34,32,34),
    '#e4f5fb', '#89a6b5', '#4f7489', '#b4cedb', '#6591a6')
  c.shadowColor = lit ? '#5edbf788' : '#00162880'
  c.shadowBlur = lit ? 17 : 8
  c.shadowOffsetY = lit ? 0 : 3
  disk(c,0,0,40,lit || focus ? t.accent : edge)
  c.shadowColor = 'transparent'
  disk(c,0,0,38,'#032339')
  const face = gradient(c.createLinearGradient(0,-36,0,36),
    ...(lit ? ['#d0faff', t.accent, '#70c2d5'] :
      focus ? ['#356981','#174961','#13445b'] : ['#255068','#12394f','#0c2b40']))
  disk(c,0,0,35.8,face)
  type(c,code,0,0,'600 30px system-ui',lit ? t.ink : t.paper,58)
  c.restore()
}

export function floorCells(floors) {
  // Conservar el orden de recorrido del teclado. Las cotas altas ocupan las filas superiores.
  if (floors.length === 7 && floors[1].code === 'S1')
    return floors.map((f,i)=>({f,col:i<4 ? (i%2)+0.5 : i-4,row:i<2 ? 2 : i<4 ? 1 : 0}))
  const rows = Math.ceil(floors.length / 3),
    bottom = floors.length - 3 * (rows - 1)
  return floors.map((f, i) => ({
    f,
    col: i < bottom ? i + (3 - bottom) / 2 : (i - bottom) % 3,
    row: i < bottom ? rows - 1 : rows - 2 - Math.floor((i - bottom) / 3),
  }))
}
// En edificios con cabina y pasillo separados, las placas viven en el pasillo.
export function floorCaption(p, f) {
  return (
    f.caption ||
    p.doors
      .filter((d) => d.hall === (f.landing ?? f.hall))
      .map((d) => d.plate)
      .join(' · ') ||
    f.name
  )
}
export function liftBrand(c, t, x, y, w, h, ink) {
  const logo = t.liftLogo
  if (logo?.naturalWidth && logo.naturalHeight) {
    const k = Math.min(w / logo.naturalWidth, h / logo.naturalHeight)
    const width = logo.naturalWidth * k,
      height = logo.naturalHeight * k
    c.drawImage(logo, x - width / 2, y - height / 2, width, height)
  } else
    type(
      c,
      t.brand,
      x,
      y,
      '500 ' + Math.round(h * 0.47) + 'px ' + t.font,
      ink,
      w,
      0.5,
    )
}
export function panelArt(p, t, scene, inCabin = false, wide = false) {
  const cells = floorCells(p.floors)
  const rows = 1 + Math.max(...cells.map(cell=>cell.row))
  const W = wide ? 536 : 372
  const H = wide ? 24 + rows*92 : 224 + rows*102
  const active = p.floors.find(f=>[f.hall,f.landing,f.access].includes(scene.id))
  const c = surface(W,H,inCabin ? 2 : 3)
  const trim = gradient(c.createLinearGradient(0,0,W,H),'#c7e4ee','#5a8096','#25526d','#bcdae5')
  box(c,1,1,W-2,H-2,25,trim)
  box(c,3,3,W-6,H-6,23,vertical(c,H,'#113f56',t.panel,'#05273d'))
  c.save()
  box(c,6,6,W-12,H-12,20,'transparent','#ffffff20')
  c.clip()
  grain(c,W,H,0.012)
  c.restore()
  const cx = wide ? 106 : W/2
  const left = wide ? 18 : 24
  const top = wide ? 115 : 88
  const width = 2*(cx-left)
  const height = wide ? 104 : 76
  box(c,left,top,width,height,16,vertical(c,H,'#051d30','#062638'),'#9fdbec40')
  if (wide) box(c,211,25,1,H-50,0,'#aedeee32')
  else box(c,left+80,top+17,1,42,0,'#aedeee45')
  type(c,inCabin ? 'OTRA PARADA' : 'ELIGE UN PISO',cx,wide ? 252 : 188,
    '600 12px system-ui',t.accent,155,1.8)
  if (!wide) for(const x of [31,266]) box(c,x,188,75,1,0,'#b4dbe94d')
  for (const cell of cells) {
    cell.x = (wide ? 274 : 80) + cell.col * (wide ? 102 : 106)
    cell.y = (wide ? 49 : 247) + cell.row * (wide ? 92 : 102)
    cell.caption = floorCaption(p,cell.f)
  }
  const base = surface(W,H,inCabin ? 2 : 3)
  base.drawImage(c.canvas,0,0,W,H)
  const panel = {canvas:c.canvas,W,H,cells,paint}
  function paint(destination = null, queued = null, focus = null) {
    const target = queued || destination || focus || active
    const status = queued ? 'SIGUIENTE PARADA' : destination ? 'DESTINO'
      : focus ? 'IR A' : active ? 'PISO ACTUAL' : 'ACCESO DIRECTO'
    const caption = target ? floorCaption(p,target) : scene.name
    Object.assign(panel,{status,caption,code:target?.code})
    c.drawImage(base.canvas,0,0,W,H)
    // El isotipo tiene margen propio, separado del indicador y del botón de cierre.
    if (t.liftLogo?.naturalWidth) {
      if (wide) liftBrand(c,t,cx,51,40,40,t.paper)
      else liftBrand(c,t,50,45,40,40,t.paper)
    }
    if (!wide) {
      type(c,'RESIDENCIAL',84,33,'500 10px system-ui',t.accent,192,1.7,'left')
      type(c,t.brand,84,55,'600 18px '+t.font,t.paper,210,0,'left')
    } else type(c,t.brand,cx,91,'600 16px '+t.font,t.paper,172)
    const labelX = wide ? cx : left+102, align = wide ? 'center' : 'left'
    type(c,target?.code || '↕',wide ? cx : left+40,top+(wide ? 49 : 38),
      '500 34px system-ui',t.accent,68)
    type(c,status,labelX,top+(wide ? 17 : 25),'600 11px system-ui',t.accent,wide ? 162 : 205,1.2,align)
    type(c,caption,labelX,top+(wide ? 82 : 50),'500 18px system-ui',t.paper,wide ? 158 : 205,0,align)
    for (const {f,x,y,caption} of cells) {
      const lit = destination ? f===destination || f===queued : f===active
      keycap(c,x,y,wide ? 30 : 34,f.code,t,lit,f===focus)
      if (f===queued) disk(c,x+34,y-28,4,t.accent)
      type(c,caption,x,y+(wide ? 41 : 49),'500 14px system-ui',lit?t.accent:t.paper,96)
    }
  }
  paint()
  return panel
}
