// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession, Login, AppShell, GeoMap, Stat, useLive, usePolling } from '@geo/shared';
import './quality.css';
import { cleanSample, errorSample } from './sample-data.js';

const statusLabel = { queued: 'In queue', validating: 'Validating', ready: 'Ready for review', approved: 'Approved', failed: 'Processing failed' };
const displayValue = value => value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
function previewViewport(collection) {
  const positions = [];
  function visit(coordinates) {
    if (!Array.isArray(coordinates)) return;
    if (coordinates.length === 2 && coordinates.every(Number.isFinite)) positions.push(coordinates);
    else coordinates.forEach(visit);
  }
  collection?.features?.forEach(feature => visit(feature.geometry?.coordinates));
  if (!positions.length) return { center: [-97.004, 33.038], zoom: 13 };
  const bounds = positions.reduce((box, [longitude, latitude]) => [Math.min(box[0], longitude), Math.min(box[1], latitude), Math.max(box[2], longitude), Math.max(box[3], latitude)], [180, 90, -180, -90]);
  const span = Math.max(bounds[2] - bounds[0], (bounds[3] - bounds[1]) * 1.5);
  return { center: [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2], zoom: span ? Math.max(2, Math.min(17, Math.log2(360 / span) - 1)) : 15 };
}

// A dataset's records can run to thousands of features, so they are read again only when
// its summary changes. While it validates, progress changes every ten features; its records
// are then read at most every five seconds.
const DETAIL_INTERVAL_WHILE_VALIDATING = 5000;
const detailSignature = dataset => [dataset.status, dataset.processed_count, dataset.valid_count, dataset.invalid_count, dataset.updated_at, dataset.version?.id].join('|');
function needsDetail(loaded, summary) {
  if (loaded?.id !== summary.id) return true;
  if (loaded.signature === detailSignature(summary)) return false;
  return !['queued', 'validating'].includes(summary.status) || Date.now() - loaded.at >= DETAIL_INTERVAL_WHILE_VALIDATING;
}

// One cell per source row, in file order, so a reviewer sees where the rejects sit before reading
// the table. The table offers the same selection by keyboard, so this picture is hidden from
// assistive technology.
function RecordStrip({ records, total, selectedId, onSelect }) {
  const numbered = total <= 60;
  return <div className={`dq-strip ${numbered ? 'numbered' : ''}`} aria-hidden="true">
    {records.map(record => <span key={record.id} className={`${record.accepted ? 'accepted' : 'rejected'} ${record.id === selectedId ? 'selected' : ''}`}
      title={`Row ${record.ordinal + 1}: ${record.accepted ? 'accepted' : record.validation_errors.join('; ')}`} onClick={() => onSelect(record.id)}>{numbered ? record.ordinal + 1 : null}</span>)}
    {Array.from({ length: Math.max(0, total - records.length) }, (_, index) => <span key={`waiting-${index}`} className="waiting" />)}
  </div>;
}

