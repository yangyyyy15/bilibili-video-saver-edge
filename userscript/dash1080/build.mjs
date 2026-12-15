import {build} from 'esbuild';
const js=`// ==UserScript==
// @name         Bilibili 1080P · 有声 MP4
// @namespace    local.bvs.dash1080
// @version      1.1.2
// @grant        GM_getValue
// @grant        GM_setValue
// @description  选择清晰度，显示下载进度，合并保存有声 MP4
// @match        https://www.bilibili.com/*
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      bilivideo.com
// @connect      bilivideo.cn
// @connect      akamaized.net
// @connect      bilibili.com
// @run-at       document-idle
// @noframes
// ==/UserScript==
// Includes Mediabunny 1.66.7 (MPL-2.0), source: https://www.npmjs.com/package/mediabunny/v/1.66.7
`;
const worker=await build({entryPoints:['worker.mjs'],bundle:true,write:false,minify:true,target:'es2022',legalComments:'inline'});
await build({entryPoints:['main.mjs'],define:{BVS_WORKER:JSON.stringify(worker.outputFiles[0].text)},banner:{js},bundle:true,format:'iife',target:'es2022',charset:'utf8',legalComments:'inline',outfile:'../Bilibili-1080P.user.js'});
