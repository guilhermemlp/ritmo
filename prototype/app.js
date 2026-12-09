/* Núcleo: estado, roteador, folhas, check-in, episódio, Hoje, onboarding, bloqueio. */
(function(){
const {days,episodes,pad,mean,sd}=RD;
const {ic,esc,fmtH,fmtDur,nf,clamp,face,bars,dial,bindDial,spark}=UI;
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const on=(s,fn,r=$('#app'))=>$$(s,r).forEach(el=>el.addEventListener('click',e=>fn(el,e)));

const S={route:'onboarding',args:null,theme:'light',font:1,mode:'essencial',flowStyle:'blocks',blocks:{6:true,7:true,8:false},paused:false,hasMed:true,discreet:false,pin:true,lowData:false,motion:true,interval:false,
  done:{morning:true,midday:false,evening:false},draft:null,tod:null,
  factors:[{id:1,kind:'substance',label:'Cafeína',on:true},{id:2,kind:'substance',label:'Álcool',on:true},{id:3,kind:'substance',label:'Nicotina',on:true},{id:4,kind:'trigger',label:'Prazo no trabalho',on:true},{id:5,kind:'activity',label:'Caminhada',on:true}],
  tags:['Trabalho','Conflito','Solidão','Boa notícia','Dia corrido','Tempo livre'],
  coping:['Sair para caminhar 10 minutos','Água gelada no rosto','Ligar para alguém de confiança'],
  support:{name:'Pessoa de confiança',phone:'+55 11 90000-0000'}};
const view=$('#view'),app=$('#app');
const R={};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||!S.motion;
const data=()=>S.lowData?days.slice(-12):days;
const brand=()=>S.discreet?'Notas':'Ritmo';

/* ---------- tema ---------- */
function applyTheme(){document.documentElement.dataset.theme=S.theme;document.documentElement.style.setProperty('--fs',S.font);document.documentElement.dataset.motion=S.motion?'on':'off';document.title=S.discreet?'Notas':'Ritmo — Protótipo';if($('#side'))buildSide()}

/* ---------- versão web: barra lateral, atalhos, paleta ---------- */
const wide=()=>matchMedia('(min-width:960px)').matches;
const SIDE_ROUTES={home:'home',trends:'trends',patterns:'patterns',history:'history',day:'history',notes:'notes',note:'notes',summary:'summary',settings:'settings',sub:'settings',pause:'settings'};
function buildSide(){
  const n=(k,i,l,kb)=>`<button class="sn" data-sn="${k}">${ic(i,20)}<span>${l}</span>${kb?`<span class="kbd">${kb}</span>`:''}</button>`;
  $('#side').innerHTML=`<div class="brand"><i></i>${brand()}</div>
  <button class="btn warm" data-sep>${ic('plus',20)} Registrar episódio <span class="kbd" style="margin-left:auto;background:transparent;color:#fff;border-color:#fff6">E</span></button>
  <button class="btn" data-sck>${ic('check',18)} Fazer check-in <span class="kbd" style="margin-left:auto">C</span></button>
  <div class="lbl">Acompanhar</div>${n('home','sun','Hoje')}${n('trends','wave','Tendências')}${n('patterns','compass','Padrões')}
  <div class="lbl">Registros</div>${n('history','cal','Histórico')}${n('notes','book','Caderno','N')}${n('summary','file','Resumo para consulta')}
  <div class="sp"></div>${n('palette','search','Buscar e ir para…','Ctrl K')}${n('settings','sliders','Ajustes')}${n('lock','lock','Bloquear')}`;
  on('[data-sn]',el=>{const k=el.dataset.sn;k==='palette'?openPalette():go(k)},$('#side'));
  on('[data-sep]',()=>openEpisode(),$('#side'));on('[data-sck]',()=>quickCheckin(),$('#side'));
}
function syncSide(){const k=SIDE_ROUTES[S.route];$$('[data-sn]',$('#side')).forEach(b=>{const on_=b.dataset.sn===k;b.classList.toggle('on',on_);on_?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});app.classList.toggle('nosb',!k)}
function quickCheckin(){const h=new Date().getHours();startFlow(h<12?'morning':h>=18?'evening':'midday')}
function openPalette(){
  const cmds=[['Hoje','sun',()=>go('home')],['Tendências','wave',()=>go('trends')],['Padrões · Episódios','compass',()=>go('patterns','ep')],['Padrões · Explorar','compass',()=>go('patterns','ex')],['Histórico','cal',()=>go('history')],['Caderno','book',()=>go('notes')],['Escrever uma nota','edit',()=>go('note','new')],['Resumo para consulta','file',()=>go('summary')],['Registrar episódio','plus',()=>openEpisode()],['Fazer check-in agora','check',()=>quickCheckin()],['Ajustes','sliders',()=>go('settings')],['Modo Pausa','pause',()=>go('pause')],['Alternar tema claro/escuro','palette',()=>{S.theme=S.theme==='dark'?'light':'dark';applyTheme()}],['Bloquear','lock',()=>go('lock')]];
  const sh=sheet(`<div class="pal"><div class="eyebrow" style="margin-bottom:10px">Ir para ou fazer</div><input id="pq" placeholder="Digite um comando…" aria-label="Buscar comando" autocomplete="off"><ul id="pl" role="listbox"></ul></div>`);
  let sel=0,cur=cmds;const draw=()=>{$('#pl').innerHTML=cur.map(([t,i],k)=>`<li><button role="option" aria-selected="${k===sel}" class="${k===sel?'on':''}" data-pi="${k}">${ic(i,18)}${t}</button></li>`).join('')||'<li class="muted" style="padding:12px">Nada encontrado</li>';on('[data-pi]',el=>run(+el.dataset.pi),sh)};
  const run=k=>{const c=cur[k];if(!c)return;closeSheet(true);c[2]()};
  const q=$('#pq');q.focus();draw();q.oninput=()=>{const v=q.value.toLowerCase();cur=cmds.filter(c=>c[0].toLowerCase().includes(v));sel=0;draw()};
  q.onkeydown=e=>{if(e.key==='ArrowDown'){sel=Math.min(cur.length-1,sel+1);draw();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);draw();e.preventDefault()}else if(e.key==='Enter')run(sel)};
}
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPalette();return}
  const t=e.target,typing=/INPUT|TEXTAREA|SELECT/.test(t.tagName)||t.isContentEditable;
  if(typing||e.ctrlKey||e.metaKey||e.altKey||$('#layer')||S.route==='lock'||S.route==='onboarding')return;
  const k=e.key.toLowerCase(),inFlow=!!$('.qbody');
  if(inFlow){
    if(/^[1-5]$/.test(k)){$(`.lv [data-v="${k}"]`)?.click();return}
    if(e.key==='Enter'){($('[data-cont]')||null)?.click();return}
    if(e.key==='Backspace'||e.key==='ArrowLeft'){$('[data-bk]')?.click();e.preventDefault();return}
    if(e.key==='Escape'){$('[data-x]')?.click();return}
    return;
  }
  if(!wide())return;
  if(k==='e'){e.preventDefault();openEpisode()}else if(k==='c'){e.preventDefault();quickCheckin()}else if(k==='n'){e.preventDefault();go('note','new')}else if(k==='/'){const s=$('#sq');if(s){e.preventDefault();s.focus()}}
});
matchMedia('(min-width:960px)').addEventListener('change',()=>{if(!$('.qbody')&&!$('#layer')&&S.route!=='lock')go(S.route,S.args,{instant:true})});

/* ---------- roteador ---------- */
function go(name,args,o={}){
  const run=()=>{APP.beforeLeave&&APP.beforeLeave();closeSheet(true);S.route=name;S.args=args;R[name](args);syncSide();APP.syncRail&&APP.syncRail()};
  if(document.startViewTransition&&!reduced()&&!o.instant)document.startViewTransition(run);else run();
}
function setView(html,o={}){
  view.className=(o.full?'full':'')+(o.page?' page':'');view.innerHTML=html;if(o.full)app.classList.add('nosb');
  if(!o.keep){view.scrollTop=0;view.style.animation='none';void view.offsetWidth;view.style.animation=''}
  $('.tabbar')?.remove();
  if(o.tabs){
    const t=(k,i,l)=>`<button class="tab ${o.tabs===k?'on':''}" data-go="${k}" ${o.tabs===k?'aria-current="page"':''}>${ic(i,22)}<span>${l}</span></button>`;
    const nav=document.createElement('nav');nav.className='tabbar';nav.setAttribute('aria-label','Navegação principal');
    nav.innerHTML=t('home','sun','Hoje')+t('trends','wave','Tendências')+`<button class="fab" data-ep aria-label="Registrar episódio">${ic('plus',28)}</button>`+t('patterns','compass','Padrões')+t('history','cal','Histórico');
    app.append(nav);
    on('[data-go]',el=>go(el.dataset.go),nav);on('[data-ep]',()=>openEpisode(),nav);
  }
}
function hdr(title,back,right=''){return`<div class="hdr"><div class="row">${back?`<button class="ib" data-back aria-label="Voltar" style="margin-left:-10px">${ic('left',24)}</button>`:''}<div class="eyebrow">${title||''}</div></div><div class="gl">${right}</div></div>`}

