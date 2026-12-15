import {build} from 'esbuild';
const js=`// ==UserScript==
// @name         Bilibili 1080P · 有声 MP4
// @namespace    local.bvs.dash1080
// @version      1.0.0
// @description  下载当前分P的普通1080P和音轨，合并保存到磁盘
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
await build({entryPoints:['main.mjs'],banner:{js},bundle:true,format:'iife',target:'es2022',charset:'utf8',legalComments:'inline',outfile:'../Bilibili-1080P.user.js'});
