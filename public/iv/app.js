import { build, theme } from './core/model.js'
import { isCatalog } from './core/catalog.js'
import { catalog, identity } from './adapters/catalog.js'
const $ = (id) => document.getElementById(id)
const notice = (text) => {
  $('status').textContent = text
  $('status').hidden = !text
}
const get = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw Error('No se pudo abrir ' + url)
  return res.json()
}
try {
  const url = new URL(location.href)
  const ruta = url.searchParams.get('ruta')
  if (ruta && /^\/(recorridos|panorama)([/?#]|$)/.test(ruta)) {
    url.href = new URL(ruta,location.origin).href
  }
  const q=url.searchParams, entry=q.get('tourId')||q.get('unidad')||q.get('tour')||''
  const idPath=url.pathname.match(/^\/recorridos\/([^/]+)/)?.[1]
  const key=(idPath||entry).replace(/^tour(?:_unit_|-)/,'')
  if(/^(building-main|exterior|lobby)$/.test(key)){
    url.pathname='/recorridos/edificio'
    if(key==='lobby'&&!url.hash)url.hash='b42'
  } else if(/^[1-6]0[12]$/.test(key))url.pathname='/recorridos/'+key.replace(/^6/,'5')
  q.delete('unidad')
  if(url.href!==location.href)history.replaceState(null,'',url)
  const imports = isCatalog(url) ? null : Promise.all([
    import('./core/engine.js'), import('./adapters/web.js'), import('./adapters/xr.js')
  ])
  const [list,project,brand] = await Promise.all([
    get('/iv/showrooms/index.json'), get('/iv/showrooms/atlantico/project.json'), get('/iv/themes/atlantico.json')
  ])
  const id = url.searchParams.get('proyecto') || list.default
  if (!list.projects.includes(id)) throw Error('Showroom desconocido')
  const model = build(project)
  const selected = url.searchParams.get('tema') || model.p.theme
  if (!list.themes.includes(selected) || model.p.id !== id)
    throw Error('Revisar tema y proyecto')
  const t = theme(brand)
  for (const [k, v] of Object.entries(t))
    if (typeof v === 'string')
      document.documentElement.style.setProperty('--' + k, v)
  document.documentElement.dataset.shape = t.shape || 'soft'
  if (t.fontFile) {
    const face = new FontFace('IVBrand', 'url(/iv/themes/' + t.fontFile + ')')
    try {
      document.fonts.add(face)
      void face.load().catch(()=>{})
      document.documentElement.style.setProperty('--font', 'IVBrand, ' + t.font)
    } catch {
      console.warn('Fuente de respaldo')
    }
  }
  const directory = catalog(model, t, list, get)
  if (isCatalog(url)) {
    await directory()
  } else {
    const [{ engine }, { web }, { xr }] = await imports
    if (t.cabin?.logo) {
      const logo = new Image()
      logo.src = '/iv/themes/' + t.cabin.logo
      Object.defineProperty(t, 'liftLogo', { value: logo })
    }
    document.title = t.brand + ' · Recorrido 360°'
    identity($('boot').firstElementChild, t)
    $('project').textContent = t.brand
    $('symbol').textContent = t.symbol
    const { scene, empty, plan, design } = model.resolve(url)
    const voiceKey = 'rv360:' + id + ':' + model.p.preview + ':first'
    const owner =
      model.tours.get(sessionStorage.getItem(voiceKey)) ||
      model.tours.get(scene.tour)
    sessionStorage.setItem(voiceKey, owner.id)
    if (owner.voice) model.p.voice = owner.voice
    const e = engine(model, t, $('view'), $('audio'), notice)
    e.directory = directory
    // Un evento por apertura, después de la primera escena renderizada.
    let opened
    e.events.addEventListener('ready', () => {
      const tour = e.scene?.tour
      if (!tour || opened === tour || url.searchParams.get('qa') === '1' || !globalThis.crypto?.randomUUID) return
      opened = tour
      const body = JSON.stringify({ tour, source: url.searchParams.get('ficha') === '1' ? 'unit' : 'catalog', eventId: crypto.randomUUID() })
      fetch('/api/analytics/tour-open', {method:'POST', headers:{'Content-Type':'application/json'}, body, keepalive:true}).catch(() => {})
    })
    web(e, list, $)
    xr(e, $)
    if (url.searchParams.get('qa') === '1') window.visit = e
    if (await e.go(scene.id, 'initial', design ? 2 : empty)) {
      if (plan) e.openPlan(plan)
      else if (
        url.searchParams.get('panel') === 'pisos' &&
        model.isLift &&
        scene.tour === model.p.base
      )
        e.openFloors()
    }
  }
} catch (error) {
  $('boot').hidden = true
  notice(error.message)
  $('retry').hidden = false
  $('retry').onclick = () => location.reload()
  console.error(error)
}


if(parent!==window && new URL(location.href).searchParams.get('ficha')==='1'){
  const back=document.createElement('button')
  back.textContent='‹  Ficha'
  back.id='iv-back-sheet'
  back.onclick=()=>parent.postMessage({ivBack:true},location.origin)
  document.querySelector('header').append(back)
}
import {track} from './adapters/metrics.js'
track()
