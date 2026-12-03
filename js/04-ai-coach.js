/* Support and resistance, the rule-based AI read of the chart and the "Next move" coach.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ---------- support/resistance + AI analyst ---------- */
let lv={R:[0],S:[0]},srl=[];
const cap=s=>s[0].toUpperCase()+s.slice(1);
function sr(d){
  const k=4,px=d[d.length-1].close,tol=avg(d.slice(-14).map(b=>b.high-b.low))*.8,pv=[];
  for(let i=k;i<d.length-k;i++){const w=d.slice(i-k,i+k+1);
    if(d[i].high>=Math.max(...w.map(b=>b.high)))pv.push(d[i].high);
    if(d[i].low<=Math.min(...w.map(b=>b.low)))pv.push(d[i].low)}
  pv.sort((a,b)=>a-b);const cl=[];
  pv.forEach(v=>{const c=cl[cl.length-1];if(c&&v-c.max<=tol){c.max=v;c.n++;c.sum+=v}else cl.push({sum:v,n:1,max:v})});
  const cs=cl.map(c=>c.sum/c.n),R=cs.filter(p=>p>px*1.0005).sort((a,b)=>a-b).slice(0,2),S=cs.filter(p=>p<px*.9995).sort((a,b)=>b-a).slice(0,2);
  if(!R.length)R.push(Math.max(...d.map(b=>b.high)));
  if(!S.length)S.push(Math.min(...d.map(b=>b.low)));
  return{R,S}}
function drawSR(){
  srl.forEach(([s,l])=>s.removePriceLine(l));srl=[];if(!state.ind.sr)return;
  const add=(v,c,t)=>[candle,area].forEach(s=>srl.push([s,s.createPriceLine({price:v,color:c,lineWidth:1,lineStyle:2,axisLabelVisible:true,title:t})]));
  lv.R.forEach((v,i)=>add(v,'#E5566D','R'+(i+1)));lv.S.forEach((v,i)=>add(v,'#2BB673','S'+(i+1)))}
const emaOf=(d,n)=>{const k=2/(n+1);let e=0;return d.map((b,i)=>{e=i?b.close*k+e*(1-k):b.close;return i<n-1?{time:b.time}:{time:b.time,value:e}})};
function engulf(d,i){if(i<1)return 0;const p=d[i-1],c=d[i];
  if(c.open<=p.close&&c.open<p.open&&c.close>p.open)return 1;
  if(c.open>=p.close&&c.open>p.open&&c.close<p.open)return -1;return 0}
