const version=new URLSearchParams(location.search).get('v');
const original=fetch.bind(window);
let count=0,busy=false,selected=null;
function figures(o){
 if(Array.isArray(o))return o.flatMap(figures);
 if(!o?.props)return [];
 return o.type==='Graph'?[o.props]:figures(o.props.children)
}
window.fetch=async(input,opts)=>{
 const url=new URL(typeof input==='string'?input:input.url,location.href);
 if(url.pathname.endsWith('/_dash-dependencies'))return new Response('[]',{headers:{'Content-Type':'application/json'}});
 if(url.pathname.endsWith('/_dash-layout')&&/^[a-f0-9]{20}$/.test(version)){
 const r=await original('/native/'+version+'.json');
 count=figures(await r.clone().json()).length;return r}
 return original(input,opts)
};
const charts=()=>Array.from(document.querySelectorAll('.js-plotly-plot')).filter(p=>p._fullLayout);
const tell=(kind,data={})=>parent.postMessage({kind,...data},location.origin);
const labels=p=>p._fullLayout.xaxis._categories.map(x=>String(x).slice(0,10));
function save(p){
 p.saved=structuredClone(p.layout);
 p.dates=labels(p);
 p.points=p._fullData.map(t=>({axis:t.yaxis,values:Array.from(t.x||[],(x,i)=>[String(x).slice(0,10),t.y?.[i]])}));
}
function ready(){
 const p=charts()[0],d=p.dates;
 tell('ready',{source:current,first:charts().map(q=>q.dates[0]).sort().at(-1),start:d[Math.max(0,Math.ceil(p.saved.xaxis.range[0]))],end:charts().map(q=>q.dates.at(-1)).sort().at(-1)})
}
async function change(start,end){
 if(busy)return;
 const plans=charts().map(p=>{
 const d=p.dates,a=d.findIndex(x=>x>=start),b=d.findLastIndex(x=>x<=end);
 const patch={};
 if(!start){patch.annotations=structuredClone(p.saved.annotations||[]);
 for(const key of ['xaxis','yaxis','yaxis2'])if(p.saved[key])patch[key]=structuredClone(p.saved[key]);
 return [p,patch]}
 if(b<0)return null;
 const bars=p._fullData.some(t=>t.type==='bar');
 if(a<0||b<a){
 patch['xaxis.range']=[b-.6,b+.48];patch['xaxis.tickvals']=[p._fullLayout.xaxis._categories[b]];patch['xaxis.ticktext']=[d[b]];
 return [p,patch]}
 if(end<d.at(-1))patch.annotations=p.saved.annotations?.filter(a=>!/^(genesis-chart-chat|viewer-chat-)/.test(a.name));
 const ticks=Array.from({length:Math.min(6,b-a+1)},(_,i)=>a+Math.round(i*(b-a)/Math.max(1,Math.min(5,b-a))));
 patch['xaxis.range']=[a-(bars?.5:.1),b+(b<d.length-1?.49:Math.max(.5,.055*(b-a)))];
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
 try{await Promise.all(plans.map(([p,patch])=>Plotly.relayout(p,patch)));if(start)tell('changed',{start,end});else ready()}finally{busy=false}
}
async function download(){
 const frame=document.querySelector('.viewer-native-frame'),r=frame.getBoundingClientRect(),w=parseFloat(frame.style.getPropertyValue('--genesis-width')),s=w/r.width;
 let xml='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+Math.round(r.height*s)+'">';
 for(const p of charts()){
 const box=p.getBoundingClientRect(),url=await Plotly.toImage(p,{format:'svg'});
 xml+='<g transform="translate('+Math.round((box.left-r.left)*s)+' '+Math.round((box.top-r.top)*s)+')">'+decodeURIComponent(url.slice(url.indexOf(',')+1))+'</g>'}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([xml+'</svg>'],{type:'image/svg+xml'}));a.download='Genesis-'+current+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
let current=version,request=0;
window.addEventListener('message',async e=>{
 if(e.origin!==location.origin||e.source!==parent)return;
 const {kind,start,end,revision}=e.data;
 if(kind==='hello'&&charts()[0]?.saved)return ready(); if(kind==='reset'){selected=null;document.body.classList.remove('moving');return change();}
 if(kind==='dates'){
 const valid=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
 if(!valid(start)||!valid(end)||start>end)return tell('range-error');
 return change(start,end)}
 if(kind==='svg')return download();
 if(kind==='current'||kind==='edition'&&/^[a-f0-9]{20}$/.test(revision)){
 const id=++request;
 const live=kind==='current';
 let layout;
 try{
 const res=await original(live?(e.data.local?'/api/current?id='+encodeURIComponent(e.data.id):'/native/current/'+encodeURIComponent(e.data.id)+'.json'):'/native/'+revision+'.json',{cache:'no-store'});
 if(!res.ok)throw Error();
 layout=await res.json()
 }catch{if(request===id)tell('unavailable');return}
 if(id!==request)return;
 const fs=figures(layout),ps=charts();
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
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)p.querySelector('.cartesianlayer')?.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],{duration:420})
 }));current=live?'current':revision;ready();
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
 window.addEventListener('pointerdown',e=>{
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
 }else return;
 e.stopPropagation();e.preventDefault()
 },true)
 });
 ready()
},150);
const style=document.createElement('style');style.textContent='.moving *{cursor:crosshair!important}.annotation .annotation-text{pointer-events:all!important;cursor:move}';document.head.append(style);