/* ---------- folhas e avisos ---------- */
let sheetCb=null;
function sheet(html,cb){closeSheet(true);const l=document.createElement('div');l.id='layer';l.innerHTML=`<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;app.append(l);sheetCb=cb||null;$('.scrim',l).onclick=()=>closeSheet();const sh=$('.sheet',l);sh.focus({preventScroll:true});return sh}
function setSheet(html){const sh=$('#layer .sheet');if(sh){sh.innerHTML=html;sh.scrollTop=0}return sh}
function closeSheet(now){const l=$('#layer');if(!l)return;clearInterval(S._t);const cb=sheetCb;sheetCb=null;const rm=()=>{l.remove();cb&&cb()};if(now||reduced())rm();else{l.classList.add('closing');setTimeout(rm,260)}}
function toast(msg,label,fn){$('.toast')?.remove();const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.innerHTML=`<span>${msg}</span>${label?`<button>${label}</button>`:''}`;app.append(t);if(label)$('button',t).onclick=()=>{fn();t.remove()};setTimeout(()=>t.remove(),5200)}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});

/* ---------- rótulos ---------- */
const VAL=['Muito baixo','Baixo','Neutro','Bom','Muito bom'],EN=['Muito pouca','Pouca','Média','Boa','Muita'],AG=['Calmo','Tranquilo','Moderado','Agitado','Muito agitado'];
const lab=(arr,v)=>arr[clamp(Math.round(v),1,5)-1];
const greet=h=>h<5?'Boa madrugada':h<12?'Bom dia':h<18?'Boa tarde':'Boa noite';
const dateLong=d=>d.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});

/* =================================================================
   ONBOARDING · CONSENTIMENTO · AJUSTE INICIAL · BLOQUEIO
   ================================================================= */
const art={
 0:()=>`<svg viewBox="0 0 300 260" width="100%" style="max-width:300px" aria-hidden="true"><defs><radialGradient id="g0"><stop offset="0" stop-color="var(--accent-soft2)"/><stop offset="1" stop-color="transparent"/></radialGradient></defs><circle cx="150" cy="130" r="120" fill="url(#g0)"/>${dial({size:260,bed:23.5,wake:7,sw:20,marks:[{h:8,done:true},{h:13,done:true},{h:21.5,done:false}],now:15}).replace(/<svg[^>]*>/,'<g transform="translate(20,0)">').replace('</svg>','</g>')}</svg>`,
 1:()=>`<svg viewBox="0 0 300 220" width="100%" style="max-width:300px" aria-hidden="true"><path d="M20 120 C60 40,90 60,120 100 S190 170,220 90 S270 50,285 70" fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round"/><path d="M20 140 C60 90,100 110,130 120 S190 150,225 120 S265 100,285 110" fill="none" stroke="var(--sun)" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round"/><path d="M20 160 C70 150,100 170,140 150 S210 100,285 150" fill="none" stroke="var(--night)" stroke-width="4" stroke-linecap="round" opacity=".6"/><circle cx="220" cy="90" r="8" fill="var(--surface)" stroke="var(--accent)" stroke-width="4"/></svg>`,
 2:()=>`<svg viewBox="0 0 300 220" width="100%" style="max-width:300px" aria-hidden="true"><circle cx="150" cy="110" r="80" fill="var(--sand-soft)"/><circle cx="150" cy="110" r="52" fill="none" stroke="var(--sand)" stroke-width="3" stroke-dasharray="3 8" stroke-linecap="round"/><circle cx="150" cy="110" r="24" fill="var(--sand)"/><path d="M138 110l9 9 17-19" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="60" cy="60" r="8" fill="var(--accent)"/><circle cx="248" cy="150" r="10" fill="var(--night)" opacity=".8"/><circle cx="238" cy="52" r="6" fill="var(--sun)"/></svg>`,
 3:()=>`<svg viewBox="0 0 300 220" width="100%" style="max-width:300px" aria-hidden="true"><circle cx="150" cy="110" r="88" fill="var(--accent-soft)"/><circle cx="150" cy="110" r="62" fill="var(--accent-soft2)"/><g transform="translate(118,78) scale(2.7)" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${UI.I.lock}</g></svg>`
};
R.onboarding=(n=0)=>{
  const c=[['Um minuto por dia','Registros curtos, de um toque. Sem textos longos e sem cobrança.','1'],['Veja seu próprio ritmo','Sono, energia e humor andam juntos ou se separam. O padrão aparece com o tempo.',''],['Os momentos difíceis também contam','Um botão sempre à mão registra um episódio em segundos, sem julgamento. Com o tempo, você entende o que vem antes.',''],['Tudo fica com você','Seus dados ficam só neste aparelho. Você exporta, compartilha com quem quiser ou apaga tudo.','']][n];
  setView(`<div style="display:flex;flex-direction:column;height:100%"><div class="hdr"><div class="brand"><i></i>${brand()}</div><button class="link" data-skip>Pular</button></div>
  <div class="hero-art" style="flex:1;align-content:center">${art[n]()}</div>
  <div class="segs" style="margin-bottom:22px">${[0,1,2,3].map(i=>`<i class="${i<=n?'dn':''}"><b></b></i>`).join('')}</div>
  <h1 class="title-lg" style="text-wrap:balance">${c[0]}</h1><p class="sub" style="margin:12px 0 24px;text-wrap:pretty">${c[1]}</p>
  <button class="btn primary" data-next>${n<3?'Continuar':'Começar'}</button></div>`);
  $('[data-next]').onclick=()=>n<3?go('onboarding',n+1):go('consent');$('[data-skip]').onclick=()=>go('consent');
};
R.consent=()=>{
  const row=(i,t,d)=>`<div class="row" style="align-items:flex-start;padding:14px 0;border-bottom:1px solid var(--line)"><div class="li" style="padding:0;min-height:0;width:auto;border:0"><span class="bub">${ic(i,20)}</span></div><div><b>${t}</b><div class="sub">${d}</div></div></div>`;
  setView(`${hdr('Privacidade',true)}<h1 class="title-lg">Seus dados, só seus</h1><div style="margin:12px 0 18px">${row('smartphone','Ficam no aparelho','Nada é enviado para a internet.')}${row('eyeoff','Sem conta, sem rastreadores','Nenhum terceiro recebe suas respostas.')}${row('download','Você decide','Exporte, compartilhe com seu profissional ou apague quando quiser.')}</div>
  <div class="banner">${ic('info',20)}<span>O ${brand()} é um diário de acompanhamento. Não faz diagnóstico nem substitui profissionais de saúde.</span></div>
  <div style="height:20px"></div><button class="btn primary" data-ok>Entendi e concordo</button>`);
  $('[data-back]').onclick=()=>go('onboarding',3);$('[data-ok]').onclick=()=>go('setup');
};
R.setup=()=>{
  const m=(k,t,d,tm)=>`<button class="opt" data-m="${k}" style="min-height:0;padding:16px 18px;align-items:flex-start;flex-direction:column;gap:4px;text-align:left;width:100%" aria-pressed="${S.mode===k}"><span class="row between" style="width:100%"><b>${t}</b><span class="badge ${k==='completo'?'n':''}">${tm}</span></span><span class="sub" style="font-weight:400;font-size:.88rem">${d}</span></button>`;
  const sw=(id,t,v)=>`<div class="li"><span class="grow">${t}</span><button class="sw" id="${id}" role="switch" aria-checked="${v}" aria-label="${t}"></button></div>`;
  setView(`${hdr('Ajuste inicial',true)}<h1 class="title-lg">Como você prefere registrar?</h1><p class="sub" style="margin:8px 0 16px">Dá para mudar a qualquer momento.</p>
  <div class="opts" id="modes">${m('essencial','Essencial','Humor, energia, sono e o que importa para o dia.','até 90 s')}${m('completo','Completo','Inclui ansiedade, cafeína, exercício e despertares noturnos.','até 2 min')}</div>
  <div class="sec"><h2>Rotina</h2></div><div class="list">${sw('swm','Uso medicação',S.hasMed)}${sw('swp','Proteger com PIN ou biometria',S.pin)}${sw('swd','Modo discreto (nome e avisos neutros)',S.discreet)}
  <div class="li"><span class="grow">Lembretes</span><span class="muted">08:00 · 21:00</span></div></div>
  <div style="height:22px"></div><button class="btn primary" data-go-home>Ir para o ${brand()}</button>`);
  $('[data-back]').onclick=()=>go('consent');
  on('[data-m]',el=>{S.mode=el.dataset.m;$$('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b===el));$$('[data-m]').forEach(b=>b.classList.toggle('sel',b===el))});
  $$('[data-m]').forEach(b=>b.classList.toggle('sel',b.dataset.m===S.mode));
  [['swm','hasMed'],['swp','pin'],['swd','discreet']].forEach(([id,k])=>$('#'+id).onclick=e=>{S[k]=!S[k];e.currentTarget.setAttribute('aria-checked',S[k]);applyTheme()});
  $('[data-go-home]').onclick=()=>go('home');
};
R.lock=()=>{
  let pin='';
  setView(`<div class="lock"><div class="brand" style="font-size:1.1rem"><i></i>${brand()}</div><div><h1 class="title">Digite seu PIN</h1><p class="sub" style="margin-top:6px">Protótipo: qualquer 4 dígitos entram.</p></div><div class="dots" id="dots">${'<i></i>'.repeat(4)}</div>
  <div class="pad">${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-k="${n}" aria-label="${n}">${n}</button>`).join('')}<button class="nb" data-bio aria-label="Usar biometria">${ic('users',26)}</button><button data-k="0" aria-label="0">0</button><button class="nb" data-del aria-label="Apagar">${ic('left',26)}</button></div>
  <button class="link" data-bio>Usar biometria</button></div>`,{full:true});
  const paint=()=>$$('#dots i').forEach((d,i)=>d.classList.toggle('on',i<pin.length));
  on('[data-k]',el=>{if(pin.length<4){pin+=el.dataset.k;paint();if(pin.length===4)setTimeout(()=>go('home'),220)}});
  on('[data-del]',()=>{pin=pin.slice(0,-1);paint()});on('[data-bio]',()=>go('home'));
};

