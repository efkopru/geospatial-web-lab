// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { api, useSession, Login, AppShell, Stat, useLive, usePolling } from '@geo/shared';
import { lazyMap } from '@geo/shared/map-files.jsx';
// Cesium is several megabytes, so the 3D scene loads after the rest of the workspace.
const CorridorViewer = lazyMap(() => import('./CorridorViewer.jsx'), 'corridor-viewer-shell corridor-loading');
import './inspections.css';

function ProfileChart({ samples, summary }) {
  if (!samples?.length) return null;
  const min = summary.min_ground_m - 5;
  const range = Math.max(10, summary.max_ground_m - min + 5);
  const x = (point) => point.distance_m / Math.max(1, summary.length_m) * 100;
  const y = (elevation) => 100 - (elevation - min) / range * 100;
  const line = samples.map((point) => `${x(point)},${y(point.elevation_m)}`).join(' ');
  return <div className="inspection-profile-chart" role="img" aria-label={`Synthetic base elevation profile from ${summary.min_ground_m} to ${summary.max_ground_m} meters over ${Math.round(summary.length_m)} meters`}>
    <div className="inspection-profile-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points={`0,100 ${line} 100,100`} /><polyline points={line} /></svg><span style={{ top: `${y(summary.max_ground_m)}%` }}>{summary.max_ground_m} m</span><span style={{ top: `${y(summary.min_ground_m)}%` }}>{summary.min_ground_m} m</span></div>
    <div className="inspection-profile-scale"><span>0 m</span><span>{Math.round(summary.length_m)} m along corridor</span></div>
  </div>;
}

// The lower half of a plan-and-profile sheet: every asset at its place along the corridor, standing
// on the synthetic ground line. Heights share one vertical scale. The register beside it offers the
// same selection by keyboard, so this picture is hidden from assistive technology.
const GLYPHS = {
  tower: 'M2 100 L9 22 L9 0 L11 0 L11 22 L18 100 M9 22 L11 22 M1 24 L19 24 M0 38 L20 38 M6.5 50 L15 72 M13.5 50 L5 72 M5 72 L15 72',
  pole: 'M10 100 L10 0 M3 10 L17 10 M5 22 L15 22',
  cabinet: 'M3 100 L3 0 L17 0 L17 100 Z'
};
function CorridorSection({ assets, selectedId, onSelect }) {
  if (assets.length < 2) return null;
  const metres = (a, b) => Math.hypot((b.longitude - a.longitude) * Math.cos(a.latitude * Math.PI / 180), b.latitude - a.latitude);
  const along = [0];
  assets.slice(1).forEach((asset, index) => along.push(along[index] + metres(assets[index], asset)));
  const low = Math.min(...assets.map((asset) => asset.ground_elevation_m)) - 14;
  const high = Math.max(...assets.map((asset) => asset.top_elevation_m ?? asset.ground_elevation_m + asset.structure_height_m)) + 16;
  const left = (index) => 4 + along[index] / along.at(-1) * 92;
  const up = (elevation) => (elevation - low) / (high - low) * 100;
  const ground = assets.map((asset, index) => `${left(index)},${100 - up(asset.ground_elevation_m)}`);
  const edge = (asset) => 100 - up(asset.ground_elevation_m);
  return <figure className="corridor-section" aria-hidden="true">
    <div className="corridor-section-drawing">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points={`0,100 0,${edge(assets[0])} ${ground.join(' ')} 100,${edge(assets.at(-1))} 100,100`} /><polyline points={`0,${edge(assets[0])} ${ground.join(' ')} 100,${edge(assets.at(-1))}`} /></svg>
      {assets.map((asset, index) => <div key={asset.id} className={`corridor-structure ${asset.id === selectedId ? 'selected' : ''} ${asset.critical_inspections ? 'critical' : asset.open_inspections ? 'open' : ''}`} style={{ left: `${left(index)}%`, bottom: `${up(asset.ground_elevation_m)}%`, height: `${asset.structure_height_m / (high - low) * 100}%` }} title={`${asset.name}, ${asset.structure_height_m} m on a ${asset.ground_elevation_m} m base`} onClick={() => onSelect(asset.id)}>
        <span>{asset.asset_code}</span><svg viewBox="0 0 20 100" preserveAspectRatio="none"><path d={GLYPHS[asset.kind] || GLYPHS.pole} /></svg><small>{asset.ground_elevation_m}</small>
      </div>)}
    </div>
    <figcaption>Corridor section, west to east. Base elevations in metres; heights are drawn larger than distances.</figcaption>
  </figure>;
}

