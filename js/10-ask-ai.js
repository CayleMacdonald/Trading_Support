/* The Ask AI desk: question parsing, the full market report, ranking markets and the Ask AI panel.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ================= Ask AI: rule-based analyst desk (no outside AI, no keys) ================= */
const acache=new Map(),ASK_TF=['1h','4h','1d','1w'];
const ALIAS=[['XAU/USD',/gold|xau/],['EUR/USD',/euro|eur/],['GBP/USD',/pound|cable|gbp|sterling/],['USD/JPY',/yen|jpy/],['US30',/dow|us30|djia/],['NAS100',/nas|ndx|us100/]];
const emaSer=(a,n)=>{const k=2/(n+1);let e=a[0];return a.map((x,i)=>i?(e=x*k+e*(1-k)):e)};
const smaL=(a,n)=>a.length<n?null:a.slice(-n).reduce((s,x)=>s+x,0)/n;
const rsiL=(c,n=14)=>{if(c.length<n+2)return 50;let g=0,l=0;for(let i=1;i<=n;i++){const d=c[i]-c[i-1];d>0?g+=d:l-=d}g/=n;l/=n;for(let i=n+1;i<c.length;i++){const d=c[i]-c[i-1];g=(g*(n-1)+(d>0?d:0))/n;l=(l*(n-1)+(d<0?-d:0))/n}return l===0?100:100-100/(1+g/l)};
const trL=(b,i)=>Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close));
const atrL=(b,n=14)=>{let a=0;for(let i=1;i<=n;i++)a+=trL(b,i);a/=n;for(let i=n+1;i<b.length;i++)a=(a*(n-1)+trL(b,i))/n;return a};
function adxL(b,n=14){let tr=0,pd=0,md=0;const dx=[];let pdi=0,mdi=0;
  const mv=i=>{const up=b[i].high-b[i-1].high,dn=b[i-1].low-b[i].low;return[up>dn&&up>0?up:0,dn>up&&dn>0?dn:0]};
  for(let i=1;i<=n;i++){tr+=trL(b,i);const m=mv(i);pd+=m[0];md+=m[1]}
  const push=()=>{pdi=tr?100*pd/tr:0;mdi=tr?100*md/tr:0;dx.push(pdi+mdi?100*Math.abs(pdi-mdi)/(pdi+mdi):0)};push();
  for(let i=n+1;i<b.length;i++){const m=mv(i);tr=tr-tr/n+trL(b,i);pd=pd-pd/n+m[0];md=md-md/n+m[1];push()}
  let adx=avg(dx.slice(0,n));for(let i=n;i<dx.length;i++)adx=(adx*(n-1)+dx[i])/n;return{adx,pdi,mdi}}
async function pool(items,n,fn){const out=[];let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;out[k]=await fn(items[k])}}));return out}
async function candles(pair,iv){const key=pair+'|'+iv,c=acache.get(key);if(c&&Date.now()-c.t<90000)return c.b;let b;
  if(IDX[pair]){const m={'1h':['60m','3mo',0],'4h':['60m','6mo',14400],'1d':['1d','2y',0],'1w':['1wk','5y',0]}[iv],j=await getJSON('/api/quote?s='+pair+'&i='+m[0]+'&r='+m[1],9000);b=m[2]?agg(j.bars,m[2]):j.bars}
  else b=await klines(pair,iv,iv==='1w'?200:300);
  if(!b||b.length<60)throw new Error('Not enough '+iv+' data for '+pair);acache.set(key,{b,t:Date.now()});return b}
