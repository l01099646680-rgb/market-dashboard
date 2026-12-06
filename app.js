const $ = id => document.getElementById(id);

/* ---------- 시계 ---------- */
function tickClock(){
  const now = new Date();
  const p = n => String(n).padStart(2,'0');
  $('clock').textContent = `${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
  const days = ['일','월','화','수','목','금','토'];
  $('date').textContent = `${now.getFullYear()}. ${now.getMonth()+1}. ${now.getDate()} (${days[now.getDay()]})`;
}
setInterval(tickClock,1000); tickClock();

/* ---------- 포맷 ---------- */
function fmtPrice(n){
  if(n>=1000) return n.toLocaleString('en-US',{maximumFractionDigits:0});
  if(n>=1) return n.toLocaleString('en-US',{maximumFractionDigits:2});
  return n.toLocaleString('en-US',{maximumFractionDigits:6});
}
function chgClass(c){ return c>0?'up':(c<0?'down':'flat'); }
function chgStr(c){ const s=c>0?'+':''; return `${s}${c.toFixed(2)}%`; }
function arrow(c){ return c>0?'▲':(c<0?'▼':'·'); }
function escAttr(v){ return String(v??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function escHtml(v){ return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

function coinTv(symbol){ return `BINANCE:${symbol.toUpperCase()}USDT`; }

/* ---------- 종목 행 아래 차트 ---------- */
let inlineChart=null;
function chartAttrs(symbol,name,coinId){
  return `type="button" data-chart-symbol="${escAttr(symbol)}" data-chart-name="${escAttr(name)}" aria-expanded="false"${coinId?` data-chart-coin="${escAttr(coinId)}"`: ''}`;
}
const NYSE_STOCKS=new Set(['BRK.B','JPM','LLY','V','MA','XOM','ORCL','BAC','KO','DIS','IBM','CVX','UNH','MCD','HD']);
function stockChartSymbol(market,symbol,code){
  if(market==='KR') return 'KRX:'+(code||symbol.replace(/\.(KS|KQ)$/,''));
  const ticker=symbol.toUpperCase().replace(/^BRK-B$/,'BRK.B');
  return (NYSE_STOCKS.has(ticker)?'NYSE:':'NASDAQ:')+ticker;
}
function closeInlineChart(returnFocus=false){
  if(!inlineChart) return;
  const {trigger,panel,observer}=inlineChart;
  inlineChart=null;
  observer?.disconnect();
  panel.remove();
  trigger.setAttribute('aria-expanded','false');
  trigger.removeAttribute('aria-controls');
  if(returnFocus) trigger.focus();
}
function renderChartRows(list,html){
  if(inlineChart?.trigger.parentElement!==list){
    list.innerHTML=html;
    return;
  }
  const {trigger,panel}=inlineChart;
  const template=document.createElement('template');
  template.innerHTML=html;
  const rows=[...template.content.children];
  const index=rows.findIndex(row=>row.dataset.chartSymbol===trigger.dataset.chartSymbol);
  if(index<0){
    closeInlineChart();
    list.innerHTML=html;
    return;
  }
  // Refresh quotes around the selected row without detaching its chart.
  const replacement=rows[index];
  for(const attr of replacement.attributes){
    if(attr.name!=='aria-expanded') trigger.setAttribute(attr.name,attr.value);
  }
  if(!replacement.hasAttribute('title')) trigger.removeAttribute('title');
  trigger.replaceChildren(...replacement.childNodes);
  for(const child of [...list.children]){
    if(child!==trigger&&child!==panel) child.remove();
  }
  trigger.before(...rows.slice(0,index));
  (panel.parentElement===list?panel:trigger).after(...rows.slice(index+1));
}
const FRED_CHARTS={'NASDAQ:IXIC':'NASDAQCOM','SP:SPX':'SP500','TVC:VIX':'VIXCLS'};
function inlineChartImage(symbol){
  const code=symbol.startsWith('KRX:')?symbol.slice(4):'';
  const naverCharts='https://ssl.pstatic.net/imgfinance/chart/';
  if(/^\d[A-Z0-9]{5}$/.test(code)) return {url:naverCharts+'item/candle/day/'+code+'.png',source:'네이버 증권 · 일봉'};
  if(code==='KOSPI'||code==='KOSDAQ') return {url:naverCharts+'main/'+code+'.png',source:'네이버 증권 · 당일 흐름'};
  const series=FRED_CHARTS[symbol];
  if(!series) return null;
  const start=new Date(Date.now()-90*24*3600000).toISOString().slice(0,10);
  const url=new URL('https://fred.stlouisfed.org/graph/fredgraph.png');
  url.search=new URLSearchParams({id:series,cosd:start,width:'500',height:'265'}).toString();
  return {url:url.href,source:'FRED · 최근 3개월 일별 종가'};
}
function mountInlineChart(panel,symbol,name){
  const body=panel.querySelector('.inline-chart-body');
  const status=panel.querySelector('.inline-chart-status');
  const source=panel.querySelector('.inline-chart-source');
  const image=inlineChartImage(symbol);
  const element=document.createElement(image?'img':'iframe');
  panel.classList.toggle('inline-chart-graphic',Boolean(image));
  source.hidden=false;
  source.textContent=image?.source||'TradingView';
  status.hidden=false;
  status.textContent='차트를 불러오는 중…';
  element.referrerPolicy='strict-origin-when-cross-origin';
  const timer=setTimeout(()=>{
    if(body.firstChild===element) status.textContent='차트 연결 지연 · ↻를 눌러 다시 시도';
  },8500);
  element.addEventListener('load',()=>{
    clearTimeout(timer);
    if(body.firstChild===element) status.hidden=true;
  },{once:true});
  element.addEventListener('error',()=>{
    clearTimeout(timer);
    if(body.firstChild===element) status.textContent='차트를 불러오지 못했어요 · ↻를 눌러 다시 시도';
  },{once:true});
  if(image){
    element.alt=name+' '+image.source+' 차트';
    element.src=image.url;
  }else{
    element.title=name+' 가격 차트';
    element.setAttribute('sandbox','allow-scripts allow-same-origin');
    const url=new URL('https://s.tradingview.com/widgetembed/');
    url.search=new URLSearchParams({
      symbol,interval:symbol.startsWith('BINANCE:')?'60':'D',theme:'dark',style:'1',locale:'kr',
      timezone:'Asia/Seoul',hidesidetoolbar:'1',hidetoptoolbar:'1',symboledit:'0',saveimage:'0',
      hideideas:'1',withdateranges:'1',popupbutton:'0',toolbarbg:'#101b2c',
    }).toString();
    element.src=url.href;
  }
  body.replaceChildren(element);
}
const CHART_RANGES={
  day:{label:'당일',yahoo:['1d','5m'],crypto:['15m',96],detail:'장중'},
  month:{label:'1개월',days:31,yahoo:['1mo','1d'],crypto:['1d',31],detail:'일봉'},
  quarter:{label:'3개월',days:92,yahoo:['3mo','1d'],crypto:['1d',92],detail:'일봉'},
  year:{label:'1년',days:365,yahoo:['1y','1wk'],crypto:['1w',53],detail:'주봉'},
};
const YAHOO_CHARTS={
  'NASDAQ:IXIC':'^IXIC','SP:SPX':'^GSPC','KRX:KOSPI':'^KS11','KRX:KOSDAQ':'^KQ11','TVC:VIX':'^VIX',
  'TVC:DXY':'DX-Y.NYB','FX_IDC:USDKRW':'KRW=X','FX_IDC:EURUSD':'EURUSD=X','FX_IDC:USDJPY':'JPY=X',
  'FX_IDC:GBPUSD':'GBPUSD=X','TVC:US10Y':'^TNX','TVC:US02Y':'2YY=F',
  'TVC:GOLD':'GC=F','TVC:SILVER':'SI=F','TVC:USOIL':'CL=F',
};
const chartCache=new Map();
const kstChartDate=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric'});
const kstChartTime=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function chartBar(time,open,high,low,close,volume){
  const price=quoteNumber(close);
  if(!Number.isFinite(time)||price===null||price<=0) return null;
  const o=quoteNumber(open),h=quoteNumber(high),l=quoteNumber(low);
  const ohlc=o>0&&l>0&&h>=Math.max(o,price)&&l<=Math.min(o,price);
  return {time,close:price,open:ohlc?o:null,high:ohlc?h:null,low:ohlc?l:null,volume:quoteNumber(volume)};
}
function historyResult(rows,source,unit,detail){
  const points=[...new Map(rows.filter(Boolean).map(p=>[p.time,p])).values()].sort((a,b)=>a.time-b.time);
  if(points.length<2) return null;
  return {points,source,unit,detail,candles:points.every(p=>p.open!==null)};
}
function naverChartTime(value){
  const s=String(value??'');
  if(!/^\d{8}(\d{6})?$/.test(s)) return NaN;
  return Date.parse(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8)+'T'+
    (s.length===8?'00:00:00':s.slice(8,10)+':'+s.slice(10,12)+':'+s.slice(12,14))+'+09:00');
}
function mergeNaverMinutes(points){
  const minutes=new Map();
  for(const p of [...points].sort((a,b)=>a.time-b.time)){
    const time=Math.floor(p.time/300000)*300000;
    const previous=minutes.get(time);
    if(!previous){minutes.set(time,{...p,time});continue;}
    previous.high=previous.high!==null&&p.high!==null?Math.max(previous.high,p.high):null;
    previous.low=previous.low!==null&&p.low!==null?Math.min(previous.low,p.low):null;
    if(previous.high===null||previous.low===null) previous.open=null;
    previous.close=p.close;
  }
  return [...minutes.values()];
}
async function chartFetch(url,parse,options={}){
  try{return await fetchParsedFast(url,async response=>parse(await response.json()),{timeout:5400,...options});}
  catch{return null;}
}
function chartUnit(yahoo,data){
  if(yahoo==='^TNX'||yahoo==='2YY=F') return '%';
  if(yahoo?.endsWith('=X')||yahoo?.startsWith('^')||yahoo==='DX-Y.NYB') return '';
  return data?.chart?.result?.[0]?.meta?.currency??'';
}
function fetchYahooHistory(symbol,range){
  const options=CHART_RANGES[range];
  const [span,interval]=options.yahoo;
  const url=new URL('https://query2.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(symbol));
  url.search=new URLSearchParams({range:span,interval,includePrePost:'false'}).toString();
  return chartFetch(url.href,data=>{
    const r=data?.chart?.result?.[0],q=r?.indicators?.quote?.[0];
    if(!Array.isArray(r?.timestamp)||!q) return null;
    return historyResult(r.timestamp.map((time,i)=>chartBar(time*1000,q.open?.[i],q.high?.[i],q.low?.[i],q.close?.[i],q.volume?.[i])),
      'Yahoo Finance',chartUnit(symbol,data),range==='day'?'5분봉':options.detail);
  },{preferProxy:true});
}
function fetchNaverHistory(symbol,range){
  const [exchange,code]=symbol.split(':');
  const domestic=exchange==='KRX';
  const index=code==='KOSPI'||code==='KOSDAQ';
  const foreignIndex={'NASDAQ:IXIC':'.IXIC','SP:SPX':'.INX','TVC:VIX':'.VIX'}[symbol];
  const reuters=exchange==='NYSE'?code+'.N':code+'.O';
  const market=domestic?'domestic':'foreign';
  const kind=index||foreignIndex?'index':'item';
  const ticker=domestic?code:(foreignIndex||reuters);
  const intraday=range==='day';
  const base=intraday?'https://stock.naver.com/api/securityService/chart/':'https://api.stock.naver.com/chart/';
  const url=new URL(base+market+'/'+kind+'/'+encodeURIComponent(ticker));
  url.searchParams.set('periodType',intraday?'day':range==='year'?'weekCandle':'dayCandle');
  return chartFetch(url.href,data=>{
    if(!Array.isArray(data?.priceInfos)) return null;
    const options=CHART_RANGES[range];
    const cutoff=intraday?0:Date.now()-(options.days+1)*86400000;
    const rows=data.priceInfos.map(row=>chartBar(naverChartTime(row.localDateTime??row.localDate),row.openPrice,row.highPrice,row.lowPrice,row.closePrice??row.currentPrice,
      intraday?null:row.accumulatedTradingVolume)).filter(row=>row&&row.time>=cutoff);
    return historyResult(intraday?mergeNaverMinutes(rows):rows,'네이버 증권',index||foreignIndex?'':domestic?'KRW':'USD',
      intraday?'5분 간격':options.detail);
  });
}
function fetchBinanceHistory(symbol,range){
  const [interval,limit]=CHART_RANGES[range].crypto;
  const url=new URL('https://data-api.binance.vision/api/v3/klines');
  url.search=new URLSearchParams({symbol,interval,limit:String(limit)}).toString();
  return chartFetch(url.href,rows=>{
    if(!Array.isArray(rows)) return null;
    return historyResult(rows.map(r=>chartBar(r[0],r[1],r[2],r[3],r[4],r[5])),'Binance','USDT',range==='day'?'15분봉':CHART_RANGES[range].detail);
  },{directOnly:true});
}
function fetchCoinGeckoHistory(id,range){
  if(!/^[a-z0-9-]+$/.test(id??'')) return null;
  const days=range==='day'?1:CHART_RANGES[range].days;
  const url=new URL('https://api.coingecko.com/api/v3/coins/'+encodeURIComponent(id)+'/market_chart');
  url.search=new URLSearchParams({vs_currency:'usd',days:String(days)}).toString();
  return chartFetch(url.href,data=>Array.isArray(data?.prices)?historyResult(data.prices.map(([t,p])=>chartBar(t,null,null,null,p)),
    'CoinGecko','USD','가격 이력'):null,{directOnly:true});
}
async function fetchChartHistory(symbol,coinId,range){
  const [exchange,ticker]=symbol.split(':');
  if(exchange==='BINANCE') return await fetchBinanceHistory(ticker,range)||await fetchCoinGeckoHistory(coinId,range);
  if(exchange==='UPBIT') return null;
  const yahoo=YAHOO_CHARTS[symbol]??(exchange==='KRX'&&!['KOSPI','KOSDAQ'].includes(ticker)?null:ticker.replace(/^BRK\.B$/,'BRK-B'));
  if(exchange==='KRX') return await fetchNaverHistory(symbol,range)||(yahoo?await fetchYahooHistory(yahoo,range):null);
  if(['NASDAQ','NYSE','SP'].includes(exchange)||symbol==='TVC:VIX'){
    // Race the exact listing's feeds so a slow proxy cannot hold up the chart.
    try{return await Promise.any([
      fetchYahooHistory(yahoo,range).then(d=>d??Promise.reject()),
      fetchNaverHistory(symbol,range).then(d=>d??Promise.reject()),
    ]);}catch{return null;}
  }
  return YAHOO_CHARTS[symbol]?fetchYahooHistory(yahoo,range):null;
}

function chartPrice(value,unit){
  if(!Number.isFinite(value)) return '—';
  const formatted=value.toLocaleString('ko-KR',{maximumFractionDigits:value>=1000&&unit==='KRW'?0:value<1?6:2});
  return unit==='KRW'?'₩'+formatted:unit==='%'?formatted+'%':formatted;
}
function chartDelta(chart){
  const points=chart.data.points;
  const a=points[0].close,b=points.at(-1).close;
  const d=(b/a-1)*100;
  const label=chart.panel.querySelector('.chart-move');
  label.textContent=(d>0?'+':'')+d.toFixed(2)+'%';
  label.className='chart-move '+chgClass(d);
}
function renderChartPoint(chart){
  const p=chart.data.points[chart.selected??chart.data.points.length-1];
  const {unit}=chart.data;
  const box=chart.panel.querySelector('.chart-point');
  const time=kstChartDate.format(p.time)+(chart.range==='day'?' '+kstChartTime.format(p.time):'');
  const values=[['시가',p.open],['고가',p.high],['저가',p.low],['종가',p.close]];
  box.innerHTML=`<span class="chart-point-date">${time}</span>`+values.filter(([,v])=>v!==null).map(([label,v])=>
    `<span>${label} <b>${chartPrice(v,unit)}</b></span>`).join('');
}
function drawMarketChart(chart){
  if(!chart.data) return;
  const canvas=chart.canvas,ctx=canvas.getContext('2d');
  if(!ctx) return;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(width<50||height<50) return;
  const dpr=Math.min(window.devicePixelRatio||1,2.5);
  if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  const points=chart.data.points,candles=chart.mode==='candles'&&chart.data.candles;
  const left=13,top=17,bottom=height-31,right=width-(width<450?62:89);
  const step=(right-left)/points.length;
  chart.plot={left,step};
  const x=i=>left+(i+.5)*step;
  const prices=points.flatMap(p=>candles?[p.high,p.low]:[p.close]);
  const min=Math.min(...prices),max=Math.max(...prices);
  const pad=Math.max((max-min)*.08,Math.abs(max)*.0003,.00000001);
  const lo=min-pad,hi=max+pad;
  const y=v=>top+(hi-v)/(hi-lo)*(bottom-top);
  ctx.font='11px ui-monospace,monospace';
  ctx.textBaseline='middle';
  for(let i=0;i<=4;i++){
    const price=hi-(hi-lo)*i/4,py=y(price);
    ctx.strokeStyle='#24354b';
    ctx.beginPath();ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();
    ctx.fillStyle='#98adc6';ctx.fillText(chartPrice(price,chart.data.unit),right+6,py);
  }
  const axisCount=width<450?3:5;
  ctx.fillStyle='#98adc6';
  for(let i=0;i<axisCount;i++){
    const p=points[Math.round(i*(points.length-1)/(axisCount-1))];
    const label=chart.range==='day'?kstChartTime.format(p.time):kstChartDate.format(p.time);
    const px=left+i*(right-left)/(axisCount-1);
    ctx.fillText(label,Math.min(right-ctx.measureText(label).width,Math.max(left,px-15)),height-12);
  }
  if(candles){
    const body=Math.max(1,Math.min(14,step*.66));
    points.forEach((p,i)=>{
      ctx.fillStyle=ctx.strokeStyle=p.close>=p.open?'#25d8a5':'#ff6579';
      ctx.beginPath();ctx.moveTo(x(i),y(p.high));ctx.lineTo(x(i),y(p.low));ctx.stroke();
      ctx.fillRect(x(i)-body/2,Math.min(y(p.open),y(p.close)),body,Math.max(1,Math.abs(y(p.open)-y(p.close))));
    });
  }else{
    const path=new Path2D();
    points.forEach((p,i)=>i?path.lineTo(x(i),y(p.close)):path.moveTo(x(i),y(p.close)));
    const fill=new Path2D(path);
    fill.lineTo(x(points.length-1),bottom);fill.lineTo(x(0),bottom);fill.closePath();
    const gradient=ctx.createLinearGradient(0,top,0,bottom);
    gradient.addColorStop(0,'#4a8dff40');gradient.addColorStop(1,'#4a8dff04');
    ctx.fillStyle=gradient;ctx.fill(fill);
    ctx.strokeStyle='#78adff';ctx.lineWidth=1.6;ctx.stroke(path);ctx.lineWidth=1;
  }
  if(chart.selected!==null){
    const i=chart.selected,p=points[i],px=x(i),py=y(p.close);
    ctx.strokeStyle='#91afcf';
    ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(px,top);ctx.lineTo(px,bottom);ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#e9f3ff';ctx.beginPath();ctx.arc(px,py,3,0,Math.PI*2);ctx.fill();
  }
}
function setChartPoint(chart,index){
  if(!chart.data||index===chart.selected) return;
  chart.selected=index;
  renderChartPoint(chart);
  drawMarketChart(chart);
}
function bindMarketChart(chart){
  const canvas=chart.canvas;
  chart.observer=new ResizeObserver(()=>drawMarketChart(chart));
  chart.observer.observe(canvas);
  function readPointer(e){
    if(!chart.data||!chart.plot) return;
    const index=Math.floor((e.clientX-canvas.getBoundingClientRect().left-chart.plot.left)/chart.plot.step);
    setChartPoint(chart,Math.min(chart.data.points.length-1,Math.max(0,index)));
  }
  canvas.addEventListener('pointerdown',readPointer);
  canvas.addEventListener('pointermove',readPointer);
  canvas.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')setChartPoint(chart,null);});
  canvas.addEventListener('keydown',e=>{
    if(!chart.data||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const last=chart.data.points.length-1,current=chart.selected??last;
    const index=e.key==='Home'?0:e.key==='End'?last:current+(e.key==='ArrowLeft'?-1:1);
    setChartPoint(chart,Math.max(0,Math.min(last,index)));
  });
}
function updateChartControls(chart){
  for(const control of chart.panel.querySelectorAll('[data-chart-range]')){
    control.setAttribute('aria-pressed',String(control.dataset.chartRange===chart.range));
  }
  for(const control of chart.panel.querySelectorAll('[data-chart-mode]')){
    control.setAttribute('aria-pressed',String(control.dataset.chartMode===chart.mode));
    control.disabled=!chart.data||(control.dataset.chartMode==='candles'&&!chart.data.candles);
  }
}
async function loadNativeChart(chart,refresh=false){
  const {panel,range,symbol}=chart;
  const state=panel.querySelector('.chart-state');
  const fallback=panel.querySelector('.inline-chart-view');
  chart.data=null;chart.plot=null;chart.selected=null;
  chart.canvas.hidden=true;fallback.hidden=true;
  fallback.querySelector('.inline-chart-body').replaceChildren();
  panel.querySelector('.inline-chart-source').hidden=true;
  panel.querySelector('.chart-point').textContent='';
  panel.querySelector('.chart-move').textContent='';
  panel.querySelector('.chart-reference').hidden=true;
  updateChartControls(chart);
  state.hidden=false;state.textContent='가격 이력을 불러오는 중…';
  const key=symbol+':'+range;
  const cached=chartCache.get(key);
  let request=cached?.request;
  if(refresh||!cached||Date.now()-cached.at>5*60000){
    request=fetchChartHistory(symbol,chart.trigger.dataset.chartCoin,range);
    chartCache.delete(key);
    chartCache.set(key,{request,at:Date.now()});
    if(chartCache.size>35)chartCache.delete(chartCache.keys().next().value);
  }
  chart.request=request;
  const data=await request;
  if(!data&&chartCache.get(key)?.request===request) chartCache.delete(key);
  if(inlineChart!==chart||chart.range!==range||chart.request!==request) return;
  if(!data){
    state.textContent='이 기간의 가격 이력을 받지 못했어요.';
    panel.querySelector('.chart-reference').hidden=false;
    return;
  }
  chart.data=data;chart.canvas.hidden=false;state.hidden=true;
  if(!data.candles)chart.mode='line';
  updateChartControls(chart);
  const source=panel.querySelector('.inline-chart-source');
  source.textContent=[data.source,data.detail,data.unit,'한국 시간'].filter(Boolean).join(' · ');
  source.hidden=false;
  chartDelta(chart);
  renderChartPoint(chart);
  drawMarketChart(chart);
}

function toggleInlineChart(trigger){
  if(inlineChart?.trigger===trigger){closeInlineChart();return;}
  closeInlineChart();
  const {chartSymbol:symbol,chartName:name}=trigger.dataset;
  if(!/^[A-Z0-9_]+:[A-Z0-9_.!-]+$/.test(symbol)) return;
  const panel=document.createElement('section');
  panel.id='inline-market-chart';
  panel.className='inline-chart native-market-chart';
  panel.setAttribute('aria-labelledby','inline-chart-title');
  const ranges=Object.entries(CHART_RANGES).map(([range,opt])=>`<button type="button" data-chart-range="${range}" aria-pressed="false">${opt.label}</button>`).join('');
  panel.innerHTML=`<div class="chart-workspace-head">
    <div class="chart-identity"><h3 id="inline-chart-title">${escHtml(name)}</h3><span class="chart-move"></span></div>
    <div class="inline-chart-actions">
      ${trigger.dataset.market?'<button type="button" data-chart-action="detail">기업 정보</button>':''}
      <button type="button" data-chart-action="reload" aria-label="차트 다시 불러오기">↻</button>
      <button type="button" data-chart-action="close" aria-label="차트 닫기">×</button>
    </div>
  </div>
  <div class="chart-toolbar">
    <div role="group" aria-label="차트 기간">${ranges}</div>
    <div role="group" aria-label="차트 종류">
      <button type="button" data-chart-mode="candles" aria-pressed="false">캔들</button>
      <button type="button" data-chart-mode="line" aria-pressed="false">라인</button>
    </div>
  </div>
  <div class="chart-point"></div>
  <div class="chart-state" role="status"></div>
  <canvas class="market-canvas" tabindex="0" aria-label="${escAttr(name)} 가격 차트. 좌우 방향키로 가격 확인" hidden></canvas>
  <button type="button" class="chart-reference" data-chart-action="reference" hidden>원본 차트 불러오기</button>
  <div class="inline-chart-view" hidden>
    <div class="inline-chart-body"></div><div class="inline-chart-status" role="status"></div>
  </div>
  <div class="inline-chart-source" hidden></div>`;
  const chart={trigger,panel,symbol,range:'quarter',mode:'candles',data:null,selected:null,canvas:panel.querySelector('canvas')};
  panel.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {chartAction:action,chartRange:range,chartMode:mode}=button.dataset;
    if(action==='close') closeInlineChart(true);
    if(action==='reload') loadNativeChart(chart,true);
    if(action==='detail') openStockDetailFromRow(trigger);
    if(action==='reference'){
      panel.querySelector('.chart-state').hidden=true;
      panel.querySelector('.chart-reference').hidden=true;
      panel.querySelector('.inline-chart-view').hidden=false;
      mountInlineChart(panel,symbol,name);
    }
    if(range&&range!==chart.range){
      chart.range=range;
      loadNativeChart(chart);
    }
    if(mode&&chart.data){
      chart.mode=mode;
      updateChartControls(chart);
      drawMarketChart(chart);
    }
  });
  inlineChart=chart;
  trigger.setAttribute('aria-expanded','true');
  trigger.setAttribute('aria-controls',panel.id);
  const group=trigger.closest('.market-panel,.overview-grid,.movers-grid');
  if(!mobileMarket&&group)group.after(panel);else trigger.after(panel);
  bindMarketChart(chart);
  loadNativeChart(chart);
  const bounds=panel.getBoundingClientRect();
  if(bounds.top<0||bounds.top>window.innerHeight-220)panel.scrollIntoView({block:'start'});
}

document.addEventListener('click',e=>{
  const trigger=e.target.closest('button[data-chart-symbol]');
  if(trigger) toggleInlineChart(trigger);
});

/* ---------- 느린/죽은 프록시 빨리 포기 ---------- */
async function fetchT(url, ms=8000){
  const ctrl=new AbortController();
  const t=setTimeout(()=>ctrl.abort(), ms);
  try{ return await fetch(url,{signal:ctrl.signal}); }
  finally{ clearTimeout(t); }
}
function readSaved(name){
  try{
    const local=localStorage.getItem(name);
    if(local) return local;
    const hit=document.cookie.split('; ').find(v=>v.startsWith(name+'='));
    return hit?decodeURIComponent(hit.slice(name.length+1)):'';
  }catch(e){ return ''; }
}
function writeSaved(name,value){
  try{
    if(value){
      localStorage.setItem(name,value);
      document.cookie=`${name}=${encodeURIComponent(value)}; max-age=31536000; path=/; SameSite=Lax`;
    }else{
      localStorage.removeItem(name);
      document.cookie=`${name}=; max-age=0; path=/; SameSite=Lax`;
    }
  }catch(e){}
}
// Start the next permitted route only if the first is slow; abort the rest
// as soon as a response has been parsed and validated. One deadline covers
// headers AND the response body, not one timeout per proxy.
function fetchParsedFast(target,parse,{preferProxy=false,directOnly=false,timeout=6500}={}){
  const proxies=directOnly?[]:PROXIES().map(p=>p(target));
  const routes=[...new Set(preferProxy?[...proxies,target]:[target,...proxies])];
  const ctrl=new AbortController();
  return new Promise((resolve,reject)=>{
    let next=0,active=0,done=false,hedge=null,deadline=null;
    function finish(ok,value){
      if(done) return;
      done=true; clearTimeout(hedge); clearTimeout(deadline); ctrl.abort();
      if(ok) resolve(value); else reject(value);
    }
    function launch(){
      if(done||next>=routes.length) return;
      const url=routes[next++]; active++;
      (async()=>{
        try{
          const r=await fetch(url,{signal:ctrl.signal,credentials:'omit'});
          if(r.status===429){finish(false,new Error('request rate limited'));return;}
          if(!r.ok) throw new Error('HTTP '+r.status);
          const data=await parse(r);
          if(data===null||data===undefined) throw new Error('invalid data');
          finish(true,data);
        }catch(e){
          active--;
          if(done) return;
          if(active===0){
            clearTimeout(hedge); hedge=null;
            if(next<routes.length) launch(); else finish(false,new Error('all routes failed'));
          }
        }
      })();
      if(next<routes.length){
        clearTimeout(hedge);
        hedge=setTimeout(launch,preferProxy?850:650);
      }
    }
    deadline=setTimeout(()=>finish(false,new Error('request deadline')),timeout);
    launch();
  });
}
function fetchJsonFast(url,accept=d=>d!=null,opts={}){
  return fetchParsedFast(url,async r=>{
    const d=await r.json(); return accept(d)?d:null;
  },opts);
}
const HOUR=3600000;
function readTimed(key,maxAge){
  const record=readLocalJson(key);
  return record&&Number.isFinite(record.at)&&Date.now()-record.at<=maxAge&&record.data!=null?record:null;
}
function writeTimed(key,data,at=Date.now()){ writeLocalJson(key,{at,data}); }
function dataStatus(message,warning=false){
  return '<div class="data-status'+(warning?' delayed':'')+'">'+escHtml(message)+'</div>';
}
function receivedAt(at){
  return at?new Date(at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'}):'시간 미상';
}
function delayedPanel(message,handler,link='',label='원본에서 보기'){
  return '<div class="err">'+escHtml(message)+'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="refresh" onclick="'+handler+'">다시 시도</button>'+(link?'<a class="detail-action" href="'+escAttr(link)+'" target="_blank" rel="noopener">'+escHtml(label)+' ↗</a>':'')+'</div></div>';
}
/* ---------- 프록시 목록 (내 전용 프록시를 최우선) ---------- */
function getProxyBase(){ return readSaved('proxyBase').replace(/\/+$/,''); }
function PROXIES(){
  const list=[];
  const my=getProxyBase();
  if(my) list.push(u=>`${my}/?url=${encodeURIComponent(u)}`);
  list.push(u=>`https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`);
  list.push(u=>`https://corsproxy.io/?url=${encodeURIComponent(u)}`);
  list.push(u=>`https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(u)}`);
  return list;
}

