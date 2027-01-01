'use client';
import React from 'react';
import treasury from '../data/native.json';
import more from '../data/linked.json';
export const series:Record<string, typeof treasury>={147:treasury,...more} as unknown as Record<string, typeof treasury>;

export default function ViewerChart({id,index,onEdition}:{id:number,index:number,onEdition:(n:number)=>void}){
 const editions=series[id];const edition=editions[index];
 const firstRevision=React.useRef(editions[editions.length-1].revision+"&edition="+edition.revision); const initial=React.useRef(edition.revision);
 const [mode,setMode]=React.useState('published'),[pending,setPending]=React.useState(false);
 const [step,setStep]=React.useState('1M'),[replay,setReplay]=React.useState('');
 const [playing,setPlaying]=React.useState(false);
 const [bounds,setBounds]=React.useState({begin:'',limit:''});
 const [width,setWidth]=React.useState(125);
 React.useEffect(()=>{if(initial.current!==edition.revision){initial.current=edition.revision;setReplay("");setPending(true);ref.current?.contentWindow?.postMessage({kind:'edition',revision:edition.revision},location.origin)}},[edition.revision]);
 const ref=React.useRef<HTMLIFrameElement>(null);
 const [range,setRange]=React.useState({first:'',start:'',end:''});
 const [start,setStart]=React.useState(''),[end,setEnd]=React.useState(''),[error,setError]=React.useState('');
 const [large,setLarge]=React.useState(false);
 React.useEffect(()=>{
  function recv(e:MessageEvent){
   if(e.origin!==location.origin||e.source!==ref.current?.contentWindow)return;
   if(e.data.kind==='playing')setPlaying(e.data.playing);
   if(e.data.kind==='cursor'){setReplay(e.data.date);setPlaying(e.data.playing);setPending(false);setBounds({begin:e.data.begin,limit:e.data.limit})}
   if(e.data.kind==='unavailable'){setPending(false);setError('Viewer unavailable. Displaying the last loaded chart.')}
   if(e.data.kind==='ready'){setPending(false);setMode(e.data.source==='current'?'current':'published');clearInterval(poll);setRange(e.data);setStart(e.data.start);setEnd(e.data.end)}
   if(e.data.kind==='changed'){setStart(e.data.start);setEnd(e.data.end)}
   if(e.data.kind==='range-error')setError('Enter a year or YYYY-MM-DD within the available history.')
  }
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setLarge(false)};
  window.addEventListener('message',recv);window.addEventListener('keydown',escape);ref.current?.contentWindow?.postMessage({kind:'hello'},location.origin);
  const poll=setInterval(()=>ref.current?.contentWindow?.postMessage({kind:'hello'},location.origin),800);const stop=setTimeout(()=>clearInterval(poll),25000);return ()=>{clearTimeout(stop);clearInterval(poll);window.removeEventListener('message',recv);window.removeEventListener('keydown',escape)}
 },[]);
 const send=(kind:string,a=start,b=end)=>{setError('');ref.current?.contentWindow?.postMessage({kind,start:/^\d{4}$/.test(a)?a+'-01-01':a,end:/^\d{4}$/.test(b)?b+'-12-31':b},location.origin)};
 function switchView(kind:string){
  setPending(true);setError('');setReplay('');
  ref.current?.contentWindow?.postMessage({kind,revision:edition.revision,id,local:process.env.NODE_ENV==='development'},location.origin)
 }
 function motion(kind:string,dir=0){
  ref.current?.contentWindow?.postMessage({kind,step,dir},location.origin)
 }
 return <div className={large?'fixed inset-0 z-[100] overflow-auto bg-white p-4':'w-full min-w-0'}>
 <div style={{zoom:large?width/100:1,maxWidth:edition.width,margin:'auto'}}>
 <iframe ref={ref} title={"Genesis Viewer "+id} loading="lazy" src={'/native/frame.html?v='+firstRevision.current}
 style={{display:'block',width:'100%',border:0,aspectRatio:edition.width+'/'+edition.height}} />
 <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 mt-2">
 <div className="flex flex-wrap items-center gap-2 w-full">
 {<>
 <button disabled={pending||!range.end} className={mode==='published'?'font-semibold text-slate-900':'text-blue-700'} onClick={()=>switchView('edition')}>{id===131&&index===0?'Reconstructed':'As posted'}</button>
 <button disabled={pending||!range.end} className={mode==='current'?'font-semibold text-slate-900':'text-blue-700'} onClick={()=>switchView('current')}>{pending?'Loading…':mode==='current'?'Current ↻':'Current'}</button></>}
 <span className="ml-auto" title="Click a point on the chart to start here">Replay</span>
 <button disabled={pending||!range.end||replay<=bounds.begin} aria-label="Step back" className="text-blue-700 disabled:opacity-30 px-1" onClick={()=>motion('step',-1)}>‹</button>
 <button aria-label={playing?'Pause replay':'Play replay'} disabled={pending||!bounds.limit} className="text-blue-700 px-1" onClick={()=>motion(playing?'pause':'play')}>{playing?'Ⅱ':'▶'}</button>
 <select aria-label="Replay interval" value={step} onChange={e=>{motion('pause');setStep(e.target.value)}} className="bg-transparent">{['1D','3D','2W','1M','3M','6M'].map(s=><option key={s}>{s}</option>)}</select>
 <button disabled={pending||!range.end||replay>=bounds.limit} aria-label="Step forward" className="text-blue-700 disabled:opacity-30 px-1" onClick={()=>motion('step',1)}>›</button>
 <span className="tabular-nums">{replay||end}</span>
 <span className="w-full text-[10px] text-slate-500">{playing?'Playing · Click the chart to choose a new start.':replay&&replay<bounds.limit?'Press ▶ to continue from here. Data may include revisions.':'Click the chart to choose a start, then press ▶.'}{mode==='current'?' Analysis remains as published.':''}</span>
 </div>
 {editions.length>1&&<><button aria-label="Previous edition" disabled={pending||!index} className="text-blue-700 disabled:opacity-30" onClick={()=>onEdition(index-1)}>←</button><span>{index+1} / {editions.length}</span><button aria-label="Next edition" disabled={pending||index===editions.length-1} className="text-blue-700 disabled:opacity-30" onClick={()=>onEdition(index+1)}>→</button>
 {index!==editions.length-1&&<button className="text-blue-700" onClick={()=>onEdition(editions.length-1)}>Latest</button>}</>}
 <div className="flex items-center gap-1">{['1M','3M','6M','1Y','5Y','10Y','20Y'].map(k=><button key={k} disabled={!range.end} className="rounded px-1 py-1 hover:bg-blue-50 hover:text-blue-700" onClick={()=>{
 const d=new Date(range.end+'T00:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-parseInt(k)*(k.endsWith('Y')?12:1));d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));setReplay('');send('dates',d.toISOString().slice(0,10),range.end)
 }}>{k}</button>)}</div>
 <details><summary className="text-blue-700 cursor-pointer">Date range</summary>
 <div className="flex flex-wrap gap-1" onKeyDown={e=>{if(e.key==="Enter")send("dates")}}><input aria-label="Start date" type="text" className="w-24 border rounded p-1" placeholder="YYYY-MM-DD" min={range.first} max={end} value={start} onChange={e=>setStart(e.target.value)}/>
 <input aria-label="End date" type="text" className="w-24 border rounded p-1" placeholder="YYYY-MM-DD" min={start} max={range.end} value={end} onChange={e=>setEnd(e.target.value)}/>
 <button className="text-blue-700" onClick={()=>send('dates')}>Apply</button></div></details>
 <button onClick={()=>{setReplay('');send('reset');setStart(range.start);setEnd(range.end)}} title="Restore the published dates, axes and callouts">Reset</button>
 <button onClick={()=>send('svg')} title="Download this view">↓ SVG</button>
 {large&&<input aria-label="Chart width" type="range" min="75" max="180" value={width} onChange={e=>setWidth(+e.target.value)}/>}
 <button className="ml-auto text-blue-700" onClick={()=>setLarge(!large)}>{large?'Close':'Expand'}</button>
 {error&&<span>{error}</span>}</div></div></div>
}