function metrics(b,d){const c=b.map(x=>x.close),n=c.length,px=c[n-1],fx=v=>v.toFixed(d);
  const e=k=>emaSer(c,k),e9=e(9),e20=e(20),e50=e(50),e12=e(12),e26=e(26),ms=c.map((_,i)=>e12[i]-e26[i]),sg=emaSer(ms,9);
  const raw=[];for(let i=13;i<n;i++){let hh=-1e18,ll=1e18;for(let j=i-13;j<=i;j++){hh=Math.max(hh,b[j].high);ll=Math.min(ll,b[j].low)}raw.push(hh>ll?(c[i]-ll)/(hh-ll)*100:50)}
  const K=smaL(raw,3),rsi=rsiL(c),A=adxL(b),atr=atrL(b),bm=smaL(c,20),sd=Math.sqrt(avg(c.slice(-20).map(x=>(x-bm)**2))),mom=px-c[Math.max(0,n-11)],S=[];
  const add=(name,val,s)=>S.push({name,val,s});
  add('RSI (14)',rsi.toFixed(1),rsi<30?1:rsi>70?-1:0);
  add('MACD (12,26)',ms[n-1].toFixed(d>3?5:2)+' vs signal '+sg[n-1].toFixed(d>3?5:2),ms[n-1]>sg[n-1]?1:-1);
  add('Stoch %K (14,3,3)',K.toFixed(1),K<20?1:K>80?-1:0);
  add('ADX (14)',A.adx.toFixed(1),A.adx>25?(A.pdi>A.mdi?1:-1):0);
  add('Momentum (10)',fx(mom),mom>0?1:-1);
  add('Bollinger (20,2)',px>bm+2*sd?'above upper band':px<bm-2*sd?'below lower band':'inside bands',px<bm-2*sd?1:px>bm+2*sd?-1:0);
  [20,50,100,200].forEach(k=>{const v=smaL(c,k);if(v!=null)add('SMA ('+k+')',fx(v),px>v?1:-1)});
  [[9,e9],[20,e20],[50,e50]].forEach(([k,s])=>add('EMA ('+k+')',fx(s[n-1]),px>s[n-1]?1:-1));
  const buy=S.filter(x=>x.s>0).length,sell=S.filter(x=>x.s<0).length,neu=S.length-buy-sell,diff=(buy-sell)/S.length;
  const rating=diff>=.5?'Strong Buy':diff>=.1?'Buy':diff<=-.5?'Strong Sell':diff<=-.1?'Sell':'Neutral',sign=diff>=.1?1:diff<=-.1?-1:0;
  // levels: swing extremes, Fibonacci retracements of the last leg, recent pivots
  const lk=b.slice(-120);let hi=lk[0],lo=lk[0],hiI=0,loI=0;lk.forEach((x,i)=>{if(x.high>=hi.high){hi=x;hiI=i}if(x.low<=lo.low){lo=x;loI=i}});
  const rg=hi.high-lo.low,down=hiI<loI,L=[{p:hi.high,l:'Swing high'},{p:lo.low,l:'Swing low'}];
  [.236,.382,.5,.618,.786].forEach(r=>L.push({p:down?lo.low+r*rg:hi.high-r*rg,l:'Fib '+(r*100).toFixed(1).replace('.0','')+'%'}));
  const pv=b.slice(-150);for(let i=4;i<pv.length-4;i++){const w=pv.slice(i-4,i+5);if(pv[i].high===Math.max(...w.map(x=>x.high)))L.push({p:pv[i].high,l:'Pivot high'});if(pv[i].low===Math.min(...w.map(x=>x.low)))L.push({p:pv[i].low,l:'Pivot low'})}
  L.sort((a,b2)=>a.p-b2.p);const lv=[];L.forEach(x=>{if(!lv.length||Math.abs(x.p-lv[lv.length-1].p)>.15*atr)lv.push(x)});
  return{b,px,S,buy,sell,neu,diff,rating,sign,rsi,adx:A.adx,pdi:A.pdi,mdi:A.mdi,atr,lv,e9:e9[n-1],e20:e20[n-1],e50:e50[n-1],down}}
