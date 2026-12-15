import {choose,merge} from './core.mjs';
const button=document.createElement('button');
button.style.cssText='position:fixed;bottom:32px;left:20px;z-index:2147483646;background:#007da5;color:white;padding:10px 16px;border:0;border-radius:6px;cursor:pointer;font:600 14px system-ui;max-width:340px;box-shadow:0 2px 8px #0003';
document.body.append(button);
let active;
const label=s=>button.textContent=s;
const key=()=>location.pathname+'?p='+(new URLSearchParams(location.search).get('p')||1);
let last=key();
label('下载 1080P');
setInterval(()=>{button.hidden=!active&&!location.pathname.startsWith('/video/');if(!active && last!==key()){last=key();label('下载 1080P')}},750);
async function api(path,signal){
  const res=await fetch('https://api.bilibili.com'+path,{credentials:'include',cache:'no-store',signal});
  if(!res.ok)throw Error('B站接口 HTTP '+res.status);
  const json=await res.json();if(json.code!==0)throw Error('B站接口错误 '+json.code);return json.data;
}
async function resolveVideo(signal){
  const id=location.pathname.split('/')[2],p=Number(new URLSearchParams(location.search).get('p')||1);
  const data=await api('/x/web-interface/view?'+new URLSearchParams(/^av\d+$/i.test(id)?{aid:id.slice(2)}:{bvid:id}),signal);
  const cid=data.pages.find(x=>x.page===p)?.cid;
  if(!cid)throw Error('找不到此分P');
  const state=unsafeWindow.__INITIAL_STATE__;
  if(state?.videoData?.aid===data.aid && state.videoData.pages?.[0]?.cid===cid && p===1 && performance.getEntriesByType('navigation')[0]?.name.split('?')[0].replace(/\/$/,'')===location.origin+location.pathname.replace(/\/$/,'' ) && !new URL(performance.getEntriesByType('navigation')[0].name).searchParams.has('p')){
    const tracks=choose(unsafeWindow.__playinfo__?.data?.dash);
    if(tracks)return tracks;
  }
  const info=await api('/x/player/playurl?'+new URLSearchParams({avid:data.aid,cid,qn:80,fnver:0,fnval:16,platform:'pc',otype:'json'}),signal);
  const tracks=choose(info.dash);
  if(!tracks)throw Error('未返回普通 1080P 和 AAC 音轨，请确认登录并刷新视频页');
  return tracks;
}
button.onclick=async()=>{
  if(active){active.abort();return}
  const controller=active=new AbortController(),signal=controller.signal;
  const page=key();let file;
  try{
    const title=(document.querySelector('h1')?.innerText||location.pathname.split('/')[2]).replace(/[\\/:*?"<>|]/g,'_').slice(0,100);
    const handle=await window.showSaveFilePicker({suggestedName:`${title}-P${Number(new URLSearchParams(location.search).get('p')||1)}-1080P.mp4`,types:[{description:'MP4',accept:{'video/mp4':['.mp4']}}]});
    label('查找 1080P · 取消');
    if(page!==key())throw Error('视频已切换，请重试');
    const tracks=await resolveVideo(signal);
    if(page!==key())throw Error('视频已切换，请重试');
    signal.throwIfAborted();file=await handle.createWritable();
    const dims=await merge(tracks,file,signal,GM_xmlhttpRequest,s=>label(s+' · 取消'));
    signal.throwIfAborted();button.disabled=true;await file.close();label('已保存 '+dims);
  }catch(e){
    const cancelled=signal.aborted||e.name==='AbortError';controller.abort();
    if(file)await file.abort().catch(()=>{});
    label(cancelled?'下载 1080P':(String(e.message).replace(/https?:\S+/g,'').slice(0,95)+' · 重试'));
  }finally{active=null;button.disabled=false}
};