/* ---------- 코인 가격 ---------- */
const PRIMARY_COINS=[
  {id:'bitcoin',symbol:'btc',name:'Bitcoin'},
  {id:'ethereum',symbol:'eth',name:'Ethereum'},
  {id:'solana',symbol:'sol',name:'Solana'},
  {id:'ripple',symbol:'xrp',name:'XRP'},
  {id:'binancecoin',symbol:'bnb',name:'BNB'},
];
function renderPrimaryCoins(quotes=new Map(),status=''){
  const rows=PRIMARY_COINS.map(coin=>{
    const quote=quotes.get(coin.id);
    const ch=quote?.price_change_percentage_24h;
    const change=Number.isFinite(ch)?`<span class="chg ${chgClass(ch)}">${arrow(ch)} ${chgStr(ch)}</span>`:'';
    return `<button class="row chart-trigger" ${chartAttrs(coinTv(coin.symbol),coin.name,coin.id)}>
      <span class="name">${coin.symbol.toUpperCase()}<small>${coin.name}</small></span>
      <span class="val"><span class="price">${quote?'$'+fmtPrice(quote.current_price):'—'}</span>${change}</span>
    </button>`;
  }).join('');
  renderChartRows($('crypto'),status+rows);
}
async function loadCrypto(){
  if(!_tickerCrypto.length) renderPrimaryCoins(new Map(),dataStatus('코인 시세 요청 중…'));
  try{
    const ids=PRIMARY_COINS.map(coin=>coin.id).join(',');
    const url=`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&price_change_percentage=24h`;
    const data=await fetchJsonFast(url, d=>Array.isArray(d)&&d.length>0);
    const quotes=new Map(data.filter(c=>Number.isFinite(c?.current_price)).map(c=>[c.id,c]));
    const ticker=[];
    for(const coin of PRIMARY_COINS){
      const quote=quotes.get(coin.id);
      if(quote) ticker.push({name:coin.symbol.toUpperCase(),price:'$'+fmtPrice(quote.current_price),ch:quote.price_change_percentage_24h});
    }
    if(!ticker.length) throw new Error('No primary coin quotes received');
    _tickerCrypto=ticker;
    updateTicker();
    renderPrimaryCoins(quotes);
  }catch(e){
    if(!_tickerCrypto.length) renderPrimaryCoins(new Map(),dataStatus('코인 시세 연결 지연',true));
    else if(!$('crypto').querySelector('.data-status')) $('crypto').insertAdjacentHTML('afterbegin',dataStatus('연결 지연 · 이전 코인 시세',true));
  }
}

