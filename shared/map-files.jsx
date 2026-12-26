// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import React,{lazy,useSyncExternalStore} from 'react';
// The map libraries load in hundreds of small files, and one failed request loses the map. Chromium
// then refuses that file for the rest of the page's life, so importing it again cannot work: only a
// new page load requests it again. A page nobody has used yet reloads itself; otherwise the map
// frame offers a reload button, because a reload discards anything typed.
const MISSING_FILE=/dynamically imported module|importing a module script failed|unable to preload css/i;
// Waits before each automatic reload. After the last one within the window, only the button remains.
const RELOAD_DELAYS=[1000,5000],RELOAD_WINDOW=10*60*1000;
const listeners=new Set();
let missing=false,used=false;
for(const type of ['pointerdown','keydown','input'])window.addEventListener(type,()=>{used=true;},{capture:true,passive:true});
// For files that neither the map view nor a layer reports as missing.
window.addEventListener('unhandledrejection',event=>{reportMissingFile(event.reason);});

async function reloadUnlessUsed(){
 try{
  const key=`geolab-map-reloads:${location.pathname}`;
  const recent=JSON.parse(sessionStorage.getItem(key)||'[]').filter(time=>Date.now()-time<RELOAD_WINDOW);
  if(recent.length>=RELOAD_DELAYS.length)return;
  await new Promise(resolve=>setTimeout(resolve,RELOAD_DELAYS[recent.length]));
  if(used)return;
  // Without a connection, a reload would replace a page that still works with the browser's error page.
  const page=await fetch(location.href,{method:'HEAD',cache:'no-store'});
  if(!page.ok||used)return;
  sessionStorage.setItem(key,JSON.stringify([...recent,Date.now()]));
  location.reload();
 }catch{/* No session storage or no connection: the button remains. */}
}
// Returns whether the error was a file that failed to load; other map errors are not retried.
export function reportMissingFile(error){
 if(!MISSING_FILE.test(error?.message||''))return false;
 if(!missing){missing=true;for(const listener of listeners)listener();reloadUnlessUsed();}
 return true;
}
const subscribe=listener=>{listeners.add(listener);return()=>listeners.delete(listener);};
export function MissingFiles(){
 const shown=useSyncExternalStore(subscribe,()=>missing);
 return shown?<div className="map-error map-files-error" role="alert"><span>Some map files did not load. Reload the page to try again.</span><button type="button" className="secondary compact" onClick={()=>location.reload()}>Reload page</button></div>:null;
}
// React.lazy for a map component. A rejected React.lazy blanks the whole app; this keeps the rest
// of the workspace and shows the message where the map would be.
export const lazyMap=(load,className)=>lazy(()=>load().catch(error=>{
 if(!reportMissingFile(error))throw error;
 return {default:()=><div className={className}><MissingFiles/></div>};
}));
