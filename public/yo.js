// Pestaña «Yo»: notas enlazadas, mapa y lienzo.
(()=>{
const sec=document.querySelector('#yo');
sec.innerHTML=`<style>#yo input,#yo textarea,#yo select{width:100%;box-sizing:border-box;font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 11px;margin-bottom:8px}
#yo nav,#yo .fila{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}#yo [aria-pressed=true]{background:var(--accent);color:var(--on)}
#yo .caja{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:10px;overflow-wrap:anywhere}
#yo .item{display:block;width:100%;text-align:left;font:inherit;color:var(--ink);cursor:pointer}#yo small{color:var(--mute)}#yo a{cursor:pointer;text-decoration:underline}
#yo textarea.md{min-height:45vh}#yo svg{display:block;max-width:none}#yo svg text{fill:var(--ink);font-size:11px}#yo .scroll{overflow:auto;max-height:68vh;padding:0}
#yo .tab{position:relative;width:1600px;height:1600px}#yo .tab>svg{position:absolute;inset:0;pointer-events:none}
#yo .card{position:absolute;width:200px;height:130px;display:flex;flex-direction:column;background:var(--card);border:2px solid var(--line);border-radius:10px;box-sizing:border-box}
#yo .card.sel{border-color:var(--accent)}#yo .asa{touch-action:none;cursor:move;display:flex;justify-content:space-between;padding:4px 8px;background:var(--line)}
#yo .card textarea,#yo .card .cuerpo{flex:1;border:0;margin:0;resize:none;overflow:auto;padding:6px 8px}#yo .asa button{border:0;background:none;color:var(--ink)}</style>
<div class="hero"><h1>Yo</h1></div><nav></nav><p id="yerr" role="status"></p><div id="yv">Cargando…</div>`;
const $=s=>sec.querySelector(s),V=$('#yv');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const msg=t=>$('#yerr').textContent=t;
async function api(u,m,b){const r=await fetch('/api/yo/'+u,m?{method:m,headers:{'Content-Type':'application/json'},body:JSON.stringify(b||{})}:undefined);
const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'El servidor respondió '+r.status);return j}
let N=[],cur=null,vista='notas',leer=false,q='',carpeta='',tag='',zoom=1,L=null,unir=false,sel=null;
const low=s=>s.trim().toLowerCase();
const porTitulo=t=>N.find(n=>low(n.titulo)===low(t));
const enlaces=n=>[...new Set([...n.texto.matchAll(/\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]/g)].map(m=>m[1].trim()))];
const salen=n=>enlaces(n).map(porTitulo).filter(x=>x&&x!==n);
const llegan=n=>N.filter(x=>x!==n&&enlaces(x).some(t=>porTitulo(t)===n));
const tags=n=>[...new Set([...n.etiquetas,...[...n.texto.matchAll(/(?:^|\s)#([\p{L}\d_/-]+)/gu)].map(m=>m[1])])];
const en=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/\*([^*]+)\*/g,'<i>$1</i>')
.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g,(m,t,a)=>`<a data-link="${t}">${a||t}</a>`)
.replace(/(^|\s)(https?:\/\/[^\s<]+)/g,'$1<a href="$2" target="_blank" rel="noopener">$2</a>');
const md=t=>t.split('\n').map((l,i)=>{let m;
if(m=l.match(/^(#{1,4}) (.*)/))return`<h${m[1].length+1}>${en(m[2])}</h${m[1].length+1}>`;
if(m=l.match(/^\s*[-*] \[([ xX])\] (.*)/))return`<div><label><input type="checkbox" data-check="${i}" style="width:auto" ${m[1]!=' '?'checked':''}> ${en(m[2])}</label></div>`;
if(m=l.match(/^\s*[-*] (.*)/))return`<div>• ${en(m[1])}</div>`;
if(m=l.match(/^> ?(.*)/))return`<blockquote>${en(m[1])}</blockquote>`;
return l.trim()?`<div>${en(l)}</div>`:'<br>'}).join('');

// Guardado automático, de uno en uno para no pisarse.
let espera,cola=Promise.resolve();const sucias=new Set();
function cambia(n){sucias.add(n);msg('Sin guardar…');clearTimeout(espera);espera=setTimeout(guarda,900)}
function guarda(){clearTimeout(espera);return cola=cola.then(async()=>{for(const n of [...sucias]){sucias.delete(n);
try{const r=await api('notas','POST',n);n.rev=r.rev;n.id=r.id;if(!sucias.size)msg('Guardado ✓')}
catch(e){sucias.add(n);msg('No se ha guardado: '+e.message);break}}})}
addEventListener('beforeunload',e=>{if(sucias.size){guarda();e.preventDefault()}});
addEventListener('visibilitychange',()=>{if(document.hidden&&sucias.size)guarda()});

async function nueva(titulo){await guarda();try{const n=await api('notas','POST',{titulo,texto:'',carpeta,etiquetas:[]});N.push(n);cur=n;leer=false;vista='notas';pinta()}catch(e){msg('No se ha creado: '+e.message)}}

let niveles=1,antes='';
function vecinos(n){const D=new Map([[n,0]]);for(let k=1;k<=niveles;k++)for(const[x,d]of[...D])if(d===k-1)for(const y of[...salen(x),...llegan(x)])if(!D.has(y))D.set(y,k);return D}
const rx=t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const PROT=/(\[\[[^\]]*\]\]|https?:\/\/\S+|`[^`]*`)/;
const palabra=t=>new RegExp('(?<![\\p{L}\\p{N}_#])'+rx(t.trim())+'(?![\\p{L}\\p{N}_])','iu');
const sinEnlazar=n=>n.titulo.trim().length<2||/[[\]|]/.test(n.titulo)?[]:N.filter(x=>x!==n&&!salen(x).includes(n)&&x.texto.split(PROT).some((p,i)=>!(i%2)&&palabra(n.titulo).test(p)));
function enlazar(x,n){const p=x.texto.split(PROT),re=palabra(n.titulo);for(let i=0;i<p.length;i+=2)if(re.test(p[i])){p[i]=p[i].replace(re,m=>'[['+m+']]');break}x.texto=p.join('');cambia(x)}
function renombra(){const v=antes.trim(),nt=cur.titulo.trim();if(!nt||low(v)===low(nt))return;antes=cur.titulo;
const re=new RegExp('\\[\\[\\s*'+rx(v)+'\\s*(?=[\\]|])','giu'),af=N.filter(x=>x.texto.search(re)>=0);
if(!af.length||N.some(x=>x!==cur&&low(x.titulo)===low(v)))return;
if(/[[\]|]/.test(nt)||N.some(x=>x!==cur&&low(x.titulo)===low(nt))){msg('Los enlaces no se han cambiado: ese título está repetido o usa [ ] |');return}
if(!confirm(`¿Actualizar los enlaces a «${v}» en ${af.length} nota(s)?`))return;
for(const x of af){x.texto=x.texto.replace(re,()=>'[['+nt);cambia(x)}
if(af.includes(cur))V.querySelector('[data-f=texto]').value=cur.texto}
function grafo(nodos,centro,D){if(!nodos.length)return'<p>No hay notas que mostrar.</p>';
const R=centro?2*Math.max(1,...D.values())*95+150:0,W=centro?Math.max(340,R):Math.max(340,Math.sqrt(nodos.length)*120),H=centro?Math.max(260,R-90):W,P=new Map();
nodos.forEach((n,i)=>{let d=Math.sqrt((i+.5)/nodos.length)*W*.4,j=i*2.4;
if(centro){const k=D.get(n),g=nodos.filter(x=>D.get(x)===k);d=k*95;j=g.indexOf(n)*2*Math.PI/g.length+(k-1)*.5}
P.set(n,{x:W/2+d*Math.cos(j),y:H/2+d*Math.sin(j)*(centro?(H-60)/(W-60):1)})});
const A=[];for(const n of nodos)for(const m of salen(n))if(P.has(m))A.push([P.get(n),P.get(m)]);
if(!centro&&nodos.length<300)for(let it=0;it<150;it++){const p=[...P.values()];
for(const a of p){for(const b of p){if(a===b)continue;const dx=a.x-b.x,dy=a.y-b.y,d=dx*dx+dy*dy||1;if(d<14000){a.x+=dx*60/d;a.y+=dy*60/d}}a.x+=(W/2-a.x)*.01;a.y+=(H/2-a.y)*.01}
for(const[a,b]of A){const dx=b.x-a.x,dy=b.y-a.y,f=(1-80/(Math.hypot(dx,dy)||1))*.05;a.x+=dx*f;a.y+=dy*f;b.x-=dx*f;b.y-=dy*f}
for(const a of p){a.x=Math.min(W-40,Math.max(40,a.x));a.y=Math.min(H-25,Math.max(15,a.y))}}
const z=centro?1:zoom;
return`<svg width="${W*z}" height="${H*z}" viewBox="0 0 ${W} ${H}">${A.map(([a,b])=>`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--mute)"/>`).join('')}${nodos.map(n=>{const p=P.get(n);return`<g data-n="${n.id}" style="cursor:pointer"><circle cx="${p.x}" cy="${p.y}" r="${n===centro?11:8}" fill="var(--accent)"/><text x="${p.x}" y="${p.y+22}" text-anchor="middle">${esc(n.titulo.slice(0,18))}</text></g>`}).join('')}</svg>`}

const chip=n=>`<a data-n="${n.id}">${esc(n.titulo)}</a>`;
function lista(){const s=low(q),r=N.filter(n=>(!carpeta||n.carpeta===carpeta)&&(!tag||tags(n).includes(tag))&&[n.titulo,n.texto,n.carpeta,...tags(n)].join(' ').toLowerCase().includes(s));
$('#yl').innerHTML=r.map(n=>`<button type="button" class="caja item" data-n="${n.id}"><b>${esc(n.titulo)}</b><br><small>${esc(n.carpeta?n.carpeta+' · ':'')}${tags(n).map(t=>'#'+esc(t)).join(' ')} ${esc(n.texto.slice(0,80))}</small></button>`).join('')||'<p>No hay notas.</p>'}
const opc=(l,v,t)=>`<option value="">${t}</option>`+l.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
const carpetas=()=>[...new Set(N.map(n=>n.carpeta).filter(Boolean))].sort(),todas=()=>[...new Set(N.flatMap(tags))].sort();
function editor(){const n=cur,D=vecinos(n),sm=sinEnlazar(n);antes=n.titulo;
V.innerHTML=`<div class="fila"><button class="ghost" data-a="volver">← Notas</button><button class="ghost" data-a="leer">${leer?'Editar':'Ver'}</button><button class="ghost" data-a="md">Descargar .md</button><button class="ghost" data-a="borrar">Borrar</button></div>
${leer?`<div class="caja"><h2>${esc(n.titulo)}</h2>${md(n.texto)}</div>`:`<input data-f="titulo" aria-label="Título" value="${esc(n.titulo)}"><input data-f="carpeta" aria-label="Carpeta" placeholder="Carpeta" value="${esc(n.carpeta)}"><input data-f="etiquetas" aria-label="Etiquetas" placeholder="Etiquetas separadas por comas" value="${esc(n.etiquetas.join(', '))}"><div class="fila"><button type="button" class="btn" data-a="panel">🔗 Enlazar</button><button type="button" class="ghost" data-a="negrita"><b>B</b> Negrita</button><button type="button" class="ghost" data-a="lista">• Lista</button><button type="button" class="ghost" data-a="casilla">☐ Casilla</button></div><div id="yenl" class="caja" hidden><input id="yb" type="search" data-a="bl" aria-label="Buscar nota" placeholder="Buscar nota o escribir una nueva"><div class="fila" id="yop"></div></div><textarea class="md" data-f="texto" aria-label="Texto" placeholder="Escribe aquí. Enlaza con [[otra nota]]">${esc(n.texto)}</textarea>`}
<div class="caja"><b>Enlaza a:</b> ${enlaces(n).map(t=>`<a data-link="${esc(t)}">${esc(t)}</a>`).join(' · ')||'nada'}<br><b>La mencionan:</b> ${llegan(n).map(chip).join(' · ')||'ninguna'}${sm.length?'<br><b>La nombran sin enlazar:</b> '+sm.map(x=>`${chip(x)} <button class="ghost" data-a="enlazar" data-id="${x.id}">Enlazar</button>`).join(' '):''}</div>
<b>Mapa local</b><select data-a="niveles" aria-label="Niveles del mapa local">${[1,2,3].map(k=>`<option value="${k}" ${k===niveles?'selected':''}>${k} nivel${k>1?'es':''}</option>`).join('')}</select><div class="caja scroll">${grafo([...D.keys()],n,D)}</div>`}

// Barra para escribir sin teclear símbolos.
let marca=[0,0];
const area=()=>V.querySelector('[data-f=texto]');
function mete(texto,a,b){const t=area();t.value=t.value.slice(0,a)+texto+t.value.slice(b);cur.texto=t.value;cambia(cur);t.focus();t.setSelectionRange(a+texto.length,a+texto.length)}
function formato(k){const t=area(),a=t.selectionStart,b=t.selectionEnd,x=t.value.slice(a,b);
if(k==='negrita'){mete('**'+(x||'texto')+'**',a,b);if(!x)t.setSelectionRange(a+2,a+7);return}
const i=a?t.value.lastIndexOf('\n',a-1)+1:0,pre=k==='casilla'?'- [ ] ':'- ';mete(pre,i,i);t.setSelectionRange(a+pre.length,b+pre.length)}
function opciones(f){const r=N.filter(n=>n!==cur&&!/[[\]|]/.test(n.titulo)&&low(n.titulo).includes(low(f))).slice(0,30),v=f.trim();
$('#yop').innerHTML=r.map(n=>`<button type="button" class="ghost" data-a="elige" data-t="${esc(n.titulo)}">${esc(n.titulo)}</button>`).join('')+(v&&!porTitulo(v)&&!/[[\]|]/.test(v)?`<button type="button" class="btn" data-a="crea" data-t="${esc(v)}">+ Crear «${esc(v)}»</button>`:'')}
function panel(){const t=area(),p=$('#yenl');if(!p.hidden){p.hidden=true;return}
marca=[t.selectionStart,t.selectionEnd];const x=t.value.slice(...marca).trim();p.hidden=false;$('#yb').value=x;opciones(x)}
function enlaza(titulo){const x=area().value.slice(...marca);mete('[['+titulo+(x.trim()&&low(x)!==low(titulo)?'|'+x:'')+']]',...marca);$('#yenl').hidden=true}

// Lienzo
let lEspera,lCola=Promise.resolve(),lSucio=false;
function lCambia(){lSucio=true;msg('Sin guardar…');clearTimeout(lEspera);lEspera=setTimeout(()=>{lCola=lCola.then(async()=>{if(!lSucio)return;lSucio=false;
try{L.rev=(await api('lienzo','PUT',L)).rev;msg('Guardado ✓')}catch(e){lSucio=true;msg('No se ha guardado el lienzo: '+e.message)}})},900)}
const lineas=()=>L.data.links.map(([a,b])=>{const p=L.data.cards.find(c=>c.id===a),r=L.data.cards.find(c=>c.id===b);return p&&r?`<line x1="${p.x+100}" y1="${p.y+65}" x2="${r.x+100}" y2="${r.y+65}" stroke="var(--accent)" stroke-width="3"/>`:''}).join('');
function tablero(){const s=$('.scroll'),x=s?.scrollLeft||0,y=s?.scrollTop||0;
V.innerHTML=`<div class="fila"><button class="btn" data-a="carta">+ Tarjeta</button><button class="ghost" data-a="unir" aria-pressed="${unir}">Unir</button></div><select data-a="pon" aria-label="Añadir una nota">${opc(N.map(n=>n.titulo),'','+ Poner una nota…')}</select>
<div class="caja scroll"><div class="tab"><svg width="1600" height="1600">${lineas()}</svg>${L.data.cards.map(c=>{const n=c.note&&N.find(n=>n.id===c.note);return`<div class="card ${sel===c.id?'sel':''}" data-c="${c.id}" style="left:${c.x}px;top:${c.y}px"><div class="asa">⠿<button data-a="quita" aria-label="Quitar tarjeta">✕</button></div>${c.note?`<div class="cuerpo">${n?chip(n):'Nota borrada'}<br><small>${esc(n?n.texto.slice(0,90):'')}</small></div>`:`<textarea aria-label="Texto de la tarjeta">${esc(c.t||'')}</textarea>`}</div>`}).join('')}</div></div>`;
$('.scroll').scrollLeft=x;$('.scroll').scrollTop=y}
function pon(extra){const s=$('.scroll'),k=L.data.cards.length%5*18;L.data.cards.push({id:Date.now(),x:Math.min(1390,s.scrollLeft+20+k),y:Math.min(1460,s.scrollTop+20+k),...extra});lCambia();tablero()}

const AYUDA=`<div class="caja"><h3>Notas</h3><p>Pulsa «+ Nota». Se guarda sola. Para enlazar pulsa «🔗 Enlazar» y elige la nota (o créala). Si antes seleccionas una palabra, se convierte en el enlace. Al cambiar un título te pregunta si actualizar los enlaces. «La nombran sin enlazar» muestra notas que escriben su nombre sin corchetes.</p><p><code># Título</code> · <code>**negrita**</code> · <code>*cursiva*</code> · <code>- lista</code> · <code>- [ ] tarea</code> · <code>&gt; cita</code> · <code>#etiqueta</code></p>
<h3>Mapas</h3><p>Bajo cada nota está su mapa local; elige 1, 2 o 3 niveles. «Mapa» muestra todas. Toca un punto para abrir la nota.</p>
<h3>Lienzo libre</h3><p>1. «+ Tarjeta» para escribir una idea, o «Poner una nota» para traer una.<br>2. Arrastra la tarjeta por la barra ⠿.<br>3. Para unir: pulsa «Unir» y toca la barra de dos tarjetas. Repite para quitar la unión.<br>4. ✕ quita la tarjeta (la nota no se borra).<br>Desliza el fondo para moverte.</p>
<h3>Exportar</h3><p>«Descargar .md» baja la nota abierta. Abajo puedes bajar todo en un zip que se abre en Obsidian.</p><p><a href="/api/yo/exportar.zip" download>Descargar todo (.zip)</a></p></div>`;
function pinta(){$('nav').innerHTML=[['notas','Notas'],['mapa','Mapa'],['lienzo','Lienzo'],['ayuda','Ayuda']].map(([k,t])=>`<button class="ghost" data-v="${k}" aria-pressed="${vista===k}">${t}</button>`).join('');
if(vista==='ayuda')V.innerHTML=AYUDA;
else if(vista==='lienzo'){if(L)tablero();else V.textContent='No se pudo cargar el lienzo.'}
else if(vista==='mapa')V.innerHTML=`<select data-a="ftag" aria-label="Filtrar por etiqueta">${opc(todas(),tag,'Todas las etiquetas')}</select><div class="fila"><button class="ghost" data-a="menos">Alejar</button><button class="ghost" data-a="mas">Acercar</button></div><div class="caja scroll">${grafo(N.filter(n=>!tag||tags(n).includes(tag)))}</div>`;
else if(cur)editor();
else{V.innerHTML=`<div class="fila"><button class="btn" data-a="nueva">+ Nota</button></div><input type="search" data-a="q" aria-label="Buscar" placeholder="Buscar" value="${esc(q)}"><select data-a="fcarpeta" aria-label="Carpeta">${opc(carpetas(),carpeta,'Todas las carpetas')}</select><select data-a="ftag" aria-label="Etiqueta">${opc(todas(),tag,'Todas las etiquetas')}</select><div id="yl"></div>`;lista()}}

let borrada;
sec.addEventListener('click',async e=>{const el=e.target.closest('[data-v],[data-a],[data-n],[data-link],.asa');if(!el)return;const d=el.dataset;
if(d.v){await guarda();vista=d.v;cur=null;pinta();return}
const card=e.target.closest('.card'),id=card&&+card.dataset.c;
if(d.a==='quita'){if(confirm('¿Quitar esta tarjeta?')){L.data.cards=L.data.cards.filter(c=>c.id!==id);L.data.links=L.data.links.filter(l=>!l.includes(id));lCambia();tablero()}return}
if(el.classList.contains('asa')){if(!unir)return;if(sel&&sel!==id){const i=L.data.links.findIndex(l=>l.includes(sel)&&l.includes(id));i<0?L.data.links.push([sel,id]):L.data.links.splice(i,1);sel=null;lCambia()}else sel=id;tablero();return}
if(d.n){await guarda();cur=N.find(n=>n.id==d.n);vista='notas';leer=true;pinta();return}
if(d.link!==undefined){const n=porTitulo(d.link);if(n){await guarda();cur=n;vista='notas';leer=true;pinta()}else nueva(d.link);return}
if(d.a==='nueva')nueva('Nota nueva');
if(d.a==='volver'){await guarda();cur=null;pinta()}
if(d.a==='leer'){leer=!leer;pinta()}
if(d.a==='carta')pon({t:''});
if(d.a==='panel')panel();
if(['negrita','lista','casilla'].includes(d.a))formato(d.a);
if(d.a==='elige')enlaza(d.t);
if(d.a==='crea'){try{const n=await api('notas','POST',{titulo:d.t,texto:'',carpeta:cur.carpeta,etiquetas:[]});N.push(n);enlaza(n.titulo)}catch(x){msg('No se ha creado: '+x.message)}}
if(d.a==='enlazar'){const x=N.find(x=>x.id==d.id);if(x){enlazar(x,cur);pinta()}}
if(d.a==='unir'){unir=!unir;sel=null;tablero()}
if(d.a==='mas'||d.a==='menos'){zoom=Math.min(3,Math.max(.4,zoom*(d.a==='mas'?1.3:.77)));pinta()}
if(d.a==='md'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([cur.texto],{type:'text/markdown'}));a.download=(cur.titulo.replace(/[\\/:*?"<>|]/g,'-')||'nota')+'.md';a.click()}
if(d.a==='borrar'&&confirm('¿Borrar esta nota?')){await guarda();try{await api('notas/'+cur.id,'DELETE');borrada=cur;N=N.filter(n=>n!==cur);cur=null;pinta();$('#yerr').innerHTML='Nota borrada. <a data-a="deshacer">Deshacer</a>'}catch(x){msg('No se ha borrado: '+x.message)}}
if(d.a==='deshacer'){try{await api(`notas/${borrada.id}/recuperar`,'POST');N.push(borrada);msg('Recuperada');pinta()}catch(x){msg(x.message)}}});
sec.addEventListener('input',e=>{const t=e.target,f=t.dataset.f,c=t.closest('.card');
if(f){cur[f]=f==='etiquetas'?t.value.split(',').map(s=>s.trim()).filter(Boolean):t.value;cambia(cur)}
else if(c){L.data.cards.find(x=>x.id===+c.dataset.c).t=t.value;lCambia()}
else if(t.dataset.a==='q'){q=t.value;lista()}
else if(t.dataset.a==='bl')opciones(t.value);});
sec.addEventListener('change',e=>{const t=e.target,a=t.dataset.a;
if(t.dataset.check!==undefined){const l=cur.texto.split('\n'),i=+t.dataset.check;l[i]=l[i].replace(/\[[ xX]\]/,t.checked?'[x]':'[ ]');cur.texto=l.join('\n');cambia(cur)}
if(t.dataset.f==='titulo')renombra();
if(a==='niveles'){niveles=+t.value;pinta()}
if(a==='ftag'){tag=t.value;pinta()}if(a==='fcarpeta'){carpeta=t.value;pinta()}
if(a==='pon'){const n=porTitulo(t.value);if(n)pon({note:n.id})}});
sec.addEventListener('pointerdown',e=>{const asa=e.target.closest('.asa');if(!asa||unir||e.target.closest('button'))return;
const el=asa.parentElement,c=L.data.cards.find(x=>x.id===+el.dataset.c),x=e.clientX-c.x,y=e.clientY-c.y;asa.setPointerCapture(e.pointerId);
asa.onpointermove=m=>{c.x=Math.min(1400,Math.max(0,m.clientX-x));c.y=Math.min(1470,Math.max(0,m.clientY-y));el.style.left=c.x+'px';el.style.top=c.y+'px';$('.tab svg').innerHTML=lineas()};
asa.onpointerup=asa.onpointercancel=()=>{asa.onpointermove=null;lCambia()}});

let cargado=false;
async function carga(){if(cargado&&(sucias.size||lSucio))return;
try{const id=cur?.id;N=await api('notas');cur=N.find(n=>n.id===id)||null;L=await api('lienzo').catch(()=>null);cargado=true;pinta()}
catch(e){V.textContent='';msg('No se pudo cargar: '+e.message)}}
window.yoInit=carga;
if(sec.style.display==='block')carga();
})();