/* =================================================================
   HOJE
   ================================================================= */
R.home=()=>{
  const d=days[days.length-1],now=new Date(),hf=now.getHours()+now.getMinutes()/60,tod=S.tod||{val:d.slots.m.val,en:d.slots.d.en,ag:d.slots.d.ag};
  const next=hf<12?'morning':hf>=18?'evening':'midday',full=S.mode==='completo';
  const NM={morning:'Check-in da manhã',midday:'Check-in do meio do dia',evening:'Check-in da noite'},DUR={morning:full?'cerca de 55 s':'cerca de 40 s',midday:'cerca de 20 s',evening:full?'cerca de 1 min 50':'cerca de 1 min 25'};
  const doneN=Object.values(S.done).filter(Boolean).length,marks=[{h:d.wake+.7,done:S.done.morning},{h:13,done:S.done.midday},{h:21.5,done:S.done.evening}];
  let main;
  if(S.paused)main=`<div class="card tint"><div class="row"><span class="li" style="width:auto;padding:0;min-height:0"><span class="bub">${ic('pause',20)}</span></span><div><b>Você está em pausa.</b><div class="sub">Sem cobranças. Esses dias não entram nas médias.</div></div></div></div><button class="btn primary" style="margin-top:12px" data-resume>Voltar ao ${brand()}</button>`;
  else if(S.draft)main=`<div class="card"><div class="eyebrow">Rascunho</div><h2 class="title" style="margin:6px 0">Você parou no meio.</h2><p class="sub">Quer continuar de onde parou?</p></div><button class="btn primary" style="margin-top:12px" data-cont>Continuar</button>`;
  else if(S.done[next])main=`<div class="card tint"><div class="row"><span class="li" style="width:auto;padding:0;min-height:0"><span class="bub">${ic('check',20)}</span></span><div><b>Registro concluído.</b><div class="sub">Você pode ajustar se quiser.</div></div></div></div>`;
  else main=`<div class="card"><div class="row between"><span class="eyebrow">Próximo</span><span class="badge ${next==='evening'?'n':next==='midday'?'y':''}">${DUR[next]}</span></div><h2 class="title" style="margin:8px 0 2px">${NM[next]}</h2><p class="sub">${next==='morning'?'Sono, humor e energia.':next==='midday'?'Só humor, energia e agitação. Opcional.':'Fechando o dia com calma.'}</p></div><button class="btn primary" style="margin-top:12px" data-start="${next}">Começar</button>`;
  const sd7=sd(days.slice(-7).map(x=>x.bed<12?x.bed+24:x.bed))*60,cards=[['Humor',tod.val,VAL,'val','var(--accent)'],['Energia',tod.en,EN,'en','var(--sun)'],['Agitação',tod.ag,AG,'ag','var(--night)']];
  setView(`<div class="hdr"><div class="brand"><i></i>${brand()}</div><div class="gl"><button class="ib" data-lock aria-label="Bloquear agora">${ic('lock',21)}</button><button class="ib" data-settings aria-label="Ajustes">${ic('sliders',21)}</button></div></div>
  <div class="eyebrow">${dateLong(now).replace(/^./,c=>c.toUpperCase())}</div><h1 class="title-lg" style="margin:4px 0 16px">${greet(now.getHours())}</h1>
  <div class="cols2 w"><div><div class="card" style="padding:14px 10px 16px"><div class="dial" style="margin:0 auto"><div class="dial-svg">${dial({size:248,bed:d.bed,wake:d.wake,marks,now:hf,label:`Dia em 24 horas. Sono de ${fmtDur(d.dur)}. ${doneN} de 3 registros feitos.`})}</div><div class="mid"><div class="eyebrow">Hoje</div><div class="num">${doneN}<span style="font-size:1.1rem;color:var(--mute)">/3</span></div><div class="muted">registros</div></div></div>
  <div class="legend" style="justify-content:center;margin-top:4px"><span><i style="border-color:var(--night)"></i>Sono ${fmtDur(d.dur)}</span><span><i style="border-color:var(--accent)"></i>Check-ins</span><span><i style="border-color:var(--sand)"></i>Agora</span></div></div>
  <div style="margin-top:12px">${main}</div>
  </div><div><div class="sec"><h2>Como você está</h2><a data-go="trends">Tendências</a></div>
  <div class="g3" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${cards.map(([t,v,L,k,c])=>`<div class="card" style="padding:14px 12px"><div class="eyebrow" style="font-size:.62rem">${t}</div><div style="font:500 1.02rem var(--serif);margin:6px 0 8px;min-height:2.4em">${lab(L,v)}</div>${spark(days.slice(-7).map(x=>x[k]),c,86,28)}</div>`).join('')}</div>
  <div class="sec"><h2>Para observar</h2></div>
  <div class="card night"><div class="row" style="align-items:flex-start"><span class="li" style="width:auto;padding:0;min-height:0"><span class="bub n">${ic('moon',20)}</span></span><div><b>Sono mais irregular esta semana</b><p class="sub" style="margin-top:2px">Sua hora de dormir variou ±${Math.round(sd7)} min. Veja se isso coincide com a sua energia.</p><button class="link" style="margin-top:8px" data-go="patterns">Explorar padrões</button></div></div></div>
  ${(()=>{const n=[...S.notes].sort((a,b)=>b.date-a.date)[0];return`<div class="sec"><h2>Caderno</h2><a data-go="notes">Abrir</a></div><div class="card"><div class="row" style="align-items:flex-start;gap:14px"><span class="li" style="width:auto;padding:0;min-height:0"><span class="bub y">${ic('book',20)}</span></span><div class="grow">${n?`<div class="eyebrow">Última nota · ${n.date.toLocaleDateString('pt-BR',{day:'numeric',month:'short'}).replace('.','')}</div><b style="font:500 1.1rem var(--serif)">${esc(n.title||'Sem título')}</b><p class="sub clamp" style="margin-top:2px">${esc(n.text)}</p>`:'<b>Seu caderno está vazio</b><p class="sub">Escreva do jeito que vier.</p>'}</div></div><button class="btn" style="margin-top:14px" data-newnote>${ic('edit',18)} Escrever no caderno</button></div>`})()}
  <div class="list" style="margin-top:12px"><button class="li" data-go="summary"><span class="bub y">${ic('file',20)}</span><span class="grow"><b>Resumo para consulta</b><small>PDF gerado no aparelho</small></span>${ic('right',18)}</button>
  ${S.paused?'':`<button class="li" data-pause><span class="bub n">${ic('pause',20)}</span><span class="grow"><b>Hoje é dia de folga</b><small>Pausar lembretes e médias</small></span>${ic('right',18)}</button>`}</div></div></div>`,{tabs:'home'});
  on('[data-go]',el=>go(el.dataset.go),view);on('[data-newnote]',()=>go('note','new'));on('[data-settings]',()=>go('settings'));on('[data-lock]',()=>go('lock'));on('[data-pause]',()=>go('pause'));
  on('[data-start]',el=>startFlow(el.dataset.start));on('[data-resume]',()=>{S.paused=false;go('home')});on('[data-cont]',()=>{const f=S.draft;S.draft=null;startFlow(f.k,f)});
};

/* =================================================================
   CHECK-IN (uma pergunta por tela)
   ================================================================= */
