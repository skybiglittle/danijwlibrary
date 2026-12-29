// Guardar el cuaderno en este dispositivo para verlo sin conexión (se activa a mano)
(async()=>{
  const b=document.getElementById('movil');
  if(!b||!('serviceWorker' in navigator)||!window.caches)return;
  let on=!!(await navigator.serviceWorker.getRegistration());
  const pinta=()=>{b.hidden=false;b.disabled=false;b.textContent=on?'Borrar del dispositivo':'Guardar sin conexión'};
  b.onclick=async()=>{
    b.disabled=true;
    try{
      if(on){
        const r=await navigator.serviceWorker.getRegistration();
        if(r)await r.unregister();
        for(const k of await caches.keys())if(k.startsWith('cuaderno-'))await caches.delete(k);
        on=false;
      }else{
        b.textContent='Guardando…';
        await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        on=true;
      }
    }catch(e){alert('No se pudo: '+e.message)}
    pinta();
  };
  pinta();
})();
