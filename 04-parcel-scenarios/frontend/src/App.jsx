// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {api,useSession,Login,Loading,AppShell,GeoMap,Stat,BarChart,useLive,usePolling,Notice} from '@geo/shared';
import './parcels.css';
const fmt=n=>Number(n||0).toLocaleString();
// A block model of the assumptions on one lot: its footprint is the coverage, its height the floor
// count. The dashed outline is the lowest height limit among the selected parcels, and floors above
// it turn red before anything is calculated.
function Massing({floors,coverage,limit}){
 const storeys=Math.min(60,Math.max(0,Math.round(floors)||0)),share=Math.min(1,Math.max(0,coverage)),rise=132/Math.max(12,storeys,limit||0);
 const side=Math.sqrt(share)*150,near=(150-side)/2,far=near+side;
 const at=(x,y,z=0)=>[190+(x-y)*.866,118+(x+y)*.5-z+40].map(value=>value.toFixed(1)).join(',');
 const ring=z=>[at(near,near,z),at(far,near,z),at(far,far,z),at(near,far,z)].join(' ');
 const top=storeys*rise,[,roof]=at(far,near,top).split(',').map(Number),[right]=at(far,near).split(',').map(Number),limitY=limit?Number(at(far,near,limit*rise).split(',')[1]):0;
 const labelGap=limit&&Math.abs(limitY-roof)<30?30:0,floorsY=labelGap&&storeys<=limit?limitY+labelGap:roof,limitLabelY=labelGap&&storeys>limit?roof+labelGap:limitY;
 return <svg className="pc-massing" viewBox="0 26 440 310" role="img" aria-label={`Block model: ${storeys} floors covering ${Math.round(share*100)}% of a lot${limit?`, lowest height limit ${limit} floors`:''}`}>
  <polygon className="pc-lot" points={[at(0,0),at(150,0),at(150,150),at(0,150)].join(' ')}/>
  {Array.from({length:storeys},(_,floor)=>{const z=floor*rise,up=z+rise,over=limit&&floor>=limit?' over':'';return <g key={floor} className={`pc-floor${over}`}><polygon className="pc-left" points={[at(near,far,z),at(far,far,z),at(far,far,up),at(near,far,up)].join(' ')}/><polygon className="pc-right" points={[at(far,far,z),at(far,near,z),at(far,near,up),at(far,far,up)].join(' ')}/></g>;})}
  {storeys>0&&<polygon className={`pc-roof${limit&&storeys>limit?' over':''}`} points={ring(top)}/>}
  {limit>0&&<><polygon className="pc-limit" points={ring(limit*rise)}/><polyline className="pc-leader" points={`${right+4},${limitY} ${right+18},${limitLabelY} 338,${limitLabelY}`}/><text x="343" y={limitLabelY-2}>Lowest limit</text><text x="343" y={limitLabelY+14}>{limit} floors</text></>}
  {storeys>0&&<><polyline className="pc-leader" points={`${right+4},${roof} ${right+18},${floorsY} 338,${floorsY}`}/><text className="pc-strong" x="343" y={floorsY+5}>{storeys} {storeys===1?'floor':'floors'}</text></>}
  <text x="190" y="328" textAnchor="middle">{Math.round(share*100)}% of the lot covered</text>
 </svg>;
}
export default function App(){const s=useSession();if(s.loading)return <Loading/>;if(!s.user)return <Login title="Parcel scenario explorer" onLogin={s.login} error={s.error}/>;return <Workspace key={s.user.id} session={s}/>;}
function Workspace({session}){
 const [parcels,setParcels]=useState([]),[scenarios,setScenarios]=useState([]),[selected,setSelected]=useState([]),[district,setDistrict]=useState(''),[compare,setCompare]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [form,setForm]=useState({name:'New courtyard concept',floors:4,coverage:0.4,unit_area:900});
 const mounted=useRef(true),requestSequence=useRef(0),parcelsLoaded=useRef(false);
 const refresh=useCallback(async()=>{
  if(!mounted.current)return;
  const request=++requestSequence.current;
  try{
   // Parcels are fixed reference data, so live updates and polling refresh only scenarios.
   const [p,s]=await Promise.all([parcelsLoaded.current?null:api('/api/parcels'),api('/api/scenarios')]);
   if(!mounted.current||request!==requestSequence.current)return;
   if(p){parcelsLoaded.current=true;setParcels(p.features);}
   setScenarios(s);
   // Comparison slots belong only to completed scenarios still in the list; ones deleted elsewhere or
   // past the newest 100 must not keep using them.
   setCompare(current=>current.filter(id=>s.some(scenario=>scenario.id===id&&scenario.status==='complete')));
  }catch(e){if(mounted.current&&request===requestSequence.current)setError(e.message);}
 },[]);
 useEffect(()=>{mounted.current=true;refresh();return()=>{mounted.current=false;requestSequence.current+=1;};},[refresh]);const live=useLive('ScenarioChannel',refresh);usePolling(refresh,15000);
 const toggle=id=>setSelected(xs=>xs.includes(id)?xs.filter(x=>x!==id):[...xs,id]);
 const visible=useMemo(()=>parcels.filter(p=>!district||p.properties.district===district),[parcels,district]);
 // Memoized so typing in the form or moving the coverage slider does not redraw the map.
 const mapFeatures=useMemo(()=>visible.map(p=>({...p,properties:{...p.properties,color:'#1d1d1b',fill:selected.includes(p.id)?[255,205,0,.82]:[255,255,255,.45]}})),[visible,selected]);
 const area=parcels.filter(p=>selected.includes(p.id)).reduce((s,p)=>s+p.properties.area_acres,0);
 const limits=parcels.filter(p=>selected.includes(p.id)).map(p=>p.properties.height_limit);const lowestLimit=limits.length?Math.min(...limits):0;
 const completed=scenarios.filter(s=>s.status==='complete');const compared=completed.filter(s=>compare.includes(s.id));
 const patch=(key,value)=>setForm({...form,[key]:value});
 async function submit(e){
  e.preventDefault();setBusy(true);setError('');setMessage('');
  try{
   const saved=await api('/api/scenarios',{method:'POST',body:{scenario:{...form,parcel_ids:selected}}});
   if(!mounted.current)return;
   if(saved.status==='failed')setError(saved.error_message||'Scenario was saved, but processing could not start. Retry the failed scenario.');
   else setMessage(saved.status==='complete'?'Scenario calculated. Results are ready.':'Scenario queued. Results will appear when the calculation finishes.');
   await refresh();
  }catch(e){if(mounted.current)setError(e.message);}finally{if(mounted.current)setBusy(false);}
 }
 async function changeScenario(id,action){
  setError('');setMessage('');
  try{
   const result=await api(`/api/scenarios/${id}${action==='retry'?'/recalculate':''}`,{method:action==='retry'?'POST':'DELETE'});
   if(!mounted.current)return;
   if(action==='delete')setCompare(xs=>xs.filter(x=>x!==id));
   else if(result.status==='failed')setError(result.error_message||'Scenario processing could not start. Retry when the queue is available.');
   await refresh();
  }catch(e){if(mounted.current)setError(e.message);}
 }
 return <AppShell title="Parcel scenario explorer" subtitle="Explore capacity, compare assumptions, preserve every scenario." user={session.user} onLogout={session.logout}
  figures={<><Stat label="Available parcels" value={parcels.length}/><Stat label={`Selected land, ${selected.length} ${selected.length===1?'parcel':'parcels'}`} value={`${area.toFixed(2)} ac`}/><Stat label="Saved scenarios" value={scenarios.length}/><Stat label="Ready to compare" value={completed.length}/></>}
  actions={<span className="pc-live">{live?'Live':'Reconnecting'}</span>}>
 <Notice error>{error}</Notice><Notice>{message}</Notice>
 <div className="pc-layout"><aside className="pc-build"><h2>Build a scenario</h2><Massing floors={form.floors} coverage={form.coverage} limit={lowestLimit}/><form onSubmit={submit}><label className="field">Scenario name<input value={form.name} maxLength={100} onChange={e=>patch('name',e.target.value)} required/></label><div className="form-grid"><label className="field">Floors<input type="number" min="1" max="30" value={form.floors} onChange={e=>patch('floors',Number(e.target.value))} required/></label><label className="field">Unit area (sq ft)<input type="number" min="400" max="3000" step="25" value={form.unit_area} onChange={e=>patch('unit_area',Number(e.target.value))} required/></label></div><label className="field">Building coverage: {Math.round(form.coverage*100)}%<input type="range" min="0.05" max="0.8" step="0.05" value={form.coverage} onChange={e=>patch('coverage',Number(e.target.value))}/></label><button className="pc-calculate" disabled={busy||!selected.length}>{busy?'Saving…':`Calculate ${selected.length} selected parcels`}</button><p className="muted">Select parcels on the map or in the table. The same selection is used for each scenario you save.</p></form><details><summary>Calculation assumptions</summary><p className="muted">Gross floor area = site area × coverage × floors. Residential area uses an 80% efficiency assumption. Unit count rounds down.</p><small>These are transparent scenario calculations. Synthetic height limits are included as warnings, not permit decisions.</small></details></aside>
 <section className="pc-site"><div className="pc-heading"><h2>Find your study area</h2><div className="pc-tools"><button className="secondary" onClick={()=>setSelected(visible.map(p=>p.id))}>Select visible</button><button className="secondary" onClick={()=>setSelected([])}>Clear selection</button><select aria-label="District" value={district} onChange={e=>setDistrict(e.target.value)}><option value="">All districts</option><option>River district</option><option>North quarter</option></select></div></div><GeoMap features={mapFeatures} onSelect={f=>toggle(f.id)} center={[-96.808,32.779]} zoom={14}/><p className="pc-key"><i/>Selected parcels are yellow.</p><div className="table-wrap"><table><thead><tr><th>Select</th><th>Parcel</th><th>District</th><th>Acres</th><th>Height limit</th></tr></thead><tbody>{visible.map(p=><tr key={p.id} className={selected.includes(p.id)?'selected':''}><td><input type="checkbox" aria-label={`Select ${p.properties.title}`} checked={selected.includes(p.id)} onChange={()=>toggle(p.id)}/></td><td>{p.properties.title}</td><td>{p.properties.district}</td><td>{p.properties.area_acres}</td><td>{p.properties.height_limit} floors</td></tr>)}</tbody></table></div></section></div>
 <section className="pc-saved"><div className="pc-heading"><h2>Saved scenarios</h2><small>{scenarios.length>=100?'Your 100 most recent are listed.':'Private to your account.'} Select up to four completed scenarios to compare.</small></div>{!scenarios.length?<div className="empty">Select parcels and calculate your first scenario.</div>:<div className="table-wrap"><table><thead><tr><th>Compare</th><th>Scenario</th><th>State</th><th>Floors / coverage</th><th>Gross area</th><th>Units</th><th>FAR</th><th>Actions</th></tr></thead><tbody>{scenarios.map(s=><tr key={s.id}><td><input type="checkbox" aria-label={`Compare ${s.name}`} disabled={s.status!=='complete'||(!compare.includes(s.id)&&compare.length>=4)} checked={compare.includes(s.id)} onChange={()=>setCompare(xs=>xs.includes(s.id)?xs.filter(x=>x!==s.id):[...xs,s.id])}/></td><td><strong>{s.name}</strong>{s.error_message&&<div className="notice error">{s.error_message}</div>}{s.results?.warnings?.map(w=><div key={w} className="pc-warning">{w}</div>)}</td><td><span className={`badge ${s.status==='failed'?'error':''}`}>{s.status}</span></td><td>{s.floors} / {Math.round(s.coverage*100)}%</td><td>{s.status==='complete'?`${fmt(s.results.gross_floor_area_sqft)} sq ft`:'Pending'}</td><td>{s.status==='complete'?fmt(s.results.units):'Pending'}</td><td>{s.results?.floor_area_ratio??'Pending'}</td><td><div className="pc-actions">{s.status==='complete'&&<a className="link" href={`/api/scenarios/${s.id}/export`}>Export</a>}{s.status==='failed'&&<button onClick={()=>changeScenario(s.id,'retry')}>Retry</button>} <button className="secondary compact" onClick={()=>changeScenario(s.id,'delete')}>Delete</button></div></td></tr>)}</tbody></table></div>}
 {compared.length>0&&<div className="pc-compare"><div><h3>Estimated unit capacity</h3><BarChart items={compared.map(s=>({label:s.name,value:s.results.units}))} color="#ffcd00"/></div><div><h3>Open space (sq ft)</h3><BarChart items={compared.map(s=>({label:s.name,value:s.results.open_space_sqft}))} color="#8f9a8b"/></div></div>}</section>
 </AppShell>;
}
