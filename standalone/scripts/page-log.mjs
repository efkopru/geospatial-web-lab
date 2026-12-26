// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
// Records which requests a page lost, so that a failure on a remote host can be diagnosed from the
// log alone. The browser names only the module that was imported; the file that actually failed can
// be any file that module depends on.
const REPORTED_HEADERS = ['content-type', 'cache-control', 'retry-after', 'age', 'x-cache', 'x-served-by', 'x-github-request-id'];
const LIMIT = 12;

export function recordPage(page, { now = Date.now } = {}) {
  const started = now(), requests = [], errors = [], consoleErrors = [];
  const loadOf = new WeakMap(), answered = new WeakSet();
  let load = 0;
  const note = (request, reason) => requests.push({ load: loadOf.get(request) ?? load, at: now() - started, type: request.resourceType(), url: request.url(), reason });

  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) load++;
    loadOf.set(request, load);
  });
  page.on('requestfailed', request => {
    // Chromium also cancels a script whose response was an error, which is already recorded.
    if (answered.has(request)) return;
    const reason = request.failure()?.errorText || 'failed';
    // Leaving a page cancels its requests, and ArcGIS cancels tiles it no longer needs.
    if (/ERR_ABORTED/.test(reason) && (request.resourceType() !== 'script' || loadOf.get(request) < load)) return;
    note(request, reason);
  });
  page.on('response', response => {
    const request = response.request(), headers = response.headers();
    // A module served with another content type, such as an HTML error page, fails like a missing one.
    const wrongType = request.resourceType() === 'script' && response.status() === 200 && !/javascript/.test(headers['content-type'] || '');
    if (response.status() < 400 && !wrongType) return;
    answered.add(request);
    const shown = REPORTED_HEADERS.filter(name => headers[name]).map(name => `${name}: ${headers[name]}`).join(', ');
    note(request, `HTTP ${response.status()}${shown ? ` (${shown})` : ''}`);
  });
  page.on('pageerror', error => errors.push({ load, at: now() - started, message: error.message }));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 200)); });

  return {
    errors, requests, consoleErrors,
    get load() { return load; },
    // Scripts first: they decide whether a map can start.
    lostRequests() {
      if (!requests.length) return ['no failed request was recorded'];
      const ordered = [...requests].sort((a, b) => (b.type === 'script') - (a.type === 'script') || a.at - b.at);
      const lines = ordered.slice(0, LIMIT).map(item => `page load ${item.load}, ${(item.at / 1000).toFixed(1)} s: ${item.type} ${item.url.slice(0, 200)}: ${item.reason}`);
      if (ordered.length > LIMIT) lines.push(`and ${ordered.length - LIMIT} more`);
      return lines;
    }
  };
}

// The apps recover from a module that failed to load by reloading the page, so that error counts as
// recovered when a later page load drew the map. Every other uncaught error stays a failure, except
// WebGL availability, which depends on the machine running the check.
const MISSING_FILE = /dynamically imported module|importing a module script failed|unable to preload css/i;
export function sortErrors(errors, { load, drawn }) {
  const relevant = errors.filter(error => !/webgl/i.test(error.message));
  const recovered = relevant.filter(error => drawn && error.load < load && MISSING_FILE.test(error.message));
  return { recovered, failed: relevant.filter(error => !recovered.includes(error)) };
}
