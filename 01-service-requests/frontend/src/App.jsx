// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession, AppShell, Login, GeoMap, Stat, useLive, usePolling, downloadJson } from '@geo/shared';
import './service.css';

const STATUS = { new: 'New', assigned: 'Assigned', in_progress: 'In progress', resolved: 'Resolved' };
// Work moves from the orange of a road-work sign through two blues to grey once it is done.
const COLORS = { new: '#e8590c', assigned: '#4f9be0', in_progress: '#00478f', resolved: '#80868d' };
const TRANSITIONS = { new: ['assigned'], assigned: ['in_progress'], in_progress: ['resolved', 'assigned'], resolved: ['in_progress'] };
const CATEGORIES = ['roads', 'lighting', 'drainage', 'parks'];
const EMPTY_FILTER = { q: '', status: '', category: '', radius_m: '', latitude: '33.045', longitude: '-96.995' };
const INITIAL_ISSUE = { title: '', description: '', category: 'roads', latitude: '33.045', longitude: '-96.995' };
const SAMPLE = { type: 'FeatureCollection', features: [
  { type: 'Feature', geometry: { type: 'Point', coordinates: [-96.9948, 33.0455] }, properties: { title: 'Sample sidewalk repair', category: 'roads', description: 'Synthetic imported request.' } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [-96.9917, 33.0473] }, properties: { title: 'Sample park light', category: 'lighting' } }
] };

function Status({ value }) { return <span className={`badge sr-status sr-status-${value}`}><span aria-hidden="true" style={{ background: COLORS[value] }} />{STATUS[value] || value}</span>; }
function date(value) { return value ? new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not yet'; }
function message(error) { return error?.message || 'The request could not be completed.'; }

function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog className="sr-modal" ref={ref} onCancel={onClose} aria-labelledby="modal-title">
    <div className="sr-section-head"><h2 id="modal-title">{title}</h2><button className="secondary" onClick={onClose} aria-label="Close dialog">Close</button></div>
    {children}
  </dialog>;
}

function CreateRequest({ onClose, onCreated }) {
  const [draft, setDraft] = useState(INITIAL_ISSUE);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (key) => (event) => setDraft({ ...draft, [key]: event.target.value });
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try { const result = await api('/api/issues', { method: 'POST', body: { issue: draft } }); onCreated(result.issue); }
    catch (err) { setError(message(err)); } finally { setBusy(false); }
  };
  return <Modal title="Report a service request" onClose={onClose}>
    <p className="muted">Add a synthetic issue to the operations map. Coordinates use WGS 84 decimal degrees.</p>
    <form onSubmit={submit} className="sr-form">
      <label className="field">Title<input required maxLength={160} autoFocus value={draft.title} onChange={change('title')} placeholder="e.g. Broken streetlight on Oak Street" /></label>
      <label className="field">Category<select aria-label="Category" value={draft.category} onChange={change('category')}>{CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
      <label className="field">Description<textarea rows={4} maxLength={5000} value={draft.description} onChange={change('description')} placeholder="Describe the location and work needed" /></label>
      <div className="grid-two"><label className="field">Latitude<input type="number" min="-90" max="90" step="any" required value={draft.latitude} onChange={change('latitude')} /></label><label className="field">Longitude<input type="number" min="-180" max="180" step="any" required value={draft.longitude} onChange={change('longitude')} /></label></div>
      {error && <p className="notice sr-error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy ? 'Saving request…' : 'Create request'}</button>
    </form>
  </Modal>;
}

const draftFor = (issue) => issue ? { status: issue.status, assigned_to_id: issue.assigned_to?.id || '', lock_version: issue.lock_version } : null;

// The workspace keys this panel by request id, so each selected request starts a new draft.
function RequestDetail({ issue, staff, isStaff, onSaved }) {
  const [draft, setDraft] = useState(() => draftFor(issue));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!issue) return <aside className="panel sr-detail"><div className="empty"><h2>Select a request</h2><p>Choose a marker or a row in the register to see its details.</p></div></aside>;
  const stale = draft && draft.lock_version !== issue.lock_version;
  const reset = () => { setDraft(draftFor(issue)); setError(''); };
  const save = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const result = await api(`/api/issues/${issue.id}`, { method: 'PATCH', body: { issue: draft } });
      setDraft(draftFor(result.issue));
      onSaved(result.issue);
    } catch (err) { setError(message(err)); onSaved(); } finally { setBusy(false); }
  };
  return <aside className="panel sr-detail">
    <div className="sr-section-head"><span className="sr-number">Request #{String(issue.id).padStart(4, '0')}</span><Status value={issue.status} /></div>
    <h2>{issue.title}</h2><p className="sr-description">{issue.description || 'No description provided.'}</p>
    <dl className="sr-facts"><div><dt>Category</dt><dd className="sr-capital">{issue.category}</dd></div><div><dt>Reported by</dt><dd>{issue.reporter.name}</dd></div><div><dt>Assigned to</dt><dd>{issue.assigned_to?.name || 'Unassigned'}</dd></div><div><dt>Created</dt><dd>{date(issue.created_at)}</dd></div><div><dt>Updated</dt><dd>{date(issue.updated_at)}</dd></div><div><dt>Coordinates</dt><dd>{issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)}</dd></div>{issue.resolved_at && <div><dt>Resolved</dt><dd>{date(issue.resolved_at)}</dd></div>}</dl>
    {isStaff && draft && <form className="sr-form sr-assignment" onSubmit={save}>
      <h3>Manage request</h3>
      {stale && <div className="notice" role="status">This request changed while you were viewing it. <button type="button" className="sr-link" onClick={reset}>Load current values</button> before saving.</div>}
      <label className="field">Staff member<select aria-label="Staff member" required value={draft.assigned_to_id} onChange={e => setDraft({ ...draft, assigned_to_id: e.target.value, status: draft.status === 'new' ? 'assigned' : draft.status })}><option value="">Choose a staff member</option>{staff.map(person => <option value={person.id} key={person.id}>{person.name}</option>)}</select></label>
      <label className="field">Status<select aria-label="Status" value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value })}>{[issue.status, ...TRANSITIONS[issue.status]].map(s => <option key={s} value={s}>{STATUS[s]}</option>)}</select></label>
      {error && <p role="alert" className="notice sr-error">{error}</p>}
      <button className="button" disabled={busy || stale}>{busy ? 'Saving…' : 'Save changes'}</button>
    </form>}
  </aside>;
}