const engulfMarks=d=>d.map((b,i)=>[i,engulf(d,i)]).filter(x=>x[1]).slice(-60).map(([i,e])=>e>0?{time:d[i].time,position:'belowBar',color:'#2BB673',shape:'arrowUp',text:'Engulf'}:{time:d[i].time,position:'aboveBar',color:'#E5566D',shape:'arrowDown',text:'Engulf'});
function runAIEngine(d,s2,s5,bb,rs){
  const N=d.length,I=state.ind,px=d[N-1].close,r=rs[N-1].value,e9=emaOf(d,9),sup=lv.S[0],res=lv.R[0];
  const atr=avg(d.slice(-14).map((b,i,a)=>{const pc=i?a[i-1].close:b.open;return Math.max(b.high-b.low,Math.abs(b.high-pc),Math.abs(b.low-pc))}));
  // the moving-average pair follows whatever is switched on
  const ser={ema9:[e9,'9 EMA'],sma20:[s2,'20 SMA'],sma50:[s5,'50 SMA']};
  let fk=I.ema9?'ema9':I.sma20?'sma20':I.sma50?'sma50':null,sk=null;
  if(fk==='ema9')sk=I.sma20?'sma20':I.sma50?'sma50':null;else if(fk==='sma20')sk=I.sma50?'sma50':null;
  const F=fk?ser[fk]:null,Sl=sk?ser[sk]:null,pair=F&&Sl?F[1]+' / '+Sl[1]:'';
  let cross=0,ago=-1;
  if(pair)for(let i=N-1;i>=Math.max(1,N-5);i--){const a=F[0][i].value,b=Sl[0][i].value,pa=F[0][i-1].value,pb=Sl[0][i-1].value;if(a==null||b==null||pa==null||pb==null)break;
    if(pa<=pb&&a>b){cross=1;ago=N-1-i;break}if(pa>=pb&&a<b){cross=-1;ago=N-1-i;break}}
  const MA=Sl||F,base=MA?MA[0][N-1].value:null,trend=base==null?0:px>base?1:-1;
  // break and retest of the latest BOS / CHoCH level
  const sv=structure(d).ev,ev=sv[sv.length-1];let br=0,brTxt='';
  if(I.struct&&ev){const j=d.findIndex(x=>x.time===ev.t2),lvl=ev.price,tol=atr*.5;
    if(j>=0&&N-1-j<=20&&(ev.dir>0?px>lvl:px<lvl))for(let k=N-1;k>Math.max(j,N-7);k--)if(ev.dir>0?(d[k].low<=lvl+tol&&d[k].close>lvl):(d[k].high>=lvl-tol&&d[k].close<lvl)){br=ev.dir;brTxt=`${ev.dir>0?'bullish':'bearish'} ${ev.type} of ${fmt(lvl)} retested`;break}}
  let eg=0;for(let k=N-1;k>=N-3&&!eg;k--)eg=engulf(d,k);
  let lowB=0,upB=0;for(let i=N-2;i<N;i++){if(d[i].low<=bb.l[i].value)lowB=1;if(d[i].high>=bb.u[i].value)upB=1}
  const nS=px-sup<=atr*1.2,nR=res-px<=atr*1.2,C=[];
  if(I.struct)C.push(['Break & retest',br,brTxt||'none yet']);
  if(I.engulf)C.push(['Engulfing',eg,eg>0?'bullish engulfing candle':eg<0?'bearish engulfing candle':'none in the last 3 candles']);
  if(I.bb)C.push(['Bollinger',lowB&&r<45?1:upB&&r>55?-1:0,lowB?'lower band touched':upB?'upper band touched':'no band touch']);
  if(I.rsi)C.push(['RSI',r<30?1:r>70?-1:0,'RSI '+r.toFixed(0)]);
  if(I.sr)C.push(['Key levels',nS&&!nR?1:nR&&!nS?-1:0,nS&&!nR?'price on support '+fmt(sup):nR&&!nS?'price at resistance '+fmt(res):'between levels']);
  // trigger = MA cross (or break and retest when no pair); confirmations = the other switched-on tools
  const hasPair=!!pair,ready=hasPair||!!I.struct,pd=hasPair?(cross&&((cross>0&&trend<0)||(cross<0&&trend>0))?0:cross):br,conf=C.filter(c=>hasPair||c[0]!=='Break & retest'),ok=conf.filter(c=>pd!==0&&c[1]===pd);
  const dir=pd!==0&&(conf.length===0||ok.length>=1)?pd:0,V=dir===0?'HOLD':dir>0?(ok.length>=2?'STRONG BUY':'BUY'):'SELL';
  lastV=V;lastSc=ok.length;
  const bd={'STRONG BUY':'background:#2BB673;color:#04281a','BUY':'background:#2BB67322;color:#2BB673;box-shadow:inset 0 0 0 1.5px #2BB673','HOLD':'background:#8892a622;color:#8892a6;box-shadow:inset 0 0 0 1.5px #8892a6','SELL':'background:#E5566D;color:#fff'}[V];
  const reading=[pair||(F?F[1]+' vs price':''),I.struct&&'Break & retest',I.engulf&&'Engulfing',I.bb&&'Bollinger',I.rsi&&'RSI',I.sr&&'Key levels'].filter(Boolean).join(' + ')||'nothing switched on';
  const rows=(pair?[[pair+' cross',cross,cross?`${cross>0?'Bullish':'Bearish'} · ${ago===0?'now':ago+' candle'+(ago>1?'s':'')+' ago'}`:'none in the last 5 candles']]:[]).concat(C);
  const lead=hasPair?(cross?`${pair} crossed ${cross>0?'above':'below'} ${ago===0?'on the latest candle':ago+' candle'+(ago>1?'s':'')+' ago'}`:''):cap(brTxt||'');
  let b1;
  if(!ready)b1='Switch on two moving averages (for example 9 EMA and 20 SMA) or BOS / CHoCH, so the analyst has a trigger to read.';
  else if(dir)b1=cap(lead+(ok.filter(c=>hasPair||c[0]!=='Break & retest').length?', with '+ok.map(c=>c[2]).join(' and '):''))+'.';
  else if(pd)b1=`The ${hasPair?pair+' cross':'break and retest'} has fired but nothing confirms it yet. Wait for ${conf.filter(c=>c[1]!==pd).map(c=>c[0].toLowerCase()).join(' or ')||'a retest'}.`;
  else b1=hasPair?(cross?`The ${pair} cross is invalid because price closed back through the ${MA[1]}.`:`No fresh ${pair} cross in the last 5 candles.`):'No break and retest of the latest structure level yet.';
  const b2=base==null?'Switch on a moving average to add a trend filter.':`Price is ${trend>0?'above':'below'} the ${MA[1]}, ${dir?'so an example entry is the latest candle with a stop beyond nearby '+(dir>0?'support':'resistance'):'so wait for confirmation before entering'}.`;
  let TP,SL,rr;
  if(dir){const risk=Math.min(3*atr,Math.max(atr,dir>0?px-(sup-.25*atr):(res+.25*atr)-px)),tgt=dir>0?res:sup;
    SL=px-dir*risk;TP=Math.abs(tgt-px)>=1.5*risk?tgt:px+dir*2*risk;rr=Math.abs(TP-px)/risk}
  const row=(k,v,c='')=>`<div class="flex justify-between py-2"><dt class="text-zinc-400">${k}</dt><dd class="font-medium ${c}">${v}</dd></div>`;
  const setup=dir?row(dir>0?'Example long entry':'Example short entry',fmt(px))+row('Example target',fmt(TP),'up')+row('Example stop',fmt(SL),'down')+row('Risk / reward','1 : '+rr.toFixed(1)):`<p class="py-2 text-zinc-400">No setup yet. Example levels appear when the trigger and at least one confirmation line up.</p>`;
  /* ---- next-move coach: uses the same variables as the verdict, so the two never disagree ---- */
  const u=PIP[state.pair],lab=UL(state.pair),pt=x=>(Math.abs(x)/u).toFixed(u>=1?0:1)+' '+lab,stepM=TFS[state.tf][0]/60,dur=m=>m>=1440?Math.round(m/1440)+' d':m>=60?(m/60).toFixed(m%60?1:0)+' h':Math.round(m)+' min';
  const fv=F?F[0][N-1].value:null,sv2=Sl?Sl[0][N-1].value:null,li=[];let ch='',cc='var(--mut)',steps=[],hold='';
  const need={'Break & retest':'price retesting the broken level and holding it','Engulfing':'a '+(pd>0?'bullish':'bearish')+' engulfing candle','Bollinger':'a Bollinger band touch with RSI turning','RSI':'RSI at an extreme ('+(pd>0?'under 30':'over 70')+')','Key levels':'price reacting at '+(pd>0?'support '+fmt(sup):'resistance '+fmt(res))};
  if(!ready){ch='SET UP THE ANALYST';steps=['Switch on two moving averages (for example 9 EMA and 20 SMA) or BOS / CHoCH in the Studies menu.','Add one or two confirmations: Engulfing, Bollinger, RSI or Key levels.']}
  else if(dir){const risk=Math.abs(px-SL);ch=(dir>0?'BUY':'SELL')+' SETUP ACTIVE · '+(ok.length>=2?'strong':'standard')+' confirmation';cc=dir>0?'var(--up)':'var(--down)';
    steps=[`Entry: ${fmt(px)} at market${fv!=null&&Math.abs(px-fv)>atr*.3?`, or wait for a pullback to ${fmt(fv)} (${F[1]}) for a better price`:''}.`,
      `Stop loss: ${fmt(SL)} (${pt(px-SL)} risk, ${(risk/atr).toFixed(1)}× the average candle range). Set it before you enter.`,
      `Target: ${fmt(TP)} (${pt(TP-px)}, reward:risk 1:${rr.toFixed(1)}). Take half off at ${fmt(px+dir*risk)} (1R) and move the stop to your entry.`,
      `Size it in the Trade plan: your risk % sets the lots.`,
      `Window: act within about 3 candles (${dur(3*stepM)}). If price runs ${fmt(px+dir*atr)} or further without you, skip it. Chasing wrecks the reward:risk.`];
    if(rr<1.5)li.push('Reward:risk is under 1:1.5. Many professionals skip these.');
    if((dir>0&&r>70)||(dir<0&&r<30))li.push('RSI is stretched '+(dir>0?'high':'low')+' ('+r.toFixed(0)+'). Consider a smaller size or waiting for a pullback.');
    hold=base!=null?`After entry, hold while price stays ${dir>0?'above':'below'} the ${MA[1]} (${fmt(base)}). Reduce or exit if a candle closes through it, or an opposite CHoCH prints.`:''}
  else if(pd){ch='WAIT · '+(pd>0?'bullish':'bearish')+' trigger fired, not confirmed';cc='#d9a441';const miss=conf.filter(c=>c[1]!==pd).map(c=>need[c[0]]).filter(Boolean);
    steps=[`Do nothing yet. You still need ${miss.length?miss.join(' or '):'a retest of the level'}.`,
      `When it prints, enter ${pd>0?'above the high':'below the low'} of that confirming candle.`,
      base!=null?`Cancel the idea if a candle closes ${pd>0?'below':'above'} ${fmt(base)} (${MA[1]}).`:'Cancel the idea if the broken level fails.',
      hasPair&&cross?`The trigger is ${ago===0?'on the latest candle':ago+' candle'+(ago>1?'s':'')+' old'}. After about 5 candles (${dur(5*stepM)}) it goes stale.`:'']}
  else{ch='STAND ASIDE · no fresh trigger';
    if(hasPair&&fv!=null&&sv2!=null){const gap=fv-sv2,pg=F[0][Math.max(0,N-4)].value-Sl[0][Math.max(0,N-4)].value,shrink=Math.abs(gap)<Math.abs(pg),n=shrink?Math.max(1,Math.round(Math.abs(gap)/((Math.abs(pg)-Math.abs(gap))/3))):0;
      steps.push(cross?`A ${pair} cross appeared but price closed back through the ${MA[1]}, so it is invalid.`:`Next trigger: ${F[1]} crossing ${gap<0?'above':'below'} ${Sl[1]}. The gap is ${pt(gap)} and ${shrink?'closing, roughly '+n+' candle'+(n>1?'s':'')+' ('+dur(n*stepM)+') at this pace':'widening, so no cross is near'}.`)}
    else steps.push('Next trigger: a candle close beyond the latest swing high or low (BOS / CHoCH), then a retest.');
    steps.push(`Above ${fmt(res)} (${pt(res-px)} away) a close would signal bullish continuation. Below ${fmt(sup)} (${pt(px-sup)} away) it would signal bearish continuation.`);
    if(ev)steps.push(`Last structure event: ${ev.dir>0?'bullish':'bearish'} ${ev.type} at ${fmt(ev.price)}.`)}
  if(ready&&!dir)hold=trend!==0&&base!=null?`If you already hold a ${trend>0?'long':'short'}: price is ${trend>0?'above':'below'} the ${MA[1]} (${fmt(base)}), so holding is reasonable. Trail your stop just ${trend>0?'under':'over'} it (${fmt(base-trend*atr*.25)}) and consider taking profit near ${fmt(trend>0?res:sup)}. If you hold a ${trend>0?'short':'long'}, the trend is against you, so tighten the stop.`:'';
  const ctx=`Typical candle range ${pt(atr)} · RSI ${r.toFixed(0)}${r>70?' (overbought)':r<30?' (oversold)':''} · nearest support ${fmt(sup)}, resistance ${fmt(res)}`;
  const coach=`<div class="mt-3 rounded-xl border p-3" style="border-color:${cc}"><div class="text-xs font-bold tracking-wide" style="color:${cc}">NEXT MOVE · ${ch}</div>
   <ol class="mt-2 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed text-zinc-300">${steps.filter(Boolean).map(t=>'<li>'+t+'</li>').join('')}</ol>
   ${li.map(t=>'<p class="mt-2 text-xs" style="color:#d9a441">⚠ '+t+'</p>').join('')}
   ${hold?'<p class="mt-2 text-xs text-zinc-400"><b>Managing a trade:</b> '+hold+'</p>':''}
   <p class="mt-2 text-xs text-zinc-500">${ctx}</p></div>`;
  plan={V,dir,px,SL,TP,rr,b1};planRender();
  $('ai').innerHTML=`<h2 class="text-sm text-zinc-400">Market analyst <span class="font-normal">(rule-based, educational)</span></h2>
   <div class="mt-2 flex items-center gap-3"><span class="rounded-lg px-3 py-2 text-base font-bold tracking-tight" style="${bd}">${vLabel(V)}</span>
   <div class="text-xs text-zinc-400 leading-tight">Confirmations<br><span class="text-sm font-medium text-zinc-200">${ok.length} of ${conf.length}</span></div></div>
   <p class="mt-2 text-xs font-medium" style="color:var(--accent)">${dir?"Setup":pd?"Watch":"No setup"}${hasPair&&cross&&pd?" · trigger "+(ago===0?"now":ago+" candle"+(ago>1?"s":"")+" old"):""}</p><p class="text-xs text-zinc-400">Reading: ${reading}</p>${coach}
   <div class="mt-3 divide-y divide-zinc-800 text-xs">${rows.map(([n,v,t])=>`<div class="flex justify-between gap-3 py-1.5"><span class="text-zinc-400">${n}</span><span class="text-right font-medium ${v>0?'up':v<0?'down':'text-zinc-300'}">${t}</span></div>`).join('')}</div>
   <ul class="mt-3 space-y-2 text-sm text-zinc-300 leading-relaxed list-disc pl-4"><li>${dir?"":"<b>Why not? </b>"}${b1}</li><li>${b2}</li></ul>
   <h3 class="mt-4 text-sm text-zinc-400">Example levels <span class="font-normal">(educational, not a recommendation)</span></h3><dl class="divide-y divide-zinc-800 text-sm">${setup}</dl>
   <p class="mt-2 text-xs text-zinc-500">Rule-based read of the chart data. Not financial advice.</p>`}


