import {merge} from './core.mjs';
export async function background(tracks,file,signal,request,progress){
  let last=-Infinity;
  function report(bytes,total){
    const now=performance.now();
    if(now-last<150 && bytes!==total)return;
    last=now;progress(bytes,total);
  }
  const clean=tracks.map(t=>({id:Number(t.id),baseUrl:String(t.baseUrl||t.base_url),backupUrl:Array.from(t.backupUrl||t.backup_url||[],String)}));
  const allowed=new Set(clean.flatMap(t=>[t.baseUrl,...t.backupUrl]));
  let worker,url,started=false;
  const handles=new Set();
  const waiting=[];
  let limit=3,healthy=0,tick=performance.now(),closed=false;
  function drain(){
    while(!closed&&!signal.aborted&&waiting.length&&handles.size<limit)waiting.shift()();
  }
  const monitor=setInterval(()=>{
    const now=performance.now(),delay=now-tick-150;tick=now;
    if(delay>75){limit=1;healthy=0}
    else if(delay<30 && ++healthy>=10){limit=Math.min(4,limit+1);healthy=0}
    else if(delay>=30)healthy=0;
    drain();
  },150);
  try{
    signal.throwIfAborted();
    url=URL.createObjectURL(new Blob([BVS_WORKER],{type:'text/javascript'}));
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      const abort=()=>reject(signal.reason);
      signal.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(()=>reject(Error('后台线程启动超时')),5000);
      worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message||'后台线程不可用'))};
      worker.onmessage=async({data:m})=>{
        if(signal.aborted)return;
        try{
          if(m.kind==='ready'){
            clearTimeout(timer);worker.postMessage({kind:'start',tracks:clean});started=true;
          }else if(m.kind==='read'){
            if(!allowed.has(m.url)||!/^bytes=\d+-\d+$/.test(m.range))throw Error('分块请求无效');
            waiting.push(()=>{
            let handle;
            const fail=()=>{handles.delete(handle);if(!closed&&!signal.aborted){limit=1;healthy=0;worker.postMessage({id:m.id,error:true});drain()}};
            try{
            handle=request({method:'GET',url:m.url,headers:{Range:m.range,Referer:'https://www.bilibili.com/'},anonymous:true,redirect:'error',timeout:60000,responseType:'arraybuffer',
              onerror:fail,ontimeout:fail,onabort:fail,onload:r=>{
                handles.delete(handle);if(closed||signal.aborted)return;
                const result={status:r.status,responseHeaders:r.responseHeaders,response:r.response};
                try{worker.postMessage({id:m.id,result},[r.response])}catch{try{worker.postMessage({id:m.id,result})}catch{fail()}}
                drain();
              }});
            handles.add(handle);
            }catch(e){reject(e)}
            });
            drain();
          }else if(m.kind==='write'){
            await file.write({type:'write',position:m.position,data:m.bytes});
            worker.postMessage({id:m.id});
          }else if(m.kind==='progress')report(m.bytes,m.total);
          else if(m.kind==='done'){signal.removeEventListener('abort',abort);resolve(m.dims)}
          else if(m.kind==='error')reject(Error(m.message));
        }catch(e){reject(e)}
      };
    });
  }catch(e){
    if(started||signal.aborted)throw e;
    return merge(clean,file,signal,request,report);
  }finally{
    closed=true;clearInterval(monitor);waiting.length=0;
    worker?.terminate();if(url)URL.revokeObjectURL(url);
    for(const h of handles)h?.abort();
  }
}
