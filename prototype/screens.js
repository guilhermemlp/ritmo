/* Telas de análise e ajustes: Tendências, Padrões, Histórico, Resumo, Ajustes, Pausa. */
(function(){
const {S,R,go,setView,hdr,toast,on,$,$$,data,brand,lab,VAL,EN,AG,applyTheme,dateLong}=APP;
const {days,episodes,N,mean,sd,baseline,explore,deviations,EXPOSURES,OUTCOMES,BEFORE,SOUGHT,pad}=RD;
const {ic,esc,fmtH,fmtDur,nf,clamp,ramp,trend,scrub,sleepChart,spark}=UI;
const dm=d=>`${pad(d.dt.getDate())}/${pad(d.dt.getMonth()+1)}`;
const corr=(a,b)=>{const ma=mean(a),mb=mean(b);let n=0,da=0,db=0;a.forEach((v,i)=>{n+=(v-ma)*(b[i]-mb);da+=(v-ma)**2;db+=(b[i]-mb)**2});return n/Math.sqrt(da*db||1)};
const lc=s=>s.charAt(0).toLowerCase()+s.slice(1);
const inRange=list=>episodes.filter(e=>e.day>=N-list.length);
const BUCK=[['Madrugada',0,5],['Manhã',6,11],['Tarde',12,17],['Noite',18,23]];
const bucket=h=>BUCK.find(b=>h>=b[1]&&h<=b[2])[0];

function findings(list){
  const out=[];
  Object.keys(EXPOSURES).forEach(e=>Object.keys(OUTCOMES).forEach(o=>[0,1,2].forEach(l=>{
    const r=explore(e,o,l,list);if(r.nWith<5||r.nWithout<5)return;
    const sdv=sd(list.map(OUTCOMES[o].get))||1;out.push({e,o,l,r,eff:r.diff/sdv});
  })));
  return out.sort((a,b)=>Math.abs(b.eff)-Math.abs(a.eff));
}
const LAGP=['Nos dias com','No dia seguinte a','Dois dias depois de'];
const sentence=(e,o,l,r)=>{const ep=o==='ep',f=v=>`<b>${nf(v,ep?0:1)}${ep?'%':''}</b>`;
  return`${LAGP[l]} <b>${lc(EXPOSURES[e].label)}</b> (${r.nWith} dias), ${ep?'houve episódio em':'a '+lc(OUTCOMES[o].label)+' média foi'} ${f(r.withM)}${ep?' dos dias':''}; nos outros ${r.nWithout} dias, ${f(r.withoutM)}.`};

/* =================================================================
   TENDÊNCIAS
   ================================================================= */
const T={range:30,m:'en'};
const MET={en:['Energia','var(--sun)','en'],val:['Humor','var(--accent)','val'],ag:['Agitação','var(--night)','ag'],anx:['Ansiedade','var(--sand)',null]};
R.trends=()=>{
  const full=data(),list=full.slice(-T.range),off=full.length-list.length,n=list.length,wd=APP.wide(),W=wd?720:346,Hh=wd?250:176;
  let chart,legend,series;
  if(T.m==='all'){
    const s=[['val','var(--accent)',null],['en','var(--sun)','7 6'],['ag','var(--night)','2 6']];
    chart=trend({n,w:W,h:Hh,label:'Humor, energia e agitação no período',xl:i=>dm(list[i]),series:s.map(([k,c,d])=>({vals:list.map(x=>x[k]),color:c,dash:d}))});
    legend=`<span><i style="border-color:var(--accent)"></i>Humor</span><span><i style="border-color:var(--sun);border-top-style:dashed"></i>Energia</span><span><i style="border-color:var(--night);border-top-style:dotted"></i>Agitação</span>`;series=list.map(x=>x.val);
  }else{
    const [nm,col,sk]=MET[T.m],vals=full.map(x=>x[T.m]),b=full.map((_,i)=>baseline(vals,i)).slice(off),dev=deviations(T.m,full);
    const runs=dev.runs.map(([a,z])=>[a-off,z-off]).filter(([a,z])=>z>=0).map(([a,z])=>[Math.max(0,a),z]);
    chart=trend({n,w:W,h:Hh,label:`${nm} no período`,xl:i=>dm(list[i]),series:[{vals:list.map(x=>x[T.m]),color:col}],base:b.every(v=>!isNaN(v))?[b.map(v=>v-.8),b.map(v=>v+.8)]:null,runs,
      band:sk?[list.map(x=>Math.min(x.slots.m[sk],x.slots.d[sk],x.slots.n[sk])),list.map(x=>Math.max(x.slots.m[sk],x.slots.d[sk],x.slots.n[sk]))]:null});
    legend=`<span><i style="border-color:${col}"></i>${nm}</span>${sk?`<span><i style="border-color:${col};opacity:.35;border-top-width:8px"></i>Do ponto mais baixo ao mais alto do dia</span>`:''}<span><i style="border-color:var(--accent);opacity:.3;border-top-width:8px"></i>Sua faixa habitual</span>`;series=list.map(x=>x[T.m]);
  }
  const avg=mean(series),idle=`<span class="muted">Média no período</span><b>${nf(avg)}</b>`;
  const full60=data(),dEn=deviations('en',full60),runTxt=dEn.runs.length?dEn.runs.map(([a,z,s])=>`${dm(full60[a])} a ${dm(full60[z])} (${z-a+1} dias, ${s>0?'acima':'abaixo'})`).join('; '):'nenhuma';
  const sdBed=sd(list.map(x=>x.bed<12?x.bed+24:x.bed))*60,shortN=list.filter(x=>x.short).length;
  const eps=inRange(list),dn=list.filter(x=>x.done==='Sim').length,mp=Math.round((1-list.filter(x=>x.medLate).length/n)*100),cEA=corr(list.map(x=>x.en),list.map(x=>x.ag));
  setView(`<div class="hdr"><div class="eyebrow">Tendências</div></div><h1 class="title-lg">Seu ritmo<br>ao longo do tempo</h1>
  <div class="seg" style="margin:18px 0 12px" role="tablist">${[[7,'Semana'],[30,'Mês'],[60,'60 dias']].map(([v,t])=>`<button data-r="${v}" class="${T.range===v?'on':''}">${t}</button>`).join('')}</div>
  <div class="chips" style="margin-bottom:12px">${Object.entries(MET).map(([k,v])=>`<button class="chip sm ${T.m===k?'sel':''}" data-m="${k}">${v[0]}</button>`).join('')}<button class="chip sm ${T.m==='all'?'sel':''}" data-m="all">Todos</button></div>
  <div class="card" id="tc"><div class="readout" aria-live="polite">${idle}</div>${chart}<div class="legend" style="margin-top:10px">${legend}</div><p class="note" style="margin-top:8px">Toque ou arraste no gráfico para ver cada dia.</p></div>
  <div class="mason"><div class="sec"><h2>Sustentado ou pontual?</h2></div>
  <div class="card"><div class="row" style="align-items:flex-start"><span class="li" style="width:auto;padding:0;min-height:0"><span class="bub y">${ic('layers',20)}</span></span><div><div class="row" style="gap:8px"><b>Energia</b>${dEn.runs.length?'<span class="badge y">Sustentado</span>':''}<span class="badge">${dEn.single.length} pontuais</span></div>
   <p class="sub" style="margin-top:6px">Sequências de 4 dias ou mais fora da sua faixa habitual: <b>${runTxt}</b>.</p><p class="sub" style="margin-top:6px">Fora delas, houve ${dEn.single.length} oscilações isoladas, ${dEn.withEvent} ligadas a um evento estressante.</p></div></div></div>
  <div class="sec"><h2>Sono</h2></div>
  <div class="card"><div class="row between"><div><div class="num">±${Math.round(sdBed)} min</div><div class="muted">variação da hora de dormir</div></div><span class="badge n">${shortN} noites &lt; 6 h 30</span></div>${sleepChart(list,wd?520:346,wd?210:170)}<div class="legend" style="margin-top:6px"><span><i style="border-color:var(--night)"></i>Dormir → acordar</span><span><i style="border-color:var(--night);border-top-style:dashed"></i>Horário habitual</span></div></div>
  <div class="sec"><h2>Pensamentos</h2></div>
  <div class="card">${trend({n,w:wd?520:346,h:wd?210:176,label:'Velocidade dos pensamentos e mente presa',xl:i=>dm(list[i]),series:[{vals:list.map(x=>x.speed),color:'var(--accent)'},{vals:list.map(x=>x.rum),color:'var(--night)',dash:'7 6'}]})}<div class="legend" style="margin-top:6px"><span><i style="border-color:var(--accent)"></i>Velocidade</span><span><i style="border-color:var(--night);border-top-style:dashed"></i>Mente presa</span></div></div>
  </div><div class="sec"><h2>Em números</h2></div>
  <div class="metrics">
   <div class="card"><div class="eyebrow">Conclusão</div><div class="num" style="margin:8px 0 4px">${Math.round(dn/n*100)}%</div><p class="muted">cumpriu o essencial em ${dn} de ${n} dias</p></div>
   <div class="card"><div class="eyebrow">Episódios</div><div class="num" style="margin:8px 0 4px">${eps.length}</div><p class="muted">em ${new Set(eps.map(e=>e.day)).size} dias do período</p></div>
   <div class="card"><div class="eyebrow">Medicação</div><div class="num" style="margin:8px 0 4px">${mp}%</div><p class="muted">no horário combinado</p></div>
   <div class="card"><div class="eyebrow">Energia × agitação</div><div class="num" style="margin:8px 0 4px;font-size:1.3rem">${cEA>.5?'Andam juntas':cEA<-.3?'Opostas':'Variam separadas'}</div><p class="muted">relação no período</p></div></div>
  <p class="note" style="margin-top:14px;text-align:center">Descrições do que foi registrado. Não são diagnóstico.</p>`,{tabs:'trends'});
  on('[data-r]',el=>{T.range=+el.dataset.r;go('trends',null,{instant:true})});on('[data-m]',el=>{T.m=el.dataset.m;go('trends',null,{instant:true})});
  scrub($('#tc'),series,i=>`<span class="muted">${dm(list[i])}</span><b>${nf(series[i])}</b>`,idle);
};

/* =================================================================
   PADRÕES (Episódios | Explorar)
   ================================================================= */
const X={e:'short',o:'en',l:1};
R.patterns=(tab)=>{
  const t=tab||S.pt||'ep';S.pt=t;
  setView(`<div class="hdr"><div class="eyebrow">Padrões</div></div><h1 class="title-lg">O que se repete</h1>
  <div class="seg" style="margin:18px 0 14px"><button data-t="ep" class="${t==='ep'?'on':''}">Episódios</button><button data-t="ex" class="${t==='ex'?'on':''}">Explorar</button></div><div id="pn"></div>`,{tabs:'patterns'});
  on('[data-t]',el=>go('patterns',el.dataset.t,{instant:true}));
  t==='ep'?panelEp($('#pn')):panelEx($('#pn'));
};
function gate(need,have,unit,what){
  return`<div class="card tint"><div class="eyebrow">Ainda juntando dados</div><h2 class="title" style="margin:8px 0">${have} de ${need} ${unit}</h2><div class="bar" style="margin:10px 0"><i style="width:${Math.min(100,have/need*100)}%"></i></div><p class="sub">${what} Com poucos dias, qualquer comparação seria só ruído.</p></div>`;
}
function panelEp(root){
  const list=data(),eps=inRange(list),n=eps.length;
  if(n<5){root.innerHTML=gate(5,n,'episódios','Os padrões de episódios aparecem a partir de 5 registros.');return}
  const hrs={};eps.forEach(e=>{const b=bucket(e.hour);hrs[b]=(hrs[b]||0)+1});const topH=Object.entries(hrs).sort((a,b)=>b[1]-a[1])[0];
  const cnt={};eps.forEach(e=>e.before.forEach(b=>cnt[b]=(cnt[b]||0)+1));const bf=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const shortPrev=eps.filter(e=>e.day>0&&days[e.day-1].short).length/n*100,shortAll=days.filter((d,i)=>i>0&&days[i-1].short).length/(N-1)*100;
  const st=e=>{const en=days[e.day].en;return en<2.8?0:en>3.6?2:1};const rows=SOUGHT.filter(s=>eps.some(e=>e.sought===s)||false);
  const mx=Math.max(1,...rows.flatMap(s=>[0,1,2].map(c=>eps.filter(e=>e.sought===s&&st(e)===c).length)));
  const oc=['Concluí como queria','Interrompi','Não consegui concluir'].map(o=>[o,eps.filter(e=>e.outcome===o).length]);
  const val=eps.filter(e=>e.sought==='Validação'),valNo=val.filter(e=>e.outcome==='Não consegui concluir').length,oth=eps.filter(e=>e.sought!=='Validação'&&e.sought!=='Não informado'),othNo=oth.filter(e=>e.outcome==='Não consegui concluir').length;
  const gaps=eps.map(e=>e.day).sort((a,b)=>a-b).map((d,i,a)=>i?d-a[i-1]:null).filter(v=>v!==null);
  root.innerHTML=`<div class="metrics"><div class="card"><div class="eyebrow">Episódios</div><div class="num" style="margin:8px 0 2px">${n}</div><p class="muted">${list.length} dias</p></div><div class="card"><div class="eyebrow">Urgência média</div><div class="num" style="margin:8px 0 2px">${nf(mean(eps.map(e=>e.urg)))}</div><p class="muted">de 5</p></div></div>
  <div class="card night" style="margin-top:12px"><div class="eyebrow">Horário mais comum</div><div class="row between" style="margin-top:6px"><b style="font:500 1.5rem var(--serif)">${topH[0]}</b><span class="muted">${topH[1]} de ${n} episódios</span></div></div>
  <div class="sec"><h2>O que vinha antes</h2></div><div class="card">${bf.map(([k,v])=>`<div style="margin:10px 0"><div class="row between"><span>${k}</span><span class="muted">${Math.round(v/n*100)}% dos episódios</span></div><div class="bar" style="margin-top:6px"><i style="width:${v/n*100}%"></i></div></div>`).join('')}
   <div class="banner" style="margin-top:12px">${ic('info',20)}<span>Sono curto no dia anterior: <b>${Math.round(shortPrev)}%</b> dos episódios, contra <b>${Math.round(shortAll)}%</b> de todos os dias.</span></div></div>
  <div class="sec"><h2>O que eu buscava × energia do dia</h2></div><div class="card"><div class="hm"><span></span><span class="h">Baixa</span><span class="h">Média</span><span class="h">Alta</span>${rows.map(s=>`<span style="font-weight:600">${s}</span>${[0,1,2].map(c=>{const k=eps.filter(e=>e.sought===s&&st(e)===c).length;return`<div class="c" style="${k?`background:color-mix(in srgb,var(--sand) ${20+k/mx*65}%,transparent);color:var(--ink)`:''}">${k||''}</div>`}).join('')}`).join('')}</div>
   <p class="note" style="margin-top:10px">Se a função muda conforme o estado, as linhas se concentram em colunas diferentes.</p></div>
  <div class="sec"><h2>Como terminaram</h2></div><div class="card"><div style="display:flex;height:16px;border-radius:8px;overflow:hidden;gap:2px">${oc.map(([o,k],i)=>`<i style="flex:${k||.001};background:${['var(--accent)','var(--sun)','var(--sand)'][i]}"></i>`).join('')}</div><div class="legend" style="margin-top:10px">${oc.map(([o,k],i)=>`<span><i style="border-color:${['var(--accent)','var(--sun)','var(--sand)'][i]};border-top-width:8px"></i>${o} · ${k}</span>`).join('')}</div>
   ${val.length?`<p class="sub" style="margin-top:12px">Em busca de <b>validação</b>, ${valNo} de ${val.length} não chegaram a concluir; nos demais, ${othNo} de ${oth.length}.</p>`:''}</div>
  ${S.interval?`<div class="card flat" style="margin-top:12px"><div class="eyebrow">Intervalo entre episódios</div><p class="sub" style="margin-top:6px">Mediana de ${Math.round(mean(gaps))} dias entre um e outro. Descrição, não meta.</p></div>`:''}
  <p class="note" style="margin:14px 0;text-align:center">Descrições do que foi registrado. Coincidência não é causa.</p>`;
}
function panelEx(root){
  const list=data();
  if(list.length<21){root.innerHTML=gate(21,list.length,'dias','O Explorar compara dias com e sem cada situação.');return}
  const r=explore(X.e,X.o,X.l,list),isEp=X.o==='ep',mx=isEp?100:5,top=findings(list).slice(0,3);
  const chip=(k,v,cur,lbl)=>`<button class="chip sm ${cur===k?'sel':''}" data-${v}="${k}">${lbl}</button>`;
  root.innerHTML=`<div class="sect" style="margin-top:0">Quando houve</div><div class="chips">${Object.entries(EXPOSURES).map(([k,e])=>chip(k,'e',X.e,e.label)).join('')}</div>
  <div class="sect">O que observar</div><div class="chips">${Object.entries(OUTCOMES).map(([k,o])=>chip(k,'o',X.o,o.label)).join('')}</div>
  <div class="sect">Quando olhar</div><div class="seg">${['No mesmo dia','No dia seguinte','2 dias depois'].map((t,i)=>`<button data-l="${i}" class="${X.l===i?'on':''}">${t}</button>`).join('')}</div>
  <div class="card" style="margin-top:16px"><div class="eyebrow">Resultado</div>
   ${[['Com',r.withM,r.nWith,'var(--accent)'],['Sem',r.withoutM,r.nWithout,'var(--line2)']].map(([t,v,k,c])=>`<div style="margin:14px 0"><div class="row between"><b>${t} ${lc(EXPOSURES[X.e].label)}</b><span class="num" style="font-size:1.4rem">${nf(v,isEp?0:1)}${isEp?'%':''}</span></div><div class="bar" style="margin:8px 0 4px"><i style="width:${clamp(v/mx*100,2,100)}%;background:${c}"></i></div><span class="muted">${k} dias</span></div>`).join('')}
   <p class="sub">${sentence(X.e,X.o,X.l,r)}</p>${(r.nWith<5||r.nWithout<5)?`<div class="banner" style="margin-top:10px">${ic('info',20)}<span>Poucos dias em um dos grupos. Leia com cautela.</span></div>`:''}</div>
  <div class="sec"><h2>Combinações que mais se destacaram</h2></div><div class="list">${top.map((f,i)=>`<button class="li" data-f="${i}"><span class="bub ${i?'n':'y'}">${ic('compass',18)}</span><span class="grow"><b>${EXPOSURES[f.e].label}</b><small>${OUTCOMES[f.o].label.toLowerCase()} · ${['mesmo dia','dia seguinte','2 dias depois'][f.l]} · ${f.eff>0?'mais':'menos'}</small></span>${ic('right',18)}</button>`).join('')}</div>
  <p class="note" style="margin:14px 0;text-align:center">“Coincidiu com” não é “causou”. Com poucos dias, padrões podem ser acaso.</p>`;
  on('[data-e]',el=>{X.e=el.dataset.e;panelEx(root)},root);on('[data-o]',el=>{X.o=el.dataset.o;panelEx(root)},root);on('[data-l]',el=>{X.l=+el.dataset.l;panelEx(root)},root);
  on('[data-f]',el=>{const f=top[+el.dataset.f];X.e=f.e;X.o=f.o;X.l=f.l;panelEx(root)},root);
}

/* =================================================================
   HISTÓRICO
   ================================================================= */
const H={m:'en',f:new Set()};
R.history=()=>{
  const list=data(),last=list.slice(-35),pre=(last[0].dt.getDay()+6)%7,k=H.m;
  const flt=d=>(!H.f.has('ep')||d.eps.length)&&(!H.f.has('st')||d.stress)&&(!H.f.has('md')||d.medLate)&&(!H.f.has('sh')||d.short);
  const rows=list.slice().reverse().filter(flt).slice(0,14);
  setView(`<div class="hdr"><div class="eyebrow">Histórico</div></div><h1 class="title-lg">Seus dias</h1>
  <div style="margin-top:16px">${seg2('h')}</div>
  <div class="seg" style="margin:0 0 12px"><button data-k="en" class="${k==='en'?'on':''}">Energia</button><button data-k="val" class="${k==='val'?'on':''}">Humor</button><button data-k="ag" class="${k==='ag'?'on':''}">Agitação</button></div>
  <div class="cols2"><div><div class="card"><div class="cal" role="grid" aria-label="Calendário dos últimos dias">${['S','T','Q','Q','S','S','D'].map(w=>`<span class="wd">${w}</span>`).join('')}${'<span class="empty"></span>'.repeat(pre)}${last.map(d=>`<button style="background:${ramp(d[k])};color:${Math.round(d[k])>=(S.theme==='dark'?4:5)?'var(--accent-ink)':'var(--ink)'}" data-d="${d.i}" class="${d.i===N-1?'today':''}" aria-label="${dateLong(d.dt)}: ${lab(k==='val'?VAL:k==='en'?EN:AG,d[k]).toLowerCase()}${d.eps.length?', com episódio':''}">${d.dt.getDate()}${d.eps.length?'<i></i>':''}</button>`).join('')}</div>
   <div class="row between" style="margin-top:12px"><span class="muted">Menos</span><div style="display:flex;gap:3px">${[1,2,3,4,5].map(v=>`<i style="width:22px;height:8px;border-radius:4px;background:${ramp(v)}"></i>`).join('')}</div><span class="muted">Mais</span></div><p class="note" style="margin-top:8px"><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--sand);margin-right:6px"></span>Ponto marca dia com episódio. Escala neutra: mais alto não é melhor nem pior.</p></div>
  </div><div><div class="sec"><h2>Lista</h2><a data-csv>Exportar CSV</a></div>
  <div class="chips" style="margin-bottom:6px">${[['ep','Episódio'],['st','Estressor'],['sh','Sono curto'],['md','Medicação atrasada']].map(([a,b])=>`<button class="chip sm ${H.f.has(a)?'sel':''}" data-f="${a}" aria-pressed="${H.f.has(a)}">${b}</button>`).join('')}</div>
  <div>${rows.length?rows.map(d=>`<button class="dayrow" data-d="${d.i}"><div style="width:46px;text-align:center"><div style="font:500 1.4rem var(--serif)">${d.dt.getDate()}</div><div class="muted" style="text-transform:uppercase;font-size:.62rem;letter-spacing:.1em">${d.dt.toLocaleDateString('pt-BR',{weekday:'short'}).replace('.','')}</div></div><div class="grow"><div class="mini" aria-hidden="true">${['m','d','n'].map(s=>`<i style="height:${6+d.slots[s].en*4}px"></i>`).join('')}</div><div class="muted" style="margin-top:4px">${fmtDur(d.dur)} de sono${d.stress?' · estressor':''}</div></div>${d.eps.length?'<span class="badge s">episódio</span>':''}${ic('right',18)}</button>`).join(''):'<p class="sub" style="padding:16px 4px">Nenhum dia com esses filtros.</p>'}</div></div></div>`,{tabs:'history'});
  on('[data-vw]',el=>el.dataset.vw==='n'&&go('notes',null,{instant:true}));
  on('[data-k]',el=>{H.m=el.dataset.k;go('history',null,{instant:true})});
  on('[data-f]',el=>{const f=el.dataset.f;H.f.has(f)?H.f.delete(f):H.f.add(f);go('history',null,{instant:true})});
  on('[data-d]',el=>go('day',+el.dataset.d));on('[data-csv]',()=>toast('Protótipo: aqui baixaria o ritmo.csv.'));
};
R.day=i=>{
  const d=days[i],L=(a,v)=>lab(a,v);
  const slot=(t,s)=>`<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)"><b>${t}</b><span class="muted">Humor ${nf(s.val,0)} · Energia ${nf(s.en,0)} · Agitação ${nf(s.ag,0)}</span></div>`;
  setView(`${hdr('Dia',true)}<h1 class="title-lg">${dateLong(d.dt).replace(/^./,c=>c.toUpperCase())}</h1>
  <div class="card night" style="margin-top:16px"><div class="eyebrow">Sono</div><div class="row between" style="margin-top:6px"><b style="font:500 1.5rem var(--serif)">${fmtDur(d.dur)}</b><span class="muted">${fmtH(d.bed)} → ${fmtH(d.wake)} · ${d.awk} despertares</span></div></div>
  <div class="card" style="margin-top:12px"><div class="eyebrow" style="margin-bottom:4px">Humor, energia e agitação</div>${slot('Manhã',d.slots.m)}${slot('Meio do dia',d.slots.d)}${slot('Noite',d.slots.n)}<p class="sub" style="margin-top:10px">Ansiedade ${L(['Nenhuma','Pouca','Moderada','Bastante','Muita'],d.anx).toLowerCase()}.</p></div>
  <div class="card" style="margin-top:12px"><div class="eyebrow">Pensamentos e rotina</div><p class="sub" style="margin-top:6px">Velocidade ${L(['bem lentos','lentos','no ritmo','rápidos','muito rápidos'],d.speed)} · mente presa ${L(['nada','pouco','um pouco','bastante','muito'],d.rum)}.<br>Cumpriu o essencial: ${d.done}. ${d.caf} cafés (último às ${d.lastCaf} h). ${d.ex?'Fez exercício.':'Sem exercício.'} ${d.stress?'Houve evento estressante.':''}</p></div>
  ${d.eps.length?`<div class="sec"><h2>Episódios</h2></div>${d.eps.map(e=>`<div class="card warm" style="margin-bottom:10px"><div class="row between"><b>${pad(e.hour)}:00 · urgência ${e.urg}/5</b><span class="badge s">${e.outcome}</span></div><p class="sub" style="margin-top:6px">Antes: ${e.before.join(', ')||'não informado'}.<br>Buscava: ${e.sought}. Depois: ${e.after}.</p></div>`).join('')}`:''}
  ${(()=>{const ns=S.notes.filter(x=>sameDay(x.date,d.dt));return ns.length?`<div class="sec"><h2>Caderno</h2></div>${ns.map(x=>noteCard(x)).join('')}`:''})()}
  <div style="height:14px"></div><button class="btn" data-edit>${ic('edit',18)} Editar respostas</button><button class="btn ghost" data-wn>${ic('book',18)} Escrever uma nota</button>`);
  $('[data-back]').onclick=()=>go('history');on('[data-n]',el=>go('note',+el.dataset.n));on('[data-wn]',()=>go('note','new'));on('[data-edit]',()=>toast('Protótipo: abriria o check-in com as respostas deste dia.'));
};

/* =================================================================
   RESUMO PARA CONSULTA (PDF gerado no aparelho)
   ================================================================= */
const SM={p:30,sec:{m:true,s:true,e:true,q:true}};
R.summary=()=>{
  const full=data(),list=full.slice(-SM.p),n=list.length,eps=inRange(list),fa=findings(list),dEn=deviations('en',full);
  const top3=bf=>Object.entries(bf).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>lc(x[0])).join(', ');
  const bef={};eps.forEach(e=>e.before.forEach(b=>bef[b]=(bef[b]||0)+1));
  const sh=eps.length?eps.filter(e=>e.day>0&&days[e.day-1].short).length:0,so={};eps.forEach(e=>so[e.sought]=(so[e.sought]||0)+1);
  const so2=Object.entries(so).filter(x=>x[0]!=='Não informado').sort((a,b)=>b[1]-a[1]).slice(0,2);
  const p1=eps.length<3?'Poucos episódios no período para descrever o que vem antes.':`Os estados mais registrados antes dos episódios foram ${top3(bef)}. Em ${sh} de ${eps.length} houve sono curto na noite do dia anterior.`;
  const p2=eps.length<3?'Poucos episódios para comparar.':`O que se buscava variou: ${so2.map(([k,v])=>`${lc(k)} (${v})`).join(' e ')} foram as mais frequentes. Veja a relação com o estado do dia em Padrões.`;
  const p3=dEn.runs.length?`A energia ficou fora da faixa habitual por ${dEn.runs.map(([a,z])=>z-a+1).join(' e ')} dias seguidos; ${dEn.single.length} oscilações foram isoladas, ${dEn.withEvent} ligadas a eventos.`:`Não houve sequência de 4 dias ou mais fora da faixa habitual; ${dEn.single.length} oscilações isoladas.`;
  const f=fa[0],p4=f?`A combinação que mais se destacou: ${lc(EXPOSURES[f.e].label)} e ${lc(OUTCOMES[f.o].label)} (${['no mesmo dia','no dia seguinte','dois dias depois'][f.l]}), ${f.eff>0?'mais':'menos'} nos dias com. Coincidência observada, não causa.`:'Dados insuficientes para comparar.';
  const sw=(k,t)=>`<div class="li"><span class="grow">${t}</span><button class="sw" data-s="${k}" role="switch" aria-checked="${SM.sec[k]}" aria-label="${t}"></button></div>`;
  setView(`${hdr('Resumo',true)}<h1 class="title-lg">Resumo para consulta</h1><p class="sub" style="margin:8px 0 16px">Gerado no aparelho. Você escolhe o que entra.</p>
  <div class="sumgrid"><div class="cfg"><div class="seg noprint">${[30,60].map(v=>`<button data-p="${v}" class="${SM.p===v?'on':''}">Últimos ${v} dias</button>`).join('')}</div>
  <div class="list noprint" style="margin:14px 0">${sw('m','Métricas e tendências')}${sw('s','Sono')}${sw('e','Episódios (pode ficar de fora)')}${sw('q','Respostas às 4 perguntas')}</div>
  <div class="noprint" style="margin-top:16px"><button class="btn primary" data-pdf>${ic('download',18)} Gerar PDF</button><button class="btn" data-csv>Exportar CSV</button></div></div>
  <div><div class="paper"><h1>Resumo de acompanhamento</h1><p class="muted" style="color:#566469">${dm(list[0])} a ${dm(list.at(-1))} · ${n} dias de registro</p>
   ${SM.sec.m?`<h2>Métricas</h2><div class="kv"><span>Conclusão do essencial</span><b>${Math.round(list.filter(x=>x.done==='Sim').length/n*100)}%</b></div><div class="kv"><span>Humor médio</span><b>${nf(mean(list.map(x=>x.val)))}/5</b></div><div class="kv"><span>Energia média</span><b>${nf(mean(list.map(x=>x.en)))}/5</b></div><div class="kv"><span>Agitação média</span><b>${nf(mean(list.map(x=>x.ag)))}/5</b></div><div class="kv"><span>Medicação no horário</span><b>${Math.round((1-list.filter(x=>x.medLate).length/n)*100)}%</b></div>`:''}
   ${SM.sec.s?`<h2>Sono</h2><div class="kv"><span>Duração média</span><b>${fmtDur(mean(list.map(x=>x.dur)))}</b></div><div class="kv"><span>Variação da hora de dormir</span><b>±${Math.round(sd(list.map(x=>x.bed<12?x.bed+24:x.bed))*60)} min</b></div><div class="kv"><span>Noites com menos de 6 h 30</span><b>${list.filter(x=>x.short).length}</b></div>`:''}
   ${SM.sec.e?`<h2>Episódios</h2><div class="kv"><span>Total no período</span><b>${eps.length}</b></div><div class="kv"><span>Urgência média</span><b>${eps.length?nf(mean(eps.map(e=>e.urg)))+'/5':'—'}</b></div>`:''}
   ${SM.sec.q?`<h2>Perguntas</h2><p class="q">1. O que vem antes dos episódios mais intensos?</p><p>${SM.sec.e?p1:'Seção de episódios omitida.'}</p><p class="q">2. A função do episódio muda com o estado?</p><p>${SM.sec.e?p2:'Seção de episódios omitida.'}</p><p class="q">3. O que é sustentado e o que é pontual?</p><p>${p3}</p><p class="q">4. Como sono, cafeína, exercício e estresse se relacionam com energia e ansiedade?</p><p>${p4}</p>`:''}
   <div class="ft">Gerado no aparelho, sem envio a terceiros. Descrição de registros pessoais, não é diagnóstico nem recomendação de tratamento.</div></div>
</div></div>`);
  $('[data-back]').onclick=()=>go('home');
  on('[data-p]',el=>{SM.p=+el.dataset.p;go('summary',null,{instant:true})});
  on('[data-s]',el=>{SM.sec[el.dataset.s]=!SM.sec[el.dataset.s];go('summary',null,{instant:true})});
  on('[data-pdf]',()=>window.print());on('[data-csv]',()=>toast('Protótipo: aqui baixaria o ritmo.csv.'));
};

/* =================================================================
   AJUSTES
   ================================================================= */
R.settings=()=>{
  const it=(k,i,c,t,s)=>`<button class="li" data-k="${k}"><span class="bub ${c}">${ic(i,20)}</span><span class="grow"><b>${t}</b><small>${s}</small></span>${ic('right',18)}</button>`;
  setView(`${hdr('Ajustes',true)}<h1 class="title-lg">Ajustes</h1>
  <div class="mason"><div class="sec"><h2>Registro</h2></div><div class="list">${it('mode','layers','','Modo de registro',S.mode==='completo'?'Completo':'Essencial')}${it('blocks','list','n','Blocos do check-in',Object.values(S.blocks).filter(Boolean).length+' opcionais ativos')}${it('reminders','bell','y','Lembretes','Manhã e noite')}</div>
  <div class="sec"><h2>Meu vocabulário</h2></div><div class="list">${it('factors','tag','','Meus fatores',S.factors.filter(f=>f.on).length+' ativos')}${it('coping','list','y','Minha lista do que ajuda',S.coping.length+' itens')}${it('support','heart','s','Contato de apoio',esc(S.support.name))}</div>
  <div class="sec"><h2>Privacidade</h2></div><div class="list">${it('privacy','lock','n','PIN e modo discreto',S.pin?'PIN ativo':'Sem PIN')}${it('data','shield','','Dados e backup','Só neste aparelho')}</div>
  <div class="sec"><h2>Aparência e ajuda</h2></div><div class="list">${it('appearance','palette','y','Aparência',S.theme==='dark'?'Escuro':'Claro')}${it('install','smartphone','','Instalar o app','Tela inicial')}${it('help','info','n','Ajuda e apoio','CVV 188')}${it('intro','play','','Rever introdução','')}</div>
</div><div style="height:16px"></div><button class="btn" data-pz style="max-width:420px">${ic('pause',18)} Modo Pausa</button>`);
  $('[data-back]').onclick=()=>go('home');on('[data-k]',el=>el.dataset.k==='intro'?go('onboarding',0):go('sub',el.dataset.k));on('[data-pz]',()=>go('pause'));
};
const swr=(id,t,v,sub)=>`<div class="li"><span class="grow">${t}${sub?`<small>${sub}</small>`:''}</span><button class="sw" id="${id}" role="switch" aria-checked="${v}" aria-label="${t}"></button></div>`;
R.sub=k=>{
  const back=()=>go('settings');let b='';
  if(k==='mode')b=`<h1 class="title-lg">Modo de registro</h1><div class="opts" style="margin-top:18px">${[['essencial','Essencial','Humor, energia, sono e o essencial do dia. Até 90 s.'],['completo','Completo','Soma ansiedade, despertares, cafeína, exercício e horário da dose. Até 2 min.']].map(([a,t,d])=>`<button class="opt ${S.mode===a?'sel':''}" data-md="${a}" style="flex-direction:column;align-items:flex-start;gap:4px"><b>${t}</b><span class="sub" style="font-weight:400;font-size:.88rem">${d}</span></button>`).join('')}</div>`;
  if(k==='mode')b+=`<div class="sec"><h2>Estilo do check-in</h2></div><div class="seg"><button data-fst="blocks" class="${S.flowStyle==='blocks'?'on':''}">Blocos</button><button data-fst="steps" class="${S.flowStyle==='steps'?'on':''}">Uma por vez</button></div><p class="note" style="margin-top:10px">Blocos: você abre só o que fizer sentido e responde na ordem que quiser. Uma por vez guia pergunta a pergunta.</p>`;
  if(k==='blocks')b=`<h1 class="title-lg">Blocos do check-in</h1><p class="sub" style="margin:8px 0 16px">Os cinco blocos padrão ficam sempre disponíveis. Ative os opcionais que fizerem sentido para você.</p><div class="list">${[[6,'Impulsividade e compulsividade','Registro de episódios'],[7,'Rotina, medicação e consumo','Medicação, cafeína, exercício, estressores'],[8,'Ciclo menstrual','Fase e sensações físicas']].map(([n,t,s])=>`<div class="li"><span class="grow"><b>${pad(n)} · ${t}</b><small>${s}</small></span><button class="sw" role="switch" aria-checked="${!!S.blocks[n]}" data-bs="${n}" aria-label="${t}"></button></div>`).join('')}</div>`;
  if(k==='reminders')b=`<h1 class="title-lg">Lembretes</h1><div class="list" style="margin-top:18px">${[['Manhã','08:00',true],['Meio do dia','—',false],['Noite','21:00',true]].map(([t,h,v],i)=>`<div class="li"><span class="grow"><b>${t}</b><small>${h}</small></span><button class="sw" role="switch" aria-checked="${v}" aria-label="${t}" data-sw></button></div>`).join('')}</div><p class="note" style="margin-top:12px">Instalar o app na tela inicial deixa os lembretes mais confiáveis. Com o modo discreto, o texto do aviso é neutro.</p>`;
  if(k==='appearance')b=`<h1 class="title-lg">Aparência</h1><div class="sec"><h2>Tema</h2></div><div class="seg"><button data-th="light" class="${S.theme==='light'?'on':''}">Claro</button><button data-th="dark" class="${S.theme==='dark'?'on':''}">Escuro</button></div><div class="sec"><h2>Tamanho do texto</h2></div><div class="seg">${[[1,'A'],[1.1,'A+'],[1.2,'A++']].map(([v,t])=>`<button data-fs="${v}" class="${S.font===v?'on':''}">${t}</button>`).join('')}</div><div class="list" style="margin-top:18px">${swr('swa','Animações',S.motion,'Desligue para reduzir movimento')}</div>`;
  if(k==='factors'){const g=(kind,t)=>`<div class="sec"><h2>${t}</h2><a data-add="${kind}">Adicionar</a></div><div class="list">${S.factors.filter(f=>f.kind===kind).map(f=>`<div class="li"><span class="grow">${esc(f.label)}</span><button class="sw" role="switch" aria-checked="${f.on}" data-fo="${f.id}" aria-label="${esc(f.label)}"></button></div>`).join('')||'<div class="li muted">Nenhum ainda</div>'}</div>`;b=`<h1 class="title-lg">Meus fatores</h1><p class="sub" style="margin:8px 0">Crie o seu vocabulário. Aparecem nos check-ins e nos episódios.</p>${g('substance','O que consumo')}${g('trigger','O que antecede')}${g('activity','Atividades')}<p class="note" style="margin-top:10px">Até 30 fatores ativos.</p>`}
  if(k==='coping')b=`<h1 class="title-lg">Minha lista</h1><p class="sub" style="margin:8px 0 14px">O que costuma ajudar você, nas suas palavras. Aparece depois de registrar um episódio.</p><div class="list">${S.coping.map((c,i)=>`<div class="li"><span class="grow">${esc(c)}</span><button class="ib" data-rm="${i}" aria-label="Remover">${ic('trash',18)}</button></div>`).join('')}</div><div style="height:12px"></div><button class="btn" data-addc>${ic('plus',18)} Adicionar item</button>`;
  if(k==='support')b=`<h1 class="title-lg">Contato de apoio</h1><p class="sub" style="margin:8px 0 14px">Alguém de confiança para ligar com um toque.</p><div class="card"><b>${esc(S.support.name)}</b><div class="sub">${esc(S.support.phone)}</div></div><div style="height:12px"></div><button class="btn" data-es>${ic('edit',18)} Editar</button>`;
  if(k==='privacy')b=`<h1 class="title-lg">PIN e modo discreto</h1><div class="list" style="margin-top:18px">${swr('swp','Proteger com PIN ou biometria',S.pin,'Pede ao abrir o app')}${swr('swd','Modo discreto',S.discreet,'Nome e ícone neutros')}</div><div class="sec"><h2>Como aparece um aviso</h2></div><div class="notif"><span class="ap" style="background:${S.discreet?'#6b7a80':'var(--accent)'}">${ic(S.discreet?'list':'sun',20)}</span><div><b>${S.discreet?'Notas':'Ritmo'}</b><div class="sub">${S.discreet?'Você tem um lembrete.':'Hora do check-in da noite.'}</div></div></div><div class="sec"><h2>Bloqueio automático</h2></div><div class="seg">${['Imediato','1 min','5 min'].map((t,i)=>`<button class="${i===1?'on':''}" data-al>${t}</button>`).join('')}</div><div style="height:16px"></div><button class="btn" data-lk>${ic('lock',18)} Bloquear agora</button>`;
  if(k==='data')b=`<h1 class="title-lg">Dados e backup</h1><div class="banner" style="margin:14px 0">${ic('shield',20)}<span>Seus dados ficam só neste aparelho. Armazenamento protegido contra limpeza: <b>ativo</b>.</span></div><button class="btn" data-t="CSV exportado (protótipo).">${ic('download',18)} Exportar CSV</button><button class="btn" data-t="Backup JSON gerado (protótipo).">${ic('download',18)} Fazer backup (JSON)</button><button class="btn" data-t="Restauração (protótipo).">${ic('upload',18)} Restaurar backup</button><button class="btn danger" data-del>${ic('trash',18)} Apagar tudo</button>`;
  if(k==='help')b=`<h1 class="title-lg">Ajuda e apoio</h1><div class="banner" style="margin:14px 0">${ic('info',20)}<span>O ${brand()} é um diário de acompanhamento. Não faz diagnóstico nem substitui profissionais de saúde.</span></div><div class="card"><b>Se você está em sofrimento</b><p class="sub" style="margin-top:4px">O CVV atende 24 horas, de graça, pelo <b>188</b>.</p></div><div style="height:12px"></div><a class="btn warm" href="tel:188" style="text-decoration:none">${ic('phone',18)} Ligar para 188</a>`;
  if(k==='install')b=`<h1 class="title-lg">Instalar o app</h1><div class="card" style="margin-top:18px"><b>iPhone</b><p class="sub">Toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p></div><div class="card"><b>Android</b><p class="sub">Toque em ⋮ e depois em “Instalar app”.</p></div>`;
  setView(`${hdr('Ajustes',true)}${b}`);$('[data-back]').onclick=back;
  on('[data-bs]',el=>{const n=el.dataset.bs;S.blocks[n]=!S.blocks[n];el.setAttribute('aria-checked',!!S.blocks[n])});
  on('[data-md]',el=>{S.mode=el.dataset.md;go('sub','mode',{instant:true})});on('[data-fst]',el=>{S.flowStyle=el.dataset.fst;go('sub','mode',{instant:true})});on('[data-th]',el=>{S.theme=el.dataset.th;applyTheme();go('sub','appearance',{instant:true})});on('[data-fs]',el=>{S.font=+el.dataset.fs;applyTheme();go('sub','appearance',{instant:true})});
  const tg=(id,k)=>{const e=$('#'+id);e&&(e.onclick=()=>{S[k]=!S[k];applyTheme();go('sub',k==='motion'?'appearance':'privacy',{instant:true})})};tg('swa','motion');tg('swp','pin');tg('swd','discreet');
  on('[data-sw]',el=>el.setAttribute('aria-checked',el.getAttribute('aria-checked')!=='true'));on('[data-al]',el=>{$$('[data-al]').forEach(x=>x.classList.toggle('on',x===el))});
  on('[data-fo]',el=>{const f=S.factors.find(x=>x.id==el.dataset.fo);f.on=!f.on;el.setAttribute('aria-checked',f.on)});
  on('[data-add]',el=>{const l=prompt('Nome do fator (fica só no seu aparelho):');if(l){S.factors.push({id:Date.now(),kind:el.dataset.add,label:l.trim(),on:true});go('sub','factors',{instant:true})}});
  on('[data-rm]',el=>{S.coping.splice(+el.dataset.rm,1);go('sub','coping',{instant:true})});on('[data-addc]',()=>{const l=prompt('O que costuma ajudar você?');if(l){S.coping.push(l.trim());go('sub','coping',{instant:true})}});
  on('[data-es]',()=>{const n=prompt('Nome:',S.support.name),p=n&&prompt('Telefone:',S.support.phone);if(n&&p){S.support={name:n,phone:p};go('sub','support',{instant:true})}});
  on('[data-lk]',()=>go('lock'));on('[data-t]',el=>toast(el.dataset.t));on('[data-del]',()=>{if(prompt('Para apagar tudo, digite APAGAR')==='APAGAR')toast('Protótipo: nada foi apagado de verdade.')});
};
R.pause=()=>{
  setView(`${hdr('',true)}<div class="done" style="flex:0;margin:30px 0 28px"><svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="46" fill="var(--night-soft)"/><g transform="translate(24,24) scale(2)" fill="none" stroke="var(--night)" stroke-width="1.6" stroke-linecap="round">${UI.I.moon}</g></svg><div><h1 class="title-lg">Uma pausa<br>está ok</h1><p class="sub" style="margin-top:10px">Os lembretes ficam em silêncio e esses dias não entram nas médias. Um dia de pausa não conta contra você.</p></div></div>
  <button class="btn primary" data-p>Pausar hoje</button><button class="btn" data-p>Até amanhã</button><button class="btn" data-p>Alguns dias</button><button class="btn ghost" data-bk>Voltar ao ${brand()}</button>`);
  $('[data-back]').onclick=$('[data-bk]').onclick=()=>go('home');on('[data-p]',()=>{S.paused=true;go('home')});
};

/* =================================================================
   CADERNO (notas livres, só do usuário)
   ================================================================= */
const d0=k=>{const d=new Date(RD.today);d.setDate(d.getDate()-k);d.setHours(20-k%3,10,0,0);return d};
S.notes=[
 {id:1,date:d0(0),title:'Uma tarde mais leve',text:'Hoje acordei com mais disposição do que ontem. Consegui terminar o relatório antes do almoço e saí para caminhar dez minutos. Quero lembrar que começar pequeno funcionou.',mood:4,tags:['Trabalho'],pin:true},
 {id:2,date:d0(2),title:'Sobre a noite de ontem',text:'Dormi tarde de novo, mexendo no celular. Notei que na manhã seguinte a cabeça estava mais acelerada. Vale observar no Explorar se isso se repete.',mood:3,tags:['Pouco sono'],pin:false},
 {id:3,date:d0(5),title:'',text:'Dia corrido. Pouco tempo para mim, mas tudo bem. Amanhã tento separar vinte minutos só para respirar.',mood:3,tags:['Dia corrido'],pin:false},
 {id:4,date:d0(9),title:'Depois de um momento difícil',text:'A urgência veio no fim do dia, quando fiquei sozinho e entediado. Passou depois que saí de casa. Anotar ajuda a ver que não durou tanto quanto parecia.',mood:2,tags:['Solidão'],pin:false},
 {id:5,date:d0(16),title:'Gratidão',text:'Uma conversa boa com uma amiga. Um café quente. A luz da tarde na janela.',mood:5,tags:['Boa notícia'],pin:false},
 {id:6,date:d0(27),title:'Carta para o meu eu de daqui a um mês',text:'Espero que você tenha mantido o sono mais regular e que lembre: um dia ruim não apaga os outros.',mood:4,tags:[],pin:false}
];
const NT={q:'',tag:null,sel:null,draft:null,flush:null},sameDay=(a,b)=>a.toDateString()===b.toDateString();
const nDate=d=>d.toLocaleDateString('pt-BR',{day:'numeric',month:'short'}).replace('.','');
const words=t=>t.trim()?t.trim().split(/\s+/).length:0;
const PROMPTS=['Como foi hoje, em poucas palavras?','Uma coisa que correu bem','O que notei no meu corpo e na minha energia','O que preciso soltar agora','Uma carta curta para mim mesmo'];
const noteCard=(n,act)=>`<button class="ncard ${act?'act':''}" data-n="${n.id}"><div class="row between"><span class="eyebrow">${nDate(n.date)}</span><span class="row" style="gap:8px;color:var(--mute)">${n.pin?ic('pin',16):''}${n.mood?UI.face(n.mood,20):''}</span></div><h3>${esc(n.title||'Sem título')}</h3><p class="clamp">${esc(n.text)}</p>${n.tags.length?`<div class="tg">${n.tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>`:''}</button>`;
const seg2=on_=>`<div class="seg" style="margin:0 0 14px"><button data-vw="h" class="${on_==='h'?'on':''}">Dias</button><button data-vw="n" class="${on_==='n'?'on':''}">Caderno</button></div>`;
const filtered=()=>{const q=NT.q.trim().toLowerCase();return S.notes.filter(n=>(!NT.tag||n.tags.includes(NT.tag))&&(!q||(n.title+' '+n.text).toLowerCase().includes(q))).sort((a,b)=>b.pin-a.pin||b.date-a.date)};
function cardsHTML(){
  const list=filtered(),wd=APP.wide();let last='';
  const body=list.map(n=>{const m=n.pin?'Fixadas':n.date.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});const h=m!==last?`<div class="sec" style="margin-top:${last?18:6}px"><h2>${m}</h2></div>`:'';last=m;return h+noteCard(n,wd&&n.id===NT.sel)}).join('');
  return body||`<div class="card flat" style="text-align:center;padding:30px 20px;margin-top:14px"><span style="color:var(--accent)">${ic('book',34)}</span><h2 class="title" style="margin:10px 0 6px;font-size:1.5rem">${S.notes.length?'Nada encontrado':'Seu caderno está vazio'}</h2><p class="sub">${S.notes.length?'Tente outra palavra ou tire o filtro.':'Escreva do jeito que vier. Não precisa estar organizado.'}</p></div>`;
}
function bindCards(){on('[data-n]',el=>openNote(+el.dataset.n),$('#nc'))}
function openNote(id){if(APP.wide()){NT.flush&&NT.flush();NT.sel=id;NT.draft=null;$('#nc').innerHTML=cardsHTML();bindCards();mountEditor(id,$('#ne'))}else go('note',id)}
R.notes=()=>{
  NT.flush&&NT.flush();
  const wd=APP.wide(),tags=[...new Set(S.notes.flatMap(n=>n.tags))];
  if(wd&&NT.sel==null&&!NT.draft){const f=filtered()[0];if(f)NT.sel=f.id}
  const top=`${seg2('n')}<label class="search">${ic('search',20)}<input id="sq" type="search" placeholder="Buscar nas notas${wd?'  ( / )':''}" aria-label="Buscar nas notas" value="${esc(NT.q)}"></label>
  ${tags.length?`<div class="chips" style="margin:12px 0 4px">${tags.map(t=>`<button class="chip sm ${NT.tag===t?'sel':''}" data-tg="${esc(t)}" aria-pressed="${NT.tag===t}">${esc(t)}</button>`).join('')}</div>`:''}<div id="nc" style="margin-top:6px">${cardsHTML()}</div>`;
  const hd=`<div class="hdr"><div class="eyebrow">${wd?'Caderno':'Histórico'}</div><button class="btn primary sm" data-new>${ic('edit',16)} Escrever${wd?' <span class="kbd" style="background:transparent;color:inherit;border-color:#fff6">N</span>':''}</button></div><h1 class="title-lg">Caderno</h1><p class="sub" style="margin:8px 0 ${wd?18:16}px">Um espaço só seu. Fica fora do resumo para consulta.</p>`;
  setView(wd?`${hd}<div class="split"><div class="nl">${top}</div><div class="ne" id="ne"></div></div>`:`${hd}${top}`,{tabs:'history'});
  on('[data-vw]',el=>go(el.dataset.vw==='h'?'history':'notes',null,{instant:true}));
  on('[data-new]',()=>{NT.flush&&NT.flush();NT.sel='new';NT.draft=null;wd?R.notes():go('note','new')});bindCards();
  on('[data-tg]',el=>{NT.tag=NT.tag===el.dataset.tg?null:el.dataset.tg;R.notes()});
  $('#sq').oninput=e=>{NT.q=e.target.value;$('#nc').innerHTML=cardsHTML();bindCards()};
  if(wd)mountEditor(NT.sel==='new'?'new':NT.sel,$('#ne'));
};
R.note=id=>{if(APP.wide()){NT.flush&&NT.flush();NT.sel=id;if(id==='new')NT.draft=null;return R.notes()}mountEditor(id,null)};
function mountEditor(id,root){
  const isNew=id==='new';if(isNew&&!NT.draft)NT.draft={id:Date.now(),date:new Date(),title:'',text:'',mood:null,tags:[],pin:false,_new:true};
  const n=isNew?NT.draft:S.notes.find(x=>x.id===id);
  if(!n){if(root){root.innerHTML=`<div class="empty">${ic('book',38)}<p style="margin-top:10px">Escolha uma nota ou escreva uma nova.</p></div>`;return}return go('notes')}
  const faces=[1,2,3,4,5].map(v=>`<button data-m="${v}" class="${n.mood===v?'sel':''}" aria-label="${VAL[v-1]}" aria-pressed="${n.mood===v}">${UI.face(v,26)}</button>`).join('');
  const html=`<div class="qhead"><button class="ib" data-bk aria-label="Voltar ao caderno" style="margin-left:-10px">${ic('left',24)}</button><div class="saved grow" id="sv" aria-live="polite" style="justify-content:${root?'flex-start':'center'}">${isNew?'Novo':'Salvo'}</div><button class="ib" data-pin aria-label="Fixar nota" aria-pressed="${n.pin}" style="${n.pin?'color:var(--accent)':''}">${ic('pin',21)}</button><button class="ib" data-del aria-label="Excluir nota" style="margin-right:-10px">${ic('trash',21)}</button></div>
  <div class="eyebrow">${dateLong(n.date).replace(/^./,c=>c.toUpperCase())}</div>
  <input class="ntitle" id="nt" placeholder="Título (opcional)" aria-label="Título" value="${esc(n.title)}" maxlength="80">
  <div id="pr" class="chips" style="margin:8px 0 4px;${n.text?'display:none':''}">${PROMPTS.map((p,i)=>`<button class="chip sm" data-p="${i}">${p}</button>`).join('')}</div>
  <textarea class="nbody" id="nb" placeholder="Escreva do jeito que vier…" aria-label="Texto da nota">${esc(n.text)}</textarea>
  <div class="nfoot"><div class="row between"><div><div class="eyebrow" style="margin-bottom:4px">Como eu estava</div><div class="mf" role="group" aria-label="Como eu estava">${faces}</div></div><span class="muted" id="wc">${words(n.text)} palavras</span></div>
  <div class="chips">${S.tags.map(t=>`<button class="chip sm ${n.tags.includes(t)?'sel':''}" data-t="${esc(t)}" aria-pressed="${n.tags.includes(t)}">${esc(t)}</button>`).join('')}</div></div>`;
  if(root)root.innerHTML=html;else setView(html,{full:true});
  const R_=root||view;let tmr;const sv=$('#sv',R_),nt=$('#nt',R_),nb=$('#nb',R_),has=()=>nt.value.trim()||nb.value.trim(),O=(s,f)=>on(s,f,R_);
  const refresh=()=>{if(root&&$('#nc')){$('#nc').innerHTML=cardsHTML();bindCards()}};
  const save=()=>{n.title=nt.value;n.text=nb.value;if(n._new&&has()){delete n._new;S.notes.push(n);NT.sel=n.id;NT.draft=null}sv.innerHTML=`${ic('check',14)} Salvo`;$('#wc',R_).textContent=words(n.text)+' palavras';refresh()};
  const queue=()=>{sv.textContent='Salvando…';clearTimeout(tmr);tmr=setTimeout(save,450);$('#pr',R_).style.display=nb.value?'none':''};
  NT.flush=()=>{clearTimeout(tmr);if(has()||!n._new)save();NT.flush=null};
  nt.oninput=queue;nb.oninput=queue;if(isNew)setTimeout(()=>nb.focus(),50);
  O('[data-bk]',()=>{NT.flush&&NT.flush();NT.draft=null;go('notes')});
  O('[data-p]',el=>{const t=PROMPTS[+el.dataset.p];nb.value=t+'\n\n';nb.focus();nb.setSelectionRange(nb.value.length,nb.value.length);queue()});
  O('[data-m]',el=>{const v=+el.dataset.m;n.mood=n.mood===v?null:v;$$('[data-m]',R_).forEach(b=>{const o=+b.dataset.m===n.mood;b.classList.toggle('sel',o);b.setAttribute('aria-pressed',o)});queue()});
  O('[data-t]',el=>{const t=el.dataset.t;n.tags=n.tags.includes(t)?n.tags.filter(x=>x!==t):[...n.tags,t];el.classList.toggle('sel',n.tags.includes(t));el.setAttribute('aria-pressed',n.tags.includes(t));queue()});
  O('[data-pin]',el=>{n.pin=!n.pin;el.setAttribute('aria-pressed',n.pin);el.style.color=n.pin?'var(--accent)':'';queue()});
  O('[data-del]',()=>{clearTimeout(tmr);NT.flush=null;const i=S.notes.indexOf(n);if(i>=0)S.notes.splice(i,1);NT.sel=null;NT.draft=null;R.notes();toast('Nota excluída.','Desfazer',()=>{if(i>=0){S.notes.splice(i,0,n);NT.sel=n.id;R.notes()}})});
}
APP.beforeLeave=()=>{NT.flush&&NT.flush()};

/* ---------- partida ---------- */
applyTheme();APP.buildRail();go('onboarding',0,{instant:true});
})();
