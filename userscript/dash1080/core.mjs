import {Input, MP4, CustomSource, Output, Mp4OutputFormat, StreamTarget, EncodedPacketSink, EncodedVideoPacketSource, EncodedAudioPacketSource} from 'mediabunny';

export function choose(dash,qn=80) {
  const best = list => list.sort((a,b)=>b.bandwidth-a.bandwidth)[0];
  const videos = (dash?.video || []).filter(t=>Number(t.id)===qn);
  const video = ['avc','hev','hvc','av01'].map(c=>best(videos.filter(t=>t.codecs?.startsWith(c)))).find(Boolean) || best(videos);
  const audio = best((dash?.audio || []).filter(t=>!t.codecs || t.codecs.startsWith('mp4a')));
  return video && audio ? [video,audio] : null;
}

function source(track,signal,request,report) {
  const urls = [track.baseUrl || track.base_url,...(track.backupUrl || track.backup_url || [])].filter(s=>{
    try { const u=new URL(s); return u.protocol==='https:' && /(^|\.)(bilivideo\.com|bilivideo\.cn|akamaized\.net|bilibili\.com)$/.test(u.hostname); } catch {return false;}
  });
  if(!urls.length) throw Error('未找到支持的 HTTPS 视频源');
  let size, index=0;
  const block=1048576, blocks=new Map();
  // Only prefetch in the worker. Keep the window bounded even during seeks.
  const depth=typeof document==='undefined' ? (track.id<1000 ? 3 : 1) : 0;
  function queue(offset){
    if(!blocks.has(offset)){
      const job=range(offset,Math.min(size,offset+block)).catch(error=>({error}));
      blocks.set(offset,job);
    }
    return blocks.get(offset);
  }
  async function range(start,end){
    for(let i=0;i<3;i++){
      signal.throwIfAborted();
      try {
        let hCleanup=()=>{};
        const r=await new Promise((resolve,reject)=>{
          const fail=()=>reject(Error('视频源请求失败，请检查油猴联网权限'));
          const h=request({method:'GET',url:urls[index],anonymous:true,redirect:'error',responseType:'arraybuffer',timeout:60000,onprogress:e=>report(start,Math.min(end-start,e.loaded),size),
            headers:{Range:`bytes=${start}-${end-1}`,Referer:'https://www.bilibili.com/'},
            onload:resolve,onerror:fail,ontimeout:fail,onabort:fail});
          const stop=()=>{reject(signal.reason);h.abort()};
          signal.addEventListener('abort',stop,{once:true});
          hCleanup=()=>signal.removeEventListener('abort',stop);
        }).finally(()=>hCleanup());
        const m=/^content-range:\s*bytes (\d+)-(\d+)\/(\d+)/im.exec(r.responseHeaders);
        if(r.status!==206 || !m || +m[1]!==start || +m[2]!==end-1 || (size && size!==+m[3]) || r.response?.byteLength!==end-start) throw Error(`分块校验失败（HTTP ${r.status}），请刷新后重试`);
        size=+m[3]; report(start,end-start,size); return new Uint8Array(r.response);
      }catch(e){signal.throwIfAborted();if(i===2)throw e;index=(index+1)%urls.length;}
    }
  }
  return new CustomSource({getSize:async()=>{if(!size)await range(0,1);return size},
    async read(start,end){
      const result=new Uint8Array(end-start);
      for(let pos=start;pos<end;){
        const offset=Math.floor(pos/block)*block;
        for(const k of blocks.keys())if(k<offset-block || k>offset+depth*block)blocks.delete(k);
        const current=queue(offset);
        for(let i=1;i<=depth && offset+i*block<size;i++)queue(offset+i*block);
        const cache=await current;
        if(cache.error)throw cache.error;
        const bytes=cache.subarray(pos-offset,end-offset);result.set(bytes,pos-start);pos+=bytes.length;
      }
      return result;
    }});
}

export async function merge(tracks,file,signal,request,progress){
  const meters=tracks.map(()=>({ranges:[],size:0,bytes:0}));
  function report(i,start,length,size){
    if(!size || !length || signal.aborted)return;
    const m=meters[i];m.size=size;
    // Count overlapping probes and retries only once.
    let end=start+length;
    m.ranges=m.ranges.filter(([lo,hi])=>{
      if(hi<start || lo>end)return true;
      start=Math.min(start,lo);end=Math.max(end,hi);return false;
    });
    m.ranges.push([start,end]);m.bytes=m.ranges.reduce((n,[lo,hi])=>n+hi-lo,0);
    progress(meters[0].bytes+meters[1].bytes,meters.every(x=>x.size)?meters[0].size+meters[1].size:0);
  }
  const inputs=tracks.map((t,i)=>new Input({formats:[MP4],source:source(t,signal,request,(...args)=>report(i,...args))}));
  try {
    const [v,a]=await Promise.all([inputs[0].getPrimaryVideoTrack(),inputs[1].getPrimaryAudioTrack()]);
    if(!v || !a)throw Error('缺少视频轨或音轨');
    const w=await v.getDisplayWidth(),h=await v.getDisplayHeight();
    if(Number(tracks[0].id)===80 && Math.max(w,h)<1920 && Math.min(w,h)<1080)throw Error(`实际仅 ${w}×${h}，已停止`);

    const output=new Output({format:new Mp4OutputFormat({fastStart:false}),target:new StreamTarget(new WritableStream({write:chunk=>file.write(chunk)}),{chunked:true,chunkSize:1048576})});
    const vs=new EncodedVideoPacketSource(await v.getCodec()),as=new EncodedAudioPacketSource(await a.getCodec());
    output.addVideoTrack(vs);output.addAudioTrack(as);await output.start();
    async function pump(track,dest){
      let meta={decoderConfig:await track.getDecoderConfig()},count=0;
      for await(const packet of new EncodedPacketSink(track).packets()){
        signal.throwIfAborted();await dest.add(packet,meta);meta=undefined;count++;
        if(typeof document!=='undefined' && count%64===0)await new Promise(resolve=>setTimeout(resolve,0));
      }
      dest.close();if(!count)throw Error('音视频数据为空');
    }
    await Promise.all([pump(v,vs),pump(a,as)]);signal.throwIfAborted();await output.finalize();return `${w}×${h}`;
  }finally{for(const i of inputs)i.dispose()}
}