async function getM(pair,tf){return metrics(await candles(pair,tf),PAIRS[pair].d)}
const rcol=s=>s>0?'var(--up)':s<0?'var(--down)':'var(--mut)',rtxt=s=>s>0?'Buy':s<0?'Sell':'Neutral',pf=(p,v)=>v.toFixed(PAIRS[p].d),pl=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
async function report(pair,prim,q){
  const R={};await Promise.all(ASK_TF.map(async t=>{try{R[t]=await getM(pair,t)}catch(e){}}));
  const P=R[prim];if(!P)throw new Error('No '+prim+' data for '+pair+' (feed unreachable)');
  const px=P.px,atr=P.atr,dir=P.sign,f=v=>pf(pair,v),tfs=ASK_TF.filter(t=>R[t]),al=tfs.filter(t=>t!==prim&&t!=='1h'&&R[t].sign===dir&&dir!==0).length+(dir?1:0);
  const low=R['1h']&&prim!=='1h'?R['1h']:null,lowOpp=!!(low&&dir&&low.sign===-dir);
  const above=P.lv.filter(l=>l.p>px).sort((a,b)=>a.p-b.p),below=P.lv.filter(l=>l.p<px).sort((a,b)=>b.p-a.p);
  let entry=px,style='market';if(dir&&lowOpp){const c=(dir<0?above:below)[0];if(c&&Math.abs(c.p-px)<=1.5*atr){entry=c.p;style='limit'}}
  let risk=atr,SL=null,T1=null,rr=0,t1l='',near=null;
  if(dir){const bey=(dir<0?above.filter(l=>l.p>entry+.2*atr):below.filter(l=>l.p<entry-.2*atr))[0];risk=Math.min(3*atr,Math.max(atr,bey?Math.abs(bey.p-entry)+.25*atr:atr));SL=entry-dir*risk;
    const tg=P.lv.filter(l=>dir<0?l.p<entry:l.p>entry).sort((a,b)=>Math.abs(a.p-entry)-Math.abs(b.p-entry));near=tg[0]||null;const t1=tg.find(l=>Math.abs(l.p-entry)>=risk);
    T1=t1?t1.p:entry+dir*2*risk;t1l=t1?t1.l:'2R projection';rr=Math.abs(T1-entry)/risk}
  const adx=P.adx,band=adx<20?'ranging (weak trend)':adx<25?'trend building':adx<40?'trending':'strong trend',cap=adx<20?0:adx<40?1:2,raw=!dir?0:(al>=3&&Math.abs(P.diff)>=.3?2:al>=2?1:0),conv=['low','medium','high'][Math.min(cap,raw)],capped=raw>cap;
  const bal=+$('pAcc').value||1000,rk=+$('pRisk').value||1,riskUsd=bal*rk/100,stopPct=dir?risk/entry*100:0,lev=stopPct?rk/stopPct:0,lots=dir?riskUsd/((risk/PIP[pair])*pipVal(pair,entry)):0;
  const D=R['1d']?R['1d'].b.slice(-250):[],pk=D.length?D.reduce((a,x)=>x.high>a.high?x:a,D[0]):null,pkPct=pk?(pk.high-px)/pk.high*100:null,pkD=pk?new Date(pk.time*1000).toISOString().slice(5,10):'';
  const h=new Date().getUTCHours(),sess=[h<9&&'Asia',h>=7&&h<16&&'London',h>=12&&h<21&&'New York'].filter(Boolean).join(' + ')||'no major session (quiet hours)';
  const lowS=low?rtxt(low.sign):'',disc=window.deskDisclaimer?window.deskDisclaimer():'Educational only, not financial advice.';
  // confidence 0-100: how many independent things agree, with the reasons shown
  const nws=!!(window.deskNewsSoon&&window.deskNewsSoon(pair)),rs=dir>0?P.rsi:100-P.rsi,lean=Math.max(P.buy,P.sell);
  const q1=Math.round(30*Math.min(al,3)/3),q2=Math.round(25*Math.min(1,Math.abs(P.diff)/.6)),q3=Math.round(20*Math.min(1,adx/35)),q4=Math.round(15*Math.min(1,rr/2.5)),q5=rs<65?10:rs<75?4:0;
  const conf=dir?Math.max(0,Math.min(100,q1+q2+q3+q4+q5-(lowOpp?8:0)-(nws?15:0))):0,confL=conf>=70?'high':conf>=45?'medium':'low';
  const cfR=dir?[[q1>=20,`${al} of 3 higher timeframes agree on the ${dir>0?'buy':'sell'} side`],[q2>=15,`${lean} of ${P.S.length} indicators lean the same way`],[q3>=10,`trend strength: ADX ${adx.toFixed(0)}, ${band}`],[q4>=10,`reward:risk ${rr.toFixed(1)} to the first target`],[q5>=10,`RSI ${P.rsi.toFixed(0)}: ${q5>=10?'room left to run':'already stretched'}`],...(lowOpp?[[false,'the 1h is moving against the idea (entry is a pullback)']]:[]),...(nws?[[false,'high-impact news is close, expect sharp moves']]:[])]:[];
  const head=!dir?`${pair}: stand aside, the evidence is mixed`:lowOpp?`${pair}: ${dir<0?'sell the '+'1h bounce into '+f(entry)+', not the breakdown':'buy the 1h dip into '+f(entry)+', not the breakout'}`:`${pair}: ${dir<0?'sell':'buy'} with the ${prim} trend`;
  const readTx=!dir?`No trade on the ${prim}. ${P.buy} indicators buy, ${P.sell} sell, ${P.neu} neutral. Wait for the ${prim} rating to commit to a side, or for price to break the nearest level below (${below[0]?f(below[0].p):'n/a'}) or above (${above[0]?f(above[0].p):'n/a'}).`
   :`${dir<0?'Short':'Long'} on the ${prim}${lowOpp?', but only as a pullback':''}: ${dir<0?'sell':'buy'} ${style==='limit'?'limit':'at market'} ${f(entry)}, stop ${f(SL)}, target ${f(T1)}, reward:risk ${rr.toFixed(1)}:1 to T1.`;
  const tfTx=tfs.map(t=>`${t.toUpperCase()} ${R[t].rating.replace('Strong ','')} (${Math.max(R[t].buy,R[t].sell)} of ${R[t].S.length})`).join(', ')+(low&&lowOpp?`; the 1H is ${lowS}, so the 1H counter-move is the entry, not the thesis`:'')+'.';
  const lvTx=(()=>{const a=above[0],b=below[0];let t=a?`resistance ${f(a.p)} (${a.l}) sits ${((a.p-px)/px*100).toFixed(2)}% above price`:'no resistance in range';t+=b?`; support ${f(b.p)} (${b.l}) sits ${((px-b.p)/px*100).toFixed(2)}% below`:'';if(near&&dir&&Math.abs(near.p-entry)<risk)t+=`; the first ${dir<0?'support':'resistance'} ${f(near.p)} is only ${(Math.abs(near.p-entry)/risk).toFixed(1)}R away, so T1 ${f(T1)} is the real objective`;return t+'.'})();
  const riskTx=dir?`${stopPct.toFixed(2)}% stop distance. At your ${rk}% risk limit that is ${lev.toFixed(2)}× leverage, and the stop costs ${rk}% of the account ($${riskUsd.toFixed(0)}). Suggested size about ${lots.toFixed(2)} lots${lots<.01?' (below the 0.01 minimum, so the trade is too small for this stop)':''}.${rr<1.5?' Reward:risk is under 1.5, so many traders would skip it.':''}`:'No trade, so no risk to size.';
  const ctxTx=`${pkPct!=null?`price is ${pkPct.toFixed(2)}% below the ${pkD} peak of ${f(pk.high)}; `:''}active session: ${sess} (approximate UTC windows, shift with daylight saving). News: ${window.deskNews?window.deskNews(pair):'check an economic calendar before trading around major data releases.'}`;
  const txt=`${head}\n${readTx}\n${dir?`Confidence: ${conf}/100 (${confL}). ${cfR.map(x=>(x[0]?'+ ':'- ')+x[1]).join('; ')}.\n`:''}Timeframes: ${tfTx}\nRegime: ADX ${adx.toFixed(1)}, ${band}, conviction ${conv}${capped?' (capped by trend strength)':''}; ATR ${f(atr)}, so a close needs ${f(atr*.5)} beyond a level to count as broken.\nLevels: ${lvTx}\nRisk: ${riskTx}\nContext: ${ctxTx}\n${disc}`;
  const H=(t)=>`<h4 style="margin:16px 0 4px;font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:var(--mut)">${t}</h4>`;
  const confHtml=dir?`${H('Confidence')}<div style="display:flex;align-items:center;gap:10px"><b style="font-size:1.3rem;color:${conf>=70?'var(--up)':conf>=45?'var(--accent)':'var(--down)'}">${conf}<span style="font-size:.8rem;font-weight:400;color:var(--mut)"> / 100 · ${confL}</span></b><div style="flex:1;height:6px;border-radius:3px;background:var(--line);overflow:hidden"><i style="display:block;height:100%;width:${conf}%;background:${conf>=70?'var(--up)':conf>=45?'var(--accent)':'var(--down)'}"></i></div></div><ul style="margin:6px 0 0;padding:0;list-style:none;font-size:.85rem">${cfR.map(x=>`<li style="color:${x[0]?'var(--up)':'var(--down)'}">${x[0]?'✓':'✗'} <span style="color:var(--ink)">${x[1]}</span></li>`).join('')}</ul><p style="margin:4px 0 0;font-size:.74rem;color:var(--mut)">A rule-based agreement score, not a probability of winning. See the Signals tab in the Tools desk for how past setups actually turned out.</p>`:'';
  const bar=(m)=>{const t=m.S.length;return`<div style="display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--line)"><i style="width:${m.sell/t*100}%;background:var(--down)"></i><i style="width:${m.neu/t*100}%;background:var(--mut);opacity:.5"></i><i style="width:${m.buy/t*100}%;background:var(--up)"></i></div>`};
  const lad=dir?[[T1,'Take profit 1 ('+t1l+')','var(--up)'],[entry,(style==='limit'?'Entry · limit':'Entry · market'),'var(--accent)'],[px,'Now','var(--mut)'],[SL,'Stop loss','var(--down)']].sort((a,b)=>b[0]-a[0]).map(x=>`<div style="display:flex;justify-content:space-between;padding:5px 10px;border-left:3px solid ${x[2]};background:var(--bg);margin:3px 0;border-radius:4px"><span>${x[1]}</span><b>${f(x[0])}</b></div>`).join(''):'';
  const html=`<div style="font-size:1.05rem;font-weight:700;line-height:1.3">${head}</div>
   <p style="margin:6px 0 0">${readTx}</p>
   ${confHtml}
   ${H('Timeframes')}<p style="margin:0">${tfTx}</p>
   ${H('Regime')}<p style="margin:0">ADX ${adx.toFixed(1)}: <b>${band}</b>. Conviction <b>${conv}</b>${capped?' (capped by trend strength)':''}. ATR ${f(atr)}: a close needs ${f(atr*.5)} beyond a level to count as broken.</p>
   ${H('Levels')}<p style="margin:0">${lvTx}</p>
   ${H('Risk')}<p style="margin:0">${riskTx}</p>
   ${H('Context')}<p style="margin:0">${ctxTx}</p>
   ${dir?`${H('Trade plan · '+prim)}<div style="display:flex;gap:16px;margin-bottom:6px"><span>Risk <b style="color:var(--down)">−${stopPct.toFixed(2)}%</b></span><span>Reward <b style="color:var(--up)">+${(Math.abs(T1-entry)/entry*100).toFixed(2)}%</b></span><span>R:R <b>1 : ${rr.toFixed(1)}</b></span></div>${lad}`:''}
   ${H('Technical rating · '+prim+' · '+P.S.length+' indicators')}<div style="display:flex;justify-content:space-between;margin-bottom:4px"><b style="color:${rcol(P.sign)}">${P.rating}</b><span style="color:var(--mut)"><span style="color:var(--down)">Sell ${P.sell}</span> · Neutral ${P.neu} · <span style="color:var(--up)">Buy ${P.buy}</span></span></div>${bar(P)}
   <table style="width:100%;margin-top:8px;font-size:.82rem;border-collapse:collapse">${P.S.map(x=>`<tr style="border-top:1px solid var(--line)"><td style="padding:4px 0">${x.name}</td><td style="color:var(--mut)">${x.val}</td><td style="text-align:right;color:${rcol(x.s)};font-weight:600">${rtxt(x.s)}</td></tr>`).join('')}</table>
   ${H('Timeframe ratings')}${tfs.map(t=>`<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><span style="width:28px;color:var(--mut)">${t.toUpperCase()}</span><div style="flex:1">${bar(R[t])}</div><b style="width:90px;text-align:right;color:${rcol(R[t].sign)}">${R[t].rating}</b></div>`).join('')}
   <div style="display:flex;gap:8px;margin-top:14px"><button class="chip" data-askopen="${pair}">Open ${pair} on chart</button><button class="chip" data-askcopy>Copy report</button><button class="chip" data-askprint>Print / save PDF</button></div>
   <p style="margin:10px 0 0;font-size:.75rem;color:var(--mut)">Rule-based read of price data using standard indicators (RSI, MACD, stochastic, ADX, moving averages, Bollinger, Fibonacci levels). Educational only, not investment advice. Past patterns do not guarantee future results.<br>${disc}</p>`;
  if(window.deskLog&&dir)window.deskLog({pair,tf:prim,dir,entry,sl:SL,tp:T1,conf,style});
  return{html,txt,dir,P,head,conf}}