const Q=(pilar,type,id,t,o={})=>({pilar,type,id,t,...o});
const lv=(pilar,id,t,lo,hi,labs)=>Q(pilar,'level',id,t,{lo,hi,labs});
const ANX=['Nenhuma','Pouca','Moderada','Bastante','Muita'];
function flowDef(k){
  const full=S.mode==='completo',mood=[Q(1,'face','val','Como está seu humor agora?'),lv(1,'en','Quanta energia você sente?','Pouca','Muita',EN),lv(1,'ag','Quão acelerado ou agitado você se sente?','Calmo','Muito acelerado',AG)],anx=full?[lv(1,'anx','Quanta ansiedade você sente?','Nenhuma','Muita',ANX)]:[];
  if(k==='morning')return[Q(0,'sleep','sleep','Como foi sua noite?'),...(full?[Q(0,'opts','awk','Quantas vezes você acordou durante a noite?',{opts:['Nenhuma','1 vez','2 vezes','3 ou mais']})]:[]),lv(0,'rest','Como você se sente de descanso?','Exausto','Descansado',['Exausto','Cansado','Razoável','Descansado','Muito descansado']),...mood,...anx];
  if(k==='midday')return[...mood,Q(1,'chips','tags','O que aconteceu hoje?',{src:'tags',optional:true})];
  return[...mood,...anx,
   lv(2,'speed','Como estavam seus pensamentos hoje?','Bem lentos','Muito rápidos',['Bem lentos','Lentos','No ritmo','Rápidos','Muito rápidos']),
   lv(2,'rum','Sua mente ficou presa em preocupações?','Nada','Bastante',['Nada','Pouco','Um pouco','Bastante','Muito']),
   lv(2,'focus','Quanta dificuldade para se concentrar?','Nenhuma','Muita',['Nenhuma','Pouca','Alguma','Bastante','Muita']),
   lv(3,'start','Conseguiu começar as tarefas?','Com dificuldade','Com facilidade',['Muito difícil','Difícil','Mais ou menos','Fácil','Muito fácil']),
   Q(3,'opts','done','Cumpriu o essencial do dia?',{opts:['Sim','Em parte','Não']}),
   Q(3,'opts','proj','Quantidade de projetos e iniciativas',{opts:['Menos que o normal','Normal','Mais que o normal']}),
   Q(3,'opts','soc','Quanto você falou e socializou?',{opts:['Menos','Normal','Muito mais']}),
   Q(3,'opts','imp','Houve algum impulso ou episódio hoje?',{opts:['Sim','Não'],imp:true,sub:'Se sim, você registra agora em poucos segundos.'}),
   Q(4,'opts','med','Tomou a medicação como planejado?',{opts:['Sim','Não'],cond:()=>S.hasMed}),
   ...(full?[Q(4,'time','medtime','Que horas tomou?',{def:[8,0],optional:true,cond:a=>S.hasMed&&a.med==='Sim'})]:[]),
   Q(4,'chips','subs','O que você consumiu hoje?',{src:'subs'}),
   ...(full?[Q(4,'step','caf','Quantas xícaras de café ou similares?',{def:2,cond:a=>(a.subs||[]).includes('Cafeína')}),Q(4,'time','lastcaf','Que horas foi a última?',{def:[15,0],cond:a=>(a.subs||[]).includes('Cafeína')}),Q(4,'opts','ex','Fez algum exercício hoje?',{opts:['Sim','Não']})]:[]),
   Q(4,'opts','stress','Algum evento estressante hoje?',{opts:['Sim','Não']}),
   ...(full?[Q(4,'chips','tags','O que marcou o dia?',{src:'tags',optional:true})]:[])];
}
const PIL=['Sono','Humor e energia','Pensamentos','Comportamento','Rotina'];
let F=null;
const steps=()=>flowDef(F.k).filter(q=>!q.cond||q.cond(F.a));
function startFlow(k,resume){F=resume||{k,idx:0,a:{},t0:Date.now()};S.flowStyle==='steps'?renderQ():renderBlocks()}

