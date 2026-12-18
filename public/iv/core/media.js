import * as T from '../vendor/three.js'
import { applyGrade } from './fade.js'
const faces = [
  ['f', 0, 0, -1, 0, 0],
  ['r', 1, 0, 0, 0, -90],
  ['b', 0, 0, 1, 0, 180],
  ['l', -1, 0, 0, 0, 90],
  ['u', 0, 1, 0, 90, 0],
  ['d', 0, -1, 0, -90, 0],
]
const rad = T.MathUtils.degToRad
export function dispose(group) {
  const seen=new Set()
  group.removeFromParent()
  group.traverse((o) => {
    o.geometry?.dispose()
    if(!seen.has(o.material?.map)){seen.add(o.material?.map);o.material?.map?.dispose()}
    o.material?.dispose()
  })
}
export function loader(model, renderer, softness, frame) {
  const { p } = model,
    base = '/iv/showrooms/' + p.id + '/'
  const cache = new Map(),
    limit = (matchMedia('(max-width:820px)').matches ? 16 : 28) * 1048576
  let used = 0,
    generation = 0,
    timer = null,
    intent = '',
    baseline = [],
    current = null
  const stats = { started: 0, aborted: 0, reused: 0 }
  const allowed = () =>
    p.prefetch !== false &&
    !document.hidden &&
    navigator.onLine !== false &&
    !navigator.connection?.saveData &&
    !/2g/.test(navigator.connection?.effectiveType)
  function promote(item) {
    if (item.low) {
      stats.reused++
      item.low = false
      item.arm?.()
    }
  }
  function cancel(keep = new Set(), promoting = false) {
    clearTimeout(timer)
    timer = null
    generation++
    for (const [url, item] of cache) {
      if (!item.low) continue
      if (keep.has(url)) {
        if (promoting) promote(item)
        continue
      }
      if (item.bytes == null) {
        cache.delete(url)
        item.controller.abort()
        stats.aborted++
      }
    }
  }
  function get(url, priority = 'high') {
    let item = cache.get(url)
    if (item) {
      if (priority === 'high') promote(item)
      cache.delete(url)
      cache.set(url, item)
      return item.promise
    }
    item = { controller: new AbortController(), low: priority === 'low' }
    if (item.low) stats.started++
    cache.set(url, item)
    async function receive() {
      const cancel = item.controller
      let timer
      // El plazo se renueva mientras hay actividad de red.
      const arm = () => {
        clearTimeout(timer)
        timer = setTimeout(() => cancel.abort(), item.low ? 12000 : 25000)
      }
      item.arm = arm
      arm()
      try {
        const res = await fetch(url, { priority, signal: cancel.signal })
        if (!res.ok) throw Error('HTTP ' + res.status)
        if (p.preview && res.headers.get('X-RV360-Demo') === 'generate') {
          // La generación 3D de muestras consume GPU. Reservarla para navegación efectiva.
          if (item.low) throw Error('Muestra diferida')
          const match = url.match(
            /^\/fixtures\/(room|empty|bed|kitchen|lobby|aerial)-([frblud])\.webp/,
          )
          if (!match) throw Error('Muestra no registrada')
          clearTimeout(timer)
          const { synthetic } = await import('./demo.js')
          const blobs = await synthetic(match[1])
          return blobs['frblud'.indexOf(match[2])].arrayBuffer()
        }
        if (!res.body) return await res.arrayBuffer()
        if (item.low && Number(res.headers.get('Content-Length')) > limit / 2) {
          cancel.abort()
          throw Error('Anticipo demasiado grande')
        }
        const reader = res.body.getReader(),
          chunks = []
        let size = 0
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          chunks.push(value)
          size += value.length
          if (item.low && size > limit / 2) {
            cancel.abort()
            throw Error('Límite de anticipo')
          }
          arm()
        }
        const out = new Uint8Array(size)
        let k = 0
        for (const chunk of chunks) {
          out.set(chunk, k)
          k += chunk.length
        }
        return out.buffer
      } finally {
        item.arm = null
        clearTimeout(timer)
      }
    }
    item.promise = receive()
      .then((buf) => {
        if (cache.get(url) !== item) return buf
        item.bytes = buf.byteLength
        used += item.bytes
        for (const [k, old] of cache) {
          if (used <= limit) break
          if (old.bytes) {
            cache.delete(k)
            used -= old.bytes
          }
        }
        return buf
      })
      .catch((err) => {
        if (cache.get(url) === item) cache.delete(url)
        throw err
      })
    return item.promise
  }
  function source(s, empty) {
    const m = (empty===2 && s.design) || (empty===true || empty===1 ? s.alternate : null) || s.media
    if(m.panorama) return {pano:true,side:m.width,paths:[m.panorama.startsWith('iv8k/') ? '/'+m.panorama : base+m.panorama]}
    const test =
      !empty && s.sample
        ? s.sample
        : s.axis != null
          ? 'street'
          : model.floors.has(s.id)
            ? 'hall'
            : empty
              ? 'empty'
              : 'room'
    const paths = faces.map(([f]) =>
      p.preview
        ? '/fixtures/' + test + '-' + f + '.webp?' + p.id
        : base + m.faces.replace('{face}', f),
    )
    const zone =
      !p.preview &&
      m.zone &&
      window.OffscreenCanvas &&
      window.Worker &&
      window.createImageBitmap
        ? p.zones[m.zone]
        : null
    const parts = zone
      ? [...new Set(zone.codes)].map((code) => [
          code,
          base + zone.path + parseInt(code, 36) + '.bin',
        ])
      : []
    return { side: p.preview ? 2600 : m.side, paths, zone, parts }
  }
  async function assemble({ zone, parts }) {
    const worker = new Worker(new URL('./tiles.js', import.meta.url))
    let timer
    try {
      return await new Promise((ok, fail) => {
        timer = setTimeout(() => fail(Error('Tiempo de teselas')), 24000)
        worker.onerror = worker.onmessageerror = fail
        worker.onmessage = ({ data }) =>
          data.images ? ok(data.images) : fail(Error('Paquete inválido'))
        worker.postMessage({ id: 1, codes: zone.codes })
        for (const [code, url] of parts)
          get(url)
            .then((buf) => worker.postMessage({ id: 1, code, buf }))
            .catch(fail)
      })
    } finally {
      clearTimeout(timer)
      worker.terminate()
    }
  }
  async function decode(url) {
    let buf
    try {
      buf = await get(url)
    } catch (err) {
      if (/^HTTP 4/.test(err.message) || !navigator.onLine) throw err
      await new Promise((ok) => setTimeout(ok, 400))
      buf = await get(url)
    }
    const blob = new Blob([buf])
    if (window.createImageBitmap)
      return createImageBitmap(blob, {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      })
    const img = new Image()
    img.src = URL.createObjectURL(blob)
    try {
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(img.src)
    }
  }
  async function load(s, empty, sample=false) {
    const src = source(s, empty)
    if (!sample) {
    intent = ''
    baseline = []
    current = null
    cancel(new Set(urls(src)), true)
    }
    const split=src.pano && src.side>renderer.capabilities.maxTextureSize
    if ((split ? src.side/2 : src.side)>renderer.capabilities.maxTextureSize)
      throw Error('El dispositivo no admite la resolución nativa')
    if (src.pano) {
      // Seis caras con una textura nativa sin volver a comprimir.
      const url = src.paths[0], group = new T.Group()
      let image, texture, second
      try {
        image = await decode(url)
        if(image.width!==src.side || image.height!==src.side/2)
          throw Error('Dimensiones incompatibles con el panorama 2:1')
        const width=image.width,height=image.height
        // Dos mitades sin reescalado para dispositivos de 4096 px por textura.
        if(split){
          const left=await createImageBitmap(image,0,0,width/2,height)
          const right=await createImageBitmap(image,width/2,0,width/2,height)
          image.close?.()
          image=left
          second=new T.Texture(right)
          second.flipY=false
          second.needsUpdate=true
          second.addEventListener('dispose',()=>right.close())
        }
        texture=new T.Texture(image)
        if(second){
          texture.userData.half=second
          texture.addEventListener('dispose',()=>second.dispose())
        }
        texture.flipY=false
        texture.wrapS=split ? T.ClampToEdgeWrapping : T.RepeatWrapping
        texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
        texture.needsUpdate=true
        texture.addEventListener('dispose',()=>image.close?.())
        group.userData={key:s.id,variant:empty,width,height,split}
        for(const [name,x,y,z,rx,ry] of faces){
          const geometry = new T.PlaneGeometry(40.01,40.01)
          geometry.rotateX(rad(rx));geometry.rotateY(rad(ry));geometry.translate(20*x,20*y,20*z)
          const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture}))
          mesh.name='Panorama '+name
          mesh.frustumCulled=false
          applyGrade(mesh,softness,true)
          group.add(mesh)
        }
        await frame()
        renderer.initTexture(texture)
        if(second){ await frame();renderer.initTexture(second) }
        return group
      } catch(error) {
        const cached=cache.get(url)
        if(cached?.bytes) used-=cached.bytes
        cache.delete(url)
        dispose(group);texture?.dispose();second?.dispose();image?.close?.()
        if(error.name==='InvalidStateError')throw Error('No se pudo leer la panorámica')
        if(error.message.startsWith('HTTP 404'))throw Error('Panorámica no disponible')
        throw error
      }
    }
    let images,
      missed = false,
      corrupt = false
    if (src.zone)
      try {
        images = await assemble(src)
      } catch {
        console.warn('Se usarán las caras completas')
      }
    if (!images) {
      const results = await Promise.allSettled(src.paths.map(decode))
      images = results.map((r, i) => {
        if (r.status === 'rejected') {
          if (r.reason?.name === 'InvalidStateError') corrupt = true
          else missed = true
          console.warn('Vista', s.id, faces[i][0], r.reason?.message)
        }
        return r.value
      })
    }
    // Una cara ausente o un arreglo disperso nunca deben reemplazar el cubo activo.
    if (
      images.length !== 6 ||
      faces.some(
        (_, i) =>
          images[i]?.width !== src.side || images[i]?.height !== src.side,
      )
    ) {
      images.forEach((img, i) => {
        if (img?.width === src.side && img?.height === src.side) return
        const item = cache.get(src.paths[i])
        if (item?.bytes) used -= item.bytes
        cache.delete(src.paths[i])
      })
      images.forEach((i) => i?.close?.())
      throw Error(
        missed
          ? 'No se completó la descarga. Comprueba tu conexión.'
          : corrupt
            ? 'No se pudo leer una de las imágenes.'
            : 'Las imágenes tienen tamaños incompatibles.',
      )
    }
    const group = new T.Group()
    group.userData = { key: s.id, variant: empty }
    try {
      for (const [i, [, x, y, z, rx, ry]] of faces.entries()) {
        const img = images[i],
          map = new T.Texture(img)
        if (img.close) {
          map.flipY = false
          map.repeat.y = -1
          map.offset.y = 1
          map.addEventListener('dispose', () => img.close())
        }
        map.anisotropy = Math.min(
          2,
          renderer.capabilities.getMaxAnisotropy() || 1,
        )
        map.needsUpdate = true
        const mesh = new T.Mesh(
          new T.PlaneGeometry(40.02, 40.02),
          new T.MeshBasicMaterial({ map }),
        )
        mesh.name = 'Panorama ' + faces[i][0]
        mesh.position.set(x * 20, y * 20, z * 20)
        mesh.rotation.set(rad(rx), rad(ry), 0)
        mesh.frustumCulled = false
        applyGrade(mesh, softness)
        group.add(mesh)
        await frame()
        renderer.initTexture(map)
      }
      return group
    } catch (err) {
      dispose(group)
      images.forEach((i) => i.close?.())
      throw err
    }
  }

  const urls = (src) => (src.zone ? src.parts.map(([, url]) => url) : src.paths)
  function schedule(key, paths, delay) {
    if (!allowed()) {
      stop()
      return
    }
    if (key === intent) return
    intent = key
    const unique = new Set(paths)
    cancel(unique)
    const token = generation
    const work = [...unique].filter((url) => !cache.has(url))
    if (!work.length) return
    const count = /3g/.test(navigator.connection?.effectiveType) ? 1 : 2
    async function pump() {
      while (token === generation && allowed() && work.length) {
        const url = work.shift()
        try {
          await get(url, 'low')
        } catch {
          /* Una predicción nunca bloquea el recorrido. */
        }
      }
    }
    timer = setTimeout(() => {
      timer = null
      for (let i = 0; i < count; i++) void pump()
    }, delay)
  }
  function stop() {
    intent = ''
    cancel()
  }
  function hint(s, empty, prev) {
    current = { s, empty }
    const next = [...model.edges(s.id, empty).values()].filter(
      (l) => l.kind !== 'lift' && l.to !== prev,
    )
    const preferred = model.scenes.get(s.prefer || next[0]?.to)
    baseline = []
    if (preferred)
      baseline.push(...urls(source(preferred, preferred.alternate ? empty : false)))
    if (s.alternate && !matchMedia('(pointer:coarse)').matches && !/3g/.test(navigator.connection?.effectiveType)) baseline.push(...urls(source(s, empty===2 ? 1 : empty ? 0 : s.design ? 2 : 1)))
    schedule('idle', baseline, 420)
  }
  function predict(id, kind = 'scene') {
    if (!current) return
    if (!id) {
      schedule('idle', baseline, 540)
      return
    }
    const { s, empty } = current
    const target = model.scenes.get(id)
    if (!target) return
    const swap = kind === 'swap'
    if (swap ? !s.alternate || target !== s : target === s) return
    const key = kind + ':' + id
    if (key === intent) return
    schedule(
      key,
      urls(source(target, swap ? (empty===2 ? 1 : empty ? 0 : s.design ? 2 : 1) : target.alternate && empty)),
      kind === 'look' ? 380 : 175,
    )
  }
  function checkNetwork() {
    if (!allowed()) stop()
  }
  document.addEventListener('visibilitychange', checkNetwork)
  navigator.connection?.addEventListener?.('change', checkNetwork)
  window.addEventListener('offline', stop)
  window.addEventListener('pagehide', stop)
  return {
    load,
    hint,
    predict,
    source,
    stop,
    get forecast() {
      return { intent, ...stats }
    },
    get bytes() {
      return used
    },
  }
}