async function rankAll(prim){
  const pairs=Object.keys(PAIRS),out=await pool(pairs,3,async p=>{try{const a=await getM(p,prim),b=await getM(p,'1d'),dir=a.sign;
    const agree=dir&&b.sign===dir?Math.abs(b.diff):0,rsiOk=dir>0?(a.rsi<65?10:a.rsi<75?4:0):dir<0?(a.rsi>35?10:a.rsi>25?4:0):0;
    const score=Math.round(Math.min(100,45*Math.abs(a.diff)+25*agree+Math.min(a.adx,40)/40*20+rsiOk));return{p,a,b,dir,score}}catch(e){return{p,err:1}}});
  return out.filter(x=>!x.err).sort((x,y)=>y.score-x.score)}
function askParse(q){const s=q.toLowerCase(),pair=(ALIAS.find(([,r])=>r.test(s))||[])[0],tf=(s.match(/\b(1h|4h|1d|1w)\b/)||[])[1]||(/daily/.test(s)?'1d':/weekly/.test(s)?'1w':/hourly/.test(s)?'1h':'4h');
  return{pair,tf,rank:/best|top|which|where|compare|scan|rank|most|strongest|opportunit/.test(s)||!pair,side:/\b(buy|long)\b/.test(s)?1:/\b(sell|short)\b/.test(s)?-1:0}}
