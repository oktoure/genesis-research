const version=new URLSearchParams(location.search).get('v');
const original=fetch.bind(window);
let count=0,busy=false,selected=null;
function figures(o){
 if(Array.isArray(o))return o.flatMap(figures);
 if(!o?.props)return [];
 return o.type==='Graph'?[o.props]:figures(o.props.children)
}
// The employment stack combines monthly bars with a daily spread.
// Use one continuous calendar, including weekends, for both native graphs.
function alignEmployment(fs){
 if(fs.length!==2||!fs[0].figure.data.some(t=>t.type==='bar'&&/NFP/i.test(t.name)))return;
 const [top,bottom]=fs.map(f=>f.figure);
 const lower=bottom.layout.xaxis;
 const day=x=>String(x).slice(0,10);
 const first=[top,bottom].map(f=>day(f.layout.xaxis.categoryarray[0])).sort()[0];
 const last=[top,bottom].map(f=>day(f.layout.xaxis.categoryarray.at(-1))).sort().at(-1);
 const start=day(lower.categoryarray[Math.ceil(lower.range[0])]);
 const calendar=[];
 for(let ms=Date.parse(first);ms<=Date.parse(last);ms+=86400000)calendar.push(new Date(ms).toISOString().slice(0,10));
 const left=calendar.indexOf(start),right=calendar.length-1;
 const ticks=lower.tickvals.map(day);
 for(const f of [top,bottom]){
  Object.assign(f.layout.xaxis,{categoryorder:'array',categoryarray:calendar.slice(),
   range:[left-.1,right+Math.max(14,(right-left)*.05)],autorange:false,
   tickvals:ticks.slice(),ticktext:lower.ticktext.slice(),showticklabels:f===bottom});
  let index=0;
  for(const t of f.data){
   if(t.x)t.x=t.x.map(day);
   if(t.type==='bar'){t.width=11;t.offset=index++===0?-11:0}
  }
 }
 top.layout.margin.b=bottom.layout.margin.b-12;
}
window.fetch=async(input,opts)=>{
 const url=new URL(typeof input==='string'?input:input.url,location.href);
 if(url.pathname.endsWith('/_dash-dependencies'))return new Response('[]',{headers:{'Content-Type':'application/json'}});
 if(url.pathname.endsWith('/_dash-layout')&&/^[a-f0-9]{20}$/.test(version)){
 const r=await original('/native/'+version+'.json');
 const obj=await r.json(),fs=figures(obj);
 count=fs.length;alignEmployment(fs);
 return new Response(JSON.stringify(obj),{headers:{'Content-Type':'application/json'}})}
 return original(input,opts)
};
const charts=()=>Array.from(document.querySelectorAll('.js-plotly-plot')).filter(p=>p._fullLayout);
const tell=(kind,data={})=>parent.postMessage({kind,...data},location.origin);
const labels=p=>p._fullLayout.xaxis._categories.map(x=>String(x).slice(0,10));
function save(p){
 p.series=readSeries(p._fullData);p.frameX=p.series.map(t=>t.x);
 p.saved=structuredClone(p.layout);
 p.dates=labels(p);
 p.points=p._fullData.map(t=>({axis:t.yaxis,values:Array.from(t.x||[],(x,i)=>[String(x).slice(0,10),t.y?.[i]])}));
}
// Keep the coordinate system separate from the observations at the playhead.
let playhead='', horizon='', viewStart='', viewEnd='', playing=false, timer;
const lastDate=ps=>ps.flatMap(p=>p.series.map(t=>t.end||t.x.at(-1)?.slice(0,10)||'')).sort().at(-1);
function readSeries(data){
 return data.map(t=>{
  let y=t.y||[];
  if(y.bdata){
   if(y.dtype!=='f8')throw Error('Unexpected numeric encoding');
   y=new Float64Array(Uint8Array.from(atob(y.bdata),c=>c.charCodeAt(0)).buffer)
  }
  return {x:Array.from(t.x||[]),y:Array.from(y)}
 })
}
function cutoff(xs,date){
 let l=0,r=xs.length;
 while(l<r){const m=(l+r)>>1;if(xs[m].slice(0,10)<=date)l=m+1;else r=m}
 return l
}
function stop(){
 clearTimeout(timer);playing=false;tell('playing',{playing})
}
function setCursor(date){
 playhead=date;
 tell('cursor',{date,playing,limit:viewEnd,begin:viewStart})
}
// Leave Plotly's SVG paths mounted for the whole replay. Only move the right clip edge.
let clipCounter=0;
function clipLayer(node){
 if(node.replayRect?.isConnected)return node.replayRect;
 const svg=node.ownerSVGElement,ns=svg.namespaceURI;
 const clip=document.createElementNS(ns,'clipPath'),rect=document.createElementNS(ns,'rect');
 clip.id='replay-'+(++clipCounter);
 clip.setAttribute('clipPathUnits','userSpaceOnUse');
 rect.setAttribute('x','-4');rect.setAttribute('y','-4');rect.setAttribute('height','2000');
 clip.append(rect);svg.querySelector('defs').append(clip);
 node.setAttribute('clip-path','url(#'+clip.id+')');
 node.replayRect=rect;
 return rect
}
function showThrough(date,animated=false){
 const duration=animated&&!matchMedia('(prefers-reduced-motion: reduce)').matches?(playing?420:320):0;
 for(const p of charts()){
  const edge=rightEdge(p,date);
  for(const node of p.querySelectorAll('.barlayer,.scatterlayer')){
   const rect=clipLayer(node),start=Number(rect.getAttribute('width')),width=edge+4;
   cancelAnimationFrame(rect.raf);
   const then=performance.now();
   const frame=now=>{
    const fraction=duration?Math.max(0,Math.min(1,(now-then)/duration)):1;
    rect.setAttribute('width',String(start+(width-start)*fraction));
    if(fraction<1)rect.raf=requestAnimationFrame(frame)
   };
   frame(then)
  }
  Plotly.Fx.unhover(p)
 }
 setCursor(date);
 return duration
}
function seek(p,clientX){
 const rect=p.querySelector('.nsewdrag').getBoundingClientRect(),axis=p._fullLayout.xaxis;
 const ix=Math.round(axis.p2l((clientX-rect.left)/rect.width*axis._length));
 const date=p.dates[Math.max(0,Math.min(ix,p.dates.length-1))];
 stop();showThrough(date<viewStart?viewStart:date>viewEnd?viewEnd:date)
}
function rightEdge(p,date){
 const x=p._fullLayout.xaxis;
 const right=date>=viewEnd?x.range[1]+1:cutoff(p.dates,date)-.5;
 return Math.max(0,Math.min(x._length+3,x.l2p(right)));
}
function mask(p,date){
 const px=rightEdge(p,date);
 return 'polygon(-4px -4px,'+px+'px -4px,'+px+'px 2000px,-4px 2000px)'
}
async function sweep(ps,from,to){
 const duration=showThrough(to,true);
 if(duration)await new Promise(done=>setTimeout(done,duration));
 return []
}
async function draw(ps,date){
 await Promise.all(ps.map(p=>{
  const y=[],indices=[];
  p.series.forEach((t,i)=>{
   if(!t.x.length)return;
   const n=cutoff(t.x,date);
   y.push(t.y.map((v,j)=>j<n?v:null));indices.push(i)
  });
    const data=p.data.map((t,i)=>indices.includes(i)?{...t,y:y[indices.indexOf(i)]}:t);
  const layout={...p.layout};
  for(const key of ['xaxis','yaxis','yaxis2']){
   const axis=p._fullLayout[key];
   if(axis)layout[key]={...p.layout[key],type:axis.type,autorange:false,range:axis.range.slice()}
  }
  return Plotly.react(p,data,layout,p._context)
 }))
}
async function reveal(date,replacement,rev){
 if(busy)return;
 busy=true;
 const ps=charts(),from=playhead;
 let animations=[];
 try{
  if(replacement){
   ps.forEach((p,i)=>{p.series=replacement[i];p.points=p.series.map((t,j)=>({axis:p._fullData[j].yaxis,values:t.x.map((x,n)=>[x.slice(0,10),t.y[n]])}))});
   horizon=lastDate(ps);current=rev;
   viewEnd=[horizon,ps[0].windowEnd].sort()[0];date=viewEnd
  }
  if(date<from)animations=await sweep(ps,from,date);
  await draw(ps,date);
  if(date>from){showThrough(from);animations=await sweep(ps,from,date)}
  showThrough(date)
 }catch(err){stop();tell('unavailable');console.error(err)}
 finally{animations.forEach(a=>a.cancel());busy=false}
}
function stepDate(date,step,dir){
 const d=new Date(date+'T00:00:00Z'),day=d.getUTCDate();
 if(step.endsWith('M')){
  const monthEnd=day===new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+dir*parseInt(step));
  const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(monthEnd?max:Math.min(day,max))
 }else d.setUTCDate(day+dir*(step==='2W'?14:parseInt(step)));
 const next=d.toISOString().slice(0,10);
 return next>viewEnd?viewEnd:next<viewStart?viewStart:next
}
async function run(step){
 if(!playing)return;
 if(playhead>=viewEnd)return stop();
 const duration=showThrough(stepDate(playhead,step,1),true);
 if(playing)timer=setTimeout(()=>run(step),duration||420)
}
async function switchEdition(revision){
 const id=++request;
 stop();
 try{
  const response=await original('/native/'+revision+'.json');
  if(!response.ok)throw Error();
  const fs=figures(await response.json()),ps=charts();alignEmployment(fs);
  if(id!==request)return;
  if(fs.length!==ps.length)throw Error();
  const series=fs.map(({figure},i)=>{
   if(figure.data.length!==ps[i].series.length)throw Error();
   return readSeries(figure.data).map((t,j)=>{
    const frame=ps[i].frameX[j];
    if(!frame.length)return t;
    const byDay=new Map(t.x.map((x,k)=>[x.slice(0,10),t.y[k]]));
    const exact=new Map(t.x.map((x,k)=>[x,t.y[k]]));
    const end=t.x.at(-1)?.slice(0,10);
    return {x:frame,y:frame.map(x=>exact.get(x)??byDay.get(x.slice(0,10))??null),end}
   })
  });
  await reveal('',series,revision)
 }catch{tell('unavailable')}
}