/* ---------- check-in em blocos (acordeão) ---------- */
const REL=['Muito abaixo','Abaixo','Habitual','Acima','Muito acima'],NO='Não quero detalhar agora';
const SELD=(id,l,opts)=>({t:'sel',id,l,opts});
const SC=(id,l,lo,hi,mid='Habitual')=>({t:'sc',id,l,lo:lo||'Muito abaixo',mid,hi:hi||'Muito acima'});
function blockDefs(){
  const full=S.mode==='completo',cafe=a=>(a.subs||[]).includes('Cafeína');
  return[
   {n:1,id:'b1',t:'Humor',d:'Acima ou abaixo do habitual descreve intensidade, não significa necessariamente melhor ou pior. Alegria, euforia, irritabilidade e tristeza podem coexistir; use os detalhes para diferenciá-las.',
    items:[SC('val'),{t:'var',id:'valVar'}],det:[SELD('valExtra','Além do humor predominante, o que mais esteve presente?',['Alegria','Euforia','Irritabilidade','Tristeza','Ansiedade','Vazio','Calma']),SELD('valCurso','Como o humor se comportou ao longo do dia?',['Estável','Oscilou várias vezes','Piorou ao longo do dia','Melhorou ao longo do dia'])]},
   {n:2,id:'b2',t:'Energia e ativação',d:'Energia, agitação e atividade não são a mesma coisa. Você pode ter muita energia sem inquietação, ou sentir agitação mesmo estando cansada.',
    items:[SC('en','Energia'),SC('ag','Agitação interna'),...(full?[SC('anx','Ansiedade')]:[]),{t:'var',id:'enVar'}],det:[SELD('enCombo','Como energia e agitação se combinaram?',['Muita energia sem inquietação','Inquietação mesmo cansado','As duas altas','As duas baixas']),SELD('enCurso','Como a energia se comportou ao longo do dia?',['Estável','Oscilou','Caiu à tarde','Aumentou à noite'])]},
   {n:3,id:'b3',t:'Sono',d:'A avaliação geral não substitui duração e descanso. Nos detalhes, diferencie dormir pouco por dificuldade para dormir de dormir pouco sem sentir necessidade de continuar dormindo.',
    items:[{t:'sleep'},SC('rest','Descanso ao acordar','Exausto','Muito descansado','Razoável')],det:[SELD('sleepQ','Como foi dormir?',['Dormi bem','Dormi pouco sem sentir necessidade de mais','Tive dificuldade para pegar no sono','Acordei várias vezes','Acordei muito cedo']),...(full?[SELD('awk','Quantas vezes acordou?',['Nenhuma','1 vez','2 vezes','3 ou mais'])]:[])]},
   {n:4,id:'b4',t:'Pensamentos e cognição',d:'Pensamentos rápidos, ruminação, preocupação e dificuldade de concentração podem ter experiências diferentes. A resposta geral é apenas um resumo; detalhe o que ocorreu quando fizer sentido.',
    items:[SC('speed','Velocidade dos pensamentos','Bem mais lentos','Bem mais rápidos'),SC('rum','Mente presa em preocupações','Bem menos','Bem mais'),SC('focus','Dificuldade de concentração','Bem menos','Bem mais')],det:[SELD('cogQ','O que mais ocorreu?',['Pensamentos acelerados','Ruminação','Preocupação','Dificuldade de concentração','Mente vazia'])]},
   {n:5,id:'b5',t:'Comportamento e sociabilidade',d:'Interagir mais não significa necessariamente agir por impulso. Observe separadamente fala, iniciativa e capacidade de concluir o essencial.',
    items:[SC('start','Começar as tarefas','Bem mais difícil','Bem mais fácil'),SC('soc','Fala e socialização','Bem menos','Bem mais'),SC('proj','Projetos e iniciativas','Bem menos','Bem mais'),{t:'seg',id:'done',l:'Cumpriu o essencial do dia?',opts:['Sim','Em parte','Não']}],det:[]},
   {n:6,id:'b6',opt:6,t:'Impulsividade e compulsividade',d:'Registre se houve um impulso ou episódio. O detalhe de cada um fica no registro de episódio.',items:[{t:'seg',id:'imp',l:'Houve algum impulso ou episódio hoje?',opts:['Sim','Não']},{t:'imp'}],det:[]},
   {n:7,id:'b7',opt:7,t:'Rotina, medicação e consumo',d:'Medicação, cafeína, exercício e eventos estressantes ajudam a entender o que anda junto com a sua energia.',
    items:[...(S.hasMed?[{t:'seg',id:'med',l:'Tomou a medicação como planejado?',opts:['Sim','Não']}]:[]),...(full&&S.hasMed?[{t:'time',id:'medtime',l:'Que horas tomou?',def:[8,0],cond:a=>a.med==='Sim'}]:[]),{t:'chips',id:'subs',l:'O que você consumiu hoje?',src:'subs'},...(full?[{t:'step',id:'caf',l:'Xícaras de café ou similares',def:2,cond:cafe},{t:'time',id:'lastcaf',l:'Horário da última',def:[15,0],cond:cafe},{t:'seg',id:'ex',l:'Fez exercício hoje?',opts:['Sim','Não']}]:[]),{t:'seg',id:'stress',l:'Houve evento estressante?',opts:['Sim','Não']},{t:'chips',id:'tags',l:'O que marcou o dia?',src:'tags'}],det:[]},
   {n:8,id:'b8',opt:8,t:'Ciclo menstrual',d:'Opcional. Ajuda a ver se o ciclo acompanha mudanças de sono, humor e energia.',items:[{t:'chips',id:'cicloSint',l:'Sensações físicas',list:['Cólica','Dor de cabeça','Inchaço','Sensibilidade nas mamas','Cansaço']}],det:[SELD('cicloFase','Em que fase você está?',['Menstruação','Folicular','Ovulação','Lútea','Não sei'])]}
  ].filter(b=>!b.opt||S.blocks[b.opt]);
}
const idsOf=b=>[...b.items.filter(i=>i.id).map(i=>i.id),...b.det.map(d=>d.id),...(b.items.some(i=>i.t==='sleep')?['sleep']:[])];
const hasA=id=>{const v=F.a[id];return v!==undefined&&v!==null&&!(Array.isArray(v)&&!v.length)};
const blockAns=b=>idsOf(b).some(hasA);
function blockSum(b){
  const sc=b.items.filter(i=>i.t==='sc'&&hasA(i.id));
  if(sc.length===1&&b.items.filter(i=>i.t==='sc').length===1)return F.a[sc[0].id]===3?'Habitual':REL[F.a[sc[0].id]-1]+' do habitual';
  if(sc.length)return sc.map(i=>`${(i.l||'').split(' ')[0]} ${REL[F.a[i.id]-1].toLowerCase()}`).slice(0,2).join(' · ');
  return blockAns(b)?'Registrado':'';
}
function renderBlocks(keepScroll){
  const sc0=view.scrollTop,B=blockDefs(),std=B.filter(b=>!b.opt),opt=B.filter(b=>b.opt),done=B.filter(blockAns).length;
  if(F.open===undefined)F.open=F.k==='morning'?'b3':'b1';
  F.sl=F.sl||{...(F.a.sleep||{bed:days.at(-1).bed,wake:days.at(-1).wake})};
  const NM={morning:'manhã',midday:'meio do dia',evening:'noite'}[F.k];
  const scale=(it,first)=>{const v=F.a[it.id];return`<div class="sc2"><div class="sl">${it.l||''}<span class="rv">${v?REL[v-1]:''}</span></div><div class="track" role="radiogroup" aria-label="${esc(it.l||'Escala')}">${[1,2,3,4,5].map(i=>`<button role="radio" aria-checked="${v===i}" aria-label="${REL[i-1]}" data-pv="${it.id}" data-v="${i}" class="dot ${v===i?'sel':''}"></button>`).join('')}</div><div class="sends"><span>${it.lo}</span><span>${it.mid}</span><span>${it.hi}</span></div></div>${first?'<p class="note hint">Toque em um ponto para registrar</p>':''}`};
  const item=(it,k)=>{
    if(it.cond&&!it.cond(F.a))return'';
    const v=F.a[it.id];
    if(it.t==='sc')return scale(it,k===0);
    if(it.t==='var')return`<div style="margin:8px 0 2px"><button class="chip sm ${v?'sel':''}" aria-pressed="${!!v}" data-pf="${it.id}">Variou bastante</button></div>`;
    if(it.t==='seg')return`<div class="sc2"><div class="sl">${it.l}</div><div class="pseg" style="grid-template-columns:repeat(${it.opts.length},1fr)">${it.opts.map(o=>`<button data-po="${it.id}" data-v="${esc(o)}" class="${v===o?'sel':''}" aria-pressed="${v===o}">${o}</button>`).join('')}</div></div>`;
    if(it.t==='chips'){const sel=v||[];const lst=it.list||optsFor({src:it.src});return`<div class="sc2"><div class="sl">${it.l}</div><div class="chips">${lst.map(o=>`<button class="chip sm ${sel.includes(o)?'sel':''}" aria-pressed="${sel.includes(o)}" data-pc="${it.id}" data-v="${esc(o)}">${o}</button>`).join('')}${it.src?`<button class="chip sm add" data-pa="${it.id}">${ic('plus',14)} Novo</button>`:''}</div></div>`}
    if(it.t==='step'){const n=v??it.def;return`<div class="sc2"><div class="sl">${it.l}</div><div class="mstep"><button data-ps="${it.id}" data-d="-1" aria-label="Menos"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg></button><span class="v" style="${v===undefined?'color:var(--mute)':''}">${n}</span><button data-ps="${it.id}" data-d="1" aria-label="Mais">${ic('plus',22)}</button></div></div>`}
    if(it.t==='time'){const t=v||it.def,st=v?'':'color:var(--mute)',b=(u,d,l)=>`<button data-pt="${it.id}" data-u="${u}" data-d="${d}" aria-label="${l}" style="width:40px;height:40px">${d>0?'+':'−'}</button>`;return`<div class="sc2"><div class="sl">${it.l}</div><div class="mstep" style="gap:8px">${b('h',-1,'Menos uma hora')}<span class="v" style="${st}">${pad(t[0])}</span>${b('h',1,'Mais uma hora')}<span class="u">:</span>${b('m',-1,'Menos 15 minutos')}<span class="v" style="${st}">${pad(t[1])}</span>${b('m',1,'Mais 15 minutos')}</div></div>`}
    if(it.t==='sleep')return`<div class="sc2"><div class="sl">Quando você dormiu<span class="rv" id="pdur">${F.a.sleep?fmtDur((F.sl.wake+24-F.sl.bed)%24):'arraste a lua e o sol'}</span></div><div class="dial" style="margin:0 auto"><div class="dial-svg"></div></div><div class="row between" style="margin-top:4px"><div><div class="eyebrow">Dormiu</div><b id="pbed" style="font:500 1.4rem var(--serif)">${fmtH(F.sl.bed)}</b></div><div style="text-align:right"><div class="eyebrow">Acordou</div><b id="pwake" style="font:500 1.4rem var(--serif)">${fmtH(F.sl.wake)}</b></div></div></div>`;
    if(it.t==='imp'){const n=days.at(-1).eps.length;return`<div class="sc2"><button class="btn sm" data-pep>${ic('plus',16)} Registrar episódio</button><p class="note" style="margin-top:8px">${n?`${n} ${n===1?'episódio registrado':'episódios registrados'} hoje.`:'Nenhum episódio registrado hoje.'} Para escrever mais, use o Caderno.</p></div>`}
    return'';
  };
  const det=b=>b.det.length?`<div class="bkdet"><div class="dh">Detalhes adicionais</div><div class="dgrid">${b.det.map(d=>`<label class="sel"><span>${d.l}</span><select data-psel="${d.id}" aria-label="${esc(d.l)}"><option value="">${NO}</option>${d.opts.map(o=>`<option ${F.a[d.id]===o?'selected':''}>${o}</option>`).join('')}</select></label>`).join('')}</div></div>`:'';
  const card=b=>{const open=F.open===b.id,sum=blockSum(b);return`<section class="bk ${open?'open':''}"><button class="bkh" data-bt="${b.id}" aria-expanded="${open}" aria-controls="${b.id}b"><span class="bkn">${pad(b.n)}</span><span class="grow"><span class="bkt">${b.t}</span><span class="bkd">${b.d}</span></span><span class="bkr">${sum?`<span class="badge">${sum}</span>`:''}<span class="obtn">${open?'Fechar':'Abrir'} ${ic('down',14)}</span></span></button>${open?`<div class="bkb" id="${b.id}b">${b.items.map(item).join('')}${det(b)}</div>`:''}</section>`};
  const optHTML=`<div class="eyebrow" style="margin-top:32px">Opcionais</div><h2 class="title" style="margin:6px 0 4px;font-size:1.6rem">Se quiser olhar mais de perto</h2><p class="sub" style="margin-bottom:14px">Os blocos que você ativou aparecem abaixo. Preencha apenas os que fizerem sentido neste dia. <a class="link" data-gb>Gerenciar blocos</a></p>${opt.length?`<div class="bks">${opt.map(card).join('')}</div>`:`<div class="card flat"><p class="sub">Nenhum bloco opcional ativado.</p></div>`}`;
  setView(`<div class="hdr"><div class="row"><button class="ib" data-bk aria-label="Voltar" style="margin-left:-10px">${ic('left',24)}</button><div class="eyebrow">Check-in da ${NM}</div></div></div><h1 class="title-lg">Como está sendo seu dia?</h1><p class="sub" style="margin:6px 0 16px">Os cinco blocos padrão ficam sempre disponíveis. Não é necessário preencher todos.</p>
  <div class="bks">${std.map(card).join('')}</div>${optHTML}
  <div class="pfoot"><div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="${B.length}" aria-valuenow="${done}"><i id="pbar" style="width:${done/B.length*100}%"></i></div><div class="row between"><span class="muted" id="pcount">${done} de ${B.length} blocos com registro</span><button class="btn primary sm" data-save>Salvar check-in</button></div></div>`,{page:true,keep:keepScroll});
  if(keepScroll)view.scrollTop=sc0;
  const again=()=>renderBlocks(true),all=B.flatMap(b=>b.items),find=id=>all.find(x=>x.id===id);
  $('[data-bk]').onclick=()=>{if(B.some(blockAns)){S.draft={...F};toast('Rascunho salvo. Você retoma de onde parou.')}go('home')};
  on('[data-save]',()=>finishFlow());on('[data-gb]',()=>go('sub','blocks'));
  on('[data-bt]',el=>{F.open=F.open===el.dataset.bt?null:el.dataset.bt;again()});
  on('[data-pv]',el=>{const id=el.dataset.pv;F.a[id]=F.a[id]===+el.dataset.v?undefined:+el.dataset.v;again()});
  on('[data-pf]',el=>{const id=el.dataset.pf;F.a[id]=F.a[id]?undefined:true;again()});
  on('[data-po]',el=>{const id=el.dataset.po,v=el.dataset.v;F.a[id]=F.a[id]===v?undefined:v;again()});
  on('[data-pc]',el=>{const id=el.dataset.pc,v=el.dataset.v;let s=F.a[id]||[];s=s.includes(v)?s.filter(x=>x!==v):v==='Nada'?['Nada']:[...s.filter(x=>x!=='Nada'),v];F.a[id]=s;again()});
  on('[data-pa]',el=>{const id=el.dataset.pa,l=(prompt('Novo fator (fica só no seu aparelho):')||'').trim();if(!l)return;if(id==='subs')S.factors.push({id:Date.now(),kind:'substance',label:l,on:true});else S.tags.push(l);F.a[id]=[...(F.a[id]||[]).filter(x=>x!=='Nada'),l];again()});
  on('[data-ps]',el=>{const id=el.dataset.ps,q=find(id);F.a[id]=clamp((F.a[id]??q.def)+ +el.dataset.d,0,12);again()});
  on('[data-pt]',el=>{const id=el.dataset.pt,q=find(id),t=[...(F.a[id]||q.def)];if(el.dataset.u==='h')t[0]=(t[0]+ +el.dataset.d+24)%24;else t[1]=(t[1]+ +el.dataset.d*15+60)%60;F.a[id]=t;again()});
  on('[data-pep]',()=>openEpisode({fromFlow:true}));
  $$('[data-psel]',view).forEach(s=>s.onchange=()=>{F.a[s.dataset.psel]=s.value||undefined;const n=B.filter(blockAns).length;$('#pcount').textContent=`${n} de ${B.length} blocos com registro`;$('#pbar').style.width=n/B.length*100+'%'});
  if(F.open==='b3'){const st=F.sl;st.opts=()=>({size:220,bed:st.bed,wake:st.wake,label:'Seletor de sono'});let first=true;
    bindDial(view,st,()=>{$('#pbed').textContent=fmtH(st.bed);$('#pwake').textContent=fmtH(st.wake);if(first){first=false;return}F.a.sleep={bed:st.bed,wake:st.wake};$('#pdur').textContent=fmtDur((st.wake+24-st.bed)%24)})}
}
function optsFor(q){return q.src==='subs'?[...S.factors.filter(f=>f.kind==='substance'&&f.on).map(f=>f.label),'Nada']:q.src==='tags'?S.tags:[]}
function renderQ(){
  const L=steps(),q=L[F.idx];if(!q)return finishFlow();
  const pil=[...new Set(L.map(x=>x.pilar))],seg=pil.map(p=>{const ix=L.map((x,i)=>x.pilar===p?i:-1).filter(i=>i>=0),f=F.idx>ix.at(-1)?1:F.idx<ix[0]?0:(F.idx-ix[0])/ix.length;return`<i><b style="transform:scaleX(${f})"></b></i>`}).join('');
  const next=()=>{F.idx++;renderQ()},cur=F.a[q.id];let body='',foot='';
  const title=`<h1 class="title" id="qt">${q.t}</h1>${q.sub?`<p class="sub" style="margin-top:-14px">${q.sub}</p>`:''}`;
  if(q.type==='face')body=`${title}<div class="lv" role="radiogroup" aria-labelledby="qt">${[1,2,3,4,5].map(v=>`<button role="radio" aria-checked="${cur===v}" aria-label="${VAL[v-1]}" data-v="${v}" class="${cur===v?'sel':''}">${face(v,38)}<span>${v}</span></button>`).join('')}</div><div class="pick" aria-live="polite">${cur?VAL[cur-1]:'&nbsp;'}</div><div class="ends"><span>Muito baixo</span><span>Muito bom</span></div>`;
  if(q.type==='level')body=`${title}<div class="lv" role="radiogroup" aria-labelledby="qt">${[1,2,3,4,5].map(v=>`<button role="radio" aria-checked="${cur===v}" aria-label="${q.labs[v-1]}" data-v="${v}" class="${cur===v?'sel':''}">${bars(v)}<span>${v}</span></button>`).join('')}</div><div class="pick" aria-live="polite">${cur?q.labs[cur-1]:'&nbsp;'}</div><div class="ends"><span>${q.lo}</span><span>${q.hi}</span></div>`;
  if(q.type==='opts')body=`${title}<div class="opts">${q.opts.map(o=>`<button class="opt ${cur===o?'sel':''}" data-o="${esc(o)}">${o}${cur===o?ic('check',20):''}</button>`).join('')}</div>`;
  if(q.type==='chips'){const sel=cur||[];body=`${title}<div class="chips" id="chs">${optsFor(q).map(o=>`<button class="chip ${sel.includes(o)?'sel':''}" aria-pressed="${sel.includes(o)}" data-c="${esc(o)}">${o}</button>`).join('')}<button class="chip add" data-add>${ic('plus',16)} Novo</button></div>`;foot=`<button class="btn primary" data-cont>Continuar</button>`}
  if(q.type==='sleep'){const v=F.a.sleep||{bed:days.at(-1).bed,wake:days.at(-1).wake};F.a.sleep=v;body=`<h1 class="title" id="qt">${q.t}</h1><p class="sub" style="margin-top:-14px">Arraste a lua e o sol no anel.</p><div class="dial" style="margin:0 auto" id="sd"><div class="dial-svg"></div><div class="mid"><div class="eyebrow">Você dormiu</div><div class="num" id="sdur"></div></div></div><div class="row between" style="padding:0 8px"><div><div class="eyebrow">Dormiu</div><b id="sbed" style="font:500 1.5rem var(--serif)"></b></div><div style="text-align:right"><div class="eyebrow">Acordou</div><b id="swake" style="font:500 1.5rem var(--serif)"></b></div></div>`;foot=`<button class="btn primary" data-cont>Continuar</button>`}
  if(q.type==='step'){const v=cur??q.def;F.a[q.id]=v;body=`${title}<div class="step"><button data-st="-1" aria-label="Menos"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg></button><div class="v" id="sv" aria-live="polite">${v}</div><button data-st="1" aria-label="Mais">${ic('plus',24)}</button></div>`;foot=`<button class="btn primary" data-cont>Continuar</button>`}
  if(q.type==='time'){const t=cur||q.def;F.a[q.id]=t;body=`${title}<div class="clock"><div class="col"><button data-h="1" aria-label="Mais uma hora">${ic('down',18).replace('<svg','<svg style="transform:rotate(180deg)"')}</button><div class="v" id="th">${pad(t[0])}</div><button data-h="-1" aria-label="Menos uma hora">${ic('down',18)}</button></div><div class="v" style="padding-bottom:6px">:</div><div class="col"><button data-m="1" aria-label="Mais 15 minutos">${ic('down',18).replace('<svg','<svg style="transform:rotate(180deg)"')}</button><div class="v" id="tm">${pad(t[1])}</div><button data-m="-1" aria-label="Menos 15 minutos">${ic('down',18)}</button></div></div>`;foot=`<button class="btn primary" data-cont>Confirmar</button>`}
  setView(`<div class="qhead"><button class="ib" data-bk aria-label="Voltar" style="margin-left:-10px">${ic('left',24)}</button><div class="eyebrow grow" style="text-align:center">${PIL[q.pilar]} · ${F.idx+1}/${L.length}</div><button class="ib" data-x aria-label="Sair e salvar rascunho" style="margin-right:-10px">${ic('x',22)}</button></div><div class="segs" role="progressbar" aria-valuemin="0" aria-valuemax="${L.length}" aria-valuenow="${F.idx}">${seg}</div>
  <div class="qbody" key="${q.id}">${body}</div><div class="qfoot">${foot}<button class="btn ghost" data-skip>Pular</button></div>`,{full:true});
  $('[data-bk]').onclick=()=>{if(F.idx>0){F.idx--;renderQ()}else go('home')};
  $('[data-x]').onclick=()=>{if(F.idx>0){S.draft={...F};toast('Rascunho salvo. Você retoma de onde parou.')}go('home')};
  $('[data-skip]').onclick=next;
  on('.lv [data-v]',el=>{F.a[q.id]=+el.dataset.v;$$('.lv button').forEach(b=>{b.classList.toggle('sel',b===el);b.setAttribute('aria-checked',b===el)});$('.pick').textContent=(q.labs||VAL)[F.a[q.id]-1];setTimeout(next,reduced()?0:260)});
  on('[data-o]',el=>{F.a[q.id]=el.dataset.o;if(q.imp&&el.dataset.o==='Sim'){openEpisode({fromFlow:true,onclose:next});return}$$('.opt').forEach(b=>b.classList.toggle('sel',b===el));setTimeout(next,reduced()?0:200)});
  on('[data-c]',el=>{let s=F.a[q.id]||[];const v=el.dataset.c;s=s.includes(v)?s.filter(x=>x!==v):v==='Nada'?['Nada']:[...s.filter(x=>x!=='Nada'),v];F.a[q.id]=s;$$('[data-c]').forEach(b=>{const o=s.includes(b.dataset.c);b.classList.toggle('sel',o);b.setAttribute('aria-pressed',o)})});
  on('[data-add]',el=>{const w=document.createElement('input');w.placeholder='Novo fator';w.setAttribute('aria-label','Nome do novo fator');w.style.cssText='min-height:44px;border-radius:999px;border:1.5px solid var(--accent);padding:0 16px;background:var(--surface);width:150px';el.replaceWith(w);w.focus();w.onkeydown=e=>{if(e.key==='Enter'&&w.value.trim()){const l=w.value.trim();if(q.src==='subs')S.factors.push({id:Date.now(),kind:'substance',label:l,on:true});else S.tags.push(l);F.a[q.id]=[...(F.a[q.id]||[]).filter(x=>x!=='Nada'),l];renderQ()}}});
  on('[data-cont]',next);
  on('[data-st]',el=>{F.a[q.id]=clamp((F.a[q.id]||0)+ +el.dataset.st,0,12);$('#sv').textContent=F.a[q.id]});
  on('[data-h]',el=>{const t=F.a[q.id];t[0]=(t[0]+ +el.dataset.h+24)%24;$('#th').textContent=pad(t[0])});
  on('[data-m]',el=>{const t=F.a[q.id];t[1]=(t[1]+ +el.dataset.m*15+60)%60;$('#tm').textContent=pad(t[1])});
  if(q.type==='sleep'){const v=F.a.sleep,upd=()=>{$('#sdur').textContent=fmtDur((v.wake+24-v.bed)%24);$('#sbed').textContent=fmtH(v.bed);$('#swake').textContent=fmtH(v.wake)};
    v.opts=()=>({size:250,bed:v.bed,wake:v.wake,label:'Seletor de sono'});bindDial($('#sd').parentNode,v,upd);upd()}
}
function finishFlow(){
  const k=F.k,a=F.a,secs=Math.round((Date.now()-F.t0)/1000);S.done[k]=true;S.draft=null;
  if(a.val||a.en||a.ag)S.tod={val:a.val||S.tod?.val||3,en:a.en||3,ag:a.ag||2};
  const d=days.at(-1),pk=Math.max(d.slots.m.en,d.slots.d.en,d.slots.n.en),vl=Math.min(d.slots.m.en,d.slots.d.en,d.slots.n.en);
  const nm=k==='morning'?'manhã':k==='midday'?'meio do dia':'noite';
  setView(`<div class="done"><svg class="ring-ok" viewBox="0 0 112 112" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="56" cy="56" r="50" stroke="var(--accent)" stroke-width="4" transform="rotate(-90 56 56)"/><path d="M36 58l15 15 26-30" stroke="var(--accent)" stroke-width="5"/></svg>
  <div><h1 class="title-lg">Registro salvo</h1><p class="sub" style="margin-top:8px">Check-in da ${nm} concluído em ${secs} s.<br>Obrigado por cuidar do seu ritmo.</p></div>
  <div class="card flat" style="text-align:left;width:100%"><div class="eyebrow">Seu dia até aqui</div><div class="row between" style="margin-top:8px"><span>Pico de energia</span><b>${lab(EN,pk).toLowerCase()} · à tarde</b></div><div class="row between" style="margin-top:6px"><span>Ponto mais baixo</span><b>${lab(EN,vl).toLowerCase()} · de manhã</b></div></div></div>
  <button class="btn primary" data-ok>Ver meu dia</button><button class="btn ghost" data-wn>${ic('book',18)} Escrever uma nota</button>`,{full:true});
  $('[data-ok]').onclick=()=>go('home');$('[data-wn]').onclick=()=>go('note','new');
}

