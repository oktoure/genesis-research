// The development server alone can talk to the operator's Viewer.
export async function GET(req: Request) {
 const url=new URL(req.url),key=url.searchParams.get('id')||'';
 if(process.env.NODE_ENV!=='development'||!['localhost','127.0.0.1'].includes(url.hostname)||!['131','137','138','145','147','148'].includes(key))return new Response(null,{status:404});
 try{
 const response=await fetch('http://127.0.0.1:8059/_dash-update-component',{
 method:'POST',cache:'no-store',signal:AbortSignal.timeout(60000),headers:{'Content-Type':'application/json'},
 body:JSON.stringify({output:'native-chart.children',outputs:{id:'native-chart',property:'children'},inputs:[{id:'native-preview',property:'n_clicks',value:1},{id:'native-key',property:'value',value:key}],state:[],changedPropIds:['native-preview.n_clicks']})});
 if(!response.ok)throw Error();
 const plot=(await response.json()).response['native-chart'].children;
 if(!['viewer-native-frame','viewer-live-stack'].includes(plot.props.className))throw Error();
 return Response.json(plot,{headers:{'Cache-Control':'no-store'}});
 }catch{return new Response(null,{status:503})}
}

