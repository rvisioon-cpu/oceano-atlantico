import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

// Inicia la descarga de la vista elegida mientras se analiza el HTML.
// Los enlaces con otra escena o acabado no deben pedir la foto de portada.
function warm(starts) {
  const current = new URL(location.href)
  const ruta = current.searchParams.get('ruta')
  const url = ruta?.startsWith('/') ? new URL(ruta,location.origin) : current
  const q = url.searchParams
  const key = (url.pathname.split('/')[2] || q.get('tourId') || q.get('unidad') || q.get('tour') || '')
    .replace(/^tour(?:_unit_|-)/,'').replace(/^6(?=0[12]$)/,'5').replace(/^(building-main|exterior)$/,'edificio')
  const root = '/iv/showrooms/atlantico/'
  function link(as,href,priority='auto'){
    const n = document.createElement('link')
    n.rel = as==='module' ? 'modulepreload':'preload'
    if (as!=='module') n.as = as
    if (as==='fetch') n.crossOrigin='anonymous'
    n.fetchPriority = priority
    n.href = href
    document.head.append(n)
  }
  link('fetch','/iv/showrooms/index.json')
  link('fetch','/iv/themes/atlantico.json')
  link('image','/iv/themes/logo.png')
  if(!key && !url.hash && !q.has('panel') && !q.has('version') && url.pathname.startsWith('/recorridos')){
    link('fetch',root+'catalog.json')
    link('image',root+'portadas/'+(matchMedia('(orientation:portrait)').matches?'vertical':'edificio')+'.webp','high')
    return
  }
  const start = Object.hasOwn(starts,key) && starts[key]
  if(start && (!url.hash || url.hash==='#'+start.slug) && !q.has('version')){
    link('fetch',root+start.previewFile,'high')
    if(start.plan)link('image',root+start.plan)
    link('fetch','/'+start.panorama)
  }
  for(const file of ['vendor/three','core/engine','adapters/web','adapters/xr','core/media','core/fade','core/cabin','core/door','core/audio','core/plans','core/effects','adapters/touch','core/metal','core/canvas','adapters/isla','core/xr-check','core/xr-input']){
    link('module','/iv/'+file+'.js')
  }
}
export function prepareStart(dir) {
  const index = join(dir,'index.html')
  const project=JSON.parse(readFileSync(join(dir,'showrooms/atlantico/project.json')))
  const starts=Object.fromEntries(project.tours.map(t=>{
    const s=project.scenes.find(s=>s.id===t.start)
    return [t.id,{slug:s.slug,previewFile:s.media.previewFile,panorama:s.media.panorama,plan:project.plans.find(m=>m.tour===t.id)?.image}]
  }))
  const html=readFileSync(index,'utf8')
  const script='<script>('+warm.toString()+')('+JSON.stringify(starts).replaceAll('<','\\u003c')+')</script>'
  writeFileSync(index,html.replace('    <title>',()=>script+'\n    <title>'))
}
