// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import React, { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

// The module keeps the state of one page load, so each test imports a fresh copy.
const chromium = new TypeError('Failed to fetch dynamically imported module: http://localhost/assets/mapViewDeps-abc.js');
const MESSAGE = /Some map files did not load/;
const listeners = [];
let files, reload, fetch;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  sessionStorage.clear();
  reload = vi.fn();
  fetch = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('location', { href: 'http://localhost/04-parcel-scenarios/', pathname: '/04-parcel-scenarios/', reload });
  // Earlier copies of the module would otherwise keep listening.
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation((...args) => { listeners.push(args); add(...args); });
  files = await import('../shared/map-files.jsx');
});
afterEach(() => {
  cleanup();
  for (const [type, listener, options] of listeners.splice(0)) window.removeEventListener(type, listener, options);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const openWorkspace = async (load) => {
  const Map = files.lazyMap(load, 'map-loading');
  render(<><p>Request register</p><Suspense fallback="Loading map"><Map /></Suspense></>);
  await wait(0);
};

describe('a map file that fails to load', () => {
  it('keeps the rest of the workspace and offers a reload', async () => {
    await openWorkspace(() => Promise.reject(chromium));
    expect(screen.getByText('Request register')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(MESSAGE);
    fireEvent.click(screen.getByRole('button', { name: 'Reload page' }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('recognizes the message each browser gives, and no other map error', () => {
    for (const message of ['error loading dynamically imported module: http://localhost/a.js', 'Importing a module script failed.', 'Unable to preload CSS for /assets/map.css']) expect(files.reportMissingFile(new Error(message))).toBe(true);
    for (const error of [new Error('WebGL2 is not supported'), new Error('Failed to fetch'), undefined, 'text']) expect(files.reportMissingFile(error)).toBe(false);
  });

  it('shows the message for a failure nothing else handled', async () => {
    render(<files.MissingFiles />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => { window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: new Error('Unrelated') })); });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => { window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: chromium })); });
    expect(screen.getByRole('alert')).toHaveTextContent(MESSAGE);
  });
});

describe('the automatic reload', () => {
  it('reloads an unused page once the site answers', async () => {
    files.reportMissingFile(chromium);
    files.reportMissingFile(chromium);
    await wait(999);
    expect(fetch).not.toHaveBeenCalled();
    await wait(1);
    expect(fetch).toHaveBeenCalledWith('http://localhost/04-parcel-scenarios/', { method: 'HEAD', cache: 'no-store' });
    expect(reload).toHaveBeenCalledOnce();
  });

  it.each([['pointerdown'], ['keydown'], ['input']])('leaves a page alone after %s, even during the wait', async (type) => {
    files.reportMissingFile(chromium);
    await wait(500);
    document.body.dispatchEvent(new Event(type, { bubbles: true }));
    await wait(60000);
    expect(reload).not.toHaveBeenCalled();
  });

  it('keeps the open page when the site cannot be reached', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    files.reportMissingFile(chromium);
    await wait(60000);
    expect(reload).not.toHaveBeenCalled();
  });

  it('stops after two reloads within ten minutes, for each app separately', async () => {
    const failAgain = async () => { vi.resetModules(); files = await import('../shared/map-files.jsx'); files.reportMissingFile(chromium); };
    files.reportMissingFile(chromium);
    await wait(1000);
    expect(reload).toHaveBeenCalledTimes(1);
    await failAgain();
    await wait(4999);
    expect(reload).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(reload).toHaveBeenCalledTimes(2);
    await failAgain();
    await wait(60000);
    expect(reload).toHaveBeenCalledTimes(2);
    location.pathname = '/03-fleet-monitor/';
    await failAgain();
    await wait(1000);
    expect(reload).toHaveBeenCalledTimes(3);
    location.pathname = '/04-parcel-scenarios/';
    await wait(10 * 60 * 1000);
    await failAgain();
    await wait(1000);
    expect(reload).toHaveBeenCalledTimes(4);
  });
});
