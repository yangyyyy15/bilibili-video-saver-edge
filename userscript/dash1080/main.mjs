import {choose} from './core.mjs';
import {background as merge} from './background.mjs';
/*!
 * Adapted from bilibili-video-saver-edge v1.3.0.
 * Copyright (c) 2026 yangyyyy15
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Embedded Lucide icons (lucide-static v1.73.0), ISC License:
 * Copyright (c) 2026 Lucide Icons and Contributors
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 * Download and X icons also carry the MIT License above:
 * Copyright (c) 2013-present Cole Bemis
 */
const host=document.createElement('div');
const root=host.attachShadow({mode:'open'});
host.id='bvs-1080p';
root.innerHTML=`<style>
:host { all: initial; position: fixed; right: 24px; bottom: 130px; width: 52px; height: 52px; z-index: 2147483646;
        font: 14px/1.5 "Segoe UI", "Microsoft YaHei", sans-serif; color: #24272c; letter-spacing: 0; }
      :host([hidden]) { display: none !important; }
      * { box-sizing: border-box; } [hidden] { display: none !important; }
      button, select, input { font: inherit; } button { cursor: pointer; }
      button:disabled { cursor: default; opacity: .55; }
      button:focus-visible, select:focus-visible { outline: 2px solid #007a9e; outline-offset: 2px; }
      svg { display: block; flex: none; pointer-events: none; }
      #launch { display: grid; place-items: center; position: relative; width: 52px; height: 52px;
        border: 2px solid white; border-radius: 50%; padding: 0; background: #00a0cf; color: white;
        box-shadow: 0 3px 12px #007a9e38, 0 1px 3px #0002; touch-action: none;
        transition: background .16s, box-shadow .16s; }
      #launch > svg { width: 25px; height: 25px; }
      #launch:hover, #launch[aria-expanded="true"] { background: #008ab5; box-shadow: 0 4px 16px #007a9e50; }
      #launch:active { cursor: grabbing; }
#actions {position:absolute;right:64px;bottom:0;width:min(280px,calc(100vw - 104px));padding:12px;background:white;border:1px solid #e0e5e9;border-radius:8px;box-shadow:0 4px 16px #0002}
</style><button id="launch" type="button" title="视频下载 · 可上下拖动" aria-label="视频下载" aria-expanded="false"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 13V7"/><path d="m15 10-3 3-3-3"/><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M12 17v4"/><path d="M8 21h8"/></svg></button><div id="actions" hidden></div>`;
const launch=root.querySelector('#launch'),panel=root.querySelector('#actions');
function layout(){
  const top=host.getBoundingClientRect().top;
  panel.style.bottom=Math.min(0,top+52-panel.offsetHeight-8)+'px';
}
function toggle(open){panel.hidden=!open;launch.setAttribute('aria-expanded',String(open));if(open)layout()}
function place(y){host.style.bottom='auto';host.style.top=Math.max(8,Math.min(innerHeight-60,y))+'px';layout()}
let drag, moved=false;
launch.onpointerdown=e=>{if(e.button!==0)return;drag={y:e.clientY,top:host.getBoundingClientRect().top};moved=false;launch.setPointerCapture(e.pointerId)};
launch.onpointermove=e=>{if(!drag)return;const dy=e.clientY-drag.y;if(Math.abs(dy)>4)moved=true;if(moved)place(drag.top+dy)};
launch.onpointerup=()=>{drag=null;if(moved)GM_setValue('top1080',host.getBoundingClientRect().top)};
launch.onpointercancel=()=>{drag=null;moved=false};
launch.onclick=e=>{if(!moved||!e.detail)toggle(panel.hidden);moved=false};
document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!e.composedPath().includes(host))toggle(false)},true);
root.onkeydown=e=>{if(e.key==='Escape')toggle(false)};
window.addEventListener('resize',()=>{if(host.isConnected&&host.style.top)place(host.getBoundingClientRect().top)});
new ResizeObserver(layout).observe(panel);
async function api(path,signal){
  const res=await fetch('https://api.bilibili.com'+path,{credentials:'include',cache:'no-store',signal});
  if(!res.ok)throw Error('B站接口 HTTP '+res.status);
  const json=await res.json();if(json.code!==0)throw Error('B站接口错误 '+json.code);return json.data;
}
async function resolveVideo(signal,qn){
  const id=location.pathname.split('/')[2],p=Number(new URLSearchParams(location.search).get('p')||1);
  const data=await api('/x/web-interface/view?'+new URLSearchParams(/^av\d+$/i.test(id)?{aid:id.slice(2)}:{bvid:id}),signal);
  const cid=data.pages.find(x=>x.page===p)?.cid;
  if(!cid)throw Error('找不到此分P');
  const state=unsafeWindow.__INITIAL_STATE__;
  if(state?.videoData?.aid===data.aid && state.videoData.pages?.[0]?.cid===cid && p===1 && performance.getEntriesByType('navigation')[0]?.name.split('?')[0].replace(/\/$/,'')===location.origin+location.pathname.replace(/\/$/,'' ) && !new URL(performance.getEntriesByType('navigation')[0].name).searchParams.has('p')){
    const dash=unsafeWindow.__playinfo__?.data?.dash;
    if(qn && choose(dash,qn))return dash;
  }
  const info=await api('/x/player/playurl?'+new URLSearchParams({avid:data.aid,cid,qn,fnver:0,fnval:16,platform:'pc',otype:'json'}),signal);
  return info.dash;
}
const box=document.createElement('div');
const ui=box.attachShadow({mode:'open'});
ui.innerHTML=`<style>
:host{display:block;color:#24272c;font:14px/1.5 'Microsoft YaHei',sans-serif}*{box-sizing:border-box}[hidden]{display:none!important}
header,.row{display:flex;align-items:center;gap:8px}header{font-weight:600;font-size:15px;margin-bottom:10px}header span{flex:1}button,select{font:inherit;border-radius:4px;background:white;border:1px solid #b9c3cc;color:inherit;cursor:pointer;padding:6px 10px}button:disabled{opacity:.58;cursor:default}select{width:100%;margin:6px 0 12px}#go{flex:1;background:#008ab5;border-color:#008ab5;color:white}#info{margin-top:8px;font-size:13px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;color:#455566}progress{display:block;width:100%;height:10px;margin-top:12px;accent-color:#00a0cf}#title{font-size:13px;overflow-wrap:anywhere;margin:0 0 10px}#refresh{font-size:13px;padding:3px 8px}
</style><header><span>视频下载</span><button id="refresh">刷新画质</button></header><div id="title"></div><label for="quality">清晰度</label><select id="quality"></select><div class="row"><button id="go" disabled>下载视频</button><button id="stop" hidden>取消</button></div><progress max="100" hidden aria-label="下载进度"></progress><div id="info" role="status"></div>`;
const get=s=>ui.querySelector(s),quality=get('select'),go=get('#go'),stop=get('#stop'),bar=get('progress'),info=get('#info'),refresh=get('#refresh');
const badge=document.createElement('span');
badge.style.cssText='position:absolute;bottom:-10px;left:50%;transform:translateX(-50%);font:600 12px/18px system-ui;background:#006a88;color:white;padding:0 6px;border:1px solid white;border-radius:10px;pointer-events:none';
badge.hidden=true;
const names=new Map([[127,'8K'],[120,'4K'],[116,'1080P 60帧'],[112,'1080P 高码率'],[80,'1080P 高清'],[74,'720P 60帧'],[64,'720P'],[32,'480P'],[16,'360P'],[6,'240P']]);
const key=()=>location.pathname+'?p='+(new URLSearchParams(location.search).get('p')||1);
let active,loading,last='',legacy;
function mount(){
  legacy=document.getElementById('bvs-userscript')?.shadowRoot;
  const target=legacy?.querySelector('#panel')||panel;
  if(box.parentNode!==target){
    if(target!==panel){
      const style=document.createElement('style');style.textContent='#panel > :not(.bvs-dash){display:none!important}';
      box.className='bvs-dash';target.append(style);host.remove();
    }else document.body.append(host);
    target.append(box);(legacy?.querySelector('#launch')||launch).append(badge);
    const y=GM_getValue('top1080',null);if(target===panel&&Number.isFinite(y))place(y);
  }
  host.hidden=!active&&!location.pathname.startsWith('/video/');
  if(!active&&last!==key()&&location.pathname.startsWith('/video/'))load();
}
const message=e=>String(e.message).replace(/https?:\S+/g,'').slice(0,120);
async function load(){
  if(active)return;
  loading?.abort();const ctrl=loading=new AbortController();last=key();
  quality.replaceChildren();go.disabled=quality.disabled=true;bar.hidden=badge.hidden=true;
  get('#title').textContent=document.querySelector('h1')?.innerText||'';
  info.textContent='正在读取可用清晰度…';
  try{
    const dash=await resolveVideo(ctrl.signal,80);if(ctrl!==loading||last!==key())return;
    for(const [id,name] of names)if(choose(dash,id))quality.add(new Option(name,String(id)));
    if(!quality.length)throw Error('没有可用的音视频轨，请登录后刷新画质');
    const saved=Number(GM_getValue('dashQuality',80));
    for(const q of [saved,80])if(choose(dash,q)&&names.has(q)){quality.value=String(q);break}
    quality.disabled=go.disabled=false;info.textContent='就绪';
  }catch(e){if(!ctrl.signal.aborted)info.textContent=message(e)}
}
refresh.onclick=load;
stop.onclick=()=>{stop.disabled=true;active?.abort()};
const mb=n=>(n/1048576).toFixed(1)+' MB';
go.onclick=async()=>{
  if(active)return;if(last!==key())return load();
  const page=key(),qn=Number(quality.value),name=names.get(qn);
  const ctrl=active=new AbortController(),signal=ctrl.signal;let file;
  go.disabled=refresh.disabled=quality.disabled=true;stop.disabled=false;bar.hidden=badge.hidden=true;
  try{
    const title=(document.querySelector('h1')?.innerText||location.pathname.split('/')[2]).replace(/[\\/:*?"<>|]/g,'_').slice(0,100);
    const win=unsafeWindow;
    if(!win.showSaveFilePicker)throw Error('请使用桌面版 Edge 或 Chrome');
    const handle=await win.showSaveFilePicker.call(win,{suggestedName:`${title}-P${Number(new URLSearchParams(location.search).get('p')||1)}-${name}.mp4`,types:[{description:'MP4',accept:{'video/mp4':['.mp4']}}]});
    GM_setValue('dashQuality',qn);stop.hidden=bar.hidden=badge.hidden=false;bar.removeAttribute('value');badge.textContent='0%';info.textContent='正在准备 '+name;
    if(page!==key())throw Error('视频已切换，请重试');
    const tracks=choose(await resolveVideo(signal,qn),qn);
    if(page!==key())throw Error('视频已切换，请重试');
    if(!tracks)throw Error('所选清晰度已不可用，请刷新画质');
    signal.throwIfAborted();file=await handle.createWritable();
    const dims=await merge(tracks,file,signal,GM_xmlhttpRequest,(bytes,total)=>{
      if(!total){info.textContent='已接收 '+mb(bytes);return}
      const pct=Math.min(99,Math.floor(bytes*100/total));bar.value=pct;badge.textContent=pct+'%';
      info.textContent=`${pct}% · ${mb(bytes)} / ${mb(total)}`;
    });
    signal.throwIfAborted();stop.disabled=true;info.textContent='正在保存 MP4…';await file.close();bar.value=100;badge.textContent='100%';info.textContent=`100% · 已保存 ${dims}`;
  }catch(e){
    const cancelled=signal.aborted||e.name==='AbortError';ctrl.abort();if(file)await file.abort().catch(()=>{});
    bar.hidden=badge.hidden=true;info.textContent=cancelled?'已取消':message(e);
  }finally{active=null;stop.hidden=true;go.disabled=quality.disabled=refresh.disabled=false}
};
mount();setInterval(mount,750);