/* ---------- 코인 급등락: 시총 상위 250 + 실거래 가능성 필터 ---------- */
const CRYPTO_MIN_24H_VOLUME=20_000_000;
const CRYPTO_EXCLUDED_SYMBOLS=new Set([
  'usdt','usdc','dai','fdusd','usde','usdd','tusd','usds','pyusd','frax','crvusd','lusd','gusd','usdp','eurc','usd0','usdtb',
  'wbtc','cbbtc','weth','steth','wsteth','reth','weeth','eeth','ezeth','meth','jitosol','bnsol'
]);
const CRYPTO_EXCLUDED_IDS=new Set([
  'tether','usd-coin','dai','first-digital-usd','ethena-usde','usdd','true-usd','usds','paypal-usd','frax','crvusd','liquity-usd','gemini-dollar','pax-dollar','eurc','usual-usd','usdtb',
  'wrapped-bitcoin','coinbase-wrapped-btc','weth','staked-ether','wrapped-steth','rocket-pool-eth','wrapped-eeth','ether-fi-staked-eth','renzo-restaked-eth','mantle-staked-ether','jito-staked-sol','binance-staked-sol'
]);
function isTradableCrypto(c){
  const symbol=String(c.symbol||'').toLowerCase(), id=String(c.id||'').toLowerCase(), name=String(c.name||'');
  if((Number(c.total_volume)||0)<CRYPTO_MIN_24H_VOLUME) return false;
  if(CRYPTO_EXCLUDED_SYMBOLS.has(symbol)||CRYPTO_EXCLUDED_IDS.has(id)) return false;
  if(/\b(?:wrapped|bridged|staked|liquid staking)\b/i.test(name)) return false;
  return typeof c.price_change_percentage_24h==='number';
}
async function loadMovers(){
  try{
    const url='https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h';
    const d=await fetchJsonFast(url, v=>Array.isArray(v)&&v.length>0);
    const valid=d.filter(isTradableCrypto);
    const sorted=[...valid].sort((a,b)=>b.price_change_percentage_24h-a.price_change_percentage_24h);
    const gain=sorted.slice(0,10), lose=sorted.slice(-10).reverse();
    const render=arr=>arr.map((c,i)=>{
      const ch=c.price_change_percentage_24h;
      return `<button class="row chart-trigger" ${chartAttrs(coinTv(c.symbol),c.name,c.id)}>
        <span class="name"><span class="rank">${i+1}</span>${escHtml(c.symbol.toUpperCase())}<small>${escHtml(c.name)}</small></span>
        <span class="val">
          <span class="price">$${fmtPrice(c.current_price)}</span>
          <span class="chg ${chgClass(ch)}">${arrow(ch)} ${chgStr(ch)}</span>
        </span>
      </button>`;
    }).join('');
    renderChartRows($('gainers'),render(gain));
    renderChartRows($('losers'),render(lose));
    const volatile=valid.map(c=>{
      const low=Number(c.low_24h)||0, high=Number(c.high_24h)||0;
      const range=low>0?((high-low)/low)*100:0;
      const turnover=c.market_cap>0?(Number(c.total_volume)||0)/c.market_cap*100:0;
      const move=Math.abs(c.price_change_percentage_24h||0);
      const score=move*.45+range*.35+Math.min(turnover,25)*.2;
      return {...c,range,turnover,score};
    }).filter(c=>c.range>0).sort((a,b)=>b.score-a.score).slice(0,10);
    renderChartRows($('volatility'),volatile.map((c,i)=>`<button class="vol-row chart-trigger" ${chartAttrs(coinTv(c.symbol),c.name,c.id)}>
      <span class="vol-rank">${String(i+1).padStart(2,'0')}</span>
      <span class="vol-name">${escHtml(c.symbol.toUpperCase())}<small>${escHtml(c.name)}</small></span>
      <span class="vol-metric ${chgClass(c.price_change_percentage_24h)}"><small>24H 등락</small>${chgStr(c.price_change_percentage_24h)}</span>
      <span class="vol-metric"><small>장중 범위</small>${c.range.toFixed(1)}%</span>
      <span class="vol-metric"><small>회전율</small>${c.turnover.toFixed(1)}%</span>
      <span class="vol-score">${c.score.toFixed(1)}</span>
    </button>`).join(''));
  }catch(e){
    renderChartRows($('gainers'),'<div class="err">불러오기 실패</div>');
    renderChartRows($('losers'),'<div class="err">불러오기 실패</div>');
    renderChartRows($('volatility'),'<div class="err">변동성 데이터를 불러오지 못했어요.</div>');
  }
}

/* ---------- 공포탐욕지수 ---------- */
function fngColor(v){
  if(v<25) return '#ff4d5e';
  if(v<45) return '#ff8c42';
  if(v<55) return '#ffd23f';
  if(v<75) return '#9be15d';
  return '#1fd17a';
}
function fngKo(label){
  const m={'Extreme Fear':'극단적 공포','Fear':'공포','Neutral':'중립','Greed':'탐욕','Extreme Greed':'극단적 탐욕'};
  return m[label]||label;
}
async function loadFng(){
  try{
    const d=await fetchJsonFast('https://api.alternative.me/fng/',d=>Number.isFinite(Number(d?.data?.[0]?.value))&&!!d?.data?.[0]?.value_classification);
    const v=parseInt(d.data[0].value), label=d.data[0].value_classification;
    const col=fngColor(v);
    // 반원 게이지: 0~100을 180도에 매핑
    const ang=Math.PI*(1-v/100); // 왼쪽(180도)=0, 오른쪽(0도)=100
    const cx=90,cy=90,rr=72;
    const nx=cx+rr*Math.cos(ang), ny=cy-rr*Math.sin(ang);
    $('fng').innerHTML=`
      <svg viewBox="0 0 180 100">
        <path d="M18 90 A72 72 0 0 1 162 90" fill="none" stroke="#23272f" stroke-width="12" stroke-linecap="round"/>
        <path d="M18 90 A72 72 0 0 1 162 90" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round"
              stroke-dasharray="${Math.PI*72}" stroke-dashoffset="${Math.PI*72*(1-v/100)}"/>
        <circle cx="${nx}" cy="${ny}" r="6" fill="${col}"/>
      </svg>
      <div class="fng-val" style="color:${col}">${v}</div>
      <div class="fng-label" style="color:${col}">${fngKo(label)}</div>`;
  }catch(e){ $('fng').innerHTML='<div class="err">공포탐욕지수 불러오기 실패</div>'; }
}

/* ---------- 상단 티커 ---------- */
let _tickerCrypto=[];
function updateTicker(){
  const el=$('ticker-track'); if(!el) return;
  const items=[];
  _tickerCrypto.forEach(c=>items.push(c));
  // 주요 지표 몇 개 추가
  const pick=[['^IXIC','나스닥'],['^GSPC','S&P'],['^KS11','코스피'],['DX-Y.NYB','달러인덱스'],['GC=F','금'],['^TNX','미10년']];
  pick.forEach(([sym,name])=>{
    const d=_metricCache&&_metricCache[sym];
    if(d) items.push({name, price:(sym==='^TNX'?d.price.toFixed(2)+'%':d.price.toLocaleString('en-US',{maximumFractionDigits:2})), ch:d.ch});
  });
  if(!items.length) return;
  const one=items.map(it=>{
    const cls=it.ch>0?'up':(it.ch<0?'down':'flat');
    const arr=it.ch>0?'▲':(it.ch<0?'▼':'·');
    const change=Number.isFinite(it.ch)?`<span class="tk-chg ${cls}">${arr}${chgStr(it.ch)}</span>`:'';
    return `<span class="tk"><span class="tk-name">${it.name}</span><span class="tk-val">${it.price}</span>${change}</span>`;
  }).join('');
  el.innerHTML=one+one; // 이음새 없는 무한 스크롤용 2배
}

