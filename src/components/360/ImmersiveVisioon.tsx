"use client";

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAssetUrl } from '@/utils/assets';
import { immersive } from '@/data/immersive';

export default function ImmersiveVisioon({unit,scene,onBack}:{unit?:string;scene?:string;onBack?:()=>void}) {
  const panel=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if (!unit) return;
    const dialog=panel.current;
    dialog?.showModal();
    window.dispatchEvent(new CustomEvent('iv-sheet',{detail:true}));
    return ()=>{
      dialog?.close();
      window.dispatchEvent(new CustomEvent('iv-sheet',{detail:false}));
    };
  },[unit]);
  const frame = useRef<HTMLIFrameElement>(null);
  const [src,setSrc] = useState('');
  useEffect(()=>{
    const route = unit ? '/recorridos/'+encodeURIComponent(unit)+'?ficha=1'+(scene?'#'+encodeURIComponent(scene):'') :
      location.pathname+location.search+location.hash;
    setSrc(getAssetUrl(immersive.entry)+'?ruta='+encodeURIComponent(route));

    function sync(event:MessageEvent) {
      if(unit){if(event.origin===location.origin&&event.source===frame.current?.contentWindow&&event.data?.ivBack)onBack?.();return;}
      const value=event.data?.ivLocation;
      if(event.origin!==location.origin||event.source!==frame.current?.contentWindow||
         typeof value!=='string'||!/^\/(?:recorridos|panorama)(?:[/?#]|$)/.test(value))return;
      window.history.replaceState(window.history.state,'',value);
    }
    window.addEventListener('message',sync);
    return ()=>window.removeEventListener('message',sync);
  },[unit,scene,onBack]);
  const view=src?<iframe ref={frame} src={src} title="Recorridos 360° de Océano Atlántico"
    allow="xr-spatial-tracking; fullscreen; autoplay" allowFullScreen
    style={{display:'block',border:0,position:unit?'absolute':'fixed',inset:0,width:'100%',height:'100%',background:'#07354c'}}/>:null;
  if (!unit) return view;
  return typeof document === "undefined" ? null : createPortal(<dialog ref={panel} aria-label="Recorrido de la unidad" onCancel={onBack} style={{width:"100vw",height:"100dvh",maxWidth:"none",maxHeight:"none",inset:0,margin:0,padding:0,border:0,background:"#07354c"}}>{view}</dialog>,document.body);
}
