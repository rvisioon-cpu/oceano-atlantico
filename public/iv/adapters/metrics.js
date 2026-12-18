// Solo las aperturas de documento directo. En una ficha o navegación interna mide Next.
export function track() {
  if (window !== parent || !/^\/(recorridos|panorama)(\/|$)/.test(location.pathname) ||
      new URL(location.href).searchParams.get('qa') === '1') return
  const start = Date.now()
  const deviceType = innerWidth<768?'mobile':innerWidth<1024?'tablet':'desktop'
  fetch('/api/analytics/hit',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({path:location.pathname,deviceType})})
    .then(r=>r.json()).then(({success,pageViewId})=>{
      if (!success || !pageViewId) return
      addEventListener('pagehide',()=>{
        const duration = Math.round((Date.now()-start)/1000)
        if (duration>0) navigator.sendBeacon('/api/analytics/duration',
          new Blob([JSON.stringify({id:pageViewId,duration})],{type:'application/json'}))
      },{once:true})
    }).catch(()=>{})
}