function Workspace({ session }) {
  const [datasets, setDatasets] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [recordId, setRecordId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadText, setUploadText] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [attributes, setAttributes] = useState('asset_id');
  const [fileName, setFileName] = useState('');
  const [acknowledge, setAcknowledge] = useState(false);
  const [filter, setFilter] = useState('all');
  const [dragging, setDragging] = useState(false);
  const detailRequest = useRef(0);
  const loadedDetail = useRef(null);
  const listRequest = useRef(0);
  const fileRequest = useRef(0);
  const mounted = useRef(false);
  const activeUser = useRef(session.user?.id);
  const activeSelection = useRef(selectedId);
  activeUser.current = session.user?.id;
  activeSelection.current = selectedId;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; detailRequest.current += 1; listRequest.current += 1; fileRequest.current += 1; };
  }, []);

  const refresh = useCallback(async () => {
    if (!mounted.current || !session.user) return;
    const userId = session.user.id;
    const listSequence = ++listRequest.current;
    try {
      const result = await api('/datasets');
      if (activeUser.current !== userId || listSequence !== listRequest.current) return;
      setDatasets(result.datasets);
      setSelectedId(current => result.datasets.some(dataset => dataset.id === current) ? current : result.datasets[0]?.id ?? null);
      const summary = result.datasets.find(dataset => dataset.id === selectedId);
      if (selectedId && activeSelection.current === selectedId && summary && needsDetail(loadedDetail.current, summary)) {
        const request = ++detailRequest.current;
        const data = await api(`/datasets/${selectedId}`);
        if (request === detailRequest.current && activeUser.current === userId && activeSelection.current === selectedId) {
          loadedDetail.current = { id: data.id, signature: detailSignature(data), at: Date.now() };
          setDetail(data);
        }
      }
    } catch (failure) { if (activeUser.current === userId && listSequence === listRequest.current) setError(failure.message); }
  }, [session.user, selectedId]);

  useEffect(() => {
    detailRequest.current += 1;
    loadedDetail.current = null;
    setDatasets([]); setSelectedId(null); setDetail(null); setError(''); setNotice('');
  }, [session.user?.id]);
  useEffect(() => { refresh(); }, [refresh]);
  usePolling(refresh, 5000);
  useLive('DatasetChannel', refresh, { session_user_id: session.user?.id ?? null });
  useEffect(() => { setAcknowledge(false); setRecordId(null); setFilter('all'); }, [selectedId]);

  async function run(action) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); if (mounted.current) await refresh(); }
    catch (failure) { if (mounted.current) setError(failure.message); }
    finally { if (mounted.current) setBusy(false); }
  }

  async function readFile(file) {
    const sequence = ++fileRequest.current;
    // A rejected replacement must not leave the previous file uploadable.
    setUploadText(''); setFileName(''); setUploadName('');
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) { setError('Choose a file smaller than 5 MB.'); return; }
    try {
      const text = await file.text();
      if (sequence !== fileRequest.current) return;
      JSON.parse(text);
      setUploadText(text); setFileName(file.name); setUploadName(file.name.replace(/\.(geo)?json$/i, '').replace(/[-_]/g, ' '));
    } catch { if (sequence === fileRequest.current) setError('The selected file is not valid JSON.'); }
  }

  function selectDataset(id) {
    detailRequest.current += 1;
    loadedDetail.current = null;
    activeSelection.current = id;
    setDetail(null); setSelectedId(id); setError(''); setNotice('');
  }

  async function upload(event) {
    event.preventDefault();
    await run(async () => {
      const result = await api('/datasets', { method: 'POST', body: { name: uploadName, source: uploadText, required_attributes: attributes.split(',').map(value => value.trim()).filter(Boolean) } });
      if (!mounted.current) return;
      selectDataset(result.dataset.id); setUploadOpen(false); setUploadText(''); setFileName('');
      setNotice(result.duplicate ? 'This upload already exists. Opened the existing dataset; no duplicate records were created.' : '');
    });
  }

  async function approve() {
    await run(async () => {
      await api(`/datasets/${selectedId}/approve`, { method: 'POST', body: { acknowledge_rejected: acknowledge } });
      setNotice('Approved snapshot saved locally. Its export bytes and SHA-256 remain fixed within this app.');
    });
  }

  const active = detail?.id === selectedId ? detail : null;
  // The map shows accepted records; deriving them here keeps each feature in one place.
  const preview = useMemo(() => ({ type: 'FeatureCollection', features: (active?.records || []).filter(record => record.accepted).map(record => ({ ...record.feature, id: record.id })) }), [active]);
  const selectedRecord = active?.records.find(record => record.id === recordId);
  const records = (active?.records || []).filter(record => filter === 'all' || (filter === 'valid' ? record.accepted : !record.accepted));
  const complete = active && ['ready', 'approved'].includes(active.status);
  const validPercent = active?.processed_count ? Math.round(active.valid_count / active.processed_count * 100) : 0;

  return <AppShell title="Data quality portal" subtitle="Validate, review, and export spatial data in this browser" user={session.user} onLogout={session.logout}
    figures={<><Stat label="Datasets" value={datasets.length} /><Stat label="Awaiting review" value={datasets.filter(dataset => dataset.status === 'ready').length} /><Stat label="Approved" value={datasets.filter(dataset => dataset.status === 'approved').length} /><Stat label="Rejected features" value={datasets.reduce((sum, dataset) => sum + dataset.invalid_count, 0)} /></>}
    actions={<button className="button" onClick={() => setUploadOpen(value => !value)}>{uploadOpen ? 'Close upload' : 'Upload GeoJSON'}</button>}>
    {error && <div className="notice error" role="alert">{error}</div>}
    {notice && <div className="notice" role="status">{notice}</div>}

    {uploadOpen && <form className="dq-upload" onSubmit={upload}>
      <h2>New dataset</h2>
      <p>Use WGS84 longitude / latitude coordinates. Point, line, and polygon geometries are supported, including their multi variants. Maximum 2,000 features, 5 MB, and 10,000 positions per feature.</p>
      <p>Processing runs locally using JSTS topology checks. No source data is uploaded to a server. Validation is planar and does not repair geometry.</p>
      <div className="toolbar dq-samples">
        <button type="button" className="secondary" onClick={() => { fileRequest.current += 1; setUploadText(JSON.stringify(errorSample)); setFileName('parks-with-errors.geojson'); setUploadName('Parks With Errors'); setAttributes('asset_id'); setError(''); }}>Load sample with errors</button>
        <button type="button" className="secondary" onClick={() => { fileRequest.current += 1; setUploadText(JSON.stringify(cleanSample)); setFileName('parks-clean.geojson'); setUploadName('Parks Clean'); setAttributes('asset_id'); setError(''); }}>Load clean sample</button>
        <a href={`${import.meta.env.BASE_URL}samples/parks-with-errors.geojson`} download>Download sample GeoJSON</a>
      </div>
      <div onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
        onDrop={event => { event.preventDefault(); setDragging(false); readFile(event.dataTransfer.files[0]); }}
        className={`dq-drop ${dragging ? 'dragging' : ''}`}>
        <label className="field">Drop a GeoJSON file here or choose a file<input type="file" accept=".json,.geojson,application/json,application/geo+json" onChange={event => readFile(event.target.files[0])} /></label>
        {fileName && <p><strong>{fileName}</strong> ready to upload</p>}
      </div>
      <div className="grid-two">
        <label className="field">Dataset name<input required maxLength={120} value={uploadName} onChange={event => setUploadName(event.target.value)} placeholder="Neighborhood park inventory" /></label>
        <label className="field">Required attributes, comma separated<input value={attributes} onChange={event => setAttributes(event.target.value)} placeholder="asset_id, name" /><small>Each feature must contain nonblank values for these keys.</small></label>
      </div>
      <button className="button" disabled={busy || !uploadText}>{busy ? 'Validating locally...' : 'Import and validate'}</button>
      <p><small>The two synthetic sample datasets also load automatically on first use. Matching content and required attributes reuse the current role's existing dataset.</small></p>
    </form>}

    <div className="dq-layout">
      <aside className="dq-library">
        <h2>Dataset library</h2>
        {datasets.length === 0 && <p className="empty">Upload a GeoJSON file to begin.</p>}
        {datasets.map(dataset => <button key={dataset.id} className="dq-dataset" aria-pressed={selectedId === dataset.id} onClick={() => selectDataset(dataset.id)}>
          <strong>{dataset.name}</strong> <span className={`badge ${dataset.status}`}>{statusLabel[dataset.status]}</span>
          <small>{dataset.total_count} features, {dataset.invalid_count} rejected. {dataset.owner}</small>
        </button>)}
      </aside>

      <section className="dq-sheet">
        {!active && <div className="panel empty">{selectedId ? 'Loading dataset...' : 'Choose or upload a dataset to review.'}</div>}
        {active && <>
          <div className="dq-head">
            <div className="dq-title"><div><h2>{active.name}</h2><span className={`badge ${active.status}`}>{statusLabel[active.status]}</span></div>
              {active.status === 'approved' && <a className="button" href={`/api/datasets/${active.id}/export`} download>Download approved GeoJSON</a>}
              {active.status === 'failed' && <button className="button" disabled={busy} onClick={() => run(() => api(`/datasets/${active.id}/retry`, { method: 'POST' }))}>Retry validation</button>}
            </div>
            {['queued', 'validating'].includes(active.status) && <div role="status"><p>{active.processed_count} of {active.total_count} features processed. Updates arrive automatically.</p><progress value={active.processed_count} max={active.total_count} /></div>}
            {active.failure_message && <div className="notice">{active.failure_message}</div>}
            <RecordStrip records={active.records} total={active.total_count} selectedId={recordId} onSelect={setRecordId} />
            <p className="dq-result"><strong>{active.valid_count} accepted</strong>, <strong className="dq-rejects">{active.invalid_count} rejected</strong>. {validPercent}% of {active.processed_count} processed features passed both the attribute and geometry checks. Required attributes: <code>{active.required_attributes.length ? active.required_attributes.join(', ') : 'none'}</code></p>
          </div>

          <div className="dq-review">
          <div className="dq-map"><h3>Accepted feature preview</h3><p className="muted">Only features that pass every validation check appear on the map.</p>
            {active.valid_count > 0 ? <GeoMap key={`${active.id}-${complete ? 'complete' : 'processing'}`} features={preview} selectedId={recordId} onSelect={feature => setRecordId(typeof feature === 'object' ? feature.id : feature)} {...previewViewport(preview)} /> : <div className="empty">No accepted geometry to preview yet.</div>}
          </div>
          <div className="dq-signoff"><h3>Approval</h3>
            {!complete && <p className="muted">Available once every feature has been checked.</p>}
            {complete && active.status !== 'approved' && <div>
              {session.user.role === 'staff' ? <>
                <p>Approval creates a fixed local snapshot containing <strong>{active.valid_count} valid features</strong>. Rejected features remain visible in this review. Browser storage can be edited or cleared; this is not a protected audit record.</p>
                {active.invalid_count > 0 && <label className="dq-acknowledge"><input type="checkbox" checked={acknowledge} onChange={event => setAcknowledge(event.target.checked)} /><span>I acknowledge that {active.invalid_count} rejected features will be excluded from the approved export.</span></label>}
                <button className="button" disabled={busy || active.valid_count === 0 || (active.invalid_count > 0 && !acknowledge)} onClick={approve}>Approve valid features</button>
              </> : <p className="notice">The staff demo role can approve validated features. You can inspect errors and import a corrected dataset.</p>}
            </div>}
            {active.version && <dl className="dq-version"><div><dt>Version</dt><dd>1</dd></div><div><dt>Features</dt><dd>{active.version.feature_count}</dd></div><div><dt>SHA-256</dt><dd><code>{active.version.digest}</code></dd></div></dl>}
          </div>
          </div>

          <div className="dq-records">
            <div className="dq-title"><h3>Record review</h3><label className="dq-show">Show<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All records</option><option value="invalid">Rejected records</option><option value="valid">Accepted records</option></select></label></div>
            <div className="table-wrap"><table><thead><tr><th>Row</th><th>Asset</th><th>Geometry</th><th>Result</th><th>Validation findings</th></tr></thead><tbody>
              {records.map(record => <tr key={record.id} className={`${record.accepted ? '' : 'rejected'} ${recordId === record.id ? 'selected' : ''}`}><td><button className="text-button" onClick={() => setRecordId(record.id)} aria-label={`Inspect record ${record.ordinal + 1}`}>{record.ordinal + 1}</button></td>
                <td>{displayValue(record.feature?.properties?.asset_id) || '(missing)'}<br /><small>{displayValue(record.feature?.properties?.name)}</small></td><td>{displayValue(record.feature?.geometry?.type) || 'Missing'}</td><td><span className={`badge ${record.accepted ? '' : 'failed'}`}>{record.accepted ? 'Accepted' : 'Rejected'}</span></td>
                <td>{record.validation_errors.length ? record.validation_errors.join('; ') : 'All checks passed'}</td></tr>)}
            </tbody></table></div>
            {!records.length && <p className="empty">No records match this filter.</p>}
            {selectedRecord && <details open><summary>Source GeoJSON, record {selectedRecord.ordinal + 1}</summary><pre>{JSON.stringify(selectedRecord.feature, null, 2)}</pre></details>}
          </div>
        </>}
      </section>
    </div>
  </AppShell>;
}

export default function App() {
  const session = useSession();
  if (session.loading) return <div className="empty">Loading data-quality workspace...</div>;
  if (!session.user) return <Login title="Data quality portal" onLogin={session.login} error={session.error} />;
  // Account changes discard upload contents and in-flight UI state together.
  return <Workspace key={session.user.id} session={session} />;
}