function windowDates(start,end){
 const ps=charts();
 horizon=lastDate(ps);
 viewStart=start||ps[0].dates[Math.max(0,Math.ceil(ps[0].saved.xaxis.range[0]))];
 ps[0].windowEnd=end||ps.map(p=>p.dates.at(-1)).sort().at(-1);
 viewEnd=horizon<ps[0].windowEnd?horizon:ps[0].windowEnd;
 showThrough(viewEnd)
}
function ready(){
 const p=charts()[0],d=p.dates;
 tell('ready',{source:current,first:charts().map(q=>q.dates[0]).sort().at(-1),start:d[Math.max(0,Math.ceil(p.saved.xaxis.range[0]))],end:charts().map(q=>q.dates.at(-1)).sort().at(-1)})
}
async function change(start,end){
 if(busy)return;
 stop();
 const plans=charts().map(p=>{
 const d=p.dates,a=d.findIndex(x=>x>=start),b=d.findLastIndex(x=>x<=end);
 const patch={};
 if(!start){patch.annotations=structuredClone(p.saved.annotations||[]);
 for(const key of ['xaxis','yaxis','yaxis2'])if(p.saved[key])patch[key]=structuredClone(p.saved[key]);
 return [p,patch]}
 if(b<0)return null;
 const bars=p._fullData.some(t=>t.type==='bar');
 const shared=charts()[0]._fullData.some(t=>t.type==='bar'&&/NFP/i.test(t.name));
 if(a<0||b<a){
 patch['xaxis.range']=[b-.6,b+.48];patch['xaxis.tickvals']=[p._fullLayout.xaxis._categories[b]];patch['xaxis.ticktext']=[d[b]];
 return [p,patch]}
 if(end<d.at(-1))patch.annotations=p.saved.annotations?.filter(a=>!/^(genesis-chart-chat|viewer-chat-)/.test(a.name));
 const ticks=Array.from({length:Math.min(6,b-a+1)},(_,i)=>a+Math.round(i*(b-a)/Math.max(1,Math.min(5,b-a))));
 patch['xaxis.range']=shared?[a-.1,b+(b<d.length-1?.49:Math.max(14,.055*(b-a)))]:[a-(bars?.5:.1),b+(b<d.length-1?.49:Math.max(.5,.055*(b-a)))];
 patch['xaxis.tickvals']=ticks.map(i=>p._fullLayout.xaxis._categories[i]);
 patch['xaxis.ticktext']=ticks.map(i=>new Date(d[i]+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',...(end.slice(0,4)===start.slice(0,4)?{day:'numeric'}:{year:'numeric'})}));
 let primary;
 for(const [axis,key] of [['y','yaxis'],['y2','yaxis2']]){
 if(!p.saved[key])continue;
 let lo=Infinity,hi=-Infinity;
 for(const t of p.points)if(t.axis===axis)for(const [date,y] of t.values){
 if(date<start||date>end||!Number.isFinite(y))continue;
 lo=Math.min(lo,y);hi=Math.max(hi,y)}
 if(lo===Infinity){if(axis==='y2'&&primary&&!p.points.some(t=>t.axis===axis&&t.values.length))patch[key+'.range']=primary;continue}
 if(bars){lo=Math.min(0,lo);hi=Math.max(0,hi)}
 const pad=(hi-lo)*.09||Math.abs(lo)*.025||.1;
 patch[key+'.range']=[lo-pad,hi+pad];patch[key+'.tickmode']='auto';patch[key+'.dtick']=null;
 if(axis==='y')primary=patch[key+'.range']
 }
 return [p,patch]
 });
 if(plans.some(x=>!x))return tell('range-error');
 busy=true;
 try{await Promise.all(plans.map(([p,patch])=>Plotly.relayout(p,patch)));windowDates(start,end);if(start)tell('changed',{start,end});else ready()}finally{busy=false}
}
async function download(){
 stop();const date=playhead;
 const frame=document.querySelector('.viewer-native-frame'),r=frame.getBoundingClientRect(),w=parseFloat(frame.style.getPropertyValue('--genesis-width')),s=w/r.width;
 let xml='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+Math.round(r.height*s)+'">';
 for(const p of charts()){
 const box=p.getBoundingClientRect();
 const data=p.data.map((t,i)=>{
  const series=p.series[i];
  if(!series.x.length)return t;
  const n=cutoff(series.x,date);
  return {...t,x:series.x,y:series.y.map((v,j)=>j<n?v:null)}
 });
 const url=await Plotly.toImage({data,layout:structuredClone(p.layout)},{format:'svg',width:p._fullLayout.width,height:p._fullLayout.height});
 xml+='<g transform="translate('+Math.round((box.left-r.left)*s)+' '+Math.round((box.top-r.top)*s)+')">'+decodeURIComponent(url.slice(url.indexOf(',')+1))+'</g>'}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([xml+'</svg>'],{type:'image/svg+xml'}));a.download='Genesis-'+current+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
let current=version,request=0;
window.addEventListener('message',async e=>{
 if(e.origin!==location.origin||e.source!==parent)return;
 const {kind,start,end,revision}=e.data;
 if(kind==='hello'&&charts()[0]?.saved){ready();setCursor(playhead);return}
 if(kind==='pause')return stop();
 if(kind==='step'||kind==='play'){
  if(busy||!viewStart||!['1D','3D','2W','1M','3M','6M'].includes(e.data.step))return;
  stop();
  if(kind==='step')return showThrough(stepDate(playhead,e.data.step,e.data.dir<0?-1:1),true);
  playing=true;tell('playing',{playing});
  if(playhead>=viewEnd){
   showThrough(viewStart);
   timer=setTimeout(()=>run(e.data.step),160);return
  }
  return run(e.data.step)
 }
 if(kind==='edition'&&current!=='current'&&/^[a-f0-9]{20}$/.test(revision))return switchEdition(revision);
  if(kind==='reset'){selected=null;document.body.classList.remove('moving');return change();}
 if(kind==='dates'){
 const valid=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
 if(!valid(start)||!valid(end)||start>end)return tell('range-error');
 return change(start,end)}
 if(kind==='svg')return download();
 if(kind==='current'||kind==='edition'&&/^[a-f0-9]{20}$/.test(revision)){
 stop();const id=++request;
 const live=kind==='current';
 let layout;
 try{
 const res=await original(live?(e.data.local?'/api/current?id='+encodeURIComponent(e.data.id):'/native/current/'+encodeURIComponent(e.data.id)+'.json'):'/native/'+revision+'.json',{cache:'no-store'});
 if(!res.ok)throw Error();
 layout=await res.json()
 }catch{if(request===id)tell('unavailable');return}
 if(id!==request)return;
 const fs=figures(layout),ps=charts();alignEmployment(fs);
 if(fs.length!==ps.length||fs.some(f=>!f.figure?.data?.some(t=>t.x?.length)))return tell('unavailable');
 if(live)for(const {figure} of fs){
 figure.layout.annotations=figure.layout.annotations?.filter(a=>!/^(genesis-chart-chat|viewer-chat-)/.test(a.name));
 const x=figure.layout.xaxis,last=x.categoryarray.length-1;
 if(x.range[1]<last)x.range[1]=last+.05*(last-x.range[0]);
 }
 busy=true;selected=null;
 try{
 await Promise.all(ps.map(async(p,i)=>{
 const {figure,config}=fs[i];
 await Plotly.react(p,figure.data,figure.layout,config);save(p);

 }));current=live?'current':revision;windowDates();ready();
 if(live){busy=false;const all=charts();await change(all.map(q=>q.dates[Math.max(0,Math.ceil(q.saved.xaxis.range[0]))]).sort()[0],all.map(q=>q.dates.at(-1)).sort().at(-1))}
 
 }catch{tell("unavailable")}finally{busy=false}
 }
});
const watch=setInterval(()=>{
 const ps=charts();
 if(!count||ps.length!==count||ps.some(p=>!p.layout.xaxis?.range||!p.on))return;
 clearInterval(watch);
 ps.forEach(p=>{
 save(p);
 p.on('plotly_relayout',ev=>{
 if(busy)return;
 if(ev['xaxis.autorange'])change();
 else if(ev['xaxis.range[0]']!==undefined||ev['xaxis.range']){
 const [a,b]=p.layout.xaxis.range;change(p.dates[Math.max(0,Math.ceil(a))],p.dates[Math.min(p.dates.length-1,Math.floor(b))])
 }});
 let press=null;
 window.addEventListener('pointerup',e=>{
  if(!press||press.id!==e.pointerId)return;
  const down=press;press=null;
  if(busy||selected||Math.hypot(e.clientX-down.x,e.clientY-down.y)>4)return;
  seek(p,e.clientX)
 },true);
 window.addEventListener('pointercancel',()=>{press=null});
 p.on('plotly_beforehover',e=>{
  if(playhead>=viewEnd)return true;
  const rect=p.querySelector('.nsewdrag').getBoundingClientRect(),x=p._fullLayout.xaxis;
  return (e.clientX-rect.left)/rect.width*x._length<=x.l2p(cutoff(p.dates,playhead)-.5)
 });
 window.addEventListener('pointerdown',e=>{
 press=null;
 const rect=p.querySelector('.nsewdrag').getBoundingClientRect();
 const hit=r=>e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
 if(!hit(rect))return;
 const i=p.layout.annotations?.findIndex((a,i)=>{
 const el=p.querySelector('.annotation[data-index="'+i+'"] .annotation-text');
 return /^(genesis-chart-chat|viewer-chat-)/.test(a.name)&&el&&hit(el.getBoundingClientRect())
 });
 if(selected?.p===p){
 const idx=selected.i,clamp=x=>Math.max(.05,Math.min(.95,x));
 Plotly.relayout(p,{['annotations['+idx+'].x']:clamp((e.clientX-rect.left)/rect.width),['annotations['+idx+'].y']:clamp(1-(e.clientY-rect.top)/rect.height)});
 selected=null;document.body.classList.remove('moving')
 }else if(i>=0){
 selected={p,i};document.body.classList.add('moving')
 }else{
  if(!busy&&e.button===0&&e.isPrimary)press={id:e.pointerId,x:e.clientX,y:e.clientY};
  return
 }
 e.stopPropagation();e.preventDefault()
 },true)
 });
 windowDates();ready();
 const target=new URLSearchParams(location.search).get('edition');
 if(target&&target!==version&&/^[a-f0-9]{20}$/.test(target))switchEdition(target)
},150);
const style=document.createElement('style');style.textContent='.moving *{cursor:crosshair!important}.annotation .annotation-text{pointer-events:all!important;cursor:move}';document.head.append(style);



