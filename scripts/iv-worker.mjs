// La activación solo usa datos generados al compilar esta versión.
let activated = false
export async function ivRoute(request, env, ctx, release) {
  const url = new URL(request.url), path = url.pathname
  if (!['GET','HEAD'].includes(request.method)) return
  if (/^\/iv8k\/[a-f0-9]{64}\.jpg$/.test(path)) {
    const key = new Request(url.origin + path)
    const cached = await caches.default.match(key)
    if (cached) return request.method === 'GET' ? cached : new Response(null, {headers:cached.headers})
    const file = await env.R2[request.method === 'HEAD' ? 'head' : 'get'](path.slice(1))
    if (!file) return new Response('Vista no disponible', {status:404})
    const result = new Response(file.body || null, {headers:{
      'content-type':'image/jpeg','cache-control':'public, max-age=31536000, immutable',
      'content-length':String(file.size),etag:file.httpEtag,'x-content-type-options':'nosniff'
    }})
    if (request.method === 'GET') ctx.waitUntil(caches.default.put(key,result.clone()).catch(()=>{}))
    return result
  }
  const active = url.hostname === 'oceanoatlantico.rmpromotorainmobiliaria.com'
  const status = path === '/iv/estado.json'
  if (active && request.method === 'GET' && (status || (!activated && !path.includes('.')))) {
    const sync = activate(env,release).then(result=>{
      activated = true
      return result
    }).catch(error=>{
      console.error('Sincronización IV', error.message)
      return {ok:false,release:release.id}
    })
    if (status) {
      const result = await sync
      return Response.json(result,{status:result.ok?200:503,headers:{'cache-control':'no-store'}})
    }
    ctx.waitUntil(sync)
  }
  if (status) return Response.json({preview:true,release:release.id})
  const document = /^\/(?:recorridos(?:\/(?:edificio|[1-6]0[12]))?|panorama)\/?$/.test(path)
  if (path === '/iv/' || (document && !request.headers.has('rsc') && !url.searchParams.has('_rsc'))) {
    const page = await env.ASSETS.fetch(new Request(url.origin+'/iv/', {method:request.method}))
    if (!page.ok) return
    const headers = new Headers(page.headers)
    headers.set('cache-control','no-cache')
    headers.set('vary','RSC, Accept-Encoding')
    return new Response(page.body, {headers})
  }
}
export async function activate(env,release) {
  const db = env.DB
  await db.prepare(release.table).run()
  const already = await db.prepare('SELECT 1 AS done FROM iv_releases WHERE deployment=?').bind(release.id).first()
  if (!already) {
    for (const key of release.starts) {
      if (!(await env.R2.head(key))) throw Error('Falta una imagen inicial')
    }
    await db.batch([db.prepare(release.trigger),db.prepare(release.insert)])
  }
  const state = await db.prepare(`SELECT deployment, version, published_at,
    (SELECT count(*) FROM json_each(r.manifest) j JOIN tours t
      ON t.id=json_extract(j.value,'$.id') OR t.unit_id=json_extract(j.value,'$.unit')
      WHERE t.target_url=json_extract(j.value,'$.url') AND t.thumbnail_url=json_extract(j.value,'$.thumb')
        AND t.is_active=json_extract(j.value,'$.active') AND t.deleted_at IS NULL) tours,
    (SELECT count(*) FROM json_each(r.manifest) j JOIN units u
      ON u.id IN(json_extract(j.value,'$.unit'),json_extract(j.value,'$.also'))
      WHERE u.tour_url IS CASE WHEN json_extract(j.value,'$.active')=1 THEN json_extract(j.value,'$.url') ELSE NULL END) units
    FROM iv_releases r WHERE deployment=?`).bind(release.id).first()
  return {...state,ok:state?.tours===11 && state?.units===12}
}
