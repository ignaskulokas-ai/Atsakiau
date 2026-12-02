<!DOCTYPE html>
<html lang="lt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Atsakau – įmonių valdymas</title>
<style>
:root{--bg:#F7F8FA;--c:#fff;--tx:#0B1B3A;--m:#64708a;--bd:#e4e8ef;--ac:#14B8A6;--in:#eef2f7;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
@media(prefers-color-scheme:dark){:root{--bg:#0A1224;--c:#111C33;--tx:#E6ECF7;--m:#8d9bb8;--bd:#22304F;--in:#17233f}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:980px;margin:0 auto;padding:16px;display:grid;gap:14px}
h1{font-size:22px;margin:0}h2{font-size:15px;margin:0 0 10px}
.card{background:var(--c);border:1px solid var(--bd);border-radius:16px;padding:16px}
.row{display:flex;gap:8px;flex-wrap:wrap}.row>*{flex:1;min-width:130px}
input,select,textarea,button{font:inherit;color:inherit;min-height:44px;border:1px solid var(--bd);border-radius:12px;padding:8px 12px;background:var(--c);width:100%}
textarea{resize:vertical}button{cursor:pointer;font-weight:600;width:auto}
button.pri{background:var(--ac);border-color:var(--ac);color:#fff}button.dng{color:#dc2626}
:focus-visible{outline:2px solid var(--ac);outline-offset:2px}
label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}
.scroll{max-height:240px;overflow:auto;margin-top:10px;border:1px solid var(--bd);border-radius:12px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{position:sticky;top:0;background:var(--in);text-align:left;font-size:12px;padding:8px 10px}
td{padding:10px;border-top:1px solid var(--bd)}
tbody tr{cursor:pointer}tbody tr:hover,tr.on{background:var(--in)}
.mid{display:grid;gap:14px}
.big{font-size:56px;font-weight:700;color:var(--ac);line-height:1.1;font-variant-numeric:tabular-nums}.cnt{text-align:center}
.chips{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:8px}.chips span{background:var(--in);border-radius:99px;padding:2px 10px;font-size:13px}
.hist{max-height:380px;overflow:auto;display:grid;gap:6px}
.m{padding:8px 12px;border-radius:14px;max-width:85%;background:var(--in);font-size:14px;word-wrap:break-word}
.m.in{justify-self:end;background:var(--ac);color:#fff}.m.call{justify-self:center;font-size:12px;color:var(--m)}
.m small{display:block;opacity:.7;font-size:11px}
.empty{text-align:center;color:var(--m);padding:20px}
#t{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--tx);color:var(--bg);padding:10px 16px;border-radius:12px;opacity:0;transition:.2s;pointer-events:none}#t.on{opacity:1}
@media(min-width:760px){.mid{grid-template-columns:2fr 1fr}}
</style></head>
<body><main>
<h1>Atsakau · Įmonių valdymas</h1>
<section class="card" aria-label="Įmonių sąrašas">
 <div class="row"><input id="q" type="search" placeholder="Paieška" aria-label="Paieška"><button class="pri" id="add" style="flex:none">+ Nauja įmonė</button></div>
 <div class="scroll"><table><thead><tr><th>Įmonės pavadinimas</th><th>Telefono numeris</th><th>SIM</th><th>Žinutės</th></tr></thead><tbody id="tb"></tbody></table></div>
</section>
<div id="det" class="mid">
 <section class="card" aria-label="Įmonės duomenys">
  <div class="row"><div><label for="f-name">Įmonės pavadinimas</label><input id="f-name"></div>
  <div><label for="f-number">Telefono nr. (Twilio, E.164: +370…)</label><input id="f-number" type="tel" placeholder="+370…"></div></div>
  <div class="row"><div><label for="f-owner">Savininko telefonas (pranešimams)</label><input id="f-owner" type="tel"></div>
  <div><label for="f-sim">SIM kortelė (operatorius)</label><select id="f-sim"><option>Bitė</option><option>Tele2</option><option>Telia</option><option>Kita</option></select></div></div>
  <div class="row"><div><label for="f-sub">Prenumerata</label><select id="f-sub"><option>Nėra</option><option>Bazinė</option><option>Standartinė</option><option>Pro</option></select></div>
  <div><label for="f-pay">Mokėjimas</label><select id="f-pay"><option>Sumokėta</option><option>Laukiama</option><option>Vėluoja</option></select></div></div>
 </section>
 <section class="card cnt" aria-label="Išsiųstos žinutės"><h2>Išsiųsta žinučių</h2><div class="big" id="n">0</div>
  <h2 style="margin-top:12px">Pagal klientų operatorių</h2><div class="chips" id="st"></div></section>
</div>
<section class="card" id="inf" aria-label="Įmonės informacija"><h2>Įmonės informacija</h2>
 <label for="f-descr">Aprašymas</label><textarea id="f-descr" rows="3" placeholder="Kuo užsiima įmonė, adresas, darbo laikas…"></textarea>
 <label for="f-prices">Paslaugos ir kainų sąrašas</label><textarea id="f-prices" rows="5" placeholder="Paslauga – kaina"></textarea>
 <label for="f-mode">Atsakymo tipas į praleistą skambutį</label><select id="f-mode"><option>Automatinis SMS + AI pokalbis</option><option>Tik automatinis SMS</option><option>Tik pranešti savininkui</option></select>
 <label for="f-tpl">Žinutė po praleisto skambučio ({business_name})</label><textarea id="f-tpl" rows="3"></textarea>
 <div class="row" style="margin-top:14px"><button class="pri" id="sv" style="flex:none">Išsaugoti</button><button class="dng" id="del" style="flex:none">Ištrinti įmonę</button></div>
</section>
<section class="card" id="hc" aria-label="Pokalbių istorija"><h2>Pokalbių istorija</h2><div class="hist" id="hist"></div></section>
<div id="t" role="status"></div>
</main>
<script>
const $=s=>document.querySelector(s);
const K=['name','number','owner','sim','sub','pay','descr','prices','mode','tpl'];
let items=[],sel=null;
const api=async(u,m,b)=>{const r=await fetch(u,{method:m||'GET',headers:{'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});if(!r.ok){let e='';try{e=(await r.json()).error}catch(x){}throw new Error(e||r.status)}return r.json()};
function toast(m){const t=$('#t');t.textContent=m;t.classList.add('on');setTimeout(()=>t.classList.remove('on'),2200)}
const cell=(tr,v)=>{const td=document.createElement('td');td.textContent=v;tr.appendChild(td)};
async function load(){
 items=await api('/api/biz');
 if(!items.find(x=>x.id===sel))sel=items[0]?items[0].id:null;
 list();await fill();
}
function list(){
 const q=$('#q').value.trim().toLowerCase(),tb=$('#tb');tb.innerHTML='';
 const r=items.filter(x=>((x.name||'')+' '+(x.number||'')).toLowerCase().includes(q));
 if(!r.length){tb.innerHTML='<tr><td colspan="4" class="empty">Įmonių nerasta</td></tr>';return}
 r.forEach(x=>{const tr=document.createElement('tr');tr.tabIndex=0;if(x.id===sel)tr.className='on';
  [x.name,x.number||'',x.sim,x.sent].forEach(v=>cell(tr,v));
  const go=()=>{sel=x.id;list();fill()};tr.onclick=go;tr.onkeydown=e=>{if(e.key==='Enter')go()};tb.appendChild(tr)});
}
async function fill(){
 const c=items.find(x=>x.id===sel);
 ['#det','#inf','#hc'].forEach(s=>$(s).style.display=c?'':'none');
 if(!c)return;
 K.forEach(k=>{$('#f-'+k).value=c[k]||''});
 $('#n').textContent=c.sent;
 try{
  const st=await api('/api/stats/'+c.id);$('#st').innerHTML='';
  if(!st.length)$('#st').textContent='Dar nėra žinučių';
  st.forEach(s=>{const e=document.createElement('span');e.textContent=s.carrier+': '+s.n;$('#st').appendChild(e)});
  const cv=await api('/api/conv/'+c.id),h=$('#hist');h.innerHTML='';
  if(!cv.length)h.innerHTML='<div class="empty">Pokalbių dar nėra</div>';
  cv.reverse().forEach(m=>{const e=document.createElement('div');e.className='m '+m.dir;
   e.textContent=m.dir==='call'?'📵 '+m.phone+' – praleistas skambutis':m.body;
   if(m.dir!=='call'){const s=document.createElement('small');s.textContent=m.phone+' · '+(m.carrier||'?')+' · '+new Date(m.ts).toLocaleString('lt-LT');e.appendChild(s)}
   h.appendChild(e)});
  h.scrollTop=h.scrollHeight;
 }catch(e){}
}
$('#q').oninput=list;
$('#add').onclick=async()=>{try{const r=await api('/api/biz','POST',{});sel=r.id;$('#q').value='';await load();toast('Įmonė sukurta')}catch(e){toast('Klaida: '+e.message)}};
$('#sv').onclick=async()=>{const b={};K.forEach(k=>b[k]=$('#f-'+k).value);try{await api('/api/biz/'+sel,'PUT',b);await load();toast('Išsaugota ✓')}catch(e){toast('Klaida: '+e.message)}};
$('#del').onclick=async()=>{const c=items.find(x=>x.id===sel);if(!c||!confirm('Ištrinti „'+c.name+'“ ir visus jos pokalbius?'))return;await api('/api/biz/'+sel,'DELETE');sel=null;await load();toast('Įmonė ištrinta')};
load().catch(e=>toast('Nepavyko įkelti: '+e.message));
setInterval(()=>{if(document.visibilityState==='visible'&&document.activeElement.tagName!=='TEXTAREA'&&document.activeElement.tagName!=='INPUT')load().catch(()=>{})},15000);
</script></body></html>