/* ---------- 마켓 지표 ---------- */
const METRICS=[
  // 지수
  {grp:'index', sym:'^IXIC', name:'나스닥', tv:'NASDAQ:IXIC'},
  {grp:'index', sym:'^GSPC', name:'S&P 500', tv:'SP:SPX'},
  {grp:'index', sym:'^KS11', name:'코스피', tv:'KRX:KOSPI'},
  {grp:'index', sym:'^KQ11', name:'코스닥', tv:'KRX:KOSDAQ'},
  {grp:'index', sym:'^VIX',  name:'VIX', note:'변동성', tv:'TVC:VIX'},
  // 환율·금리
  {grp:'fx', sym:'DX-Y.NYB', name:'달러인덱스', dec:2, tv:'TVC:DXY'},
  {grp:'fx', sym:'KRW=X',    name:'달러/원', unit:'₩', dec:1, tv:'FX_IDC:USDKRW'},
  {grp:'fx', sym:'EURUSD=X', name:'유로/달러', dec:4, tv:'FX_IDC:EURUSD'},
  {grp:'fx', sym:'JPY=X',    name:'달러/엔', dec:2, tv:'FX_IDC:USDJPY'},
  {grp:'fx', sym:'GBPUSD=X', name:'파운드/달러', dec:4, tv:'FX_IDC:GBPUSD'},
  {grp:'fx', sym:'^TNX',     name:'미국 10년물', pct:true, tv:'TVC:US10Y'},
  {grp:'fx', sym:'2YY=F',    name:'미국 2년물', pct:true, tv:'TVC:US02Y'},
  // 원자재
  {grp:'comm', sym:'GC=F', name:'금', unit:'$', tv:'TVC:GOLD'},
  {grp:'comm', sym:'SI=F', name:'은', unit:'$', tv:'TVC:SILVER'},
  {grp:'comm', sym:'CL=F', name:'WTI 원유', unit:'$', tv:'TVC:USOIL'},
];
// 대장주 (Yahoo 묶음 호출에 함께 실어 가져옴)
const US_LEADERS=[
  {sym:'NVDA',  name:'엔비디아'},
  {sym:'AAPL',  name:'애플'},
  {sym:'GOOGL', name:'알파벳'},
  {sym:'MSFT',  name:'마이크로소프트'},
  {sym:'AMZN',  name:'아마존'},
  {sym:'META',  name:'메타'},
  {sym:'AVGO',  name:'브로드컴'},
  {sym:'TSLA',  name:'테슬라'},
  {sym:'BRK-B', name:'버크셔 해서웨이'},
  {sym:'JPM',   name:'JP모건'},
];
const KR_LEADERS=[
  {sym:'005930.KS', code:'005930', name:'삼성전자'},
  {sym:'000660.KS', code:'000660', name:'SK하이닉스'},
  {sym:'402340.KS', code:'402340', name:'SK스퀘어'},
  {sym:'005380.KS', code:'005380', name:'현대차'},
  {sym:'009150.KS', code:'009150', name:'삼성전기'},
  {sym:'373220.KS', code:'373220', name:'LG에너지솔루션'},
  {sym:'032830.KS', code:'032830', name:'삼성생명'},
  {sym:'028260.KS', code:'028260', name:'삼성물산'},
  {sym:'329180.KS', code:'329180', name:'HD현대중공업'},
  {sym:'105560.KS', code:'105560', name:'KB금융'},
];
const NAVER_METRICS=[
  {group:'domesticIndex',param:'domesticIndexCodes',symbols:{KOSPI:'^KS11',KOSDAQ:'^KQ11'}},
  {group:'foreignIndex',param:'foreignIndexCodes',symbols:{'.IXIC':'^IXIC','.INX':'^GSPC','.VIX':'^VIX'}},
  {group:'governmentBond',param:'bondCodes',symbols:{'US10YT=RR':'^TNX','US2YT=RR':'2YY=F'}},
  {group:'commodity',param:'commodityCodes',symbols:{GCcv1:'GC=F',SIcv1:'SI=F',CLcv1:'CL=F'}},
];
const FX_METRICS={DXY:'DX-Y.NYB',USDKRW:'KRW=X',EURUSD:'EURUSD=X',USDJPY:'JPY=X',GBPUSD:'GBPUSD=X'};
const QUOTE_MAX_AGE=7*24*HOUR;
const mobileMarket=window.matchMedia('(max-width: 700px)').matches;
let _usdkrw=null;
function quoteNumber(value){
  if(typeof value==='number') return Number.isFinite(value)?value:null;
  if(typeof value!=='string'||!value.trim()) return null;
  const n=Number(value.replace(/[,％%]/g,'').replace(/−/g,'-'));
  return Number.isFinite(n)?n:null;
}
function sourceQuote(value,change,timestamp,source,label){
  const price=quoteNumber(value),asOf=Date.parse(timestamp);
  if(price===null||price<=0||!Number.isFinite(asOf)||Date.now()-asOf>QUOTE_MAX_AGE||asOf>Date.now()+60000) return null;
  return {price,ch:quoteNumber(change),asOf,source,label};
}
function parseNaverMetrics(data){
  const quotes={};
  for(const {group,symbols} of NAVER_METRICS){
    for(const [code,sym] of Object.entries(symbols)){
      const p=data?.[group]?.[code]?.price;
      if(!p) continue;
      const label=p.marketState==='CLOSE'?'장 마감':p.priceDataType==='delayedPrice'?'지연 시세':'';
      const q=sourceQuote(p.currentYield??p.currentPrice,p.yieldChangeRate??p.changeRate,p.localTradedAt,'네이버 증권',label);
      if(q) quotes[sym]=q;
    }
  }
  return Object.keys(quotes).length?quotes:null;
}
function parseFxMetrics(data){
  const quotes={};
  for(const [code,sym] of Object.entries(FX_METRICS)){
    const p=data?.[code];
    if(!p) continue;
    const closed=p.marketState==='closed',delayed=p.stale===true;
    const q=sourceQuote(p.mid,closed||delayed?null:p.dayDiffPercent,p.lastQuoteAt,'Biquote 중개사 호가',
      closed?'장 마감 · 참고':delayed?'지연 · 참고':'참고');
    if(q) quotes[sym]=q;
  }
  return Object.keys(quotes).length?quotes:null;
}
async function fetchMarketSource(path,params,parse,options){
  const target=new URL(path);
  target.search=params;
  try{
    return await fetchParsedFast(target.href,async r=>parse(await r.json()),options);
  }catch(e){return null;}
}
function fetchNaverMetrics(){
  const params=new URLSearchParams({includeBreadth:'false',includeTrend:'false'});
  for(const {param,symbols} of NAVER_METRICS) params.set(param,Object.keys(symbols).join(','));
  return fetchMarketSource('https://stock.naver.com/api/securityService/integration/v1/indicators',params,parseNaverMetrics,{timeout:4800});
}
function fetchFxMetrics(){
  const params=new URLSearchParams();
  for(const code of Object.keys(FX_METRICS)) params.append('symbols',code);
  return fetchMarketSource('https://biquote.io/api/latest',params,parseFxMetrics,{directOnly:true,timeout:4200});
}
function parseMarketSnapshot(snapshot){
  const at=Date.parse(snapshot?.retrievedAt);
  if(!Number.isFinite(at)||Date.now()-at>QUOTE_MAX_AGE||at>Date.now()+60000) return null;
  const data=parseNaverMetrics(snapshot.data);
  return data?{at,data}:null;
}
const MARKET_SNAPSHOT_URL='https://raw.githubusercontent.com/l01099646680-rgb/market-dashboard/market-data/market-quotes.json';
async function loadMarketSnapshot(url){
  try{
    const snapshot=await fetchParsedFast(url,async r=>parseMarketSnapshot(await r.json()),{directOnly:true,timeout:3200});
    let changed=false;
    for(const [sym,q] of Object.entries(snapshot.data)){
      const existing=_metricCache[sym];
      if(existing){
        if(receivedThisRound(sym)||existing.asOf>q.asOf) continue;
        if(existing.asOf===q.asOf&&(!existing.saved||existing.at>=snapshot.at)) continue;
      }
      _metricCache[sym]={...q,at:snapshot.at,saved:true,label:q.label==='장 마감'?q.label:'저장 시세'};
      changed=true;
    }
    if(changed){
      writeTimed(MARKET_CACHE_KEY,_metricCache);
      renderMarketMetrics();
    }
  }catch(e){}
}
function yahooQuote(price,previous,percent){
  if(!Number.isFinite(price)||price<=0) return null;
  const ch=Number.isFinite(previous)&&previous>0?(price-previous)/previous*100:(Number.isFinite(percent)?percent:null);
  return Number.isFinite(ch)?{price,ch}:null;
}
async function fetchYahoo(sym){
  const target=`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}`;
  try{
    return await fetchParsedFast(target,async r=>{
      const d=await r.json(),m=d?.chart?.result?.[0]?.meta;
      return m?yahooQuote(m.regularMarketPrice,m.chartPreviousClose||m.previousClose):null;
    },{preferProxy:true,timeout:4500});
  }catch(e){return null;}
}
function parseSpark(d){
  const map={};
  const res=d?.spark?.result;
  if(Array.isArray(res)){
    for(const it of res){
      const m=it?.response?.[0]?.meta;
      const q=m&&yahooQuote(m.regularMarketPrice,m.chartPreviousClose||m.previousClose);
      if(q&&it.symbol) map[it.symbol]=q;
    }
  }else{
    for(const [key,it] of Object.entries(d||{})){
      if(!it||!Array.isArray(it.close)) continue;
      const price=[...it.close].reverse().find(Number.isFinite)??it.fulldayPrice;
      const q=yahooQuote(price,it.chartPreviousClose||it.previousClose,it.fulldayChangePercent);
      if(q) map[it.symbol||key]=q;
    }
  }
  return Object.keys(map).length?map:null;
}
async function fetchSparkChunk(symbols){
  const q=symbols.map(encodeURIComponent).join(',');
  const target=`https://query2.finance.yahoo.com/v8/finance/spark?symbols=${q}&range=1d&interval=1d`;
  try{
    return await fetchParsedFast(target,async r=>parseSpark(await r.json()),{preferProxy:true,timeout:7000});
  }catch(e){return null;}
}
function fmtMetricVal(item, price){
  if(item.pct) return price.toFixed(2)+'%';
  if(item.unit==='$') return '$'+price.toLocaleString('en-US',{maximumFractionDigits: price>=100?0:2});
  if(item.unit==='₩') return '₩'+price.toLocaleString('en-US',{maximumFractionDigits: item.dec??0});
  return price.toLocaleString('en-US',{maximumFractionDigits: item.dec??2});
}
function metricRow(name, valStr, ch, note, valCls, tv, quoteInfo){
  const chHtml = (typeof ch==='number' && !isNaN(ch))
    ? `<span class="chg ${chgClass(ch)}">${arrow(ch)} ${chgStr(ch)}</span>`
    : `<span class="chg flat"></span>`;
  const inner = `<span class="mname">${name}${note?`<small>${escHtml(note)}</small>`:''}</span>
    <span class="mval ${valCls||''}">${valStr}</span>
    ${chHtml}`;
  return tv
    ? `<button class="mrow chart-trigger" ${chartAttrs(tv,name)}${quoteInfo?` title="${escAttr(quoteInfo)}"`:''}>${inner}</button>`
    : `<div class="mrow">${inner}</div>`;
}
// 동시 호출 수 제한 (프록시 과부하 방지)
async function mapPool(items, worker, poolSize){
  const out=new Array(items.length); let i=0;
  async function run(){ while(i<items.length){ const idx=i++; out[idx]=await worker(items[idx], idx); } }
  await Promise.all(Array.from({length:Math.min(poolSize,items.length)}, run));
  return out;
}
const MARKET_CACHE_KEY='marketDeskQuotesV1';
const cachedQuotes=readTimed(MARKET_CACHE_KEY,QUOTE_MAX_AGE);
const _metricCache={};
for(const [sym,q] of Object.entries(cachedQuotes?.data||{})){
  if(validMarketQuote(q)&&Number.isFinite(q.at)&&Date.now()-q.at<QUOTE_MAX_AGE)
    _metricCache[sym]=q;
}
function validMarketQuote(q){
  return q&&Number.isFinite(q.price)&&q.price>0&&(Number.isFinite(q.ch)||q.ch===null);
}
let _metricsLoading=false,_metricRoundStart=0;
function receivedThisRound(sym){
  return _metricCache[sym]?.at>=_metricRoundStart;
}
function metricStatus(symbols){
  const quotes=symbols.map(sym=>_metricCache[sym]).filter(Boolean);
  const fresh=quotes.filter(q=>_metricRoundStart&&q.at>=_metricRoundStart).length;
  const newest=quotes.length?Math.max(...quotes.map(q=>q.at)):0;
  const count=quotes.length;
  if(count===symbols.length&&quotes.every(q=>q.saved))
    return dataStatus('저장 시세 · 기준 '+receivedAt(Math.max(...quotes.map(q=>q.asOf))),true);
  if(fresh===symbols.length) return dataStatus('수신 '+receivedAt(newest));
  if(count){
    const state=_metricsLoading?'갱신 중':'일부 연결 지연';
    return dataStatus(state+' · 이번 수신 '+fresh+'/'+symbols.length+' · 최근 '+receivedAt(newest)+(count>fresh?' · 이전 값 포함':''),true);
  }
  return _metricsLoading?dataStatus('데이터 요청 중…'):dataStatus('연결 지연 · 다시 시도',true);
}
function mergeQuotes(map){
  if(!map) return false;
  const now=Date.now();
  const allowed=new Set([...METRICS,...US_LARGE_CAPS,...KR_LEADERS].map(m=>m.sym));
  let n=0;
  for(const [sym,q] of Object.entries(map)){
    if(allowed.has(sym)&&validMarketQuote(q)){
      if(_metricCache[sym]?.saved&&Number.isFinite(q.asOf)&&q.asOf<_metricCache[sym].asOf) continue;
      _metricCache[sym]={...q,at:now}; n++;
    }
  }
  if(n){writeTimed(MARKET_CACHE_KEY,_metricCache,now);return true;}
  return false;
}
function leaderRows(list, cur){
  return list.map(it=>{
    const market=cur==='₩'?'KR':'US';
    const d=_metricCache[it.sym];
    if(!d) return `<button class="row stock-row chart-trigger" ${chartAttrs(stockChartSymbol(market,it.sym,it.code),it.name)} data-market="${market}" data-symbol="${escAttr(it.sym)}" data-code="${escAttr(it.code||'')}" data-name="${escAttr(it.name)}" data-price="" data-change=""><span class="name">${it.name}</span><span class="val"><span class="price flat">—</span></span></button>`;
    const valStr = cur==='₩' ? '₩'+d.price.toLocaleString('en-US',{maximumFractionDigits:0}) : '$'+fmtPrice(d.price);
    return `<button class="row stock-row chart-trigger" ${chartAttrs(stockChartSymbol(market,it.sym,it.code),it.name)} data-market="${market}" data-symbol="${escAttr(it.sym)}" data-code="${escAttr(it.code||'')}" data-name="${escAttr(it.name)}" data-price="${escAttr(valStr)}" data-change="${d.ch}">
      <span class="name">${it.name}</span>
      <span class="val"><span class="price">${valStr}</span><span class="chg ${chgClass(d.ch)}">${arrow(d.ch)} ${chgStr(d.ch)}</span></span>
    </button>`;
  }).join('');
}
function renderMarketMetrics(){
  for(const grp of ['index','fx','comm']){
    const list=METRICS.filter(m=>m.grp===grp);
    const rows=list.map(m=>{
      const d=_metricCache[m.sym];
      if(m.sym==='KRW=X'&&d) _usdkrw=d.price;
      if(!d) return metricRow(m.name,'—',NaN,m.note,'',m.tv);
      const note=[m.note,d.label].filter(Boolean).join(' · ');
      const quoteInfo=d.asOf?d.source+' · '+receivedAt(d.asOf)+' KST':'';
      return metricRow(m.name,fmtMetricVal(m,d.price),d.ch,note,'',m.tv,quoteInfo);
    }).join('');
    renderChartRows($('grp-'+grp),metricStatus(list.map(m=>m.sym))+rows);
  }
  renderChartRows($('us-leaders'),metricStatus(US_LEADERS.map(m=>m.sym))+leaderRows(US_LEADERS,'$'));
  renderChartRows($('kr-leaders'),metricStatus(KR_LEADERS.map(m=>m.sym))+leaderRows(KR_LEADERS,'₩'));
  renderUSMoversFromMetricCache();
  updateTicker();
  renderCryptoMetrics();
}
function showMarketQuotes(quotes){
  if(mergeQuotes(quotes)) renderMarketMetrics();
}
async function loadCoreMetrics(){
  await Promise.all([
    fetchNaverMetrics().then(showMarketQuotes),
    fetchFxMetrics().then(showMarketQuotes),
  ]);
  const missing=METRICS.filter(m=>!receivedThisRound(m.sym));
  if(!missing.length) return;
  showMarketQuotes(await fetchSparkChunk(missing.map(m=>m.sym)));
  await Promise.all(missing.filter(m=>!receivedThisRound(m.sym)).slice(0,5).map(async m=>{
    const quote=await fetchYahoo(m.sym);
    if(quote) showMarketQuotes({[m.sym]:quote});
  }));
}
async function loadStockMetrics(){
  const groups=[
    US_LARGE_CAPS.slice(0,20).map(m=>m.sym),
    [...KR_LEADERS.map(m=>m.sym),...US_LARGE_CAPS.slice(20).map(m=>m.sym)]
  ];
  await Promise.all(groups.map(async symbols=>showMarketQuotes(await fetchSparkChunk(symbols))));
  const missing=[...US_LEADERS,...KR_LEADERS].filter(m=>!receivedThisRound(m.sym)).slice(0,3);
  await Promise.all(missing.map(async m=>{
    const quote=await fetchYahoo(m.sym);
    if(quote) showMarketQuotes({[m.sym]:quote});
  }));
}
async function loadMetrics(){
  if(_metricsLoading) return;
  _metricsLoading=true; _metricRoundStart=Date.now();
  renderMarketMetrics();
  try{
    const core=loadCoreMetrics();
    const stocks=mobileMarket?new Promise(resolve=>setTimeout(resolve,2000)).then(loadStockMetrics):loadStockMetrics();
    const bundledSnapshot=new URL('./market-quotes.json',location.href).href;
    await Promise.allSettled([core,stocks,loadMarketSnapshot(bundledSnapshot),loadMarketSnapshot(MARKET_SNAPSHOT_URL)]);
  }finally{
    _metricsLoading=false;
    renderMarketMetrics();
  }
}
const CRYPTO_METRIC_KEY='marketDeskCryptoMetricsV1';
const cmSaved=readTimed(CRYPTO_METRIC_KEY,24*HOUR);
let _cryptoData=Object.fromEntries(Object.entries(cmSaved?.data||{}).filter(([,q])=>q&&Number.isFinite(q.value)&&Number.isFinite(q.at)&&Date.now()-q.at<=24*HOUR)), _cryptoMetricsLoading=false;
function rememberCryptoMetric(key,value){
  if(Number.isFinite(value)&&value>0){
    _cryptoData[key]={value,at:Date.now()}; writeTimed(CRYPTO_METRIC_KEY,_cryptoData);
    renderCryptoMetrics();
  }
}
function renderCryptoMetrics(){
  const dom=_cryptoData.dom, btc=_cryptoData.btc, upbit=_cryptoData.upbit, fx=_metricCache['KRW=X'];
  let html='';
  const all=[dom,btc,upbit,fx].filter(Boolean), oldest=all.length?Math.min(...all.map(q=>q.at)):0;
  const stale=oldest&&Date.now()-oldest>3*60*1000;
  if(oldest) html+=dataStatus((stale?'이전 수신값 포함 · ':'수신 ')+receivedAt(oldest),!!stale);
  else html+=dataStatus(_cryptoMetricsLoading?'데이터 요청 중…':'연결 지연',!_cryptoMetricsLoading);
  html+=metricRow('BTC 도미넌스',dom?dom.value.toFixed(1)+'%':'—',NaN,'','','CRYPTOCAP:BTC.D');
  if(upbit&&btc&&fx&&fx.price){
    const kp=(upbit.value/(btc.value*fx.price)-1)*100;
    html+=metricRow('김치프리미엄',`${kp>=0?'+':''}${kp.toFixed(2)}%`,NaN,kp<0?'역프':'',kp>=0?'up':'down');
  }else html+=metricRow('김치프리미엄','—',NaN);
  renderChartRows($('grp-crypto'),html);
}
async function loadCryptoMetrics(){
  if(_cryptoMetricsLoading) return;
  _cryptoMetricsLoading=true;renderCryptoMetrics();
  await Promise.allSettled([
    fetchJsonFast('https://api.coingecko.com/api/v3/global',d=>Number.isFinite(d?.data?.market_cap_percentage?.btc)).then(d=>rememberCryptoMetric('dom',d.data.market_cap_percentage.btc)),
    fetchJsonFast('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd',d=>Number.isFinite(d?.bitcoin?.usd)).then(d=>rememberCryptoMetric('btc',d.bitcoin.usd)),
    fetchJsonFast('https://api.upbit.com/v1/ticker?markets=KRW-BTC',d=>Number.isFinite(d?.[0]?.trade_price)).then(d=>rememberCryptoMetric('upbit',d[0].trade_price))
  ]);
  _cryptoMetricsLoading=false;renderCryptoMetrics();
}

