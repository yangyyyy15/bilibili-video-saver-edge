import {merge} from './core.mjs';
let sequence=0;
const pending=new Map();
function rpc(kind,fields,transfer=[]){
  return new Promise((resolve,reject)=>{
    const id=++sequence;
    pending.set(id,{resolve,reject});
    postMessage({kind,id,...fields},transfer);
  });
}
function request(opts){
  rpc('read',{url:opts.url,range:opts.headers.Range}).then(opts.onload,opts.onerror);
  return {abort(){}};
}
const file={write({data,position}){
  // The muxer may reuse its output buffer after the write resolves.
  const bytes=data.slice();
  return rpc('write',{bytes,position},[bytes.buffer]);
}};
self.onmessage=async({data:m})=>{
  if(m.kind==='start'){
    try{
      const dims=await merge(m.tracks,file,new AbortController().signal,request,(bytes,total)=>postMessage({kind:'progress',bytes,total}));
      postMessage({kind:'done',dims});
    }catch(e){postMessage({kind:'error',message:e.message})}
    return;
  }
  const task=pending.get(m.id);pending.delete(m.id);
  if(task)m.error?task.reject(Error(m.error)):task.resolve(m.result);
};
postMessage({kind:'ready'});
