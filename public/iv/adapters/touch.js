/** Algunos navegadores omiten click tras arrastrar y tocar una placa.
 * Conservar el click nativo y ofrecer un único respaldo para un toque inmóvil.
 */
export function touchPlate(button, available) {
  let down, timer, expiry=0
  function cancel(){down=null;clearTimeout(timer)}
  button.addEventListener('pointerdown',event=>{
    cancel()
    expiry=0
    if(event.pointerType==='touch' && event.isPrimary && available())
      down={id:event.pointerId,x:event.clientX,y:event.clientY,t:performance.now()}
  },{passive:true})
  button.addEventListener('pointermove',event=>{
    if(down && (event.pointerId!==down.id || Math.hypot(event.clientX-down.x,event.clientY-down.y)>9))cancel()
  },{passive:true})
  button.addEventListener('pointercancel',cancel)
  button.addEventListener('click',event=>{
    cancel()
    if(event.isTrusted && event.detail!==0 && performance.now()<expiry){
      event.stopImmediatePropagation()
      event.preventDefault()
    }
  },true)
  button.addEventListener('pointerup',event=>{
    if(!down || down.id!==event.pointerId || performance.now()-down.t>600)return
    const {clientX:x,clientY:y}=event
    cancel()
    timer=setTimeout(()=>{
      if(button.isConnected && !button.hidden && !button.disabled && available() &&
          button.contains(document.elementFromPoint(x,y))){
        expiry=performance.now()+550
        button.click()
      }
    },350)
  },{passive:true})
}