/* ---------- 거시경제 뉴스 (RSS via proxy) ---------- */
const NEWS_FEEDS=[
  {url:'https://www.blockmedia.co.kr/feed',             cat:'코인', src:'블록미디어', tag:'#f7931a'},
  {url:'https://rss.etoday.co.kr/eto/global_news.xml',  cat:'미국', src:'이투데이',   tag:'#e15b64'},
  {url:'https://rss.etoday.co.kr/eto/market_news.xml',  cat:'주식', src:'이투데이',   tag:'#3da9fc'},
  {url:'https://rss.etoday.co.kr/eto/economy_news.xml', cat:'경제', src:'이투데이',   tag:'#1fd17a'},
  {url:'https://www.yna.co.kr/rss/economy.xml',         cat:'경제', src:'연합뉴스',   tag:'#1fd17a'},
];
// 쓸데없는 기사 거르기
const JUNK=['부고','인사','동정','신간','분양','운세','별세','[포토','＜포토','[영상','[카드','협찬','맛집','레시피','패션','뷰티','공연','전시','갤러리','드라마','아이돌','컴백','데뷔','채용공고','오늘의 운세','주간 운세','띠별','신간 안내','신차 출시','맛깔'];
// 미국·시장 핵심 키워드 → 강조
const HOT=['연준','Fed','FOMC','파월','금리','CPI','PCE','고용','실업','인플레','나스닥','뉴욕증시','S&P','다우','비트코인','ETF','관세','트럼프','반도체','엔비디아','국채','달러'];
const hasAny=(t,arr)=>arr.some(k=>t.includes(k));
function relTime(d){
  const s=(Date.now()-d.getTime())/1000;
  if(s<60) return '방금';
  if(s<3600) return `${Math.floor(s/60)}분 전`;
  if(s<86400) return `${Math.floor(s/3600)}시간 전`;
  return `${Math.floor(s/86400)}일 전`;
}
async function fetchFeed(feed){
  try{
    return await fetchParsedFast(feed.url,async r=>{
      const xml=new DOMParser().parseFromString(await r.text(),'text/xml');
      const items=[...xml.querySelectorAll('item')].slice(0,30);
      if(!items.length) return null;
      const results=items.map(it=>{
        const title=(it.querySelector('title')?.textContent||'').trim();
        const link=(it.querySelector('link')?.textContent||'').trim();
        const date=new Date(it.querySelector('pubDate')?.textContent||0);
        return {title,link,date,cat:feed.cat,src:feed.src,tag:feed.tag};
      }).filter(n=>n.title&&/^https?:\/\//i.test(n.link)&&!isNaN(n.date.getTime()));
      return results.length?results:null;
    },{preferProxy:true,timeout:6500});
  }catch(e){return null;}
}
const NEWS_CACHE_KEY='marketDeskNewsFeedsV1';
const savedFeeds=readTimed(NEWS_CACHE_KEY,48*HOUR);
const _feedCache=savedFeeds?.data||{};
let _allNews=[], _newsFilter='전체', _newsLimit=15,_newsLoading=false,_newsRound=0;
function collectNews(){
  const seen=new Set();
  _allNews=NEWS_FEEDS.flatMap(f=>{
    const record=_feedCache[f.url];
    if(!record||Date.now()-record.at>48*HOUR||!Array.isArray(record.items)) return [];
    return record.items.map(n=>({...n,date:new Date(n.date)}));
  }).filter(n=>{
    const k=String(n.title||'').replace(/\s+/g,'');
    if(!k||seen.has(k)||hasAny(n.title,JUNK)||!Number.isFinite(n.date.getTime())) return false;
    seen.add(k);return true;
  }).sort((a,b)=>b.date-a.date);
}
async function loadNews(){
  if(_newsLoading) return;
  _newsLoading=true;_newsRound=Date.now();collectNews();renderNewsList();
  try{
    await Promise.all(NEWS_FEEDS.map(async feed=>{
      const items=await fetchFeed(feed);
      if(!items) return;
      _feedCache[feed.url]={at:Date.now(),items};
      writeTimed(NEWS_CACHE_KEY,_feedCache);collectNews();renderNewsList();
    }));
  }finally{
    _newsLoading=false;collectNews();renderNewsList();
  }
}
function setNewsFilter(cat){
  _newsFilter=cat; _newsLimit=15;
  document.querySelectorAll('.nf').forEach(b=>b.classList.toggle('active', b.dataset.cat===cat));
  renderNewsList();
}
function moreNews(){ _newsLimit+=15; renderNewsList(); }
function renderNewsList(){
  const filtered = _newsFilter==='전체' ? _allNews : _allNews.filter(n=>n.cat===_newsFilter);
  const relevant=NEWS_FEEDS.filter(f=>_newsFilter==='전체'||f.cat===_newsFilter);
  const received=relevant.map(f=>_feedCache[f.url]).filter(r=>r&&Date.now()-r.at<=48*HOUR);
  const fresh=received.filter(r=>r.at>=_newsRound).length;
  const last=received.length?Math.max(...received.map(r=>r.at)):0;
  const note=last?dataStatus('뉴스 '+fresh+'/'+relevant.length+'개 소스 갱신 · 최근 '+receivedAt(last)+(fresh<received.length?' · 이전 기사 포함':''),fresh<relevant.length):'';
  if(!filtered.length){
    $('news').innerHTML=note+(_newsLoading?'<div class="loading">뉴스 연결 중…</div>':received.length?'<div class="loading">해당 카테고리 뉴스가 없어요.</div>':delayedPanel('뉴스 연결이 지연되고 있어요.','loadNews()','https://news.google.com/?hl=ko&gl=KR&ceid=KR:ko','뉴스 보기'));
    return;
  }
  let html=note+filtered.slice(0,_newsLimit).map(n=>{
    const hot=hasAny(n.title, HOT);
    return `<a class="news-item${hot?' hot':''}" href="${escAttr(n.link)}" target="_blank" rel="noopener">
      <span class="news-src" style="background:${n.tag}">${n.cat}</span>
      <span class="news-title">${escHtml(n.title)}<small style="color:var(--muted);font-weight:400;margin-left:6px;">${escHtml(n.src)}</small></span>
      <span class="news-time">${relTime(n.date)}</span>
    </a>`;
  }).join('');
  if(filtered.length>_newsLimit){
    html+=`<button class="more-btn" onclick="moreNews()">더 보기 (${filtered.length-_newsLimit}개 더)</button>`;
  }
  $('news').innerHTML=html;
}

/* ---------- 미국주식 급등락 (대표 대형주 30, 시장지표와 같은 Yahoo 묶음 시세) ---------- */
function getFmpKey(){ return readSaved('fmpKey'); }
function saveFmpKey(){
  const el=document.getElementById('fmpInput'); if(!el) return;
  const v=el.value.trim(); if(!v) return;
  writeSaved('fmpKey',v);
  loadUSStocks();
}
function resetFmpKey(){ writeSaved('fmpKey',''); renderUSKeyPrompt(); }
function renderUSKeyPrompt(){
  renderChartRows($('us-gainers'),`<div style="font-size:13px;color:var(--text);line-height:1.7;">
    미국 <b>S&amp;P 500 대형주</b> 급등락을 보려면 무료 키가 <b>한 번</b> 필요해요.<br>
    <a href="https://site.financialmodelingprep.com/register" target="_blank" style="color:var(--amber);">① 여기서 무료 가입 (이메일만, 카드 X)</a><br>
    ② 가입 후 나오는 <b>API Key</b> 복사<br>
    ③ 아래에 붙여넣고 저장:
    <div style="display:flex;gap:6px;margin-top:8px;">
      <input id="fmpInput" placeholder="API 키 붙여넣기" style="flex:1;min-width:0;background:var(--panel2);border:1px solid var(--border);color:var(--text);padding:7px 9px;border-radius:6px;font-family:var(--mono);font-size:12px;">
      <button onclick="saveFmpKey()" class="refresh">저장</button>
    </div>
  </div>`);
  renderChartRows($('us-losers'),'<div style="font-size:12px;color:var(--muted);">키를 저장하면 급등·급락이 함께 표시돼요.</div>');
}
function parsePct(x){ return parseFloat(String(x).replace(/[()%+,\s]/g,'')); }
function usPct(c){
  const n=parsePct(c?.changePercentage??c?.changesPercentage??c?.changePercent??c?.change_percentage);
  return Number.isFinite(n)?n:NaN;
}
function trimName(n,sym){ n=(n||sym||'').trim(); return n.length>22? n.slice(0,21)+'…' : n; }
const US_NAME_KO={
  AAPL:'애플',MSFT:'마이크로소프트',NVDA:'엔비디아',GOOGL:'알파벳',GOOG:'알파벳',AMZN:'아마존',META:'메타',TSLA:'테슬라',
  AVGO:'브로드컴','BRK.B':'버크셔 해서웨이','BRK-B':'버크셔 해서웨이',JPM:'JP모건',LLY:'일라이 릴리',WMT:'월마트',XOM:'엑슨모빌',
  V:'비자',MA:'마스터카드',COST:'코스트코',NFLX:'넷플릭스',AMD:'AMD',MU:'마이크론',ORCL:'오라클',CRM:'세일즈포스',
  HD:'홈디포',BAC:'뱅크오브아메리카',KO:'코카콜라',PEP:'펩시코',DIS:'디즈니',INTC:'인텔',QCOM:'퀄컴',IBM:'IBM',
  UBER:'우버',PLTR:'팔란티어',COIN:'코인베이스',ABNB:'에어비앤비',JNJ:'존슨앤드존슨',PG:'P&G',ABBV:'애브비',
  GE:'GE 에어로스페이스',CSCO:'시스코',PM:'필립모리스',UNH:'유나이티드헬스',CVX:'셰브론',ABT:'애보트',MCD:'맥도날드',
  LIN:'린데',MRK:'머크',WFC:'웰스파고',TMO:'써모피셔',CAT:'캐터필러',AXP:'아메리칸 익스프레스',INTU:'인튜이트',
  AMGN:'암젠',GS:'골드만삭스',ISRG:'인튜이티브 서지컬',NOW:'서비스나우',RTX:'RTX',VZ:'버라이즌',BKNG:'부킹홀딩스',
  SPGI:'S&P 글로벌',TXN:'텍사스 인스트루먼츠',DHR:'다나허',NEE:'넥스트에라 에너지',C:'씨티그룹',BLK:'블랙록',
  AMAT:'어플라이드 머티어리얼즈',PFE:'화이자',SCHW:'찰스슈왑',BA:'보잉',LOW:'로우스',HON:'허니웰',GILD:'길리어드',
  TJX:'TJX',SYK:'스트라이커',ADP:'ADP',DE:'디어',COP:'코노코필립스',PANW:'팔로알토 네트웍스',APP:'앱러빈',
  LRCX:'램리서치',ANET:'아리스타 네트웍스',CRWD:'크라우드스트라이크',KLAC:'KLA',MDLZ:'몬델리즈',SBUX:'스타벅스'
};
const US_WORD_KO=[
  [/Twin Vee Powercats/gi,'트윈 비 파워캣츠'],[/Artificial Intelligence/gi,'인공지능'],[/Electric Vehicle/gi,'전기차'],
  [/Technologies/gi,'테크놀로지스'],[/Technology/gi,'테크놀로지'],[/Therapeutics/gi,'테라퓨틱스'],[/Pharmaceuticals/gi,'파마슈티컬스'],
  [/Communications/gi,'커뮤니케이션스'],[/International/gi,'인터내셔널'],[/Industries/gi,'인더스트리스'],[/Entertainment/gi,'엔터테인먼트'],
  [/Acquisition/gi,'애퀴지션'],[/Holdings/gi,'홀딩스'],[/Financial/gi,'파이낸셜'],[/Robotics/gi,'로보틱스'],[/Solutions/gi,'솔루션스'],
  [/Semiconductor/gi,'세미컨덕터'],[/Biotechnology/gi,'바이오테크놀로지'],[/Medical/gi,'메디컬'],[/Healthcare/gi,'헬스케어'],
  [/Digital/gi,'디지털'],[/Energy/gi,'에너지'],[/Resources/gi,'리소시스'],[/Systems/gi,'시스템스'],[/Software/gi,'소프트웨어'],
  [/Power/gi,'파워'],[/Solar/gi,'솔라'],[/Quantum/gi,'퀀텀'],[/Global/gi,'글로벌'],[/American/gi,'아메리칸'],[/United/gi,'유나이티드'],
  [/Group/gi,'그룹'],[/Motors/gi,'모터스'],[/Networks/gi,'네트웍스'],[/Capital/gi,'캐피털'],[/Health/gi,'헬스'],[/Bio/gi,'바이오'],
  [/Corporation/gi,'코퍼레이션'],[/Corp\.?/gi,'코퍼레이션'],[/Company/gi,'컴퍼니'],[/\bCo\.?\b/gi,'컴퍼니'],[/\bInc\.?\b/gi,''],[/\bLtd\.?\b/gi,'']
];
function koUsName(name,symbol){
  if(US_NAME_KO[symbol]) return US_NAME_KO[symbol];
  let out=String(name||symbol||'');
  for(const [re,ko] of US_WORD_KO) out=out.replace(re,ko);
  out=out.replace(/[,()]/g,' ').replace(/\s+/g,' ').trim();
  return out||symbol;
}
function renderFmpRows(arr){
  if(!arr?.length) return '<div class="loading">조건에 맞는 종목이 없어요.</div>';
  return arr.slice(0,10).map((c,i)=>{
    const ch=usPct(c);
    const enName=c.name||c.symbol, koName=koUsName(enName,c.symbol);
    return `<button class="row stock-row chart-trigger" ${chartAttrs(stockChartSymbol('US',c.symbol),koName)} data-market="US" data-symbol="${escAttr(c.symbol)}" data-name="${escAttr(koName)}" data-en-name="${escAttr(enName)}" data-price="$${escAttr(fmtPrice(c.price))}" data-change="${ch}">
      <span class="name"><span class="rank">${i+1}</span>${escHtml(trimName(koName,c.symbol))}<small>${escHtml(trimName(enName,c.symbol))} · ${escHtml(c.symbol)}</small></span>
      <span class="val">
        <span class="price">$${fmtPrice(c.price)}</span>
        <span class="chg ${chgClass(ch)}">${arrow(ch)} ${chgStr(ch)}</span>
      </span></button>`;
  }).join('');
}
const US_LARGE_CAPS=[
  ['AAPL','Apple'],['MSFT','Microsoft'],['NVDA','NVIDIA'],['GOOGL','Alphabet'],['AMZN','Amazon'],['META','Meta Platforms'],
  ['TSLA','Tesla'],['AVGO','Broadcom'],['BRK-B','Berkshire Hathaway'],['JPM','JPMorgan Chase'],['WMT','Walmart'],['LLY','Eli Lilly'],
  ['V','Visa'],['MA','Mastercard'],['XOM','Exxon Mobil'],['COST','Costco'],['NFLX','Netflix'],['AMD','AMD'],['ORCL','Oracle'],
  ['PLTR','Palantir'],['BAC','Bank of America'],['KO','Coca-Cola'],['PEP','PepsiCo'],['DIS','Walt Disney'],['QCOM','Qualcomm'],
  ['IBM','IBM'],['CVX','Chevron'],['UNH','UnitedHealth'],['MCD','McDonald’s'],['HD','Home Depot']
].map(([symbol,name])=>({symbol,sym:symbol,name}));
const US_MOVER_CACHE_KEY='usLargeCapMoversV3';
function readLocalJson(key){ try{return JSON.parse(localStorage.getItem(key)||'null');}catch(e){return null;} }
function writeLocalJson(key,value){ try{localStorage.setItem(key,JSON.stringify(value));}catch(e){} }
async function loadUSStocks(){
  const cached=readLocalJson(US_MOVER_CACHE_KEY);
  if(cached?.gainers?.length&&cached?.losers?.length){
    renderChartRows($('us-gainers'),renderFmpRows(cached.gainers));
    renderChartRows($('us-losers'),renderFmpRows(cached.losers));
  }else{
    const loading='<div class="loading">시장지표와 함께 불러오는 중…</div>';
    renderChartRows($('us-gainers'),loading);
    renderChartRows($('us-losers'),loading);
  }
}
function renderUSMoversFromMetricCache(){
  const quotes=US_LARGE_CAPS.map(c=>{
    const q=_metricCache[c.sym];
    return q?{symbol:c.symbol,name:c.name,price:q.price,changePercentage:q.ch}:null;
  }).filter(Boolean);
  const status=metricStatus(US_LARGE_CAPS.map(c=>c.sym));
  if(quotes.length<15){
    const cached=readLocalJson(US_MOVER_CACHE_KEY);
    if(cached?.gainers?.length&&cached?.losers?.length&&(!cached.savedAt||Date.now()-cached.savedAt<7*24*HOUR)){
      const note=dataStatus('이전 순위 · 수신 '+receivedAt(cached.savedAt),true);
      renderChartRows($('us-gainers'),note+renderFmpRows(cached.gainers));
      renderChartRows($('us-losers'),note+renderFmpRows(cached.losers));
    }else{
      const msg=_metricsLoading?'<div class="loading">미국 대형주 시세 수신 중…</div>':delayedPanel('미국 대형주 시세 연결 지연','loadMetrics()');
      renderChartRows($('us-gainers'),status+msg);
      renderChartRows($('us-losers'),status+msg);
    }
    return;
  }
  const gain=[...quotes].filter(q=>usPct(q)>0).sort((a,b)=>usPct(b)-usPct(a)).slice(0,10);
  const lose=[...quotes].filter(q=>usPct(q)<0).sort((a,b)=>usPct(a)-usPct(b)).slice(0,10);
  const g=gain.map(q=>({...q,changesPercentage:usPct(q)}));
  const l=lose.map(q=>({...q,changesPercentage:usPct(q)}));
  renderChartRows($('us-gainers'),status+(g.length?renderFmpRows(g):'<div class="loading">수신된 종목 중 상승한 대형주가 없어요.</div>'));
  renderChartRows($('us-losers'),status+(l.length?renderFmpRows(l):'<div class="loading">수신된 종목 중 하락한 대형주가 없어요.</div>'));
  if(quotes.length===US_LARGE_CAPS.length&&US_LARGE_CAPS.every(c=>_metricCache[c.sym]?.at>=_metricRoundStart))
    writeLocalJson(US_MOVER_CACHE_KEY,{gainers:g,losers:l,savedAt:Date.now()});
}

/* ---------- 국내주식 급등락: 보통주 + 거래대금 필터 ---------- */
const KR_MIN_PRICE=1_000;
const KR_MIN_TRADING_VALUE=5_000_000_000;
const KR_PRODUCT_RE=/(?:ETF|ETN|스팩|SPAC|레버리지|인버스|커버드콜|선물|합성)/i;
const KR_FUND_BRAND_RE=/^(?:KODEX|TIGER|RISE|ACE|PLUS|HANARO|KIWOOM|KOSEF|SOL|KoAct|TIMEFOLIO|WON|1Q|BNK|FOCUS|UNICORN|DAISHIN343|ARIRANG|TREX|KBSTAR|KINDEX)(?:\s|$)/i;
function krNumber(v){ return Number(String(v||'').replace(/[^0-9.-]/g,''))||0; }
function isKrCommonStock(name,code){
  if(!/^\d{6}$/.test(code)) return false;
  if(KR_PRODUCT_RE.test(name)||KR_FUND_BRAND_RE.test(name)) return false;
  if(/(?:\d+)?우(?:B|C)?$|우선주$/i.test(name)) return false;
  return true;
}
function formatKrTradingValue(value){ return `${Math.round(value/100_000_000).toLocaleString('ko-KR')}억`; }
function parseNaverRankJson(data,market){
  if(!Array.isArray(data)) return null;
  const expected=market==='KOSDAQ'?'1':'0';
  if(data.length&&!data.some(x=>x&&String(x.sosok)===expected&&typeof x.itemcode==='string'&&x.itemname&&x.nowPrice!=null&&x.prevChangeRate!=null))return null;
  const out=[];
  for(const x of data){
    if(!x||String(x.sosok)!==expected||x.type!=='ST')continue;
    const name=String(x.itemname||''),code=String(x.itemcode||'');
    const price=krNumber(x.nowPrice),volume=krNumber(x.tradeVolume),tradingValue=krNumber(x.tradeAmount);
    const rate=String(x.prevChangeRate??'').replace(/[,\s%]/g,'');
    if(!rate)continue;
    const ch=Number(rate);
    if(!isKrCommonStock(name,code)||!Number.isFinite(ch)||price<KR_MIN_PRICE||tradingValue<KR_MIN_TRADING_VALUE)continue;
    out.push({name,code,price:price.toLocaleString('ko-KR'),priceNumber:price,volume,tradingValue,ch,market});
  }
  return out;
}
async function fetchNaverRank(pageUrl){
  const market=new URL(pageUrl).searchParams.get('marketType');
  try{
    return await fetchParsedFast(pageUrl,async r=>parseNaverRankJson(await r.json(),market),{preferProxy:true,timeout:7000});
  }catch(e){return null;}
}
function renderKRRows(arr){
  return arr.map((s,i)=>{
    return `<button class="row stock-row chart-trigger" ${chartAttrs(stockChartSymbol('KR',s.code),s.name)} data-market="KR" data-symbol="${escAttr(s.code)}" data-code="${escAttr(s.code)}" data-name="${escAttr(s.name)}" data-price="${escAttr(s.price)}" data-change="${s.ch}">
    <span class="name"><span class="rank">${i+1}</span>${escHtml(s.name)}<small>${escHtml(s.market)} · 거래대금 ${formatKrTradingValue(s.tradingValue)}</small></span>
    <span class="val">
      <span class="price">${escHtml(s.price)}</span>
      <span class="chg ${chgClass(s.ch)}">${arrow(s.ch)} ${chgStr(s.ch)}</span>
    </span></button>`;
  }).join('');
}

/* ---------- 종목 상세: 클릭할 때만 회사 정보·뉴스 요청 ---------- */
const US_INTRO_KO={
  AAPL:'아이폰, 맥, 아이패드와 서비스 생태계를 운영하는 글로벌 소비자 기술 기업입니다.',
  MSFT:'윈도우, 오피스, 애저 클라우드와 인공지능 서비스를 운영하는 소프트웨어 기업입니다.',
  NVDA:'인공지능 연산과 그래픽 처리에 쓰이는 GPU 및 데이터센터 플랫폼을 설계하는 반도체 기업입니다.',
  GOOGL:'검색, 유튜브, 디지털 광고, 클라우드와 인공지능 서비스를 운영하는 알파벳의 핵심 기업입니다.',
  AMZN:'전자상거래, 물류, 구독 서비스와 AWS 클라우드를 운영하는 글로벌 플랫폼 기업입니다.',
  META:'페이스북, 인스타그램, 왓츠앱과 광고·인공지능 서비스를 운영하는 소셜 플랫폼 기업입니다.',
  TSLA:'전기자동차, 에너지저장장치와 충전 인프라를 개발·판매하는 기업입니다.'
};
const US_META_KO={
  AAPL:{sector:'기술',industry:'소비자 전자제품',exchange:'나스닥',website:'https://www.apple.com/'},
  MSFT:{sector:'기술',industry:'소프트웨어·클라우드',exchange:'나스닥',website:'https://www.microsoft.com/'},
  NVDA:{sector:'기술',industry:'반도체·인공지능',exchange:'나스닥',website:'https://www.nvidia.com/'},
  GOOGL:{sector:'커뮤니케이션',industry:'인터넷·디지털 광고',exchange:'나스닥',website:'https://abc.xyz/'},
  AMZN:{sector:'경기소비재',industry:'전자상거래·클라우드',exchange:'나스닥',website:'https://www.aboutamazon.com/'},
  META:{sector:'커뮤니케이션',industry:'소셜미디어·디지털 광고',exchange:'나스닥',website:'https://about.meta.com/'},
  TSLA:{sector:'경기소비재',industry:'전기자동차·에너지',exchange:'나스닥',website:'https://www.tesla.com/'}
};
const KR_INTRO_KO={
  '005930':'반도체, 스마트폰, 가전제품을 생산하는 대한민국의 대표 전자기업입니다.',
  '000660':'D램과 낸드플래시 등 메모리 반도체를 설계·생산하는 기업입니다.',
  '373220':'전기차와 에너지저장장치용 이차전지를 생산하는 배터리 기업입니다.',
  '207940':'바이오의약품 위탁개발·생산을 주력으로 하는 바이오 기업입니다.',
  '005380':'승용차와 상용차, 친환경차를 개발·생산하는 글로벌 자동차 기업입니다.',
  '035420':'검색, 광고, 커머스, 콘텐츠, 핀테크와 클라우드 서비스를 운영하는 인터넷 플랫폼 기업입니다.',
  '035720':'메신저, 광고, 콘텐츠, 모빌리티와 금융 서비스를 운영하는 플랫폼 기업입니다.'
};
function openStockDetailFromRow(el){
  openStockDetail({market:el.dataset.market,symbol:el.dataset.symbol,code:el.dataset.code||'',name:el.dataset.name,enName:el.dataset.enName||el.dataset.name,price:el.dataset.price||'—',change:parseFloat(el.dataset.change)});
}
function openStockDetail(stock){
  const modal=$('stock-modal');
  modal.dataset.detailKey=`${stock.market}:${stock.code||stock.symbol}`;
  modal.classList.add('open'); modal.setAttribute('aria-hidden','false'); document.body.classList.add('modal-open');
  $('stock-detail').innerHTML=`<div class="detail-kicker">${stock.market==='US'?'미국 주식':'국내 주식'}</div><h2 id="stock-detail-title" class="detail-title">${escHtml(stock.name)}</h2><div class="detail-symbol">${escHtml(stock.symbol||stock.code)}</div><div class="loading" style="margin-top:24px;">회사 정보와 관련 뉴스를 불러오는 중…</div>`;
  if(stock.market==='US') loadUsStockDetail(stock); else loadKrStockDetail(stock);
}
function closeStockDetail(){
  const modal=$('stock-modal'); if(!modal) return;
  modal.classList.remove('open'); modal.setAttribute('aria-hidden','true'); document.body.classList.remove('modal-open');
}
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  if($('stock-modal').classList.contains('open')) closeStockDetail();
  else closeInlineChart(true);
});
function detailPriceHtml(stock){
  const ch=Number(stock.change);
  return `<div class="detail-price"><div><small style="color:var(--muted)">현재 표시 가격</small><br><strong>${escHtml(stock.price||'—')}</strong></div><span class="${chgClass(ch)}">${isNaN(ch)?'—':`${arrow(ch)} ${chgStr(ch)}`}</span></div>`;
}
function detailNewsHtml(news){
  if(!news.length) return '<div class="loading">표시할 관련 뉴스가 없어요.</div>';
  return news.slice(0,3).map(n=>`<a class="detail-news" href="${escAttr(n.url)}" target="_blank" rel="noopener"><strong>${escHtml(n.title)}</strong><small>${escHtml(n.site||'관련 뉴스')}${n.date?' · '+escHtml(n.date):''}</small></a>`).join('');
}
async function fetchGoogleStockNews(query){
  try{
    const feed=`https://news.google.com/rss/search?q=${encodeURIComponent(query+' when:14d')}&hl=ko&gl=KR&ceid=KR:ko`;
    return await fetchParsedFast(feed,async r=>{
      const xml=new DOMParser().parseFromString(await r.text(),'text/xml');
      const items=[...xml.querySelectorAll('item')].slice(0,5).map(it=>({
        title:(it.querySelector('title')?.textContent||'관련 기사').trim(),
        url:(it.querySelector('link')?.textContent||'').trim(),
        site:(it.querySelector('source')?.textContent||'Google 뉴스').trim(),
        date:(it.querySelector('pubDate')?.textContent||'').slice(0,16)
      })).filter(x=>/^https?:\/\//i.test(x.url));
      return items.length?items:null;
    },{preferProxy:true,timeout:6500});
  }catch(e){return [];}
}
function readUsDetailCache(sym){ try{return JSON.parse(localStorage.getItem('usDetail:'+sym)||'null');}catch(e){return null;} }
function writeUsDetailCache(sym,data){ try{localStorage.setItem('usDetail:'+sym,JSON.stringify({...data,savedAt:Date.now()}));}catch(e){} }
function mapFmpNews(items){ return (Array.isArray(items)?items:[]).map(x=>({title:x.title||x.text||'관련 기사',url:x.url||x.link||'#',site:x.site||x.publisher||'',date:(x.publishedDate||x.date||'').slice(0,10)})); }
async function fetchJsonOneFallback(url,accept){
  const secret=new URL(url).searchParams.has('apikey');
  const proxy=PROXIES()[0], candidates=[url];
  if(proxy&&!secret) candidates.push(proxy(url));
  for(const candidate of candidates){
    try{const r=await fetchT(candidate,5500); if(!r.ok) continue; const d=await r.json(); if(accept(d)) return d;}catch(e){}
  }
  throw new Error('상세 데이터 없음');
}
function koSector(v){
  const m={Technology:'기술',Healthcare:'헬스케어','Consumer Cyclical':'경기소비재','Consumer Defensive':'필수소비재','Financial Services':'금융','Communication Services':'커뮤니케이션','Basic Materials':'소재',Industrials:'산업재',Energy:'에너지',Utilities:'유틸리티','Real Estate':'부동산'};
  return m[v]||v||'미국 상장기업';
}
function koIndustry(v){
  let s=String(v||'');
  const pairs=[['Biotechnology','바이오테크놀로지'],['Drug Manufacturers','제약'],['Medical Devices','의료기기'],['Healthcare','헬스케어'],['Semiconductors','반도체'],['Software','소프트웨어'],['Information Technology','정보기술'],['Internet Content','인터넷 콘텐츠'],['Auto Manufacturers','자동차 제조'],['Aerospace','항공우주'],['Defense','방위산업'],['Renewable Energy','신재생에너지'],['Oil & Gas','석유·가스'],['Banks','은행'],['Capital Markets','자본시장'],['Entertainment','엔터테인먼트'],['Telecom','통신'],['Consumer Electronics','소비자 전자제품'],['Specialty Retail','전문 소매'],['Restaurants','외식'],['Real Estate','부동산']];
  for(const [en,ko] of pairs) s=s.replace(new RegExp(en,'gi'),ko);
  return s||'상세 업종 확인 필요';
}
function koCountry(v){ const s=String(v||'US'); return ({US:'미국',USA:'미국','United States':'미국',Canada:'캐나다',China:'중국',Israel:'이스라엘',Germany:'독일',Japan:'일본',Korea:'한국'})[s]||s; }
function koExchange(v){ const s=String(v||''); return ({NASDAQ:'나스닥','NASDAQ Global Select':'나스닥',NYSE:'뉴욕증권거래소',AMEX:'NYSE 아메리칸'})[s]||s||'미국 증시'; }
function koProfileIntro(stock,profile,sector,industry,country){
  if(US_INTRO_KO[stock.symbol]) return US_INTRO_KO[stock.symbol];
  const d=String(profile?.description||'').toLowerCase();
  if(/clinical-stage|biotech|therapeutic|pharma|drug/.test(d)) return `${stock.name}은(는) ${country}에 기반을 둔 ${industry} 기업입니다. 신약 후보물질의 연구·개발과 임상시험을 진행하며, 임상 결과와 자금조달 관련 공시에 따라 주가 변동이 커질 수 있습니다.`;
  if(/semiconductor|chip|processor/.test(d)) return `${stock.name}은(는) ${country}의 ${industry} 기업입니다. 반도체 제품이나 관련 기술을 개발하며, 제품 수요·고객사·공급망 변화가 실적과 주가에 영향을 줄 수 있습니다.`;
  if(/software|cloud|artificial intelligence|technology/.test(d)) return `${stock.name}은(는) ${country}에서 ${industry} 사업을 운영하는 ${sector} 기업입니다. 제품 성장률과 고객 확보, 연구개발 투자 및 실적 발표를 함께 확인하는 것이 좋습니다.`;
  if(/energy|oil|gas|solar|battery/.test(d)) return `${stock.name}은(는) ${country}의 ${industry} 기업입니다. 에너지 가격, 생산량, 정책과 자금조달 상황이 실적과 주가에 영향을 줄 수 있습니다.`;
  return `${stock.name}은(는) ${country} 증시에 상장된 ${industry} 기업입니다. 주요 사업 내용과 최근 실적, 자금조달 및 거래 관련 공시는 SEC 공시와 회사 홈페이지에서 확인할 수 있습니다.`;
}
function renderUsStockDetail(stock,profile,news){
  const sym=String(stock.symbol||'').replace(/\.(KS|KQ)$/,''), known=US_META_KO[sym]||{};
  const sector=koSector(profile?.sector||known.sector), industry=koIndustry(profile?.industry||known.industry);
  const country=koCountry(profile?.country), intro=koProfileIntro({...stock,symbol:sym},profile,sector,industry,country);
  const cap=Number(profile?.marketCap), capText=cap?`약 ${(cap/1e8).toLocaleString('ko-KR',{maximumFractionDigits:1})}억 달러`:'Yahoo에서 확인 ↗';
  const exchange=koExchange(profile?.exchange||profile?.exchangeShortName||known.exchange), ceo=profile?.ceo||'공시에서 확인';
  const website=profile?.website||known.website||'', ch=Number(stock.change);
  const yahoo=`https://finance.yahoo.com/quote/${encodeURIComponent(sym)}/`, googleNews=`https://news.google.com/search?q=${encodeURIComponent(stock.name+' '+sym+' stock')}&hl=ko&gl=KR&ceid=KR%3Ako`;
  const newsHtml=news?.length?detailNewsHtml(news):`<a class="detail-news" href="${googleNews}" target="_blank" rel="noopener"><strong>Google 뉴스에서 ${escHtml(sym)} 최신 기사 바로 보기 ↗</strong><small>자동 기사 목록이 없어도 검색 결과는 바로 열립니다.</small></a>`;
  const risk=Math.abs(ch)>=20?`<div class="detail-risk"><b>급등락 주의</b> 하루 변동률이 ${escHtml(chgStr(ch))}입니다. 거래정지·증자·합병·저유동성 종목 여부를 공시에서 확인하세요.</div>`:'';
  $('stock-detail').innerHTML=`<div class="detail-kicker">미국 주식</div><h2 id="stock-detail-title" class="detail-title">${escHtml(stock.name)}</h2><div class="detail-symbol">${escHtml(stock.enName||profile?.companyName||'')} · ${escHtml(sym)}</div>${detailPriceHtml(stock)}${risk}<div class="detail-meta"><div><small>섹터</small><strong>${escHtml(sector)}</strong></div><div><small>산업</small><strong>${escHtml(industry)}</strong></div><div><small>시가총액</small><strong><a href="${yahoo}" target="_blank" rel="noopener" style="color:inherit">${escHtml(capText)}</a></strong></div><div><small>거래소</small><strong>${escHtml(exchange)}</strong></div><div><small>소재 국가</small><strong>${escHtml(country)}</strong></div><div><small>대표자</small><strong>${escHtml(ceo)}</strong></div></div><p class="detail-description">${escHtml(intro)}</p><h3 class="detail-section-title">최근 관련 뉴스</h3>${newsHtml}<div class="detail-actions"><a class="detail-action" href="${yahoo}" target="_blank" rel="noopener">Yahoo 상세정보 ↗</a><a class="detail-action" href="${googleNews}" target="_blank" rel="noopener">최신 뉴스 ↗</a><a class="detail-action" href="https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(sym)}" target="_blank" rel="noopener">SEC 공시 ↗</a>${website?`<a class="detail-action" href="${escAttr(website)}" target="_blank" rel="noopener">회사 홈페이지 ↗</a>`:''}</div>`;
}
async function loadUsStockDetail(stock){
  const apiKey=getFmpKey(), sym=String(stock.symbol||'').replace(/\.(KS|KQ)$/,''), detailKey=`US:${stock.code||stock.symbol}`;
  const cached=readUsDetailCache(sym)||{};
  renderUsStockDetail(stock,cached.profile||null,cached.news||[]);
  if(cached.savedAt&&Date.now()-cached.savedAt<30*60*1000&&(cached.profile||cached.news?.length)) return;
  const googleJob=fetchGoogleStockNews(`${stock.enName||stock.name} ${sym} 주식`);
  let profile=cached.profile||null, news=cached.news||[];
  if(apiKey){
    const profileUrl=`https://financialmodelingprep.com/stable/profile?symbol=${encodeURIComponent(sym)}&apikey=${encodeURIComponent(apiKey)}`;
    const newsUrl=`https://financialmodelingprep.com/stable/news/stock?symbols=${encodeURIComponent(sym)}&page=0&limit=5&apikey=${encodeURIComponent(apiKey)}`;
    const [p,n]=await Promise.allSettled([
      fetchJsonOneFallback(profileUrl,d=>Array.isArray(d)&&d.length>0),
      fetchJsonOneFallback(newsUrl,d=>Array.isArray(d))
    ]);
    if(p.status==='fulfilled') profile=p.value[0]||profile;
    if(n.status==='fulfilled'&&n.value.length) news=mapFmpNews(n.value);
  }
  const googleNews=await googleJob;
  if(!news.length&&googleNews.length) news=googleNews;
  if(profile||news.length) writeUsDetailCache(sym,{profile,news});
  if($('stock-modal').dataset.detailKey!==detailKey) return;
  renderUsStockDetail(stock,profile,news);
}
const KR_DETAIL_KO={
  '465770':'2023년 STX의 해운·물류 사업부문을 인적분할해 설립된 해운·물류 기업입니다. 벌크선 운항과 선박 대선 서비스를 주력으로 하며, 해상운임·선박 가동률·유가와 글로벌 물동량 변화가 실적에 영향을 줄 수 있습니다.',
  '011090':'주방가구, 붙박이장, 수납가구와 인테리어 제품을 제조·판매하는 가구 기업입니다. 건설사 특판과 대리점·온라인 유통을 통해 제품을 공급하며, 주택 거래량·건설 경기·원자재 가격 변화가 실적에 영향을 줄 수 있습니다.'
};
function readKrDetailCache(code){
  try{
    const d=JSON.parse(localStorage.getItem('krDetailStable:'+code)||'null');
    if(d?.data?.summary&&/[�]/.test(d.data.summary)){ localStorage.removeItem('krDetailStable:'+code); return null; }
    return d;
  }catch(e){return null;}
}
function writeKrDetailCache(code,data){ try{localStorage.setItem('krDetailStable:'+code,JSON.stringify({...data,savedAt:Date.now()}));}catch(e){} }
function krInfoMap(data){
  const out={};
  for(const x of (data?.totalInfos||[])){ if(x.code) out[x.code]=x.value; if(x.key) out[x.key]=x.value; }
  return out;
}
async function fetchKrSummary(code){
  const target=`https://finance.naver.com/item/main.naver?code=${encodeURIComponent(code)}`, proxy=PROXIES()[0];
  for(const url of [target,proxy?proxy(target):null].filter(Boolean)){
    try{
      const r=await fetchT(url,5500); if(!r.ok) continue;
      const buf=await r.arrayBuffer();
      let html='';
      try{ html=new TextDecoder('utf-8',{fatal:true}).decode(buf); }
      catch(e){ html=new TextDecoder('euc-kr').decode(buf); }
      const doc=new DOMParser().parseFromString(html,'text/html');
      const el=doc.querySelector('.summary_info,#summary_info,.section.cop_analysis .sub_section');
      const text=(el?.textContent||'').replace(/\s+/g,' ').trim();
      if(text.length>35) return text.slice(0,750);
    }catch(e){}
  }
  return '';
}
async function fetchKrCompanyData(code){
  const url=`https://m.stock.naver.com/api/stock/${encodeURIComponent(code)}/integration`;
  const [data,summary]=await Promise.allSettled([fetchJsonOneFallback(url,d=>d&&Array.isArray(d.totalInfos)),fetchKrSummary(code)]);
  return {info:data.status==='fulfilled'?data.value:null,summary:summary.status==='fulfilled'?summary.value:''};
}
function renderKrStockDetail(stock){
  const code=stock.code||stock.symbol, name=stock.name, ch=Number(stock.change);
  const intro=KR_DETAIL_KO[code]||KR_INTRO_KO[code]||`${name}의 상세 재무지표와 사업 내용은 아래 네이버 기업현황 및 DART 공시에서 바로 확인할 수 있습니다.`;
  const naverFinance=`https://finance.naver.com/item/main.naver?code=${encodeURIComponent(code)}`, dart=`https://dart.fss.or.kr/dsab007/main.do?option=corp&keyword=${encodeURIComponent(name)}`;
  const newsUrl=`https://search.naver.com/search.naver?where=news&query=${encodeURIComponent(name)}`;
  const risk=Math.abs(ch)>=20?`<div class="detail-risk"><b>급등락 주의</b> 하루 변동률이 ${escHtml(chgStr(ch))}입니다. 투자경고·거래정지·유상증자·최대주주 변경 여부를 공시에서 확인하세요.</div>`:'';
  $('stock-detail').innerHTML=`<div class="detail-kicker">국내 주식</div><h2 id="stock-detail-title" class="detail-title">${escHtml(name)}</h2><div class="detail-symbol">종목코드 ${escHtml(code)}</div>${detailPriceHtml(stock)}${risk}<p class="detail-description">${escHtml(intro)}</p><div class="detail-actions"><a class="detail-action" href="${naverFinance}" target="_blank" rel="noopener">네이버 기업현황 ↗</a><a class="detail-action" href="${dart}" target="_blank" rel="noopener">DART 공시 ↗</a><a class="detail-action" href="${newsUrl}" target="_blank" rel="noopener">최신 뉴스 ↗</a></div>`;
}
async function loadKrStockDetail(stock){
  renderKrStockDetail(stock);
}
const KR_RANK_CACHE_KEY='krRankFilteredV2';
const KR_SOURCES_KEY='marketDeskKrSourcesV1';
function naverRankingUrl(market,side){
  return 'https://stock.naver.com/api/domestic/market/stock/default?tradeType=KRX&marketType='+market+'&orderType='+(side==='gain'?'up':'down')+'&startIdx=0&pageSize=100';
}
const KR_SOURCES=[
  {id:'kospiRise',side:'gain',market:'KOSPI'},
  {id:'kosdaqRise',side:'gain',market:'KOSDAQ'},
  {id:'kospiFall',side:'lose',market:'KOSPI'},
  {id:'kosdaqFall',side:'lose',market:'KOSDAQ'}
].map(x=>({...x,url:naverRankingUrl(x.market,x.side),link:'https://stock.naver.com/market/stock/kr/stocklist/'+(x.side==='gain'?'upper':'lower')}));
const _krSources=readTimed(KR_SOURCES_KEY,7*24*HOUR)?.data||{};
const legacyRanks=readLocalJson(KR_RANK_CACHE_KEY)||{};
let _krLoading=false,_krRound=0;
function mergeKrRows(...groups){
  const byCode=new Map();
  for(const group of groups){
    for(const row of (Array.isArray(group)?group:[])) byCode.set(row.code,row);
  }
  return [...byCode.values()];
}
function krRankError(url){return delayedPanel('네이버 순위 연결이 지연되고 있어요.','loadKRStocks()',url,'네이버에서 보기');}
function renderKRSides(){
  for(const side of ['gain','lose']){
    const specs=KR_SOURCES.filter(x=>x.side===side);
    const rec=specs.map(x=>_krSources[x.id]).filter(x=>x&&Date.now()-x.at<=7*24*HOUR);
    const fresh=rec.filter(x=>x.at>=_krRound).length;
    const arr=mergeKrRows(...rec.map(x=>x.rows)).filter(s=>side==='gain'?s.ch>0:s.ch<0).sort((a,b)=>side==='gain'?b.ch-a.ch:a.ch-b.ch).slice(0,10);
    const el=$(side==='gain'?'kr-gainers':'kr-losers');
    if(rec.length){
      const note=dataStatus('코스피·코스닥 '+fresh+'/2 갱신 · 최근 '+receivedAt(Math.max(...rec.map(x=>x.at)))+(fresh<rec.length?' · 이전 값 포함':'')+' · 거래대금 실제값',fresh<2);
      renderChartRows(el,note+(arr.length?renderKRRows(arr):'<div class="loading">수신된 시장에 조건을 충족한 종목이 없어요.</div>'));
    }else if(Array.isArray(legacyRanks[side])&&legacyRanks[side].length){
      renderChartRows(el,dataStatus('이전 저장 순위 · 수신 시각 미상',true)+renderKRRows(legacyRanks[side].slice(0,10)));
    }else{
      renderChartRows(el,_krLoading?'<div class="loading">국내 주식 순위 연결 중…</div>':krRankError(specs[0].link));
    }
  }
}
async function loadKRStocks(){
  if(_krLoading) return;
  _krLoading=true;_krRound=Date.now();renderKRSides();
  try{
    await Promise.all(KR_SOURCES.map(async spec=>{
      const rows=await fetchNaverRank(spec.url);
      if(rows===null) return;
      _krSources[spec.id]={rows,at:Date.now()};
      writeTimed(KR_SOURCES_KEY,_krSources);renderKRSides();
    }));
  }finally{
    _krLoading=false;renderKRSides();
  }
}

/* ---------- 경제 지표 캘린더 ---------- */
const EV_KO=[
  ['Core CPI','근원 CPI'],['CPI','소비자물가 CPI'],['Core PCE','근원 PCE'],['PCE','PCE 물가'],
  ['Non-Farm Employment','비농업 고용'],['Nonfarm','비농업 고용'],['ADP','ADP 민간고용'],
  ['Unemployment Rate','실업률'],['Unemployment Claims','실업수당청구'],['Average Hourly','시간당 평균임금'],
  ['FOMC Rate Decision','FOMC 금리결정'],['Fed Interest Rate Decision','FOMC 금리결정'],
  ['Federal Funds Rate','FOMC 금리결정'],['FOMC Statement','FOMC 성명'],
  ['FOMC Economic Projections','FOMC 경제전망'],['FOMC Meeting Minutes','FOMC 의사록'],
  ['FOMC Press Conference','FOMC 기자회견'],['FOMC Member','연준 위원 연설'],['FOMC','FOMC'],
  ['Main Refinancing Rate','ECB 기준금리'],['ECB Press Conference','ECB 기자회견'],['Monetary Policy','통화정책'],
  ['Advance GDP','속보치 GDP'],['Prelim GDP','잠정 GDP'],['GDP','GDP'],
  ['Retail Sales','소매판매'],['Core PPI','근원 PPI'],['PPI','생산자물가 PPI'],
  ['ISM Manufacturing','ISM 제조업'],['ISM Services','ISM 서비스업'],
  ['CB Consumer Confidence','소비자신뢰지수'],['Consumer Confidence','소비자신뢰지수'],
  ['UoM','미시간 소비심리'],['JOLTS','구인건수(JOLTS)'],['Building Permits','건축허가'],
  ['Durable Goods','내구재주문'],['Powell','파월 연설'],['Industrial Production','산업생산'],
  ['Trade Balance','무역수지'],['Housing Starts','주택착공'],['Flash Manufacturing PMI','제조업 PMI(속보)'],
  ['Flash Services PMI','서비스 PMI(속보)'],
];
const CAL_LIVE_KEY='marketDeskCalendarResultsV1';
const CAL_ATTEMPT_KEY='marketDeskCalendarResultsAttemptV1';
const CAL_ORIGINAL='https://kr.tradingview.com/economic-calendar/';
const CAL_BIQUOTE='https://biquote.io/api/calendar';
const CAL_MINUTE=60*1000;
const CAL_REFRESH=5*CAL_MINUTE;
const CAL_WEEK=7*24*HOUR;
const CAL_COUNTRIES={US:'USD',EU:'EUR',KR:'KRW'};
const CAL_LABELS={USD:'미국',EUR:'유럽',KRW:'한국'};
const liveCalendar=readTimed(CAL_LIVE_KEY,48*HOUR);
const savedSchedule=readTimed('marketDeskCalendarV1',48*HOUR);
let _calCache=liveCalendar?.data||savedSchedule?.data||[];
let _calAt=liveCalendar?.at||savedSchedule?.at||0;
let _calSource=liveCalendar?'biquote':_calAt?'Forex Factory':'';
let _calLoading=false,_calTimer=null,_calNextAt=0,_calView='all';
let _calLastOK=!!liveCalendar&&!readLocalJson(CAL_ATTEMPT_KEY)?.failed;

function calendarValue(value,format){
  if(typeof value!=='number'||!Number.isFinite(value)) return '';
  const digits=Number.isInteger(format.digits)?Math.min(6,Math.max(0,format.digits)):null;
  const number=value.toLocaleString('en-US',{minimumFractionDigits:digits??0,maximumFractionDigits:digits??6});
  if(format.unit==='percent') return number+'%';
  const scale={thousands:'K',millions:'M',billions:'B',trillions:'T'}[format.multiplier]||'';
  const unit=String(format.unit||'').toLowerCase();
  const currency=['usd','eur','krw'].includes(unit)?unit.toUpperCase():unit==='currency'&&/^[A-Z]{3}$/.test(format.currency)?format.currency:'';
  const suffix=currency||{barrel:'배럴',cubicfeet:'ft³',hour:'시간',rig:'기'}[unit]||'';
  return number+scale+(suffix?' '+suffix:'');
}
function calendarSourceUrl(url){
  try{
    const link=new URL(url);
    if(link.protocol==='https:'&&!link.username&&!link.password) return link.href;
  }catch(e){}
  return CAL_ORIGINAL;
}
function normalizeCalendar(rows){
  if(!Array.isArray(rows)) throw new Error('invalid calendar response');
  const events=[];
  for(const row of rows){
    if(!row||!Object.hasOwn(CAL_COUNTRIES,row.countryCode)||typeof row.name!=='string'||!row.name.trim()||!Number.isFinite(Date.parse(row.time))) continue;
    events.push({
      id:typeof row.id==='string'?row.id:'',title:row.name.trim(),date:row.time,
      country:CAL_COUNTRIES[row.countryCode],impact:row.importance,type:row.type,timeMode:row.timeMode,
      actual:calendarValue(row.actual,row),forecast:calendarValue(row.forecast,row),
      previous:calendarValue(row.previous,row),revisedPrevious:calendarValue(row.revisedPrevious,row),
      link:calendarSourceUrl(row.sourceUrl)
    });
  }
  if(rows.length&&!events.length) throw new Error('invalid calendar events');
  return events;
}
function calendarGate(){
  const saved=readLocalJson(CAL_ATTEMPT_KEY)?.nextAt;
  return Math.max(_calNextAt,Number.isFinite(saved)?saved:0);
}
function scheduleCalendar(){
  clearTimeout(_calTimer);
  _calTimer=setTimeout(loadCalendar,Math.max(1000,calendarGate()-Date.now()));
}
function calendarLinks(){
  return '<div class="calendar-links"><a class="detail-action" href="https://api.biquote.io/docs/" target="_blank" rel="noopener">발표 데이터 · biquote ↗</a><a class="detail-action" href="'+CAL_ORIGINAL+'" target="_blank" rel="noopener">TradingView 경제 캘린더 ↗</a></div>';
}
function setCalendarView(view){
  if(!['all','released','upcoming'].includes(view)) return;
  _calView=view;
  for(const button of document.querySelectorAll('[data-cal-view]')){
    const active=button.dataset.calView===view;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  }
  showCalendar();
}
function showCalendar(){
  const next=calendarGate();
  const hint=next>Date.now()?' · 다음 갱신 '+receivedAt(next):'';
  if(_calAt&&Date.now()-_calAt<=48*HOUR){
    const state=_calLoading?'갱신 중':_calLastOK?'수신':'이전 수신 · 갱신 지연';
    $('calendar').innerHTML=dataStatus(`${_calSource} · ${state} ${receivedAt(_calAt)}${hint}`,!_calLastOK&&!_calLoading)+renderCalendar(_calCache)+calendarLinks();
  }else{
    const status=_calLoading?'경제 지표와 발표값 불러오는 중…':'경제 지표 연결 지연'+hint;
    $('calendar').innerHTML=dataStatus(status,!_calLoading)+calendarLinks();
  }
}
async function loadCalendar(){
  if(_calLoading) return;
  const now=Date.now();
  if(now<calendarGate()){showCalendar();scheduleCalendar();return;}
  _calLoading=true;
  _calNextAt=now+CAL_REFRESH;
  writeLocalJson(CAL_ATTEMPT_KEY,{nextAt:_calNextAt,failed:!_calLastOK});
  showCalendar();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),6500);
  const url=new URL(CAL_BIQUOTE);
  url.search=new URLSearchParams({
    countries:'US,EU,KR',from:new Date(now-CAL_WEEK).toISOString().slice(0,10),
    to:new Date(now+CAL_WEEK+24*HOUR).toISOString().slice(0,10),limit:'500'
  }).toString();
  try{
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store'});
    if(!response.ok){
      const retry=response.headers.get('Retry-After');
      const time=Number(retry);
      if(retry) _calNextAt=Math.max(_calNextAt,Number.isFinite(time)?Date.now()+time*1000:Date.parse(retry)||0);
      throw new Error('calendar HTTP '+response.status);
    }
    const events=normalizeCalendar(await response.json());
    if(!events.length&&_calCache.length) throw new Error('calendar returned no events');
    _calCache=events;_calAt=Date.now();_calLastOK=true;_calSource='biquote';
    writeTimed(CAL_LIVE_KEY,events,_calAt);
  }catch(e){
    _calLastOK=false;
  }finally{
    clearTimeout(timer);
    _calLoading=false;
    writeLocalJson(CAL_ATTEMPT_KEY,{nextAt:_calNextAt,failed:!_calLastOK});
    showCalendar();scheduleCalendar();
  }
}
function calendarHasValue(value){
  return (typeof value==='number'&&Number.isFinite(value))||
    (typeof value==='string'&&value.trim()!==''&&!/^(?:[-—–]+|n\/a|na|null)$/i.test(value.trim()));
}
function calendarRows(src,now,view){
  const seen=new Set();
  const events=[];
  for(const e of src){
    if(!e||!Object.hasOwn(CAL_LABELS,e.country)||typeof e.title!=='string'||e.type==='holiday') continue;
    const ts=Date.parse(e.date);
    if(!Number.isFinite(ts)||ts<now-CAL_WEEK||ts>now+CAL_WEEK) continue;
    const past=ts<=now;
    const released=past&&calendarHasValue(e.actual);
    const impact=String(e.impact||'low').toLowerCase();
    const important=impact==='high'||(e.type==='indicator'&&(impact==='medium'||e.country==='KRW'))||EV_KO.some(([en])=>e.title.toLowerCase().includes(en.toLowerCase()));
    if(!important) continue;
    const key=JSON.stringify([e.country,ts,e.title.toLowerCase()]);
    if(seen.has(key)) continue;
    seen.add(key);
    events.push({...e,ts,past,released,level:impact==='high'?3:impact==='medium'?2:1});
  }
  const past=events.filter(e=>e.past).sort((a,b)=>b.ts-a.ts||b.level-a.level);
  const upcoming=events.filter(e=>!e.past).sort((a,b)=>a.ts-b.ts||b.level-a.level);
  if(view==='released') return past.filter(e=>e.released);
  if(view==='upcoming') return upcoming;
  // Prioritize confirmed readings so older releases remain visible beside the schedule.
  const recent=past.filter(e=>e.released).slice(0,8);
  const pending=past.filter(e=>!e.released&&e.ts>=now-18*HOUR).slice(0,4);
  return [...recent,...pending].sort((a,b)=>b.ts-a.ts||b.level-a.level).concat(upcoming.slice(0,16));
}
const CALENDAR_NAMES_KO=new Map(Object.entries({
  'cpi':'소비자물가지수 (CPI)',
  'core cpi':'근원 소비자물가지수 (CPI)',
  'cpi excl. energy and unprocessed food':'에너지·미가공식품 제외 소비자물가지수',
  'cleveland fed median cpi':'클리블랜드 연은 중위 소비자물가지수',
  'inflation rate':'물가상승률',
  'ppi':'생산자물가지수 (PPI)',
  'core ppi':'근원 생산자물가지수 (PPI)',
  'pce':'개인소비지출 물가지수 (PCE)',
  'pce price index':'개인소비지출 물가지수 (PCE)',
  'core pce':'근원 개인소비지출 물가지수 (PCE)',
  'core pce price index':'근원 개인소비지출 물가지수 (PCE)',
  'personal income':'개인소득',
  'personal spending':'개인소비지출',
  'gdp':'국내총생산 (GDP)',
  'advance gdp':'국내총생산 속보치 (GDP)',
  'prelim gdp':'국내총생산 잠정치 (GDP)',
  'final gdp':'국내총생산 확정치 (GDP)',
  'gdp price index':'국내총생산 물가지수',
  'nonfarm payrolls':'비농업 고용',
  'non-farm employment change':'비농업 고용 증감',
  'nonfarm employment change':'비농업 고용 증감',
  'private nonfarm payrolls':'민간 비농업 고용',
  'adp nonfarm employment change':'ADP 민간고용 증감',
  'adp employment change':'ADP 민간고용 증감',
  'manufacturing payrolls':'제조업 고용',
  'government payrolls':'정부 부문 고용',
  'nonfarm productivity':'비농업 노동생산성',
  'unit labor costs':'단위노동비용',
  'participation rate':'경제활동참가율',
  'employment change':'고용 증감',
  'employment level':'취업자 수',
  'unemployment rate':'실업률',
  'u6 unemployment rate':'광의실업률 (U-6)',
  'initial jobless claims':'신규 실업수당 청구 건수',
  'unemployment claims':'신규 실업수당 청구 건수',
  'continuing jobless claims':'계속 실업수당 청구 건수',
  'average hourly earnings':'평균 시간당 임금',
  'average weekly hours':'주당 평균 근로시간',
  'real earnings':'실질임금',
  'jolts job openings':'구인 건수 (JOLTS)',
  'cb employment trends index':'콘퍼런스보드 고용동향지수',
  'cb consumer confidence':'콘퍼런스보드 소비자신뢰지수',
  'consumer confidence':'소비자신뢰지수',
  'michigan consumer sentiment':'미시간대 소비자심리지수',
  'michigan consumer expectations':'미시간대 소비자기대지수',
  'michigan current conditions':'미시간대 현재 경기여건지수',
  'michigan inflation expectations':'미시간대 기대인플레이션',
  'michigan 5-year inflation expectations':'미시간대 5년 기대인플레이션',
  'uom consumer sentiment':'미시간대 소비자심리지수',
  'uom inflation expectations':'미시간대 기대인플레이션',
  'nfib small business optimism':'전미자영업연맹 소기업 낙관지수 (NFIB)',
  'sentix investor confidence':'센틱스 투자자신뢰지수',
  'current account':'경상수지',
  'trade balance':'무역수지',
  'exports':'수출',
  'imports':'수입',
  'export price index':'수출물가지수',
  'import price index':'수입물가지수',
  'foreign exchange reserves':'외환보유액',
  'federal budget balance':'미국 연방정부 재정수지',
  'fed consumer credit':'미 연준 소비자신용',
  'construction spending':'건설지출',
  'factory orders':'공장수주',
  'factory orders excl. transportation':'운송장비 제외 공장수주',
  'nondefense capital goods shipments excl. aircraft':'항공기 제외 비방위 자본재 출하',
  'industrial production':'산업생산',
  'retail sales':'소매판매',
  'core retail sales':'근원 소매판매',
  'wholesale inventories':'도매재고',
  'wholesale sales':'도매판매',
  'durable goods orders':'내구재 주문',
  'core durable goods orders':'근원 내구재 주문',
  'existing home sales':'기존주택 판매',
  'new home sales':'신규주택 판매',
  'pending home sales':'잠정주택 판매',
  'housing starts':'주택착공',
  'building permits':'건축허가',
  's&p global manufacturing pmi':'S&P 글로벌 제조업 PMI',
  's&p global services pmi':'S&P 글로벌 서비스업 PMI',
  's&p global composite pmi':'S&P 글로벌 종합 PMI',
  's&p global construction pmi':'S&P 글로벌 건설업 PMI',
  'manufacturing pmi':'제조업 PMI',
  'services pmi':'서비스업 PMI',
  'composite pmi':'종합 PMI',
  'ism manufacturing pmi':'ISM 제조업 PMI',
  'ism manufacturing employment':'ISM 제조업 고용지수',
  'ism manufacturing new orders':'ISM 제조업 신규주문지수',
  'ism manufacturing prices paid':'ISM 제조업 지불가격지수',
  'ism non-manufacturing pmi':'ISM 비제조업 PMI',
  'ism non-manufacturing business activity':'ISM 비제조업 기업활동지수',
  'ism non-manufacturing employment':'ISM 비제조업 고용지수',
  'ism non-manufacturing new orders':'ISM 비제조업 신규주문지수',
  'ism non-manufacturing prices paid':'ISM 비제조업 지불가격지수',
  'dallas fed services business activity':'댈러스 연은 서비스업 경기활동지수',
  'dallas fed services revenues':'댈러스 연은 서비스업 매출지수',
  'fomc rate decision':'FOMC 금리결정',
  'fed interest rate decision':'FOMC 금리결정',
  'federal funds rate':'연방기금금리',
  'fomc statement':'FOMC 성명',
  'fomc economic projections':'FOMC 경제전망',
  'fomc meeting minutes':'FOMC 의사록',
  'fomc press conference':'FOMC 기자회견',
  'main refinancing rate':'ECB 기준금리',
  'ecb interest rate decision':'ECB 기준금리 결정',
  'ecb press conference':'ECB 기자회견',
  'monetary policy statement':'통화정책 성명',
  'eurogroup meeting':'유로존 재무장관 회의',
  'eia crude oil stocks change':'EIA 원유 재고 증감',
  'eia crude oil imports change':'EIA 원유 수입량 증감',
  'eia cushing crude oil stocks change':'EIA 쿠싱 원유 재고 증감',
  'eia natural gas storage change':'EIA 천연가스 재고 증감',
  'eia gasoline stocks change':'EIA 휘발유 재고 증감',
  'eia gasoline production change':'EIA 휘발유 생산량 증감',
  'eia distillates stocks change':'EIA 중간유분 재고 증감',
  'eia distillate fuel production change':'EIA 중간유분 연료 생산량 증감',
  'eia heating oil stocks change':'EIA 난방유 재고 증감',
  'eia refinery crude oil daily inputs change':'EIA 정유시설 일일 원유 투입량 증감',
  'eia refinery utilization rate change':'EIA 정유시설 가동률 증감',
  'eia short-term energy outlook':'EIA 단기 에너지 전망',
  'baker hughes us oil rig count':'베이커휴즈 미국 석유 시추기 수',
  'baker hughes us total rig count':'베이커휴즈 미국 전체 시추기 수',
  'wasde report':'세계 농산물 수급 전망 (WASDE)'
}));

