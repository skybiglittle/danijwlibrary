// Pestaña «Yo», dentro de la página principal.
(()=>{
const sec=document.querySelector('#yo');
sec.innerHTML=`<style>#yo input,#yo textarea{width:100%;box-sizing:border-box;font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px}
#yo article,#yo form{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:0 0 12px;overflow-wrap:anywhere}
#yo #ytags{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 14px}#yo .t{white-space:pre-wrap}#yo small{margin-right:6px;color:var(--mute)}#yo [hidden]{display:none}
#yo button.ghost[aria-pressed=true]{background:var(--accent);color:var(--on)}</style><div class="hero"><h1>Yo</h1></div>
<button class="btn" id="ynuevo" type="button">+ Añadir algo que me gusta</button>
<p id="yerr" role="alert"></p>
<form id="yf" hidden>
<input name="titulo" placeholder="Título" aria-label="Título" maxlength="200" required>
<textarea name="texto" rows="4" placeholder="Por qué me gusta, qué quiero recordar…" aria-label="Texto"></textarea>
<input name="enlace" type="url" placeholder="Enlace (opcional)" aria-label="Enlace">
<input name="etiquetas" placeholder="Etiquetas separadas por comas" aria-label="Etiquetas">
<button class="btn">Guardar</button> <button class="ghost" type="button" id="yno">Cancelar</button>
</form>
<input type="search" id="yq" placeholder="Buscar" aria-label="Buscar">
<div id="ytags"></div><div id="ylista">Cargando…</div>
`;

const $=s=>document.querySelector(s),f=$('#yf');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let D=[],tag='',id=0;
async function api(url,op){
  const r=await fetch(url,op),j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error||'El servidor respondió '+r.status);
  return j;
}
function pinta(){
  const tags=[...new Set(D.flatMap(x=>x.etiquetas))].sort((a,b)=>a.localeCompare(b,'es'));
  if(!tags.includes(tag))tag='';
  $('#ytags').innerHTML=tags.map(t=>`<button class="ghost" type="button" data-t="${esc(t)}" aria-pressed="${t===tag}">${esc(t)}</button>`).join('');
  const s=$('#yq').value.toLowerCase();
  const r=D.filter(x=>(!tag||x.etiquetas.includes(tag))&&[x.titulo,x.texto,...x.etiquetas].join(' ').toLowerCase().includes(s));
  $('#ylista').innerHTML=r.map(x=>`<article><h3>${esc(x.titulo)}</h3><p class="t">${esc(x.texto)}</p>${/^https?:\/\//i.test(x.enlace)?`<p><a href="${esc(x.enlace)}" target="_blank" rel="noopener">Abrir enlace</a></p>`:''}
    <div>${x.etiquetas.map(t=>`<small>#${esc(t)}</small>`).join('')}</div><button class="ghost" type="button" data-e="${x.id}">Editar</button> <button class="ghost" type="button" data-b="${x.id}">Borrar</button></article>`).join('')||(D.length?'No hay nada con ese filtro.':'Todavía no hay nada. Añade lo primero que te guste.');
}
async function carga(){
  try{D=await api('/api/yo');pinta()}catch(e){$('#ylista').textContent='';$('#yerr').textContent='No se pudo cargar: '+e.message}
}
function abre(x){
  id=x?x.id:0;f.reset();f.hidden=false;
  if(x){for(const k of ['titulo','texto','enlace'])f[k].value=x[k];f.etiquetas.value=x.etiquetas.join(', ')}
  f.titulo.focus();f.scrollIntoView();
}
$('#ynuevo').onclick=()=>abre();
$('#yno').onclick=()=>f.hidden=true;
$('#yq').oninput=pinta;
f.onsubmit=async e=>{
  e.preventDefault();$('#yerr').textContent='';
  const b={id,titulo:f.titulo.value,texto:f.texto.value,enlace:f.enlace.value,etiquetas:f.etiquetas.value.split(',')};
  try{await api('/api/yo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});f.hidden=true;await carga()}
  catch(e){$('#yerr').textContent='No se ha guardado: '+e.message}
};
sec.addEventListener('click',async e=>{
  const d=e.target.dataset;
  if(d.t!==undefined){tag=tag===d.t?'':d.t;pinta()}
  if(d.e)abre(D.find(x=>x.id==d.e));
  if(d.b&&confirm('¿Borrar esto?')){
    try{await api('/api/yo/'+d.b,{method:'DELETE'});await carga()}catch(e){$('#yerr').textContent='No se ha borrado: '+e.message}
  }
});
window.yoInit=carga;
if(sec.style.display==='block')carga();
})();
