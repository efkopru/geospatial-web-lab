// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {recordPage,sortErrors} from '../scripts/page-log.mjs';

const SITE='https://example.test/demo/04-parcel-scenarios/';
function openPage(){
 let time=0;
 const page=Object.assign(new EventEmitter(),{mainFrame:()=>'main'});
 const log=recordPage(page,{now:()=>time});
 const request=(path,{type='script',navigation=false}={})=>{
  const item={url:()=>SITE+path,resourceType:()=>type,isNavigationRequest:()=>navigation,frame:()=>'main'};
  page.emit('request',item);return item;
 };
 const fail=(item,errorText)=>page.emit('requestfailed',Object.assign(item,{failure:()=>({errorText})}));
 const answer=(item,status,headers={})=>page.emit('response',{request:()=>item,status:()=>status,headers:()=>headers});
 return {page,log,request,fail,answer,load:()=>request('',{type:'document',navigation:true}),at:ms=>{time=ms;}};
}

test('the log names the file that failed, the page load it belonged to and what the server answered',()=>{
 const {log,request,fail,answer,load,at}=openPage();
 load();load();
 const lost=request('assets/gridUtils.js'),dropped=request('assets/webglDeps.js'),tile=request('tile/1',{type:'image'}),fine=request('assets/index.js');
 at(1000);answer(tile,404,{'content-type':'text/html'});
 at(1500);answer(lost,503,{'retry-after':'1','x-served-by':'cache-dfw','set-cookie':'not shown'});fail(lost,'net::ERR_ABORTED');
 at(2000);fail(dropped,'net::ERR_HTTP2_PROTOCOL_ERROR');answer(fine,200,{'content-type':'application/javascript; charset=utf-8'});
 assert.deepEqual(log.lostRequests(),[
  `page load 2, 1.5 s: script ${SITE}assets/gridUtils.js: HTTP 503 (retry-after: 1, x-served-by: cache-dfw)`,
  `page load 2, 2.0 s: script ${SITE}assets/webglDeps.js: net::ERR_HTTP2_PROTOCOL_ERROR`,
  `page load 2, 1.0 s: image ${SITE}tile/1: HTTP 404 (content-type: text/html)`
 ]);
});

test('the log reports a script served as another type, and says when nothing failed',()=>{
 const {log,request,answer,load}=openPage();
 load();
 assert.deepEqual(log.lostRequests(),['no failed request was recorded']);
 answer(request('assets/index.js'),200,{'content-type':'text/html; charset=utf-8'});
 assert.deepEqual(log.lostRequests(),[`page load 1, 0.0 s: script ${SITE}assets/index.js: HTTP 200 (content-type: text/html; charset=utf-8)`]);
});

test('the log leaves out requests cancelled by leaving the page and by ArcGIS, and caps the rest',()=>{
 const {log,request,fail,load}=openPage();
 load();
 const left=request('assets/map.js');fail(request('tile/2',{type:'fetch'}),'net::ERR_ABORTED');
 load();
 fail(left,'net::ERR_ABORTED');
 assert.deepEqual(log.lostRequests(),['no failed request was recorded']);
 for(let index=0;index<15;index++)fail(request(`assets/${index}.js`),'net::ERR_FAILED');
 assert.equal(log.lostRequests().length,13);
 assert.equal(log.lostRequests().at(-1),'and 3 more');
});

test('only a lost map file that a later page load drew counts as recovered',()=>{
 const lost={load:3,message:'Failed to fetch dynamically imported module: https://example.test/a.js'},other={load:3,message:'x is undefined'},webgl={load:4,message:'WebGL2 is not supported'};
 assert.deepEqual(sortErrors([lost,webgl],{load:4,drawn:true}),{recovered:[lost],failed:[]});
 assert.deepEqual(sortErrors([lost],{load:3,drawn:true}),{recovered:[],failed:[lost]},'the map on screen is the one that lost the file');
 assert.deepEqual(sortErrors([lost],{load:4,drawn:false}),{recovered:[],failed:[lost]});
 assert.deepEqual(sortErrors([lost,other],{load:4,drawn:true}),{recovered:[lost],failed:[other]});
});