const CALENDAR_INSTRUMENTS_KO=new Map(Object.entries({
  aluminium:'알루미늄',aluminum:'알루미늄',copper:'구리',corn:'옥수수',
  'crude oil':'원유',eur:'유로화',gold:'금','nasdaq 100':'나스닥 100',
  'natural gas':'천연가스','s&p 500':'S&P 500',silver:'은',soybeans:'대두',wheat:'밀',
  aud:'호주 달러',cad:'캐나다 달러',chf:'스위스 프랑',gbp:'영국 파운드',
  jpy:'일본 엔화',nzd:'뉴질랜드 달러',btc:'비트코인',bitcoin:'비트코인'
}));

const CALENDAR_SPEAKERS_KO=new Map(Object.entries({
  lagarde:'라가르드',lane:'레인',schnabel:'슈나벨',elderson:'엘더슨',tuominen:'투오미넨',
  'hernandez de cos':'에르난데스 데 코스','de guindos':'데 귄도스',
  powell:'파월',bowman:'보먼',cook:'쿡',waller:'월러',williams:'윌리엄스',
  jefferson:'제퍼슨',barr:'바',daly:'데일리',bostic:'보스틱',goolsbee:'굴스비',
  kashkari:'카시카리',collins:'콜린스',musalem:'무살렘',schmid:'슈미드',hammack:'해맥'
}));