export function InspectionCard({ inspection, staff, onChange }) {
  const [notes, setNotes] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const stale = editing && draft?.lock_version !== inspection.lock_version;
  const toggleEditing = () => {
    setEditing(!editing); setNotes(''); setError('');
    setDraft({ status: inspection.status, lock_version: inspection.lock_version });
  };
  const submit = async (event) => {
    event.preventDefault();
    if (stale || !draft) return;
    setBusy(true); setError('');
    try {
      await api(`/api/inspections/${inspection.id}`, { method: 'PATCH', body: { inspection: { status: draft.status === 'open' ? 'resolved' : 'open', resolution_notes: notes, lock_version: draft.lock_version } } });
      setEditing(false); setNotes(''); await onChange();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  return <article className="inspection-card">
    <div className="inspection-card-heading"><span className={`inspection-severity ${inspection.severity}`}>{inspection.severity}</span><span className={`badge ${inspection.status}`}>{inspection.status}</span><time>{new Date(inspection.observed_at).toLocaleDateString()}</time></div>
    <p>{inspection.notes}</p><small>Reported by {inspection.author_name}</small>
    {inspection.resolution_notes && <p className="inspection-resolution"><strong>{inspection.status === 'resolved' ? 'Resolution' : 'Reopening'}:</strong> {inspection.resolution_notes}</p>}
    <details><summary>History ({inspection.events.length})</summary><ol className="inspection-history">{inspection.events.map((event) => <li key={event.id}><strong>{event.action} · {event.actor_name}</strong><time>{new Date(event.created_at).toLocaleString()}</time><p>{event.notes}</p></li>)}</ol></details>
    {staff && <button className="secondary compact" disabled={busy} onClick={toggleEditing}>{editing ? 'Cancel' : inspection.status === 'open' ? 'Resolve observation' : 'Reopen observation'}</button>}
    {editing && <form onSubmit={submit} className="inspection-edit"><label className="field">{draft?.status === 'open' ? 'Resolution notes' : 'Reason for reopening'}<textarea rows="3" minLength="10" maxLength="2000" required value={notes} onChange={(event) => setNotes(event.target.value)} /></label>{stale && <p className="notice error" role="alert">This observation changed while you were editing. Cancel and reopen the form to use the latest status.</p>}{error && <p className="notice error" role="alert">{error}</p>}<button disabled={busy || stale}>{busy ? 'Saving…' : 'Save status change'}</button></form>}
  </article>;
}

export default function App() {
  const session = useSession();
  if (session.loading) return <p className="inspection-loading" role="status">Loading inspection workspace…</p>;
  if (!session.user) return <Login title="Infrastructure inspections" onLogin={session.login} error={session.error} />;
  return <Workspace key={`${session.user.id}:${session.user.role}`} session={session} />;
}

function Workspace({ session }) {
  const [assets, setAssets] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [runs, setRuns] = useState([]);
  const [profile, setProfile] = useState(null);
  const [profileId, setProfileId] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [severity, setSeverity] = useState('medium');
  const [notes, setNotes] = useState('');
  const [exaggeration, setExaggeration] = useState(1);
  const [showLabels, setShowLabels] = useState(true);
  const [focusRequest, setFocusRequest] = useState(null);
  const [filter, setFilter] = useState('all');
  const refreshVersion = useRef(0);
  const detailVersion = useRef(0);
  const observationVersion = useRef(0);
  const selectionRef = useRef(selectedId);
  const mounted = useRef(true);
  selectionRef.current = selectedId;
  const staff = session.user?.role === 'staff';

  useEffect(() => {
    mounted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bumping the counters on unmount invalidates requests still in flight
    return () => { mounted.current = false; refreshVersion.current++; detailVersion.current++; };
  }, []);

  const refresh = useCallback(async () => {
    if (!mounted.current || !session.user) return;
    const version = ++refreshVersion.current;
    try {
      const [assetData, runData] = await Promise.all([api('/api/assets'), api('/api/profile_runs')]);
      if (version !== refreshVersion.current) return;
      setAssets(assetData.assets); setRuns(runData.profile_runs);
      setSelectedId((current) => current ?? assetData.assets[0]?.id ?? null);
      // The list holds the ten newest runs. A selected run that leaves it is replaced by the newest,
      // so the dropdown, the detail request, the chart and the download always name the same run.
      setProfileId((current) => runData.profile_runs.some((run) => run.id === current) ? current : runData.profile_runs[0]?.id ?? null);
    } catch (failure) { if (version === refreshVersion.current) setError(failure.message); }
  }, [session.user]);
  const refreshDetail = useCallback(async () => {
    const assetId = selectionRef.current;
    if (!mounted.current || !assetId || !session.user) return;
    const version = ++detailVersion.current;
    try { const data = await api(`/api/assets/${assetId}`); if (version === detailVersion.current && selectionRef.current === assetId) setDetail(data); }
    catch (failure) { if (version === detailVersion.current) setError(failure.message); }
  }, [session.user]);
  const refreshAll = useCallback(async () => { await Promise.all([refresh(), refreshDetail()]); }, [refresh, refreshDetail]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { observationVersion.current++; setShowForm(false); setNotes(''); refreshDetail(); }, [selectedId, refreshDetail]);
  useLive('InspectionChannel', refreshAll, { viewer: session.user?.id || null });
  usePolling(refreshAll, 6000);
  const selectedRun = runs.find((run) => run.id === profileId);
  useEffect(() => {
    if (!profileId || !session.user) return;
    let canceled = false;
    api(`/api/profile_runs/${profileId}`).then((data) => { if (!canceled) setProfile(data); }).catch((failure) => { if (!canceled) setError(failure.message); });
    return () => { canceled = true; };
  }, [profileId, selectedRun?.status, session.user]);

  const createObservation = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    const version = observationVersion.current;
    try {
      await api(`/api/assets/${selectedId}/inspections`, { method: 'POST', body: { inspection: { severity, notes, observed_at: new Date().toISOString() } } });
      if (!mounted.current) return;
      if (version === observationVersion.current) { setNotes(''); setShowForm(false); }
      await refreshAll();
    }
    catch (failure) { if (mounted.current && version === observationVersion.current) setError(failure.message); }
    finally { if (mounted.current) setBusy(false); }
  };
  const toggleObservation = () => { observationVersion.current++; setShowForm(!showForm); };
  const editObservationNotes = (value) => { observationVersion.current++; setNotes(value); };
  const editObservationSeverity = (value) => { observationVersion.current++; setSeverity(value); };
  const createProfile = async (retryId) => {
    setBusy(true); setError('');
    try { const data = await api(retryId ? `/api/profile_runs/${retryId}/retry` : '/api/profile_runs', { method: 'POST', body: {} }); setProfileId(data.profile_run.id); await refresh(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };

  const selected = assets.find((asset) => asset.id === selectedId);
  const selectedDetail = detail?.asset?.id === selectedId ? detail : null;
  const visibleAssets = filter === 'open' ? assets.filter((asset) => asset.open_inspections > 0) : assets;
  const focus = (mode) => setFocusRequest({ mode, at: Date.now() });

  return <AppShell title="Infrastructure inspections" subtitle="A spatial record of asset condition" user={session.user} onLogout={session.logout}
    figures={<><Stat label="Corridor assets" value={assets.length} /><Stat label="Open observations" value={assets.reduce((sum, asset) => sum + asset.open_inspections, 0)} /><Stat label="Highest structure" value={`${assets.length ? Math.max(...assets.map((asset) => asset.structure_height_m)) : 0} m`} /><Stat label="Synthetic ground elevation" value={assets.length ? `${Math.min(...assets.map((asset) => asset.ground_elevation_m))}–${Math.max(...assets.map((asset) => asset.ground_elevation_m))} m` : 'No assets'} /></>}>
    {error && <div className="notice error" role="alert">{error}</div>}
    <div className="inspection-layout">
      <aside className="inspection-assets"><h2>Asset register</h2><label className="inspection-show">Show<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All assets</option><option value="open">With open observations</option></select></label><div className="inspection-asset-list">{visibleAssets.map((asset) => <button key={asset.id} className="inspection-asset" aria-pressed={selectedId === asset.id} onClick={() => setSelectedId(asset.id)}><svg className="inspection-kind" viewBox="-1 -2 22 104" preserveAspectRatio="none" aria-hidden="true" data-kind={asset.kind}><path d={GLYPHS[asset.kind] || GLYPHS.pole} /></svg><span><strong>{asset.asset_code}</strong><small>{asset.name}</small></span>{asset.open_inspections > 0 && <span className={`inspection-open ${asset.critical_inspections ? 'critical' : ''}`}>{asset.open_inspections} open</span>}</button>)}</div><p className="inspection-muted">Orange assets have open observations, dark red ones a critical one.</p></aside>
      <section className="inspection-scene"><div className="inspection-scene-toolbar"><h2>Foothills corridor</h2><label>Height display<select value={exaggeration} onChange={(event) => setExaggeration(Number(event.target.value))}><option value="1">1× actual scale</option><option value="3">3× visual exaggeration</option><option value="5">5× visual exaggeration</option></select></label><label><input type="checkbox" checked={showLabels} onChange={(event) => setShowLabels(event.target.checked)} /> Labels</label><button className="secondary compact" onClick={() => focus('all')}>View full corridor</button></div><Suspense fallback={<div className="corridor-viewer-shell corridor-loading" role="status">Loading 3D view…</div>}><CorridorViewer assets={assets} selectedId={selectedId} onSelect={setSelectedId} exaggeration={exaggeration} showLabels={showLabels} focusRequest={focusRequest} /></Suspense><CorridorSection assets={assets} selectedId={selectedId} onSelect={setSelectedId} /><p className="inspection-map-help">Drag to orbit/pan, wheel to zoom, middle-drag to tilt. Local asset surfaces use synthetic elevations. No terrain service or token is required.</p></section>
    </div>
    <div className="inspection-detail-layout">
      <section><div className="inspection-section-title"><h2>{selected?.name || 'Choose an asset'}</h2><button className="secondary compact" disabled={!selected} onClick={() => focus('selected')}>Focus in 3D</button></div>{selected && <><dl className="inspection-measurements"><div><dt>Asset / type</dt><dd>{selected.asset_code} / {selected.kind}</dd></div><div><dt>Structure height</dt><dd>{selected.structure_height_m} m above base</dd></div><div><dt>Base elevation</dt><dd>{selected.ground_elevation_m} m</dd></div><div><dt>Top elevation</dt><dd>{selected.top_elevation_m} m</dd></div></dl><div className="inspection-height-note"><strong>Height and elevation describe different measurements.</strong><p>This {selected.structure_height_m} m structure begins at {selected.ground_elevation_m} m and reaches {selected.top_elevation_m} m. Display exaggeration changes only the 3D drawing; these measurements remain unchanged.</p></div><div className="inspection-section-title"><h3>Observation history</h3><button onClick={toggleObservation}>{showForm ? 'Cancel' : 'Add observation'}</button></div>{showForm && <form onSubmit={createObservation} className="inspection-observation-form"><label className="field">Severity<select aria-label="Severity" value={severity} onChange={(event) => editObservationSeverity(event.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label><label className="field">Observation notes<textarea rows="4" minLength="10" maxLength="2000" required value={notes} onChange={(event) => editObservationNotes(event.target.value)} placeholder="Describe the condition and the follow-up needed." /></label><button disabled={busy}>{busy ? 'Saving…' : 'Save observation'}</button></form>}{selectedDetail?.inspections.map((inspection) => <InspectionCard key={inspection.id} inspection={inspection} staff={staff} onChange={refreshAll} />)}{selectedDetail?.inspections.length === 0 && <p className="empty">No observations recorded for this asset.</p>}</>}</section>
      <section className="inspection-profile"><div className="inspection-section-title"><h2>Corridor elevation profile</h2><button disabled={busy || selectedRun?.status === 'pending' || (selectedRun?.status === 'processing' && !selectedRun.abandoned)} onClick={() => createProfile()}>Generate profile</button></div><p className="inspection-muted">A queued job snapshots the asset register and interpolates ground elevations along the corridor. This is synthetic surface data, not a measured DEM.</p>{runs.length > 0 && <label className="field">Profile run<select value={profileId || ''} onChange={(event) => setProfileId(Number(event.target.value))}>{runs.map((run) => <option key={run.id} value={run.id}>Run #{run.id} · {run.status} · {new Date(run.created_at).toLocaleString()}</option>)}</select></label>}{selectedRun && <div className={`inspection-job ${selectedRun.status}`} role="status"><span className="badge">{selectedRun.status}</span><span>{selectedRun.status === 'pending' ? 'Queued for background worker' : selectedRun.status === 'processing' ? (selectedRun.abandoned ? 'Processing stopped before it finished. Resume it to continue.' : 'Computing distances and surface samples') : selectedRun.status === 'completed' ? `${selectedRun.summary.sample_count} samples ready` : selectedRun.error_message}</span></div>}{(selectedRun?.status === 'failed' || selectedRun?.abandoned) && <button className="secondary" disabled={busy} onClick={() => createProfile(selectedRun.id)}>{selectedRun.abandoned ? 'Resume preprocessing' : 'Retry preprocessing'}</button>}{selectedRun?.status === 'completed' && profile?.profile_run?.id === selectedRun.id && <><ProfileChart samples={profile.samples} summary={selectedRun.summary} /><dl className="inspection-measurements"><div><dt>Corridor length</dt><dd>{Math.round(selectedRun.summary.length_m)} m</dd></div><div><dt>Highest asset top</dt><dd>{selectedRun.summary.max_top_m} m</dd></div></dl><a className="button" href={`/api/profile_runs/${selectedRun.id}/download`}>Download profile GeoJSON</a><details><summary>Profile samples</summary><div className="table-wrap inspection-samples"><table><thead><tr><th>Distance, m</th><th>Synthetic elevation, m</th></tr></thead><tbody>{profile.samples.map((sample, index) => <tr key={index}><td>{sample.distance_m.toFixed(1)}</td><td>{sample.elevation_m.toFixed(1)}</td></tr>)}</tbody></table></div></details></>}{!runs.length && <div className="inspection-profile-empty"><p>Generate a profile to compare synthetic base elevations and export all samples with their source metadata.</p></div>}</section>
    </div>
  </AppShell>;
}
