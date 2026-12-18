import { tourURL, validateCatalog } from '../core/catalog.js'
function el(tag, cls, host, value) {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (value) n.textContent = value
  host.append(n)
  return n
}
const icons = {
  go: 'M3 12h18m-7-7 7 7-7 7',
  left: 'M20 12H4m7-7-7 7 7 7',
  close: 'M5 5l14 14M19 5 5 19',
  list: 'M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  fly: 'M5 19 19 5M6 5h13v13',
  orbit: 'M4 5l6 15 9-16M2 14C1 9 19 4 22 9S4 20 2 14Z',
}
const glyph = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  icons[k] +
  '"/></svg>'
function btn(parent, cls, title, icon, fn, label) {
  const b = el('button', cls, parent, label)
  b.setAttribute('aria-label', title)
  b.title = title
  b.insertAdjacentHTML('beforeend', glyph(icon))
  b.onclick = fn
  return b
}
export function identity(n, theme) {
  n.replaceChildren()
  if (theme.logo) {
    const img = el('img', 'wordmark', n)
    img.alt = theme.brand
    img.onerror = () => identity(n, { ...theme, logo: undefined })
    img.src = '/iv/themes/' + theme.logo
  } else {
    el('span', 'monogram', n, theme.symbol).ariaHidden = 'true'
    el('span', 'word', n, theme.brand)
  }
}
export function signature(host) {
  const credit = el('span', 'iv-credit', host)
  credit.innerHTML =
    glyph('orbit') + '<span>Immersive Visioon <small>by Rvisioon</small></span>'
}
export function catalog(model, theme, list, get) {
  const { p } = model,
    root = document.getElementById('directory')
  const folder = '/iv/showrooms/' + p.id + '/'
  let data
  const fallback = () => ({
    plain: true,
    layout: 'panoramic',
    headline: 'Recorridos 360°',
    title: 'Espacios',
    items: Array.from(model.tours.values(), (t) => ({
      title: t.name,
      tours: [t.id],
    })),
  })
  function photo(host, item, high = false) {
    const view = el('picture', 'iv-photo', host)
    view.setAttribute('aria-hidden', 'true')
    if (item.demo !== undefined) {
      view.style.setProperty('--dx', item.demo % 2 ? '-75%' : '-25%')
      view.style.setProperty(
        '--dy',
        (-(Math.floor(item.demo / 2) + 0.5) * 100) / 3 + '%',
      )
      view.classList.add('atlas')
    }
    if (item.image || item.demo !== undefined) {
      if (item.portrait) {
        const source = el('source', '', view)
        source.media = '(orientation:portrait)'
        source.srcset = folder + item.portrait
      }
      const img = el('img', '', view)
      img.loading = high ? 'eager' : 'lazy'
      img.alt = ''
      if (high) img.fetchPriority = 'high'
      img.style.setProperty('--crop', (item.focus || [50, 50]).join('% ') + '%')
      img.style.setProperty(
        '--vertical',
        (item.portraitFocus || item.focus || [50, 50]).join('% ') + '%',
      )
      img.onerror = () => {
        if (view.querySelector('source')) {
          view.querySelector('source').remove()
          img.src = folder + item.image
          return
        }
        img.remove()
        view.dataset.failed = 'true'
      }
      img.src =
        item.demo === undefined ? folder + item.image : '/fixtures/catalog.jpg'
    }
  }
  return async function openDirectory(current = null) {
    const page = !current
    if (!data) {
      try {
        data = p.catalog
          ? validateCatalog(await get(folder + p.catalog), model)
          : fallback()
      } catch (err) {
        console.warn('Catálogo de respaldo', err.message)
        data = fallback()
        data.warning = true
      }
    }
    if (root.open) return
    const { items, layout } = data
    root.replaceChildren()
    root.dataset.layout = layout
    const wrap = el('div', 'iv-wrap', root)
    const cover = el('div', 'iv-cover', wrap)
    const visual = el('div', 'iv-visual', cover)
    const bar = el('div', 'iv-bar', cover)
    identity(el('div', 'iv-brand', bar), theme)
    if (!page)
      btn(
        bar,
        'iv-close',
        'Volver al ambiente',
        'close',
        () => root.close(),
        'Volver',
      )
    else {
      const home=el('a','iv-home',bar)
      home.href='/showroom';home.target='_top';home.innerHTML=glyph('left')+'Proyecto'
    }
    const info = el('div', 'iv-info', cover)
    el('div','iv-kicker',info,'Recorridos 360°   /   Surco, Lima')
    const heading = el(page ? 'h1' : 'h2', 'iv-heading', info)
    const action = el('div', 'iv-action', info)
    const arrows = el('div', 'iv-arrows', info)
    const section = el('div', 'iv-spaces', wrap)
    const top = el('div', 'iv-top', section)
    el('h2', '', top, data.title)
    const grid = el('div', 'iv-grid', section)
    const foot = el('div', 'iv-foot', section)
    if(page)signature(foot)
    if (!page) {
      signature(foot)
      btn(
        foot,
        'iv-back',
        'Volver al ambiente',
        'left',
        () => root.close(),
        'Volver al tour',
      )
    }
    if (p.preview) {
      el('span', '', foot, 'Demostración · Imágenes ilustrativas')
      const project = el('select', '', foot)
      project.setAttribute('aria-label', 'Cambiar demostración')
      for (const id of list.projects)
        project.add(
          new Option(id === p.id ? theme.brand : id, id, false, id === p.id),
        )
      project.onchange = () =>
        location.assign('/recorridos/?proyecto=' + project.value)
      if (new URL(location.href).searchParams.get('qa') === '1') {
        const skin = el('select', '', foot)
        skin.setAttribute('aria-label', 'Probar tema')
        for (const id of list.themes)
          skin.add(
            new Option(
              id,
              id,
              false,
              id ===
                (new URL(location.href).searchParams.get('tema') || p.theme),
            ),
          )
        skin.onchange = () => {
          const u = new URL(location.href)
          u.searchParams.set('tema', skin.value)
          location.assign(u)
        }
      }
    }
    if (data.warning)
      el('p', '', foot, 'Portadas no disponibles. Puedes entrar por nombre.')
    const units = el('dialog', 'iv-units', root)
    const unitTop = el('div', 'iv-top', units)
    const unitName = el('h2', '', unitTop)
    btn(unitTop, '', 'Cerrar', 'close', () => units.close())
    const choices = el('div', 'iv-choices', units)
    const url = new URL(location.href)
    function visit(parent, id, cls) {
      const n = el('a', cls, parent)
      n.dataset.tour = id
      n.href = tourURL(url,id,p.id)
      if(parent!==window)n.target='_top'
      if (current === id) {
        n.setAttribute('aria-current', 'page')
        n.href = url.href
        n.onclick = (ev) => {
          ev.preventDefault()
          units.close()
          root.close()
        }
      }
      return n
    }
    function choose(parent, item, cls) {
      if (item.tours.length === 1) return visit(parent, item.tours[0], cls)
      const b = el('button', cls, parent)
      b.setAttribute('aria-haspopup', 'dialog')
      b.onclick = () => {
        unitName.textContent = item.title
        units.setAttribute('aria-label', item.title)
        choices.replaceChildren()
        for (const id of item.tours) {
          const n = visit(choices, id, 'iv-unit')
          el('span', '', n, model.tours.get(id).name+(data.units?.[id]?' · '+data.units[id].area+' m²':''))
          n.insertAdjacentHTML('beforeend', glyph('fly'))
        }
        units.showModal()
        units.scrollTop = 0
      }
      return b
    }
    let index = Math.max(
      0,
      items.findIndex((i) => i.tours.includes(current)),
    )
    const count = el('span', 'iv-count', arrows)
    count.setAttribute('aria-live', 'polite')
    if (items.length > 1) {
      btn(arrows, '', 'Anterior', 'left', () => slide(-1))
      btn(arrows, '', 'Siguiente', 'go', () => slide(1))
    } else arrows.hidden = true
    const pad = (n) => String(n).padStart(2, '0')
    function slide(d) {
      index = (index + d + items.length) % items.length
      const item = items[index]
      visual.replaceChildren()
      photo(visual, item, true)
      heading.textContent = index === 0 ? data.headline : item.title
      action.replaceChildren()
      const go = choose(action, item, 'iv-enter')
      el(
        'span',
        '',
        go,
        current && item.tours.length === 1 && current === item.tours[0]
          ? 'Retomar visita'
          : item.tours.length > 1
            ? 'Elegir unidad'
            : index === 0
              ? 'Recorrer el edificio'
              : 'Entrar al recorrido',
      )
      go.insertAdjacentHTML('beforeend', glyph('go'))
      count.textContent = pad(index + 1) + ' / ' + pad(items.length)
      if (d && !rows && items.length > 2) paint()
    }
    let rows = !!data.plain
    const mode = btn(top, 'iv-mode', 'Ver lista', 'list', () => {
      rows = !rows
      paint()
    })
    mode.hidden = !!data.plain
    const filters=el('div','iv-filters',section)
    grid.before(filters)
    const status=el('p','iv-result',section)
    grid.after(status)
    status.setAttribute('role','status')
    const opts=[]
    const apply=()=>{
      let count=0
      for(const row of grid.querySelectorAll('[data-tour]')){
        const u=data.units?.[row.dataset.tour]
        row.hidden=opts.some(([field,sel])=>sel.value && (!u || (field==='area'?Math.floor(u.area/25)*25:u[field])!==Number(sel.value)))
        if(!row.hidden)count++
      }
      status.hidden=count!==0 || !rows
      status.textContent='Sin coincidencias. Prueba con otro filtro.'
    }
    if(data.units) {
      for(const [key,title] of [['floor','Piso'],['bed','Dormitorios'],['bath','Baños'],['area','Área']]){
        const field=el('select','',filters)
        field.setAttribute('aria-label',title)
        field.add(new Option(title,''))
        for(const value of [...new Set(Object.values(data.units).map(u=>key==='area'?Math.floor(u.area/25)*25:u[key]))].sort((a,b)=>a-b))
          field.add(new Option(key==='area'?value+' – '+(value+25)+' m²':title+' · '+value,value))
        opts.push([key,field]);field.onchange=apply
      }
      btn(filters,'','Quitar filtros','close',()=>{opts.forEach(([,sel])=>sel.value='');apply()})
    }
    function paint() {
      filters.hidden=!rows||!data.units
      status.hidden=true
      grid.replaceChildren()
      grid.classList.toggle('rows', rows)
      mode.innerHTML = glyph(rows ? 'grid' : 'list')
      const label = rows ? 'Ver tarjetas' : 'Ver lista'
      mode.title = label
      mode.setAttribute('aria-label', label)
      el('span', '', mode, label)
      if (rows) {
        for (const item of items)
          for (const id of item.tours) {
            const n = visit(grid, id, 'iv-row')
            el('span', '', n, model.tours.get(id).name+(data.units?.[id]?' · '+data.units[id].area+' m²':''))
            n.insertAdjacentHTML('beforeend', glyph('fly'))
          }
        apply()
      } else {
        for (const item of items.length > 2
          ? items.filter((_, i) => i !== index)
          : items) {
          const n = choose(grid, item, 'iv-card')
          photo(n, item)
          const line = el('span', 'iv-caption', n)
          const txt = el('span', '', line)
          el('strong', '', txt, item.title)
          el(
            'small',
            '',
            txt,
            item.tours.length > 1
              ? item.tours.length + ' recorridos'
              : item.detail,
          )
          line.insertAdjacentHTML('beforeend', glyph('fly'))
        }
      }
    }
    slide(0)
    paint()
    if (page) {
      document.body.classList.add('catalog-only')
      document.title = data.headline + ' · ' + theme.brand
      root.setAttribute('open', '')
    } else {
      root.showModal()
      root.scrollTop = 0
    }
  }
}
