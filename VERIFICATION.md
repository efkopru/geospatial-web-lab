# Verification record

By [Esad Kopru](https://www.ekopru.com/), 2026. All rights reserved; any use must [credit the author](LICENSE).

Checked locally on 2026-09-29. These results describe the implemented applications and observed runtime, not a public deployment.

## Backend tests

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 25 | 182 | Passed |
| Data quality portal | 21 | 133 | Passed |
| Fleet monitor | 20 | 105 | Passed |
| Parcel scenarios | 18 | 101 | Passed |
| Infrastructure inspections | 25 | 169 | Passed |
| Total | 109 | 690 | No failures, errors, or skipped tests |

The complete backend run passed after the audit fixes. Regression coverage includes copied-cookie logout revocation, expiry, independent sessions, WebSocket authorization, notification outages, rejected enqueues, concurrent jobs, stale revisions, malformed payloads, and geodesic profile sampling. Runtime: Ruby 3.2.3, Rails 8.1.4, PostgreSQL 16/PostGIS 3.4, Redis 7, and Sidekiq 7.3.9 in Ubuntu 24.04 WSL. Sidekiq uses connection_pool 2.5.5 because 3.x is incompatible with the chosen Sidekiq scheduler.

## Frontend and browser evidence

- The second audit's complete Playwright run passed all 13 scenarios in 3.2 minutes.
- All 44 frontend tests passed across ten suites. Audit regressions cover CSRF rotation and concurrent recovery, authentication response races, logout errors, stale upload/read/save results, account isolation, inspection drafts, parcel jobs, and map geometry/lifecycle behavior.
- All five Vite production builds passed with React 19.3, ArcGIS Maps SDK 5.1.26, and CesiumJS 1.145.
- Service request browser tests passed reporter creation, staff assignment and resolution, actual ActionCable message delivery to a separate session, reload persistence, malformed import rejection, duplicate import prevention, and background CSV export.
- Data portal browser testing passed clean, mixed, and fully rejected uploads; PostGIS validation; staff approval delivered to another session through WebSockets; byte-level export SHA256 verification; and ownership restrictions.
- Fleet browser testing passed ten-vehicle telemetry, geofence entry events, replay controls, pause stability, and persistence after reload.
- Parcel browser testing passed map-linked table selection, asynchronous server calculation, comparison, downloaded calculation snapshots, persistence, and mobile layout checks.
- Infrastructure browser testing passed real Cesium corridor rendering, asset height controls, reporter observations, staff resolution, actual ActionCable delivery, profile job completion, 71-point GeoJSON export, and mobile layout checks.
- Authentication browser checks verify copied-cookie revocation and explicit CSRF rejection on each app, plus immediate disconnection of an authenticated live subscription after logout.
- The two-tab browser regression verifies logout propagation, account changes, and removal of the prior account's draft without waiting for periodic polling.

Browser tests run against real Rails APIs, PostgreSQL, Redis, and workers. They add timestamped synthetic records to the development databases. React unit tests use mocks only for focused component/request behavior.

The audit corrected a browser-test race that selected an existing completed export before the newly requested report appeared. The test now follows exact import/export IDs from POST responses and retains the CSV content and deduplication assertions.

Visual evidence in ignored `.runtime/`: `parcels-desktop.png`, `parcels-mobile.png`, `portal.png`, `infrastructure-desktop.png`, and `infrastructure-mobile.png`. The rendered maps and 3D scene were visually inspected.

## Deployment and recovery checks

- All five Rails applications passed production eager-load checks, production database queries, and verification of the Sidekiq queue adapter.
- All five Compose configurations passed `docker compose config --quiet`.
- Fresh production migrations passed for all five applications using a restricted database role. They created zero user accounts and left PostGIS owned by the administrator. Temporary validation databases and their role were removed after verification.
- Two Node runtime regressions passed. The shell lifecycle regression passed seed-free startup, exclusive supervisor ownership, termination cleanup, and stale/corrupt PID handling.
- The extended shell regression verifies that stale PID files cannot terminate an unrelated process whose command contains `sidekiq`. A real PostgreSQL regression verified punctuation-containing passwords through all five Compose connection definitions.
- `npm audit --omit=dev` reported zero known production JavaScript dependency vulnerabilities on the audit date.
- All five apps passed HTTP checks: `/up` responds, unknown hosts are rejected for API requests, allowed hosts can fetch session state, and mutation requests without CSRF tokens are rejected.
- Container origins allow both documented loopback names. API, worker, and migrations wait for healthy Redis; API and worker wait for database initialization.
- A service-request database backup restored successfully into a new temporary database. All eight issues present at backup time were restored, record counts matched, and spatial validity queries passed. The successful verification database was removed afterward. The backup excludes the administrator-owned PostGIS reference table data.
- CI configuration parses and includes backend tests, React tests, builds, and real browser workflows. CI and Docker PostgreSQL clients are explicitly version 17 to match the supplied PostGIS 17 container.

## Container verification (October 1, 2026)

The [container workflow](.github/workflows/containers.yml) ran `scripts/container-smoke.sh` for all five projects on GitHub Actions (`ubuntu-24.04`) on October 1, 2026. Every project built its backend and frontend images and started PostGIS, Redis, migrations, the API, the Sidekiq worker and nginx. Each project then passed these checks:

- migrations completed as the restricted application role
- the frontend bundle, `/up` and `/api/session` responded through nginx
- `db:seed` loaded inside the API container
- a Sidekiq process registered in Redis
- the API, worker and web containers ran without restarts

This covers container build and startup on a CI runner. It does not cover a hosted deployment, TLS, or long-running operation.

## Full-stack performance (October 1, 2026)

The [benchmark workflow](.github/workflows/fullstack-benchmark.yml) starts each Compose stack with `scripts/container-smoke.sh` and runs `scripts/fullstack-benchmark.mjs`. The script signs in through nginx as a seeded staff user and measures:

- API latency over sequential requests
- read throughput with 10 concurrent clients
- the time from the request that queues a Sidekiq job until polling shows it finished

Runs used GitHub-hosted `ubuntu-24.04` runners, with every service of one app on a single runner. Data Quality results come from a run made after the fix below. The other apps come from an earlier run on the same day, October 1, 2026.

| App | Operation | Data size | Result |
| --- | --- | --- | --- |
| 01 Civic Works | Create one request | seeded data | median 10.8 ms, p95 112.3 ms (50 requests) |
| 01 Civic Works | Import 500 point features (worker + PostGIS) | growing to ~4,000 requests | median 1.06 s, max 1.95 s (8 jobs) |
| 01 Civic Works | List with 1 km distance filter | 4,056 requests | median 10.4 ms, p95 23.3 ms |
| 01 Civic Works | Concurrent list with distance filter | 4,056 requests | 111.1 requests/s, p95 136.8 ms |
| 01 Civic Works | Generate CSV export (worker) | 4,056 requests | median 0.23 s, max 0.41 s (5 jobs) |
| 02 Data Quality | Upload and validate GeoJSON (worker + PostGIS) | 500 polygons x 16 vertices (329 KB) | median 1.86 s (3 jobs) |
| 02 Data Quality | Upload and validate GeoJSON (worker + PostGIS) | 2,000 polygons x 16 vertices (1.3 MB) | median 7.17 s (3 jobs) |
| 02 Data Quality | Upload and validate GeoJSON (worker + PostGIS) | 2,000 polygons x 64 vertices (4.9 MB) | median 9.92 s (3 jobs) |
| 02 Data Quality | Dataset list | 11 datasets | median 4.6 ms, p95 9.3 ms |
| 02 Data Quality | Dataset detail with records | 2,000 records | median 342.1 ms, p95 444.3 ms |
| 02 Data Quality | Concurrent dataset list | 11 datasets | 183.8 requests/s, p95 71.0 ms |
| 03 Fleet Monitor | Record manual telemetry (PostGIS geofence check) | 10 vehicles | median 13.4 ms, p95 29.2 ms (400 requests) |
| 03 Fleet Monitor | Fleet snapshot | after telemetry | median 12.3 ms, p95 18.1 ms |
| 03 Fleet Monitor | Vehicle history | up to 360 points | median 5.8 ms, p95 10.7 ms |
| 03 Fleet Monitor | Concurrent fleet snapshot | 10 vehicles | 75.5 requests/s, p95 188.1 ms |
| 04 Parcel Scenarios | Save and calculate a scenario (worker + PostGIS area) | 6 parcels | median 0.13 s, max 0.33 s (20 jobs) |
| 04 Parcel Scenarios | Scenario list | 22 scenarios | median 3.8 ms, p95 8.4 ms |
| 04 Parcel Scenarios | Concurrent parcel layer | 24 parcels | 334.2 requests/s, p95 46.8 ms |
| 05 Inspections | Generate corridor profile (worker + PostGIS geography) | 8 assets, 71 samples | median 0.15 s, max 0.65 s (15 jobs) |
| 05 Inspections | Asset register | 8 assets | median 4.4 ms, p95 9.5 ms |
| 05 Inspections | Concurrent asset register | 8 assets | 194.7 requests/s, p95 75.5 ms |

The first run found one defect. The Data Quality dataset list took 140.6 ms for 11 datasets and served only 8.5 requests/s with 10 concurrent clients (p95 1.4 s). It loaded every dataset's source JSONB and each approved version's stored content and export, which can be megabytes each. List and detail reads now select only summary columns, and a regression test checks the SQL they issue. In the second run the same list took 4.6 ms and served 183.8 requests/s.

These are single-runner measurements on synthetic data, without a load balancer, TLS, or production tuning. They show where time goes and catch regressions. They are not capacity guarantees. Validating a large upload is the slowest workflow (about 10 s for 2,000 complex polygons); it runs in the background while the client polls. Action Cable fan-out under many subscribers was not measured.

## Review fixes (October 4, 2026)

Checked locally on the review-fixes branch in the same WSL runtime.

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 31 | 233 | Passed |
| Data quality portal | 28 | 193 | Passed |
| Fleet monitor | 25 | 154 | Passed |
| Parcel scenarios | 24 | 151 | Passed |
| Infrastructure inspections | 30 | 218 | Passed |
| Total | 138 | 949 | No failures, errors, or skipped tests |

- New backend coverage: failed sign-in limits per email and per address, `authenticate_by` rejections, expired-session pruning, and the Sidekiq retry policy of the import, export, validation, and scenario jobs.
- The parcel and inspection domain migrations rolled back to version 1 and migrated again on throwaway databases.
- 50 frontend tests passed across 11 suites, including refetch limits in the data portal, memoized map features in the fleet and parcel apps, and the sign-in form without demo accounts. The standalone editions passed 70 domain and storage tests and 10 interface tests; the built standalone site passed `verify:site` (29 URLs) and `verify:browser` against a local preview. The copied-file check passed 28 comparisons.
- ESLint reported no errors and 21 hook-dependency warnings. Brakeman 8.1.0 reported no warnings for any backend with the end-of-life Ruby check excluded; that check flags the local Ruby 3.2.3, which reached end of life on 2026-03-31. CI and the container images use Ruby 3.4.
- All five Vite builds passed. The inspections entry bundle is 263 KB (82 KB gzipped), down from 4.43 MB (1.21 MB gzipped), because the Cesium viewer now loads in its own chunk.
- `scripts/nginx.conf` was run with nginx 1.24 against the built service-requests frontend: security headers on pages, assets and proxied responses; `no-cache` for `index.html` and client routes; a one-year cache and gzip for hashed assets; and 404 for a missing asset.
- Not run locally: the Playwright scenarios against running services and the container image builds (the Docker engine is unavailable here). The CI and container workflows run both.

## Review follow-ups (October 5, 2026)

- Backend: 142 tests with 964 assertions passed (service requests 31/233, data quality 28/193, fleet 27/159, parcels 25/156, inspections 31/223).
- Fleet replay, measured over 60 frames of the seeded fleet (10 vehicles) in a rolled-back transaction: SQL statements per frame fell from 118 to 70 with 2 geofences and from 201 to 73 with 6. A fingerprint of the resulting telemetry, memberships, events and vehicle positions was identical before and after. Frame time fell from roughly 105–150 ms to 72 ms (2 geofences) and from 160–280 ms to 100 ms (6 geofences); WSL timings vary between runs.
- An asset detail with four inspections now takes 8 queries instead of 14, the same as with one. The scenario list returns the 100 most recent scenarios without parcel snapshots.
- ESLint reports no errors or warnings and now fails on any warning. Root Vitest 50/50, standalone 70 domain and storage tests and 10 interface tests, copied-file check 28/28, all five Vite builds, and the standalone `verify:browser` check passed. The service-request draft reset, map rendering and 3D focus were checked by hand in the built standalone site.
- Compose was left unchanged: the container workflow log shows BuildKit building the backend image once and only exporting the migrate, API and worker tags in parallel (about 1.2 s).

### Follow-up scan correction (October 5, 2026)

The first PR #11 Brakeman scan flagged the batched segment-distance query because it interpolated a joined set of individually quoted SQL values. The query now uses static SQL and one bound JSON parameter with `jsonb_to_recordset`, typed coordinate fields, and explicit input-order sorting. The batching remains one distance query per frame; no scanner rule was suppressed.

The affected fleet domain suite passed locally with 20 tests and 101 assertions, with no failures, errors, or skips. Added regressions cover an empty batch making no query, distances retaining input order, and SQL-like coordinates being rejected as numeric data. The existing query-count and known-speed regression also passed. Full-PR checks are recorded on [PR #11](https://github.com/efkopru/geospatial-web-lab/pull/11).

### Merged state (October 5, 2026)

On `main` at f4eb28b, after PRs #10 and #11 merged, 145 backend tests with 972 assertions passed locally (service requests 31/233, data quality 28/193, fleet 30/167, parcels 25/156, inspections 31/223). Root Vitest passed 50 tests across 11 suites, and `npm run lint` reported no problems. The lint and scan, full-stack (including the Playwright scenarios), standalone, and container workflows all passed on that commit.

## Issue fixes (October 17, 2026)

Fixes for issues #16–#22, checked locally on the issue-fixes branch:

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 34 | 265 | Passed |
| Data quality portal | 34 | 266 | Passed |
| Fleet monitor | 33 | 194 | Passed |
| Parcel scenarios | 25 | 156 | Passed |
| Infrastructure inspections | 31 | 223 | Passed |
| Total | 157 | 1104 | No failures, errors, or skipped tests |

- Root Vitest passed 57 tests across 13 files; the standalone editions passed 71 domain and storage tests and 10 interface tests. The copied-file and runtime-script checks passed 30 tests. ESLint reported no problems, Brakeman no warnings, and all five Vite builds and the standalone build passed. The built standalone site passed `verify:site` and `verify:browser` against a local preview.
- Each new regression test was also run against the code before its fix and failed there.
- Abandoned-work recovery (#17) covers imports left `processing` and validations left `validating` with no session holding the job's advisory lock. It does not detect a job lost from the queue before a worker started it, because that is indistinguishable from one still waiting; a stuck export can be replaced by generating a new report.
- Not run locally: the Playwright scenarios against running services and the container image builds. The CI and container workflows run both.

## Profile recovery and documentation (October 17, 2026)

After the issue fixes merged (#23), inspection profile runs gained the same abandoned-work recovery as imports and validations, and the docs were brought up to date.

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 34 | 265 | Passed |
| Data quality portal | 34 | 266 | Passed |
| Fleet monitor | 33 | 194 | Passed |
| Parcel scenarios | 25 | 156 | Passed |
| Infrastructure inspections | 33 | 245 | Passed |
| Total | 159 | 1126 | No failures, errors, or skipped tests |

- Root Vitest passed 58 tests across 13 files; the standalone editions passed 71 domain and storage tests and 10 interface tests. ESLint reported no problems and Brakeman no warnings.
- The profile-run tests interrupt a run mid-build, resume it through retry and check it completes. They also hold the job's advisory lock from a second database session to confirm a live worker is neither restarted nor processed twice. Both failed against the code before the fix.
- The full-stack CI run on `main` at 97e08fb on October 17, 2026, before this change, passed all 13 Playwright scenarios.

## Storage limits (October 17, 2026)

The full-stack apps gained per-account storage limits that mirror the standalone edition, and HOW_TO_USE gained troubleshooting for stuck scenarios and exports.

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 36 | 280 | Passed |
| Data quality portal | 35 | 277 | Passed |
| Fleet monitor | 33 | 194 | Passed |
| Parcel scenarios | 26 | 162 | Passed |
| Infrastructure inspections | 34 | 249 | Passed |
| Total | 164 | 1162 | No failures, errors, or skipped tests |

- New tests cover the 100-import cap (a known file still reopens its run), keeping the newest 30 export reports without removing unfinished ones or other accounts' reports, the 50 MB stored-source budget per account (re-uploads still reopen, other accounts unaffected), the 1,000-scenario cap and its release after a delete, and keeping the newest 20 completed profile runs without removing failed ones. Each failed against the code before the change.
- Migration 011 (`datasets.source_bytes`) was rolled back and re-applied on the test database with an existing dataset; the backfill recorded its compact JSON size.
- Root Vitest passed 58 tests across 13 files; the standalone editions passed 71 domain and storage tests and 10 interface tests. ESLint reported no problems and Brakeman no warnings; all five builds passed.
- The data quality budget is 50 MB rather than the standalone edition's 10 MB because the full benchmark uploads 19.5 MB of datasets from one account.

## Boundaries

The repository history was rewritten in October 2026 to change the commit author email; file contents are unchanged. Commit hashes in these records refer to the rewritten history.

Docker Desktop's engine failed to start in the original audit environment, so container image builds and runtime execution were **not verified** locally. They were later verified on GitHub Actions; see [Container verification](#container-verification-october-1-2026). The same applications were run and tested directly in WSL. At the time of this local audit, the workspace had not yet been published and remote CI had not run. Subsequent CI results are recorded in [GitHub Actions](https://github.com/efkopru/geospatial-web-lab/actions). No public application hosting was created then. The standalone browser editions were later published as a static demo; see the [standalone verification record](standalone/VERIFICATION.md#public-deployment-october-1-2026). The full-stack applications remain unhosted.

The ArcGIS basemap and SDK asset delivery need internet access. Business records remain in the local application databases. Cesium corridor data and elevations are synthetic, with no terrain-service token required. Browser rendering requires WebGL.

Reproduce checks using the commands in the root [DETAILS.md](DETAILS.md#verification) and project-specific READMEs. Startup migrates existing databases without running demo seeds. Seeding is an explicit separate action. [AUDIT.md](AUDIT.md) lists the corrected defects.

The first audit recorded 94 backend tests, 36 frontend tests, and 12 browser scenarios. The figures above include the [second audit](AUDIT_SECOND_PASS.md). Its parcel concurrency test was additionally verified with the original failing random seed, 4284, after narrowing an overly broad test hook.

## Profile ownership and publication: October 20, 2026

After the storage-limit work in PR #25, app 05 now restricts profile lists, detail, downloads, retries, retention, and Action Cable notifications to the creating account. Staff have no override. Assets and inspection observations remain shared. The standalone adapter follows the selected demo identity, with the existing browser-storage and whole-store-backup limitations preserved.

- Full Rails suites: **171 tests, 1278 assertions**, zero failures/errors. By app: 36/280, 35/277, 33/194, 26/162, and 41/365 tests/assertions.
- Root frontend: **60 tests across 14 files**. Runtime and copied-file checks: **30 passed**. ESLint: zero warnings.
- Standalone: **78 domain/storage/packaging tests and 10 interface tests**. All five full-stack frontend builds and all five standalone builds passed.
- Ownership regressions cover access denial for other accounts (including staff), private success/failure notifications, per-owner retention, identity changes, stale detail responses, existing backup ownership, and preserving unfinished or ownerless records. A separate regression reproduced a retry exceeding the standalone retention limit before the fix.
- The changed full-stack browser scenario now checks another account cannot list, download, retry, or receive notifications for the created profile. Real-service browser execution, container smoke tests, and Brakeman remain CI checks for this change; they were not rerun locally. The local bundle does not provide the Brakeman executable.
- The README, how-to guide, and feature-report PDFs were rebuilt. Text and rendered pages were checked for ownership wording, the rights notice, clipping, and table layout.
- The owner selected **all rights reserved**. `LICENSE` records that choice without changing third-party terms. Six local portfolio handoff images matched their already-tracked source screenshots byte-for-byte; only the duplicate local handoff directory was added to `.gitignore`.

## Security hardening: October 21, 2026

Failed sign-ins are now also limited per email across all client addresses, the apps send a Content-Security-Policy, and the local toolchain moved to Ruby 3.4.

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 38 | 330 | Passed |
| Data quality portal | 37 | 327 | Passed |
| Fleet monitor | 35 | 244 | Passed |
| Parcel scenarios | 28 | 212 | Passed |
| Infrastructure inspections | 43 | 415 | Passed |
| Total | 181 | 1528 | No failures, errors, or skipped tests |

- **Sign-in limit across addresses.** Two new tests in the shared authentication suite, identical in all five apps, failed against the previous controller in service requests. They cover: 30 failures from 30 addresses refusing a correct password from a new browser; a browser that signed in before still signing in and its failures not counting; another account unaffected; the limit lifting after an hour; and a browser being exempt only for the five accounts it signed in to most recently. The two copied-cookie tests now pick the session cookie by name, because sign-in also sets the encrypted remembered-accounts cookie.
- **Content-Security-Policy.** The policy was derived by loading all five standalone builds in Chromium with a strict report-only policy and allowing only what the map libraries need: the ArcGIS hosts and Google Fonts, `blob:` workers, WebAssembly compilation and inline styles. Cesium's bundled Knockout evaluated `(0,eval)("this")` on load and stopped Cesium under the policy; the builds now substitute `globalThis`, and app 05 then loaded with no reports. The only remaining report is ArcGIS calling `Function()` once to test whether eval is allowed, after which it avoids eval.
- **Policy checks.** A new browser test served each full-stack production build with the nginx policy against the WSL backends: all five apps signed in, subscribed to live updates and drew their map or scene with nothing blocked. It failed when the tile host was removed from the policy, and when app 05 was built without the Knockout substitution. The standalone site check confirmed the policy in all five pages, and the standalone browser check passed all five apps on the local preview with one canvas each. A clicked marker in the standalone service-request map selected its request. The copied-file check now fails when the two editions' policies differ.
- **Browser suite.** The complete Playwright run passed all 18 scenarios, the 13 existing ones and the 5 policy checks, against backends on Ruby 3.4. A first run failed the live-update scenarios because Ubuntu's automatic updates restarted Redis in WSL midway and the running APIs' Action Cable listeners did not reconnect; after the backends restarted, every scenario passed.
- **Ruby 3.4.** WSL now runs Ruby 3.4.11, built into `/usr/local` with ruby-build; the Ubuntu Ruby 3.2 package remains installed but is no longer first on `PATH`. The Gemfiles require Ruby 3.4 or newer, and the lockfiles changed only in their recorded Ruby version. Brakeman 8.1.0 ran every check, including the end-of-life Ruby check that CI previously skipped, and reported no warnings in any backend.
- Root Vitest passed 60 tests across 14 files; runtime and copied-file checks passed 31; the standalone editions passed 79 domain, storage and packaging tests and 10 interface tests. ESLint reported no problems, and all five full-stack and all five standalone builds passed.
- Not verified locally: the container smoke test's new header check (no Docker engine) and the GitHub repository security settings, which the owner changes.

## Dependency security updates: October 25, 2026

Dependabot alerts and security updates are now enabled for the repository. Its open alerts covered four packages, all fixed by patch releases. Both lockfiles now use the fixed versions, and `npm audit` reports no known vulnerabilities in either the root workspace or the standalone edition.

| Package | Before | After | Where it is used |
| --- | --- | --- | --- |
| dompurify | 3.4.16 | 3.4.17 | Bundled into app 05 through Cesium, which uses it to sanitize credit and info-panel HTML |
| vite | 8.3.1 | 8.3.3 | Build tool and development server, pinned in all five frontends and the standalone edition |
| vitest, @vitest/mocker | 4.1.11 | 4.1.12 | Test runner; `chai` and `tinyrainbow` moved with it |
| undici | 7.30.0 | 7.30.1 | Comes with jsdom, used only by tests |
| zod | 4.6.5 | 4.6.7 | ESLint React-hooks plugin, used only for linting (alert dismissed automatically) |

- ESLint reported no problems. Root Vitest passed 60 tests across 14 files, runtime and copied-file checks passed 31, and the standalone edition passed 79 domain, storage and packaging tests and 10 interface tests.
- All five full-stack and all five standalone builds passed. Each standalone app page still carries the Content-Security-Policy, and app 05's bundles still contain no Knockout `eval`.
- On the local preview, the standalone site check passed, and the browser check passed all five apps with one canvas each and only ArcGIS's eval test reported.
- The complete Playwright run passed all 18 scenarios against the WSL backends, through the updated Vite development servers and, for the five policy checks, the new production builds.
- No backend gems changed, so the Rails suites and Brakeman were left to CI.

## Live updates after a Redis restart: October 27, 2026

In Rails 8.1, Action Cable's Redis listener retried a lost connection once, immediately, then ended its thread and was never replaced. A Redis restart therefore stopped live updates in every app until the API restarted; this happened during the October 21 browser run. Each failed attempt also discarded the confirmations owed to streams opened while Redis was away. A new initializer, identical in all five backends, keeps the listener retrying with backoff until Redis returns or the server shuts down, and keeps those confirmations. The app refuses to boot if Rails changes the listener methods it relies on.

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 41 | 341 | Passed |
| Data quality portal | 40 | 338 | Passed |
| Fleet monitor | 38 | 255 | Passed |
| Parcel scenarios | 31 | 223 | Passed |
| Infrastructure inspections | 46 | 426 | Passed |
| Total | 196 | 1583 | No failures, errors, or skipped tests |

- Three new tests per backend use a real Redis. They close the listener's subscription connection and refuse reconnection for one or two seconds. Without the initializer, the open-stream test and the new-stream test failed. With only the retry half, the new-stream test still failed: its confirmation was lost. The third test checks that shutting down while Redis is away returns instead of retrying forever.
- End to end on the WSL stack: a staff page in the service-request app stayed open while `service redis-server restart` ran. The API logged the lost connection and then "reconnected to Redis and resubscribed 2 streams". A broadcast to the staff stream reached the page, which still showed "Live updates connected".
- On those backends, still running since the restart, every Playwright scenario passed: 17 in a full run, and the parcels scenario on its own. In that full run, the parcels scenario failed to load a pre-bundled Vite dependency whose version had just changed. The preceding run had ended with app 05's Vite dev server crashing on Windows (exit 0xC0000409). Neither failure involved Action Cable.
- The copied-file check now also covers the initializer and its test.

## Rails security release: November 16, 2026

Rails 8.1.4.1 and Rack 3.2.8 carry security fixes. From November 10, Dependabot reported 37 advisories in each of the five backends (185 alerts) and opened 30 pull requests, each named for one gem in one backend. One update replaces them: all five lockfiles move Rails 8.1.4 to 8.1.4.1, Rack 3.2.7 to 3.2.8, Nokogiri 1.19.4 to 1.19.7, Loofah 2.25.2 to 2.25.3, Crass 1.0.7 to 1.0.8 and rails-html-sanitizer 1.7.1 to 1.7.2. No other gem changed, and the five lockfiles still differ only by the service-request app's `csv` gem.

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 42 | 343 | Passed |
| Data quality portal | 41 | 340 | Passed |
| Fleet monitor | 39 | 257 | Passed |
| Parcel scenarios | 32 | 225 | Passed |
| Infrastructure inspections | 47 | 428 | Passed |
| Total | 201 | 1593 | No failures, errors, or skipped tests |

- **Which advisories reach these apps.** Three do: client address spoofing in `request.remote_ip` (confirmed below), a possible process crash through the channel name of an Action Cable subscribe command (reachable only by signed-in clients here, not reproduced), and unbounded buffering of crafted multipart bodies (nginx limits a request to 12 MB; not reproduced). Active Storage, Action Mailbox, Action Mailer and Action Text are installed by the `rails` gem but `config/application.rb` does not require them: in each backend's test environment none of the four was loaded and no route belonged to them. The critical advisory is in Active Storage.
- **Address spoofing before the update.** Since Rails 8.1.0, `request.remote_ip` preferred a `Forwarded` header to `X-Forwarded-For`, and nginx passed a client's `Forwarded` header through. On Rails 8.1.4, 25 failed sign-ins from one client that each named a different address in `Forwarded` were all checked (the limit is 20 for one address), and so were 8 for one email (the limit is 5). The limit of 30 an hour for one email from all addresses still held.
- **Rails 8.1.4.1 alone is not enough.** It refuses a `Forwarded` header that contradicts `X-Forwarded-For` only when the client's own address is public, and it refuses by raising an unhandled error. A client at a private address, as nginx sees clients on a local network or through Docker's gateway, still had all 22 of 22 failed sign-ins checked.
- **The fix has three layers.** The lockfiles carry the Rails fix. A new initializer, identical in all five backends, has Rack read only the `X-Forwarded-*` headers, so a `Forwarded` header changes nothing; with it, both a public and a private client were refused after 20 failures. nginx removes a client's `Forwarded` header and now appends the client address to `X-Forwarded-For` for `/cable` and `/up` as it did for `/api/`.
- **Tests.** A new test in the shared authentication suite sends 22 failed sign-ins with a different `Forwarded` header each, for a public and for a private client behind a proxy, and expects twenty 401 answers followed by two 429 answers. Without the initializer it fails on Rails 8.1.4.1. The container smoke test now sends six failed sign-ins for one email through nginx with different `Forwarded` headers and expects the sixth to be refused; it runs in CI.
- **nginx.** `scripts/nginx.conf` was run with nginx 1.24 in front of an upstream that echoes the headers it receives. With the previous configuration a client's `Forwarded` header reached the upstream on `/api/`, `/cable` and `/up`; with this one it does not, and `X-Forwarded-For` ends with the address nginx saw on all three.
- Brakeman 8.1.0 reported no warnings for any backend and identified Rails 8.1.4.1. ESLint reported no problems, root Vitest passed 60 tests across 14 files, and the runtime and copied-file checks passed 34, including the new initializer.
- The complete Playwright run passed all 18 scenarios against the WSL backends on Rails 8.1.4.1.
- Not verified locally: the container images and the new smoke-test step, which the container workflow runs.

## Hardening and input handling: November 16, 2026

The second part of the November review: limits on what one client can make the servers log or do, plain answers for malformed input, fewer installed gems, and tighter containers and workflows.

| Project | Tests | Assertions | Result |
| --- | ---: | ---: | --- |
| Service requests | 52 | 548 | Passed |
| Data quality portal | 49 | 403 | Passed |
| Fleet monitor | 49 | 362 | Passed |
| Parcel scenarios | 41 | 286 | Passed |
| Infrastructure inspections | 57 | 563 | Passed |
| Total | 248 | 2162 | No failures, errors, or skipped tests |

- **Request logs.** Rails logs every parameter before any `before_action` runs, and it also nested JSON parameters under the controller's name. A sign-in request with a 1 MB extra parameter therefore added 2 MB to the log, with no sign-in needed. A body over 10 KB is now logged as its size, parameters are no longer nested a second time, and the upload parameters `source` and `geojson` are never logged. The same request against the running WSL stack was logged as `"request body" => "[1000072 bytes not logged]"`.
- **Request size.** nginx now accepts 64 KB per request, 3 MB for a request import and 12 MB for a dataset. With nginx 1.24 and this configuration, a 70 KB body was refused with 413 on `/api/session`, `/api/issues`, `/cable` and the retry and approve routes; `/api/import_runs` accepted 2.5 MB and refused 3.5 MB; `/api/datasets` accepted 11 MB and refused 13 MB. Both upload locations still received the proxy headers. Each Compose service keeps five 10 MB log files.
- **Live updates.** Before, 200 subscribe commands on one connection created 200 subscriptions, each with its own 15-second session check. A connection now holds five. A browser WebSocket to the running stack that sent eight subscribe commands received five confirmations and three rejections; when it then sent a 5 KB message, the server closed it with the reason `message_too_large`.
- **Sign-in.** An address may make 300 sign-in attempts of any kind in 15 minutes, and an account keeps its 20 newest sessions, removing revoked sessions before active ones.
- **Write limits.** One account may create 120 service requests, or record 60 observations, in ten minutes. Each test creates that many, expects the next to be refused with 429, confirms another account is not limited, and creates one more after eleven minutes.
- **Malformed input before these changes.** A NUL character answered HTTP 500 in a request's title or description, an import, a scenario name, the parcel district filter and an observation's notes. The fleet app returned Ruby error text such as `undefined method 'map' for an instance of String`. The data quality app stored a dataset name that was not text as its Ruby inspect text. The request list reported a distance-filter error for other malformed filters, and the parcel list answered 500 for a district that was not text. All of these now answer 422 with a plain message and store nothing.
- **Asset list.** The inspection app counted open observations by loading every observation of every asset. It now reads the counts in one grouped query; a test asserts that listing assets and creating a profile run select no observation rows.
- **Unused Rails frameworks.** Each Gemfile lists `railties`, `activerecord`, `actionpack`, `actioncable` and `activejob` instead of `rails`. The lockfiles lose 14 gems, including Active Storage, Action Mailbox, Action Mailer and Action Text; no remaining gem changed version. All five apps passed the production eager-load and boot check, and Brakeman still identifies Rails 8.1.4.1.
- **Containers.** Every service runs with `no-new-privileges`. The Rails services drop all Linux capabilities, and nginx keeps four. nginx no longer reports its version: the local run answered `Server: nginx`. The web image uses `nginx:1.30-alpine` instead of the moving `nginx:alpine` tag. `docker compose config` accepted all five files.
- **Workflows and Dependabot.** The container and standalone workflows ran twice for each pull request push; a push now runs them only on `main`. All 22 action references are pinned to commits, each checked against its version tag through the GitHub API. `.github/dependabot.yml` asks for grouped security updates and monthly grouped updates of the pinned actions.
- **New tests against the previous code.** Each backend gains seven shared tests; against the previous code five failed and two raised errors. The twelve tests specific to one app all failed or raised errors against the previous application code.
- The complete Playwright run passed all 18 scenarios against the WSL backends. Brakeman 8.1.0 reported no warnings. ESLint reported no problems; root Vitest passed 60 tests across 14 files; the runtime and copied-file checks passed 36; the standalone editions passed 79 domain, storage and packaging tests and 10 interface tests; the backend supervisor shell test passed.
- PDF footers now show the day each PDF was built instead of a fixed edition date; the README, HOW_TO_USE and PROJECT_SUMMARY PDFs were rebuilt.
- Not verified locally: the container images with the new privilege limits, the new smoke-test steps, the pinned actions in the publishing workflow, and how Dependabot applies the new configuration. The container workflow covers the first two on the pull request.
- First container run on GitHub Actions: the data quality, fleet, parcel and inspection stacks passed with the new privilege limits, log rotation and request-size checks. The service-request stack failed in the smoke test itself: its 200 KB probe of the import route was not valid JSON, Rails quoted 32 characters of it in a parse error, and the step's search of the API log found them. The probe now sends valid JSON; in the test environment the log then held the body's size and none of its content.

## README summary: December 10, 2026

- The README now gives a short summary, and DETAILS.md keeps the previous README text. The README and PROJECT_SUMMARY PDFs were rebuilt; their extracted text matched the Markdown sources word for word. HOW_TO_USE.pdf, whose source did not change, keeps its November 16 build.

## PDF edition of DETAILS.md: December 11, 2026

- The documentation builder now also builds DETAILS.pdf, so the complete write-up has a PDF edition again, and the README PDF is now subtitled "Summary and quick start". The README and PROJECT_SUMMARY PDFs were rebuilt because their links to DETAILS.md now open DETAILS.pdf.
- Extracted text and link targets were compared with the earlier builds. DETAILS.pdf matched the November 29 README.pdf, the last PDF of the full write-up, apart from its title, page headers and footers, opening sentence and Documentation table, and the rebuild sentence, which now counts four PDFs. The README and PROJECT_SUMMARY PDFs differed from their December 10 builds only in those links, the README subtitle and the build date. HOW_TO_USE.pdf, rebuilt for the comparison, differed only in its build date and keeps its November 16 build. FEATURE_REPORT.pdf does not use the builder's document list and was not rebuilt.
