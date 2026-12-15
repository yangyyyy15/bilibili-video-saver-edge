import {Input, MP4, CustomSource, Output, Mp4OutputFormat, StreamTarget, EncodedPacketSink, EncodedVideoPacketSource, EncodedAudioPacketSource} from 'mediabunny';

export function choose(dash) {
  const best = list => list.sort((a,b)=>b.bandwidth-a.bandwidth)[0];
  const videos = (dash?.video || []).filter(t=>Number(t.id)===80);
  const video = ['avc','hev','hvc','av01'].map(c=>best(videos.filter(t=>t.codecs?.startsWith(c)))).find(Boolean) || best(videos);
  const audio = best((dash?.audio || []).filter(t=>!t.codecs || t.codecs.startsWith('mp4a')));
  return video && audio ? [video,audio] : null;
}

function source(track,signal,request) {
  const urls = [track.baseUrl || track.base_url,...(track.backupUrl || track.backup_url || [])].filter(s=>{
    try { const u=new URL(s); return u.protocol==='https:' && /(^|\.)(bilivideo\.com|bilivideo\.cn|akamaized\.net|bilibili\.com)$/.test(u.hostname); } catch {return false;}
  });
  if(!urls.length) throw Error('未找到支持的 HTTPS 视频源');
  let size, index=0, cache, offset=0;
  async function range(start,end){
    for(let i=0;i<3;i++){
      signal.throwIfAborted();
      try {
        let hCleanup=()=>{};
        const r=await new Promise((resolve,reject)=>{
          const fail=()=>reject(Error('视频源请求失败，请检查油猴联网权限'));
          const h=request({method:'GET',url:urls[index],anonymous:true,redirect:'error',responseType:'arraybuffer',timeout:60000,
            headers:{Range:`bytes=${start}-${end-1}`,Referer:'https://www.bilibili.com/'},
            onload:resolve,onerror:fail,ontimeout:fail,onabort:fail});
          const stop=()=>{reject(signal.reason);h.abort()};
          signal.addEventListener('abort',stop,{once:true});
          hCleanup=()=>signal.removeEventListener('abort',stop);
        }).finally(()=>hCleanup());
        const m=/^content-range:\s*bytes (\d+)-(\d+)\/(\d+)/im.exec(r.responseHeaders);
        if(r.status!==206 || !m || +m[1]!==start || +m[2]!==end-1 || (size && size!==+m[3]) || r.response?.byteLength!==end-start) throw Error(`分块校验失败（HTTP ${r.status}），请刷新后重试`);
        size=+m[3]; return new Uint8Array(r.response);
      }catch(e){signal.throwIfAborted();if(i===2)throw e;index=(index+1)%urls.length;}
    }
  }
  return new CustomSource({getSize:async()=>{if(!size)await range(0,1);return size},
    async read(start,end){
      const result=new Uint8Array(end-start);
      for(let pos=start;pos<end;){
        if(!cache || pos<offset || pos>=offset+cache.length){
          cache=await range(pos,Math.min(size,pos+4*1024*1024));offset=pos;
        }
        const bytes=cache.subarray(pos-offset,end-offset);result.set(bytes,pos-start);pos+=bytes.length;
      }
      return result;
    }});
}

export async function merge(tracks,file,signal,request,progress){
  const inputs=tracks.map(t=>new Input({formats:[MP4],source:source(t,signal,request)}));
  try {
    const [v,a]=await Promise.all([inputs[0].getPrimaryVideoTrack(),inputs[1].getPrimaryAudioTrack()]);
    if(!v || !a)throw Error('缺少视频轨或音轨');
    const w=await v.getDisplayWidth(),h=await v.getDisplayHeight();
    if(Math.max(w,h)<1920 && Math.min(w,h)<1080)throw Error(`实际仅 ${w}×${h}，已停止`);
    const duration=await v.computeDuration();
    const output=new Output({format:new Mp4OutputFormat({fastStart:false}),target:new StreamTarget(new WritableStream({write:chunk=>file.write(chunk)}),{chunked:true,chunkSize:4194304})});
    const vs=new EncodedVideoPacketSource(await v.getCodec()),as=new EncodedAudioPacketSource(await a.getCodec());
    output.addVideoTrack(vs);output.addAudioTrack(as);await output.start();
    async function pump(track,dest){
      let meta={decoderConfig:await track.getDecoderConfig()},last=-1,count=0;
      for await(const packet of new EncodedPacketSink(track).packets()){
        signal.throwIfAborted();await dest.add(packet,meta);meta=undefined;count++;
        const pct=Math.min(99,Math.floor(packet.timestamp/duration*100));
        if(track===v && pct>last){last=pct;progress(`${w}×${h} · ${pct}%`)}
      }
      dest.close();if(!count)throw Error('音视频数据为空');
    }
    await Promise.all([pump(v,vs),pump(a,as)]);signal.throwIfAborted();await output.finalize();return `${w}×${h}`;
  }finally{for(const i of inputs)i.dispose()}
}
