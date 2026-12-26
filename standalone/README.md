# Geospatial Web Lab: standalone browser editions

By [Esad Kopru](https://www.ekopru.com/), 2026. All rights reserved; any use must [credit the author](../LICENSE).

Five separate browser applications preserve the original interfaces and useful workflows while replacing Rails APIs, PostGIS databases, Redis, Sidekiq and Action Cable with local JavaScript and browser storage. The original full-stack projects remain in their existing repository folders and are unchanged by these additions.

These editions use synthetic data. They are suitable for interactive demonstrations and learning. A public copy runs at [https://efkopru.github.io/geospatial-web-lab/](https://efkopru.github.io/geospatial-web-lab/). They are not operational systems, authenticated multi-user applications or exact replacements for the original spatial engines. Read [COMPARISON.md](COMPARISON.md) for the feature and architecture differences.

## Requirements

- Node.js 22.12 or later and npm. Node 24 is the development reference version.
- A modern Chrome or Edge browser, with JavaScript, IndexedDB and WebGL enabled.
- Open through `http://127.0.0.1`, `http://localhost` or HTTPS. Opening an HTML file directly with a `file:` URL is unsupported.
- Fleet playback requires the Web Locks API to prevent competing replay timers across tabs. Unsupported coordination disables playback rather than running duplicate simulations.
- Internet access is required for ArcGIS SDK resources and basemaps used by the 2D maps. Local data and calculations do not require a Rails server. The suite does not promise fully offline maps.

The infrastructure scene uses bundled Cesium resources, synthetic surfaces and ellipsoid terrain. It requires WebGL but no terrain-service access token. SHA-256 approval in the data-quality app requires a secure browser context, provided by localhost or HTTPS.

## Install and start

From the repository root, enter `standalone` before running npm commands:

```powershell
cd standalone
npm ci
npm run dev
```

`npm run dev` starts all five standalone applications plus the [comparison gallery on port 5270](http://127.0.0.1:5270/). In development, each gallery card redirects to the corresponding app on ports 5271 through 5275. Keep the terminal open. Ctrl+C stops the launcher and its child processes.

| Application | Standalone URL | Start one standalone app | Original full-stack UI |
| --- | --- | --- | --- |
| [Civic Works service requests](01-service-requests/README.md) | [127.0.0.1:5271](http://127.0.0.1:5271/) | `npm run dev:1` | [127.0.0.1:5171](http://127.0.0.1:5171/) |
| [Data quality portal](02-data-quality-portal/README.md) | [127.0.0.1:5272](http://127.0.0.1:5272/) | `npm run dev:2` | [127.0.0.1:5172](http://127.0.0.1:5172/) |
| [Fleet monitor](03-fleet-monitor/README.md) | [127.0.0.1:5273](http://127.0.0.1:5273/) | `npm run dev:3` | [127.0.0.1:5173](http://127.0.0.1:5173/) |
| [Parcel scenarios](04-parcel-scenarios/README.md) | [127.0.0.1:5274](http://127.0.0.1:5274/) | `npm run dev:4` | [127.0.0.1:5174](http://127.0.0.1:5174/) |
| [Infrastructure inspections](05-infrastructure-inspections/README.md) | [127.0.0.1:5275](http://127.0.0.1:5275/) | `npm run dev:5` | [127.0.0.1:5175](http://127.0.0.1:5175/) |

The individual `dev:1` through `dev:5` commands start only the selected app, without a gallery server. Use either the combined launcher or the individual launchers for a given port. Running both on the same port produces a port conflict. The original apps are started separately using the [full-stack instructions](../HOW_TO_USE.md). A standalone app's **Open full-stack version** link does not start Rails or its frontend.

## Use local data and simulated roles

Each app starts with its own synthetic dataset and a staff demo identity. The **Demo role** selector switches between Alex Morgan (staff), Jordan Lee (reporter) and Casey Rivera (staff). **Leave demo** opens the role-selection screen. No password is needed.

Role checks demonstrate the original workflow: reporters have restricted request/dataset views, staff can approve or resolve records, and parcel scenarios belong to the selected demo identity. These are local application checks, not authentication or protection against someone controlling the browser.

Each application uses a separate IndexedDB database. Collections are stored one record per entry and a change writes only what it touched, so saves stay fast as data grows; opening an app reads all of its stored data. Changes persist across reloads on the same browser profile and origin. `localhost`, `127.0.0.1`, different ports and a hosted site are different origins, so they have separate data. An app running in development and the same app inside the built gallery can therefore show different local records. Data is not synchronized with the full-stack databases or other devices.

**Export local backup** downloads the current app's stored state as JSON. **Restore local backup** reads such a file and, after confirmation, replaces only that app's local data with the backup's state. A restore accepts only a backup that meets all of these conditions:

- exported by the same app
- uses the current backup version
- has the expected top-level structure
- each record of a seeded record type has the fields the app reads, with the expected value types
- the file is at most 120 MB

Rejected files leave local data unchanged. A restore replaces the whole local dataset; it does not merge records. Other open tabs of the app receive the restored state. A restored Fleet Monitor replay starts paused. The backup controls are disabled while a restore or reset is running. Backups are written as compact JSON. Indented backups from earlier exports can still be restored. App-specific GeoJSON, JSON and CSV export buttons produce the workflow outputs described in each app's README.

**Reset demo data** asks for confirmation and then replaces only that standalone app's data with its initial synthetic dataset. It leaves the other standalone apps and the original full-stack databases unchanged. Browser site-data clearing, private browsing and storage eviction can also remove records.

Local subscribers update after successful writes; compatible tabs share changes through browser mechanisms. There is no authenticated WebSocket connection or server event stream. Fleet replay runs in one coordinated browser tab. Closing the processing tab pauses replay on leadership handover; returning later requires an explicit start. Closing the browser stops all browser processing.

## Build and preview

From `standalone`:

```powershell
npm run build
npm run preview
```

The build creates each application's `dist` directory and assembles a comparison gallery in `standalone/dist`:

```text
standalone/dist/
  index.html
  .nojekyll
  01-service-requests/
  02-data-quality-portal/
  03-fleet-monitor/
  04-parcel-scenarios/
  05-infrastructure-inspections/
```

`npm run preview` starts the built gallery on port 5270 and serves the five individual production builds on ports 5271 through 5275. Stop development servers first. Preview requires a completed build. The built gallery serves apps under its own subdirectories, such as `http://127.0.0.1:5270/04-parcel-scenarios/`; it does not redirect them to their individual ports. Gallery data on origin 5270 is separate from data on each app's individual port.

To serve only the assembled gallery and its built app subdirectories, without the five individual preview servers, run:

```powershell
node scripts/serve.mjs preview
```

Open [the local gallery](http://127.0.0.1:5270/). Use either this gallery-only command or the combined preview launcher, because both use port 5270. Servers bind to `127.0.0.1`. Relative build paths let the gallery and its app subdirectories be served together by static hosting. Building static files does not publish them or establish a GitHub Pages deployment.

## Publishing a static demo

The demo is published at [https://efkopru.github.io/geospatial-web-lab/](https://efkopru.github.io/geospatial-web-lab/). The manual [Publish standalone demo](../.github/workflows/standalone-pages.yml) workflow publishes it. It tests and builds the suite, checks the built gallery through the local preview server, uploads `standalone/dist` to GitHub Pages and checks the deployed URL. Then it runs the [browser check](../.github/workflows/standalone-browser-check.yml) against the live site. Start it from the Actions tab after standalone changes; it does not run on every push, because publishing replaces the public site. Before the first run, set **Settings > Pages > Build and deployment > Source** to **GitHub Actions**. Making a repository public does not turn Pages on, and "Deploy from a branch" must not be used: GitHub's branch build would replace the demo with a Jekyll rendering of the repository. The workflow stops with an error if the source is not GitHub Actions.

`npm run verify:site -- <url>` checks any served copy of the build, local or hosted. It confirms that the gallery links all five apps, that each app page carries the Content-Security-Policy, and that each app's scripts, styles, icon and third-party notices are served with the expected content types. It also checks the Cesium assets for app 05 and the license copies at the gallery root. A host that answers missing files with its HTML page fails the check. The script does not open a browser. On a public host, the gallery and app shells hide the links to the local full-stack apps.

`npm run verify:browser -- <url>` opens the served site in Chromium (run `npx playwright install chromium` once). On a public host it checks that the gallery and every app hide the local full-stack links. In each of the five apps it then:

- waits for browser storage to load
- downloads a backup and checks it belongs to that app
- changes the first record's name or title in the backup and restores it through the UI
- reloads the page and confirms that the change and a higher stored revision were kept
- waits up to 45 seconds for the map or scene, or its error, to stay on screen for three seconds, so the libraries, data and tiles load while it watches and an app that lost a map file has time to reload itself
- fails if the app still reports missing map files after that
- fails on any other uncaught page error, except WebGL availability and a lost map file that a later page load recovered from
- fails on anything the Content-Security-Policy blocked, except ArcGIS's test of whether eval is allowed

It also reports how many map or scene canvases each app drew and how many policy reports it excused. ArcGIS map rendering depends on network access to Esri services, so rendering is reported, not enforced. When a page loses a map file, or an app fails the check on an uncaught error, the log lists up to 12 failed requests with their HTTP status, the response headers that identify the server and its cache, or the network error. The browser check uses a fresh browser profile and never changes the published files.

The map libraries load in hundreds of small files. If one fails, the rest of the app keeps working and the map frame shows a message with a **Reload page** button. Chromium does not request a failed file again within the same page, so a page that has not been clicked or typed in also reloads itself, at most twice in ten minutes and only if the site answers. `shared/map-files.jsx` holds this logic, and the full-stack apps use the same file.

Built app pages carry a Content-Security-Policy as their first `<meta>` element, because GitHub Pages cannot send response headers. It is the policy nginx sends for the full-stack apps (`scripts/content-security-policy.mjs` explains each source), except that a `<meta>` policy cannot forbid framing, so other sites can still frame the published pages. Development servers send no policy, and the gallery page, which holds no data, has none.

`node scripts/benchmark.mjs` measures the local adapters at their storage limits; the latest results are in [VERIFICATION.md](VERIFICATION.md#performance-baseline-october-1-2026).

Generated `dist`, dependency directories and local output are excluded by this suite's `.gitignore`. Commit source and lockfiles; rebuild static files when preparing a deployment. [Third-party notices](THIRD_PARTY_NOTICES.md) and license copies are included with the app builds and assembled gallery. The gallery, every app's footer and every map name the author; keep them in any copy you may make.

## Verification commands

```powershell
npm test
npm run test:ui
npm run build
npm run verify:site -- http://127.0.0.1:5270/      # while node scripts/serve.mjs preview is running
npm run verify:browser -- http://127.0.0.1:5270/   # same server; local hosts keep the full-stack links
```

Domain and shared-runtime tests cover calculations, validation, simulated permissions, persistence behavior and replay coordination. Interface tests and production builds cover different concerns; none substitutes for browser inspection of WebGL rendering and actual workflows. If a restricted Windows shell prevents Node's test runner from spawning subprocesses, use `node --test --test-isolation=none tests/*.test.js` for the Node test suite.

Read [VERIFICATION.md](VERIFICATION.md) for dated check results and screenshots. This setup guide does not claim that every browser workflow, hosted deployment, offline behavior or container configuration has been verified. Keep recorded verification evidence separate from the application capabilities and commands documented here.