/* =================================================================
   EPISÓDIO (registro rápido + detalhes + ferramentas do momento)
   ================================================================= */
const BEF=['Cansado','Acelerado','Irritado','Entediado','Sozinho','Em conflito','Ansioso','Estímulo à mão','Sensação de urgência'],SOUGHT=['Validação','Alívio de tensão','Fuga do tédio','Conexão','Excitação','Regular humor ou energia'],OUTC=['Concluí como queria','Interrompi','Não consegui concluir'],AFT=['Alívio','Vazio','Indiferente','Outro'];
const URG=['Leve','Moderada','Forte','Muito forte','Intensa'];
let E=null;
function epHead(t,sub){return`<div class="grab"></div><div class="row between" style="margin-bottom:6px"><div><div class="eyebrow">${sub||'Episódio'}</div><h2 class="title">${t}</h2></div><button class="ib" data-cl aria-label="Fechar" style="margin-right:-8px">${ic('x',22)}</button></div>`}
function openEpisode(o={}){
  E={urg:3,when:0,before:[],sought:null,outcome:null,after:null,note:'',saved:null};
  sheet('',()=>{o.onclose&&o.onclose()});epUrg(o);
}
function epBind(){on('[data-cl]',()=>closeSheet(),$('#layer'))}
function epUrg(o){
  setSheet(`${epHead('Registrar agora')}<p class="sub">Leva poucos segundos. Os detalhes são opcionais e você pode completar depois.</p>
  <div class="sect">Quão forte foi a urgência?</div><div class="lv" role="radiogroup" aria-label="Intensidade da urgência">${[1,2,3,4,5].map(v=>`<button role="radio" aria-checked="${E.urg===v}" data-u="${v}" class="${E.urg===v?'sel':''}" aria-label="${URG[v-1]}">${bars(v)}<span>${v}</span></button>`).join('')}</div><div class="pick" id="up" style="margin-top:8px">${URG[E.urg-1]}</div>
  <div class="sect">Quando</div><div class="seg" role="radiogroup" aria-label="Quando">${['Agora','Há 1 hora','Mais cedo hoje'].map((t,i)=>`<button data-w="${i}" class="${E.when===i?'on':''}">${t}</button>`).join('')}</div>
  <div style="height:18px"></div><button class="btn warm" data-save>Salvar</button><button class="btn" data-det>Adicionar detalhes</button><button class="btn ghost" data-tools>${ic('wind',18)} Só quero respirar um pouco</button>`);
  epBind();const L=$('#layer');
  on('[data-u]',el=>{E.urg=+el.dataset.u;$$('[data-u]',L).forEach(b=>{b.classList.toggle('sel',b===el);b.setAttribute('aria-checked',b===el)});$('#up').textContent=URG[E.urg-1]},L);
  on('[data-w]',el=>{E.when=+el.dataset.w;$$('[data-w]',L).forEach(b=>b.classList.toggle('on',b===el))},L);
  on('[data-save]',()=>epSave(),L);on('[data-det]',()=>epDet(),L);on('[data-tools]',()=>epTools('menu'),L);
}
function epDet(){
  const ch=(k,arr,multi)=>`<div class="chips">${arr.map(o=>{const s=multi?E[k].includes(o):E[k]===o;return`<button class="chip sm ${s?'sel':''}" data-k="${k}" data-v="${esc(o)}" aria-pressed="${s}">${o}</button>`}).join('')}${multi?`<button class="chip sm add" data-nf>${ic('plus',14)} Fator</button>`:''}</div>`;
  setSheet(`${epHead('Detalhes','Episódio')}<p class="sub">Tudo opcional. Escolha só o que fizer sentido agora.</p>
  <div class="sect">Como eu estava antes</div>${ch('before',[...BEF,...S.factors.filter(f=>f.kind==='trigger'&&f.on).map(f=>f.label)],true)}
  <div class="sect">O que eu buscava</div>${ch('sought',SOUGHT)}
  <div class="sect">Como terminou</div>${ch('outcome',OUTC)}
  <div class="sect">Depois</div>${ch('after',AFT)}
  <div style="height:16px"></div><button class="btn warm" data-save>Salvar episódio</button><p class="note" style="text-align:center;margin-top:10px">Para escrever mais, use o Caderno.</p>`);
  epBind();const L=$('#layer');
  on('[data-k]',el=>{const k=el.dataset.k,v=el.dataset.v;if(Array.isArray(E[k]))E[k]=E[k].includes(v)?E[k].filter(x=>x!==v):[...E[k],v];else E[k]=E[k]===v?null:v;epDet()},L);
  on('[data-nf]',()=>{const l=prompt('Novo fator (fica só no seu aparelho):');if(l){S.factors.push({id:Date.now(),kind:'trigger',label:l,on:true});E.before.push(l);epDet()}},L);
  on('[data-save]',()=>epSave(),L);
}
function epSave(){
  const d=days.at(-1),h=new Date().getHours()-(E.when===1?1:0),ev={day:d.i,date:d.date,hour:E.when===2?15:h,urg:E.urg,before:[...E.before],sought:E.sought||'Não informado',outcome:E.outcome||'Não informado',after:E.after||'Não informado'};
  d.eps.push(ev);episodes.push(ev);E.saved=ev;
  setSheet(`${epHead('Episódio salvo','Registrado')}<div class="card tint" style="margin-bottom:14px"><div class="row"><span class="li" style="width:auto;padding:0;min-height:0"><span class="bub">${ic('check',20)}</span></span><div><b>Tudo certo.</b><div class="sub">Registrar já é um passo. Sem julgamento.</div></div></div></div>
  <div class="eyebrow" style="margin-bottom:8px">Se quiser, um momento para você</div>
  <div class="list"><button class="li" data-t="breath"><span class="bub">${ic('wind',20)}</span><span class="grow"><b>Respirar por 1 minuto</b><small>Guiado, no seu ritmo</small></span>${ic('right',18)}</button><button class="li" data-t="timer"><span class="bub n">${ic('timer',20)}</span><span class="grow"><b>Deixar o impulso passar</b><small>10 minutos, com contagem</small></span>${ic('right',18)}</button><button class="li" data-t="list"><span class="bub y">${ic('list',20)}</span><span class="grow"><b>Minha lista do que ajuda</b><small>${S.coping.length} itens seus</small></span>${ic('right',18)}</button><button class="li" data-t="support"><span class="bub s">${ic('heart',20)}</span><span class="grow"><b>Contato de apoio</b><small>${esc(S.support.name)}</small></span>${ic('right',18)}</button><button class="li" data-t="write"><span class="bub">${ic('book',20)}</span><span class="grow"><b>Escrever sobre isso</b><small>No seu caderno, sem pressa</small></span>${ic('right',18)}</button></div>
  <div style="height:14px"></div><button class="btn ghost" data-undo>Desfazer</button><button class="btn" data-cl2>Concluir</button>`);
  epBind();const L=$('#layer');
  on('[data-t]',el=>el.dataset.t==='write'?(closeSheet(true),go('note','new')):epTools(el.dataset.t),L);on('[data-cl2]',()=>closeSheet(),L);
  on('[data-undo]',()=>{d.eps=d.eps.filter(x=>x!==ev);const i=episodes.indexOf(ev);if(i>=0)episodes.splice(i,1);closeSheet();toast('Episódio desfeito.')},L);
}
function epTools(k){
  const back=`<button class="btn ghost" data-bk2>Voltar</button>`;let b='';
  if(k==='menu'){setSheet(`${epHead('Um momento','Para você')}<div class="list"><button class="li" data-t="breath"><span class="bub">${ic('wind',20)}</span><span class="grow"><b>Respirar por 1 minuto</b></span>${ic('right',18)}</button><button class="li" data-t="timer"><span class="bub n">${ic('timer',20)}</span><span class="grow"><b>Deixar o impulso passar</b></span>${ic('right',18)}</button><button class="li" data-t="list"><span class="bub y">${ic('list',20)}</span><span class="grow"><b>Minha lista do que ajuda</b></span>${ic('right',18)}</button><button class="li" data-t="support"><span class="bub s">${ic('heart',20)}</span><span class="grow"><b>Contato de apoio</b></span>${ic('right',18)}</button></div><div style="height:12px"></div>${back}`);epBind();on('[data-t]',el=>epTools(el.dataset.t),$('#layer'));on('[data-bk2]',()=>epUrg({}),$('#layer'));return}
  if(k==='breath')b=`${epHead('Respirar','1 minuto')}<div class="breath" aria-label="Círculo de respiração: expande ao inspirar e contrai ao soltar"><i></i><span id="bt">Inspire</span></div><p class="sub" style="text-align:center">Inspire pelo nariz e solte devagar.</p>`;
  if(k==='timer')b=`${epHead('Deixar passar','10 minutos')}<div class="tring"><svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" fill="none" stroke="var(--line)" stroke-width="10"/><circle id="tr" cx="100" cy="100" r="88" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="553" stroke-dashoffset="0" transform="rotate(-90 100 100)" style="transition:stroke-dashoffset 1s linear"/></svg><div class="t" id="tt" aria-live="off">10:00</div></div><p class="sub" style="text-align:center">Impulsos costumam subir, chegar ao pico e descer. Você só precisa observar.</p><button class="btn primary" data-go-t>Começar</button>`;
  if(k==='list')b=`${epHead('Minha lista','O que costuma ajudar')}<div class="list">${S.coping.map(c=>`<div class="li"><span class="bub y">${ic('check',18)}</span><span class="grow">${esc(c)}</span></div>`).join('')}</div><p class="note" style="margin-top:10px">Escrita por você, em Ajustes. O ${brand()} não sugere condutas.</p>`;
  if(k==='support')b=`${epHead('Contato de apoio','Pessoa de confiança')}<div class="card"><div class="row"><span class="li" style="width:auto;padding:0;min-height:0"><span class="bub s">${ic('heart',20)}</span></span><div><b>${esc(S.support.name)}</b><div class="sub">${esc(S.support.phone)}</div></div></div></div><div style="height:12px"></div><a class="btn warm" href="tel:" style="text-decoration:none">${ic('phone',18)} Ligar</a><div class="banner" style="margin-top:14px">${ic('info',20)}<span>Em sofrimento intenso, o CVV atende 24 h pelo <b>188</b>, gratuito.</span></div>`;
  setSheet(b+back);epBind();const L=$('#layer');on('[data-bk2]',()=>epTools('menu'),L);
  if(k==='breath'){const bt=$('#bt');const ph=['Inspire','Segure','Solte','Solte'];let i=0;const tick=()=>{bt.textContent=['Inspire','Solte'][i%2];i++};tick();S._t=setInterval(tick,reduced()?5000:5000)}
  if(k==='timer'){let left=600,run=false;const btn=$('[data-go-t]',L),upd=()=>{$('#tt').textContent=`${pad(Math.floor(left/60))}:${pad(left%60)}`;$('#tr').style.strokeDashoffset=553*(1-left/600)};btn.onclick=()=>{if(run){clearInterval(S._t);run=false;btn.textContent='Continuar';return}run=true;btn.textContent='Pausar';S._t=setInterval(()=>{left--;upd();if(left<=0){clearInterval(S._t);btn.textContent='Concluído';$('#tt').textContent='00:00'}},1000)}}
}