function DataTools({ imports, exports, refresh, onError }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const fileRef = useRef(null);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true); setFeedback('');
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Choose a GeoJSON file smaller than 2 MB.');
      const geojson = JSON.parse(await file.text());
      if (!mounted.current) return;
      const result = await api('/api/import_runs', { method: 'POST', body: { geojson } });
      if (!mounted.current) return;
      setFeedback(result.reused ? `Import #${result.import.id} already exists. No duplicate requests were created.` : `Import #${result.import.id} queued.`);
      await refresh();
    } catch (err) { if (mounted.current) onError(message(err)); } finally { if (mounted.current) { setBusy(false); if (fileRef.current) fileRef.current.value = ''; } }
  };
  const retry = async (id) => { try { await api(`/api/import_runs/${id}/retry`, { method: 'POST' }); await refresh(); } catch (err) { onError(message(err)); } };
  const createExport = async () => { setBusy(true); try { await api('/api/export_runs', { method: 'POST' }); await refresh(); } catch (err) { onError(message(err)); } finally { setBusy(false); } };
  // The shared helper keeps the file URL alive until the browser has started the download.
  const sample = () => downloadJson(SAMPLE, 'sample-service-requests.geojson');
  return <div className="grid-two sr-tools">
    <section className="panel"><h2>Import requests</h2><p className="muted">Upload 1 to 500 GeoJSON Point features. Each needs a title and a category: roads, lighting, drainage, or parks. Valid records are imported; rejected rows are listed for correction.</p>
      <div className="sr-drop"><label className="field">GeoJSON file<input ref={fileRef} type="file" accept=".json,.geojson,application/json,application/geo+json" disabled={busy} onChange={e => upload(e.target.files[0])} /></label><button className="secondary" onClick={sample}>Download example</button></div>
      {feedback && <p className="notice" role="status">{feedback}</p>}
      <h3>Recent imports</h3>{imports.length === 0 && <p className="empty">No imports yet.</p>}
      {imports.map(run => <article className="sr-job" key={run.id}><div className="sr-section-head"><strong>Import #{run.id}</strong><span className="badge">{run.status}</span></div><p>{run.imported_count} imported · {run.errors.length} rejected · {run.processed_count}/{run.total_count} processed</p><progress max={run.total_count || 1} value={run.processed_count} aria-label={`Import ${run.id} progress`} /><small>{date(run.created_at)}</small>{run.failure && <p className="sr-error">{run.failure}</p>}{run.abandoned && <p className="sr-error">Processing stopped before it finished. Resume it to continue; rows already imported are kept.</p>}{(run.status === 'failed' || run.abandoned) && <button className="secondary" onClick={() => retry(run.id)}>{run.abandoned ? 'Resume import' : 'Retry import'}</button>}{run.errors.length > 0 && <details><summary>Review rejected rows ({run.errors.length})</summary><ul>{run.errors.map((error, i) => <li key={i}>Row {error.row}: {error.message}</li>)}</ul></details>}</article>)}
    </section>
    <section className="panel"><h2>Export service requests</h2><p className="muted">Generate a CSV of all requests, including assignments and coordinates. The worker builds the report in the background. Exports contain all records, regardless of map filters.</p><button className="button" disabled={busy} onClick={createExport}>Generate CSV report</button><h3 className="sr-spaced">Recent reports</h3>{exports.length === 0 && <p className="empty">No reports yet.</p>}{exports.map(run => <article key={run.id} className="sr-job"><div className="sr-section-head"><strong>Report #{run.id}</strong><span className="badge">{run.status}</span></div><p>{run.record_count} requests · {date(run.created_at)}</p>{run.status === 'completed' && <a className="button secondary" href={`/api/export_runs/${run.id}/download`}>Download CSV</a>}{run.failure && <p className="sr-error">{run.failure}</p>}</article>)}</section>
  </div>;
}

function Workspace({ user, logout }) {
  const [data, setData] = useState({ issues: [], counts: {}, total_count: 0 });
  const [filters, setFilters] = useState(EMPTY_FILTER);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [staff, setStaff] = useState([]);
  const [imports, setImports] = useState([]);
  const [exports, setExports] = useState([]);
  const [tab, setTab] = useState('requests');
  const [showCreate, setShowCreate] = useState(false);
  const [showDistance, setShowDistance] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef(0);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; requestSequence.current += 1; }; }, []);
  const isStaff = user.role === 'staff';
  useEffect(() => { const timer = setTimeout(() => setFilters(f => ({ ...f, q: search })), 250); return () => clearTimeout(timer); }, [search]);
  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    const sequence = ++requestSequence.current;
    try {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) {
        if (value && (!['latitude', 'longitude'].includes(key) || filters.radius_m)) query.set(key, value);
      }
      const result = await api(`/api/issues?${query}`);
      if (!mounted.current || sequence !== requestSequence.current) return;
      setData(result); setLoading(false);
      if (isStaff) {
        const [importResult, exportResult] = await Promise.all([api('/api/import_runs'), api('/api/export_runs')]);
        if (sequence === requestSequence.current) { setImports(importResult.imports); setExports(exportResult.exports); }
      }
    } catch (err) { if (sequence === requestSequence.current) { setError(message(err)); setLoading(false); } }
  }, [filters, isStaff]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (isStaff) api('/api/staff').then(result => setStaff(result.staff)).catch(err => setError(message(err))); }, [isStaff]);
  const live = useLive('RequestUpdatesChannel', refresh);
  usePolling(refresh, 15000);
  const issues = data.issues;
  const selected = issues.find(issue => String(issue.id) === String(selectedId));
  const features = useMemo(() => ({ type: 'FeatureCollection', features: issues.map(issue => ({ type: 'Feature', id: issue.id, geometry: { type: 'Point', coordinates: [issue.longitude, issue.latitude] }, properties: { id: issue.id, title: issue.title, label: issue.title, category: issue.category, status: issue.status, color: COLORS[issue.status] } })) }), [issues]);
  const select = (value) => setSelectedId(typeof value === 'object' ? value?.properties?.id ?? value?.attributes?.id ?? value?.id : value);
  const save = (issue) => { if (issue) setData(previous => ({ ...previous, issues: previous.issues.map(old => old.id === issue.id ? issue : old) })); refresh(); };
  return <AppShell title="Civic Works" subtitle="Lewisville service requests" user={user} onLogout={logout}
    figures={<><Stat label="Matching requests" value={data.total_count} /><Stat label="Awaiting assignment" value={data.counts.new || 0} /><Stat label="Active work" value={(data.counts.assigned || 0) + (data.counts.in_progress || 0)} /><Stat label="Resolved" value={data.counts.resolved || 0} /></>}
    actions={<button className="sr-create" onClick={() => setShowCreate(true)}>+ New request</button>}
    nav={<nav className="sr-tabs" aria-label="Workspace views"><button aria-current={tab === 'requests' ? 'page' : undefined} onClick={() => setTab('requests')}>Request workspace</button>{isStaff && <button aria-current={tab === 'data' ? 'page' : undefined} onClick={() => setTab('data')}>Imports & reports</button>}</nav>}>
    {error && <div role="alert" className="notice sr-error sr-section-head"><span>{error}</span><button className="secondary" onClick={() => { setError(''); refresh(); }}>Retry</button></div>}
    {tab === 'data' ? <DataTools imports={imports} exports={exports} refresh={refresh} onError={setError} /> : <>
      <section className="sr-filters" aria-label="Filters"><div className="toolbar"><label className="field sr-search">Search requests<input type="search" placeholder="Search title or description" value={search} onChange={e => setSearch(e.target.value)} /></label><label className="field">Status<select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option>{Object.entries(STATUS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="field">Category<select value={filters.category} onChange={e => setFilters({ ...filters, category: e.target.value })}><option value="">All categories</option>{CATEGORIES.map(value => <option value={value} key={value}>{value}</option>)}</select></label><button className="secondary" aria-expanded={showDistance} onClick={() => setShowDistance(!showDistance)}>Distance filter{filters.radius_m ? ' • Active' : ''}</button><button className="secondary" onClick={() => { setFilters(EMPTY_FILTER); setSearch(''); }}>Reset</button></div>
        {showDistance && <form className="toolbar sr-distance" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); setFilters({ ...filters, latitude: form.get('latitude'), longitude: form.get('longitude'), radius_m: form.get('radius_m') }); }}><label className="field">Center latitude<input name="latitude" type="number" step="any" min="-90" max="90" required defaultValue={filters.latitude} /></label><label className="field">Center longitude<input name="longitude" type="number" step="any" min="-180" max="180" required defaultValue={filters.longitude} /></label><label className="field">Radius in meters<input name="radius_m" type="number" min="1" max="100000" required defaultValue={filters.radius_m || '1000'} /></label><button className="button">Apply distance</button><button type="button" className="secondary" onClick={() => setFilters({ ...filters, radius_m: '' })}>Clear distance</button></form>}
      </section>
      <div className="sr-board">
        <section className="sr-queue"><div className="sr-section-head"><h2>Request register</h2><span className="muted">{data.total_count > 500 ? `Latest 500 of ${data.total_count}` : `${data.total_count} requests`}</span></div>
          <ul>{issues.map(issue => <li key={issue.id}><button className="sr-row" aria-pressed={String(selectedId) === String(issue.id)} onClick={() => setSelectedId(issue.id)}><span className="sr-row-title">{issue.title}</span><Status value={issue.status} /><span className="sr-row-meta">#{String(issue.id).padStart(4, '0')}, <span className="sr-capital">{issue.category}</span>, {issue.assigned_to?.name || 'Unassigned'}</span><time>{date(issue.updated_at)}</time></button></li>)}</ul>
          {issues.length === 0 && <div className="empty">{loading ? 'Loading service requests…' : 'No requests match these filters.'}</div>}
        </section>
        <section className="sr-map" aria-label="Service area map"><GeoMap features={features} selectedId={selectedId} onSelect={select} center={[-96.995, 33.045]} zoom={14} />
          <div className="sr-legend">{Object.entries(STATUS).map(([key, label]) => <span key={key}><i style={{ background: COLORS[key] }} />{label} <strong>{data.counts[key] || 0}</strong></span>)}<span className="sr-live" data-live={live}>{live ? 'Live updates connected' : 'Live connection offline'}</span></div>
        </section>
        <RequestDetail key={selected?.id ?? 'empty'} issue={selected} staff={staff} isStaff={isStaff} onSaved={save} />
      </div>
    </>}
    {showCreate && <CreateRequest onClose={() => setShowCreate(false)} onCreated={issue => { setShowCreate(false); setFilters(EMPTY_FILTER); setSearch(''); setSelectedId(issue.id); refresh(); }} />}
  </AppShell>;
}

export default function App() {
  const { user, loading, login, logout, error } = useSession();
  if (loading) return <main className="empty">Loading Civic Works…</main>;
  if (!user) return <Login title="Civic Works" onLogin={login} error={error} />;
  return <Workspace key={user.id} user={user} logout={logout} />;
}