let lastTxt='';
async function askRun(q){const o=$('askO'),{pair,tf,rank,side}=askParse(q);o.innerHTML='<p style="color:var(--mut)">Reading the markets… this takes a few seconds.</p>';
  try{let h='';
    if(pair&&!(rank&&!ALIAS.some(([p,r])=>p===pair&&r.test(q.toLowerCase())))){const r=await report(pair,tf,q);lastTxt=r.txt;
      const ans=side?`<div style="margin-bottom:10px;padding:8px 10px;border-radius:8px;border:1px solid ${r.dir===side?'var(--up)':'#d9a441'}">You asked about a ${side>0?'buy':'sell'}: ${r.dir===side?'<b>the evidence supports it</b>':r.dir===0?'<b>not yet</b>, the evidence is mixed':'<b>the evidence points the other way</b> ('+r.P.rating+')'} on the ${tf}.</div>`:'';
      h=ans+r.html}
    else{const rk=await rankAll(tf);if(!rk.length)throw new Error('No market data is reachable right now');
      const top=rk[0],r=await report(top.p,tf,q);lastTxt=r.txt;
      h=`<div style="font-size:1.05rem;font-weight:700">Best market on the ${tf} right now: ${top.p} (${top.score}/100)</div><p style="margin:4px 0 8px;color:var(--mut)">Ranked by trend clarity, agreement with the daily chart, trend strength and room before RSI gets stretched. Higher means a cleaner setup, not a guaranteed win.</p>
       <table style="width:100%;font-size:.84rem;border-collapse:collapse"><tr style="color:var(--mut);text-align:left"><th>#</th><th>Market</th><th>${tf.toUpperCase()}</th><th>1D</th><th>ADX</th><th style="text-align:right">Score</th></tr>${rk.map((x,i)=>`<tr style="border-top:1px solid var(--line)"><td style="padding:5px 0">${i+1}</td><td><button data-askopen="${x.p}" style="font-weight:600;text-decoration:underline">${x.p}</button></td><td style="color:${rcol(x.a.sign)}">${x.a.rating}</td><td style="color:${rcol(x.b.sign)}">${x.b.rating}</td><td>${x.a.adx.toFixed(0)}</td><td style="text-align:right"><b>${x.score}</b></td></tr>`).join('')}</table>
       <p style="margin:8px 0 0;font-size:.82rem;color:var(--mut)">${rk.filter(x=>!x.dir).length?'Avoid for now (no clear side): '+rk.filter(x=>!x.dir).map(x=>x.p).join(', ')+'.':'All markets show a side, so use the score to choose.'}</p>
       <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">`+r.html}
    o.innerHTML=h}catch(e){o.innerHTML='<p style="color:var(--down)">Could not read the market: '+e.message+'</p><p style="color:var(--mut)">Check your connection and that live data is reachable, then ask again.</p>'}}