/* =================================================================
   TRILHO DO PROTÓTIPO (navegação de revisão)
   ================================================================= */
function buildRail(){
  const rail=$('#rail');
  const items=[['Primeiros passos',[['Introdução',()=>go('onboarding',0)],['Privacidade',()=>go('consent')],['Ajuste inicial',()=>go('setup')],['Bloqueio por PIN',()=>go('lock')]]],
   ['Dia a dia',[['Hoje',()=>go('home')],['Check-in da manhã',()=>startFlow('morning')],['Check-in do meio do dia',()=>startFlow('midday')],['Check-in da noite',()=>startFlow('evening')],['Registrar episódio',()=>{go('home');setTimeout(()=>openEpisode(),60)}],['Ferramentas do momento',()=>{go('home');setTimeout(()=>{openEpisode();setTimeout(()=>epTools('menu'),30)},60)}],['Caderno',()=>go('notes')]]],
   ['Análise',[['Tendências',()=>go('trends')],['Padrões · Episódios',()=>go('patterns','ep')],['Padrões · Explorar',()=>go('patterns','ex')],['Histórico',()=>go('history')],['Resumo para consulta',()=>go('summary')]]],
   ['Ajustes',[['Ajustes',()=>go('settings')],['Meus fatores',()=>go('sub','factors')],['Privacidade',()=>go('sub','privacy')],['Modo Pausa',()=>go('pause')]]]];
  const tg=(id,l,v)=>`<div class="tg"><span>${l}</span><button class="sw" id="${id}" role="switch" aria-checked="${v}" aria-label="${l}"></button></div>`;
  rail.innerHTML=`<h1>Ritmo</h1><p>Protótipo navegável. Dados fictícios, nada é gravado.</p>${items.map(([h,l])=>`<h2>${h}</h2>${l.map(([t],i)=>`<button class="rb" data-r="${h}|${i}">${t}</button>`).join('')}`).join('')}
  <h2>Variações</h2>${tg('t-dark','Tema escuro',S.theme==='dark')}${tg('t-full','Modo Completo',S.mode==='completo')}${tg('t-low','Poucos dados (12 dias)',S.lowData)}${tg('t-disc','Modo discreto',S.discreet)}${tg('t-mot','Animações',S.motion)}`;
  $$('[data-r]',rail).forEach(b=>{const[h,i]=b.dataset.r.split('|');b.onclick=()=>{items.find(x=>x[0]===h)[1][+i][1]();rail.classList.remove('open')}});
  const set=(id,fn)=>$('#'+id,rail).onclick=e=>{const el=e.currentTarget,v=el.getAttribute('aria-checked')!=='true';el.setAttribute('aria-checked',v);fn(v);applyTheme();go(S.route,S.args,{instant:true})};
  set('t-dark',v=>S.theme=v?'dark':'light');set('t-full',v=>S.mode=v?'completo':'essencial');set('t-low',v=>S.lowData=v);set('t-disc',v=>S.discreet=v);set('t-mot',v=>S.motion=v);
  $('#railbtn').onclick=()=>rail.classList.toggle('open');
}

buildSide();
window.APP={wide,S,R,go,setView,hdr,sheet,setSheet,closeSheet,toast,on,$,$$,data,brand,lab,VAL,EN,AG,openEpisode,startFlow,applyTheme,buildRail,reduced,dateLong};
})();