const CALENDAR_PERIODS_KO=new Map(Object.entries({
  'm/m':'전월비',mom:'전월비','q/q':'전분기비',qoq:'전분기비',
  'y/y':'전년비',yoy:'전년비','w/w':'전주비',wow:'전주비'
}));

function translateCalendarName(name){
  const key=name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
  const translated=CALENDAR_NAMES_KO.get(key);
  if(translated) return translated;

  const position=name.match(/^CFTC (.+?) Non-Commercial Net Positions$/i);
  if(position){
    const instrument=CALENDAR_INSTRUMENTS_KO.get(position[1].toLowerCase())||position[1];
    return 'CFTC '+instrument+' 비상업 순포지션';
  }

  const auction=name.match(/^(\d+)[ -](week|month|year) (bill|note|bond)(?: auction)?$/i);
  if(auction){
    const term={week:'주',month:'개월',year:'년'}[auction[2].toLowerCase()];
    return auction[1]+term+'물 '+(auction[3].toLowerCase()==='bill'?'단기국채':'국채')+' 입찰';
  }

  const speech=name.match(/^(ECB|Fed|FOMC) (President(?:-Designate)?|Executive Board Member|Supervisory Board Member|Chair(?:man)?|Governor|Member) (.+?) (?:Speech|Speaks)$/i);
  if(speech){
    const body=speech[1].toLowerCase()==='ecb'?'ECB':'미 연준';
    const roles={president:'총재','president-designate':'차기 총재',
      'executive board member':'집행이사','supervisory board member':'감독위원',
      chair:'의장',chairman:'의장',governor:'이사',member:'위원'};
    const personKey=speech[3].toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
    const person=CALENDAR_SPEAKERS_KO.get(personKey)||speech[3];
    return body+' '+person+' '+roles[speech[2].toLowerCase()]+' 연설';
  }
  return '';
}

