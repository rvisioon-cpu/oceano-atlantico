const text = (v) => typeof v === 'string' && !!v.trim()
const photo = (v) =>
  text(v) && /^[\w-]+(?:\/[\w-]+)*\.(?:png|jpe?g|webp|avif)$/i.test(v)
const focus = (v) =>
  Array.isArray(v) &&
  v.length === 2 &&
  v.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)
export function validateCatalog(c, model) {
  const seen = new Set()
  if (
    !['panoramic', 'split'].includes(c.layout) ||
    !text(c.headline) ||
    !text(c.title) ||
    !Array.isArray(c.items) ||
    !c.items.length
  )
    throw Error('Cabecera del catálogo inválida')
  for (const item of c.items) {
    const { title, detail, tours, image, portrait, demo } = item
    if (
      !text(title) ||
      !Array.isArray(tours) ||
      !tours.length ||
      (detail !== undefined && !text(detail))
    )
      throw Error('Tarjeta de catálogo inválida')
    if (demo !== undefined) {
      if (
        !model.p.preview ||
        !Number.isInteger(demo) ||
        demo < 0 ||
        demo > 5 ||
        image ||
        portrait
      )
        throw Error('Cambia la portada de demostración de ' + title)
    } else if (!photo(image) || (portrait !== undefined && !photo(portrait)))
      throw Error('Portada de ' + title)
    for (const field of ['focus', 'portraitFocus'])
      if (item[field] !== undefined && !focus(item[field]))
        throw Error('Encuadre de ' + title)
    for (const id of tours) {
      if (!model.tours.has(id) || seen.has(id))
        throw Error('Recorrido desconocido o repetido en catálogo · ' + id)
      seen.add(id)
    }
  }
  if (seen.size !== model.tours.size)
    throw Error('Faltan recorridos en el catálogo')
  return c
}
export function isCatalog(url) {
  const q = url.searchParams
  return (
    /^\/(?:recorridos\/?)?$/.test(url.pathname) &&
    !url.hash &&
    !['tour', 'tourId', 'panel', 'version'].some((k) => q.has(k))
  )
}
export function tourURL(url, id, project) {
  const dest = new URL('/recorridos/' + id, url)
  dest.searchParams.set('proyecto', project)
  for (const name of [
    'tema',
    'qa',
    'ivXR',
    'xrCheck',
    'xrClean',
    'xrNoHands',
    'rev',
    'v',
  ]) {
    if (url.searchParams.has(name))
      dest.searchParams.set(name, url.searchParams.get(name))
  }
  return dest.href
}
