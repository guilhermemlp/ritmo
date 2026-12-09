/* Dados 100% sintéticos (semente fixa) + funções de análise puras.
   Nada aqui é dado real; serve para o protótipo exibir gráficos, Explorar e Episódios com números coerentes. */
(function(){
  const mulberry=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const rng=mulberry(11);
  const nrm=()=>{let u=0;for(let i=0;i<4;i++)u+=rng();return(u-2)/.58};
  const cl=(v,a=1,b=5)=>Math.max(a,Math.min(b,v));
  const pad=n=>String(n).padStart(2,'0');
  const N=60,today=new Date();today.setHours(0,0,0,0);
  const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const BEFORE=['Cansado','Acelerado','Irritado','Entediado','Sozinho','Em conflito','Ansioso','Estímulo à mão','Urgência'];
  const SOUGHT=['Validação','Alívio de tensão','Fuga do tédio','Conexão','Excitação','Regular humor/energia'];
  const days=[],episodes=[];
  let prevShort=false;
  for(let i=0;i<N;i++){
    const date=new Date(today);date.setDate(today.getDate()-(N-1-i));
    const run=i>=38&&i<=43;
    const bed=(((23.3+nrm()*.7+(run?1.5:0))%24)+24)%24;
    const wake=cl(7+nrm()*.6-(run?1.4:0),4.5,9.5);
    const dur=(wake+24-bed)%24,short=dur<6.4;
    const stress=rng()<.2,caf=Math.round(1+rng()*3),lastCaf=Math.round(9+rng()*8.5),lateCaf=lastCaf>=15;
    const ex=rng()<.35,medLate=rng()<.14,awk=Math.max(0,Math.round(.6+nrm()*.9+(short?1:0)));
    const en=cl(3+(run?1.3:0)+(prevShort?.75:0)+nrm()*.5);
    const anx=cl(2+(lateCaf?.95:0)-(ex?.6:0)+(stress?.8:0)+nrm()*.5);
    const ag=cl(2.2+.45*(en-3)+(lateCaf?.45:0)+nrm()*.45);
    const val=cl(3.1+(run?.5:0)-(stress?.6:0)+nrm()*.5);
    const slot=(a,b,c)=>({val:cl(val+a+nrm()*.3),en:cl(en+b+nrm()*.3),ag:cl(ag+c+nrm()*.3)});
    const d={i,date:iso(date),dt:date,bed,wake,dur,short,awk,stress,caf,lastCaf,lateCaf,ex,medLate,en,anx,ag,val,
      slots:{m:slot(-.2,-.5,-.2),d:slot(.1,.4,.2),n:slot(0,-.2,-.1)},
      speed:cl(2.8+(run?1:0)+nrm()*.5),rum:cl(2.2+anx*.25-.4+nrm()*.5),focus:cl(2.4+(short?.5:0)+nrm()*.5),start:cl(3.3-(short?.4:0)+nrm()*.5),
      done:rng()<(run?.5:.74)?'Sim':rng()<.55?'Em parte':'Não',eps:[]};
    // episódios (probabilidade ligada a agitação, sono curto na véspera, estresse e sequência elevada)
    const p=.05+(ag>3?.14:0)+(prevShort?.14:0)+(stress?.16:0)+(run?.3:0)+(anx>3?.1:0);
    if(rng()<p){
      const before=[];
      if(prevShort)before.push('Cansado');if(ag>3)before.push('Acelerado');if(stress)before.push('Em conflito');if(stress&&rng()<.6)before.push('Irritado');
      if(val<3||en<2.8)before.push('Entediado');if(anx>3)before.push('Ansioso');if(rng()<.35)before.push('Sozinho');if(rng()<.5)before.push('Estímulo à mão');
      const sought=val<2.9?'Validação':anx>3.1?'Alívio de tensão':en>3.9?'Excitação':en<2.9?'Fuga do tédio':rng()<.5?'Conexão':'Regular humor/energia';
      const urg=Math.round(cl(2+(ag-2)+nrm()*.6));
      const outc=sought==='Validação'?(rng()<.7?'Não consegui concluir':'Interrompi'):sought==='Excitação'?(rng()<.7?'Concluí como queria':'Interrompi'):(rng()<.5?'Concluí como queria':rng()<.5?'Interrompi':'Não consegui concluir');
      const after=outc==='Concluí como queria'?(rng()<.55?'Alívio':'Vazio'):(rng()<.6?'Vazio':'Indiferente');
      const hour=[21,22,23,0,1,15,19,22][Math.floor(rng()*8)];
      const e={day:i,date:d.date,hour,urg:Math.max(1,Math.min(5,urg)),before:[...new Set(before)],sought,outcome:outc,after};
      d.eps.push(e);episodes.push(e);
    }
    days.push(d);prevShort=short;
  }

  // ---------- funções de análise (puras) ----------
  const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:NaN;
  const median=a=>{if(!a.length)return NaN;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
  const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(v=>(v-m)**2)))};
  const baseline=(vals,i,w=14)=>{const s=vals.slice(Math.max(0,i-w),i);return s.length>=5?median(s):NaN};
  const EXPOSURES={
    short:{label:'Sono curto (menos de 6 h 30)',test:d=>d.short},
    lateCaf:{label:'Cafeína depois das 15 h',test:d=>d.lateCaf},
    ex:{label:'Exercício',test:d=>d.ex},
    medLate:{label:'Medicação atrasada',test:d=>d.medLate},
    stress:{label:'Evento estressante',test:d=>d.stress}
  };
  const OUTCOMES={
    en:{label:'Energia',get:d=>d.en,unit:'/5'},
    anx:{label:'Ansiedade',get:d=>d.anx,unit:'/5'},
    ag:{label:'Agitação',get:d=>d.ag,unit:'/5'},
    ep:{label:'Episódio no dia',get:d=>d.eps.length?100:0,unit:'% dos dias'}
  };
  function explore(exp,out,lag,list=days){
    const w=[],wo=[];
    for(let i=lag;i<list.length;i++){(EXPOSURES[exp].test(list[i-lag])?w:wo).push(OUTCOMES[out].get(list[i]))}
    return{withM:mean(w),withoutM:mean(wo),nWith:w.length,nWithout:wo.length,diff:mean(w)-mean(wo)};
  }
  // sequências fora da faixa pessoal
  function deviations(key,list=days,thr=.8,minRun=4){
    const vals=list.map(d=>d[key]),flags=vals.map((v,i)=>{const b=baseline(vals,i);return isNaN(b)?0:v>b+thr?1:v<b-thr?-1:0});
    const runs=[];let s=null;
    flags.forEach((f,i)=>{if(f!==0&&(s===null||flags[s]===f)){if(s===null)s=i}else{if(s!==null&&i-s>=minRun)runs.push([s,i-1,flags[s]]);s=f!==0?i:null}});
    if(s!==null&&flags.length-s>=minRun)runs.push([s,flags.length-1,flags[s]]);
    const inRun=new Set();runs.forEach(([a,b])=>{for(let k=a;k<=b;k++)inRun.add(k)});
    const single=flags.map((f,i)=>f!==0&&!inRun.has(i)?i:-1).filter(i=>i>=0);
    return{flags,runs,single,withEvent:single.filter(i=>list[i].stress).length};
  }
  window.RD={days,episodes,N,today,pad,iso,BEFORE,SOUGHT,EXPOSURES,OUTCOMES,mean,median,sd,baseline,explore,deviations,cl};
})();