function calendarTitle(title){
  let name=title.trim().replace(/\s+/g,' ');
  const period=name.match(/\s+(m\/m|mom|q\/q|qoq|y\/y|yoy|w\/w|wow)$/i);
  if(period) name=name.slice(0,period.index);
  const unadjusted=/\s+(?:n\.?s\.?a\.?|not seasonally adjusted)$/i;
  const isUnadjusted=unadjusted.test(name);
  if(isUnadjusted) name=name.replace(unadjusted,'');

  let phase='';
  const staged=name.match(/^(flash|prelim(?:inary)?|final|advance) (.+)$/i);
  let translated=translateCalendarName(name);
  if(!translated&&staged){
    translated=translateCalendarName(staged[2]);
    if(translated) phase={flash:'속보치',prelim:'잠정치',preliminary:'잠정치',final:'확정치',advance:'속보치'}[staged[1].toLowerCase()];
  }
  if(!translated) translated=name;
  return [translated,phase,isUnadjusted?'비계절조정':'',period?CALENDAR_PERIODS_KO.get(period[1].toLowerCase()):''].filter(Boolean).join(' ');
}
function renderCalendar(src){
  const rows=calendarRows(src,Date.now(),_calView);
  if(!rows.length){
    const message=_calView==='released'?'최근 7일간 수신된 발표값이 없어요.':_calView==='upcoming'?'예정된 주요 지표가 없어요.':'표시할 주요 일정이 없어요.';
    return '<div class="loading">'+message+'</div>';
  }
  const p=n=>String(n).padStart(2,'0');
  return rows.map(e=>{
    const dt=new Date(e.ts+9*HOUR);
    const day=`${p(dt.getUTCMonth()+1)}/${p(dt.getUTCDate())}`;
    const clock=e.timeMode&&e.timeMode!=='exact'?'시간 미정':`${p(dt.getUTCHours())}:${p(dt.getUTCMinutes())}`;
    const state=e.released?'released':e.past?'awaiting':'upcoming';
    const status=e.released?'발표 완료':e.past?(e.type==='event'?'일정 경과':'결과 미수신'):'발표 예정';
    const impact=e.level===3?'high':e.level===2?'medium':'low';
    const previous=calendarHasValue(e.revisedPrevious)?e.revisedPrevious:e.previous;
    const values=[];
    if(e.released) values.push(`<span class="cal-actual">실제 ${escHtml(e.actual)}</span>`);
    if(calendarHasValue(e.forecast)) values.push(`<span class="cal-forecast">예상 ${escHtml(e.forecast)}</span>`);
    if(calendarHasValue(previous)) values.push(`<span class="cal-previous">이전 ${escHtml(previous)}${calendarHasValue(e.revisedPrevious)?' (수정)':''}</span>`);
    const url=calendarSourceUrl(e.link||(_calSource==='Forex Factory'?'https://www.forexfactory.com/calendar':CAL_ORIGINAL));
    return `<a class="cal-row ${state}" href="${escHtml(url)}" target="_blank" rel="noopener noreferrer">
      <span class="cal-date">${day} ${clock}</span>
      <span class="cal-ctry">${CAL_LABELS[e.country]}</span>
      <span class="cal-impact ${impact}" title="중요도 ${e.level}/3">${'★'.repeat(e.level)+'☆'.repeat(3-e.level)}</span>
      <span class="cal-event" title="${escHtml(e.title)}">${escHtml(calendarTitle(e.title))} <span class="cal-status">${status} ↗</span></span>
      <span class="cal-vals">${values.join(' · ')}</span>
    </a>`;
  }).join('');
}

/* ---------- 전체 로드 ---------- */
let _allLoading=false;
async function loadAll(){
  if(_allLoading) return;
  _allLoading=true;
  try{
    $('updated').textContent='갱신 중…';
    await Promise.allSettled([loadCrypto(),loadMovers(),loadFng(),loadCryptoMetrics()]);
    const now=new Date();const p=n=>String(n).padStart(2,'0');
    $('updated').textContent=`갱신: ${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
  }finally{_allLoading=false;}
}
function manualRefresh(){loadAll();loadMetrics();loadKRStocks();loadNews();loadCalendar();}
/* ---------- 내 프록시 설정 ---------- */
function validProxyBase(value){
  if(!value.trim()) return '';
  try{
    const u=new URL(value.trim());
    if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash) return null;
    return u.href.replace(/\/+$/,'');
  }catch(e){return null;}
}
let _proxyRefreshTimer=null;
function saveProxy(){
  const el=$('proxyInput');if(!el)return;
  const v=validProxyBase(el.value);
  if(v===null){$('proxy-status').textContent='https:// 로 시작하는 기본 주소만 입력해 주세요.';return;}
  writeSaved('proxyBase',v);el.value=v;
  if(location.hash.startsWith('#proxy=')) history.replaceState(null,'',location.pathname+location.search);
  updateProxyStatus();
  clearTimeout(_proxyRefreshTimer);
  // Finish existing bounded requests rather than duplicate them; then reload
  // using the now-saved personal route.
  function refreshWhenReady(){
    if(_allLoading||_metricsLoading||_krLoading||_newsLoading||_calLoading){
      _proxyRefreshTimer=setTimeout(refreshWhenReady,250);return;
    }
    manualRefresh();
  }
  refreshWhenReady();
}
function updateProxyStatus(){
  const my=getProxyBase(),el=$('proxy-status'),inp=$('proxyInput');
  if(el){el.textContent=my?'✓ 내 프록시 사용 중':'공용 프록시 사용 중 · 연결 지연 가능';el.style.color=my?'var(--up)':'var(--muted)';}
  if(inp&&my&&!inp.value)inp.value=my;
}
function prefillProxyFromLink(){
  if(!location.hash.startsWith('#proxy=')) return;
  try{
    const v=validProxyBase(decodeURIComponent(location.hash.slice(7)));
    if(!v)return;
    $('proxyInput').value=v;
    const settings=document.querySelector('.settings');
    if(settings)settings.open=true;
    $('proxy-status').textContent='주소를 확인하고 저장을 눌러 적용하세요. (아직 변경되지 않음)';
  }catch(e){}
}
updateProxyStatus();prefillProxyFromLink();

// Restore recent successful data immediately, then refresh independent sections.
// Avoid overlapping startup retries and duplicate proxy requests.
loadMetrics();loadAll();
if(mobileMarket) setTimeout(loadKRStocks,3500); else loadKRStocks();
setTimeout(loadCalendar,300);
setTimeout(loadNews,mobileMarket?4500:550);
setTimeout(()=>{
  if(!_metricCache['^IXIC']&&!_metricsLoading)loadMetrics();
  if(!_allNews.length&&!_newsLoading)loadNews();
  if(!Object.keys(_krSources).length&&!_krLoading)loadKRStocks();
},30000);

// 갱신 주기 (프록시 부담 분산)
setInterval(loadAll,     60000);   // 코인·공포탐욕: 1분
setInterval(loadMetrics, 120000);  // 지수·환율·원자재·크립토지표: 2분
setInterval(loadKRStocks,180000);  // 국내주식: 3분
setInterval(loadNews,    180000);  // 뉴스: 3분
// 경제 캘린더는 loadCalendar 내부에서 5분 단위로 갱신.