(function(){const P=$('askP'),F=$('askF'),Q=$('askQ'),ex=['What is the best market to trade right now?','Gold outlook','Should I buy US30?','Analyse EUR/USD on the 1h','Nasdaq daily read'];
  $('askEx').innerHTML=ex.map(t=>`<button type="button" class="chip" data-askq="${t}">${t}</button>`).join('');
  const open=()=>{P.classList.remove('hidden');setTimeout(()=>Q.focus(),50)},shut=()=>P.classList.add('hidden');
  $('rAsk').addEventListener('click',()=>P.classList.contains('hidden')?open():shut());$('askX').addEventListener('click',shut);
  const ab=$('askBtn');if(ab)ab.addEventListener('click',()=>P.classList.contains('hidden')?open():shut());
  document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||'')){e.preventDefault();open()}});
  F.addEventListener('submit',e=>{e.preventDefault();const q=Q.value.trim();if(q)askRun(q)});
  P.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
    if(t.dataset.askq){Q.value=t.dataset.askq;askRun(t.dataset.askq)}
    else if(t.dataset.askopen){state.pair=t.dataset.askopen;sel=null;shut();load()}
    else if(t.hasAttribute('data-askprint'))window.print();
    else if(t.hasAttribute('data-askcopy')){navigator.clipboard&&navigator.clipboard.writeText(lastTxt).then(()=>{t.textContent='Copied'})}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!P.classList.contains('hidden'))shut()})})();

let mob=false;
function setMobile(on,save){
  mob=on;document.documentElement.classList.toggle('mobile',on);$('modeBtn').textContent=on?'Desktop view':'Mobile view';
  const o={handleScroll:{vertTouchDrag:!on},rightPriceScale:{minimumWidth:on?58:78}};mainC.applyOptions(o);rsiC.applyOptions(o);
  if(save){try{localStorage.setItem('fxmode',on?'m':'d')}catch(e){}}
  requestAnimationFrame(()=>mainC.timeScale().fitContent())}
$('modeBtn').addEventListener('click',()=>setMobile(!mob,true));
{let s=null;try{s=localStorage.getItem('fxmode')}catch(e){}setMobile(s?s==='m':matchMedia('(max-width:767px)').matches,false)}
load();
