# Geospatial Web Lab

By [Esad Kopru](https://www.ekopru.com/), 2026. All rights reserved; any use must [credit the author](LICENSE).

Five full-stack learning applications, each with its own Rails backend, React frontend, PostgreSQL/PostGIS database, API, tests, and Docker Compose configuration. This is a **learning and portfolio project using synthetic application data**. Container builds and startup are verified in CI. The standalone browser editions are published at [https://efkopru.github.io/geospatial-web-lab/](https://efkopru.github.io/geospatial-web-lab/); the full-stack applications are not publicly hosted.

## Applications

| Application | UI / API ports | Main workflow |
| --- | --- | --- |
| [01 Service requests](01-service-requests/README.md) | 5171 / 3101 | Report, assign, resolve; live updates; queued import/export |
| [02 Data quality](02-data-quality-portal/README.md) | 5172 / 3102 | Upload GeoJSON, validate, review, approve immutable export |
| [03 Fleet monitor](03-fleet-monitor/README.md) | 5173 / 3103 | Replay ten simulated vehicles, monitor geofence transitions |
| [04 Parcel scenarios](04-parcel-scenarios/README.md) | 5174 / 3104 | Select parcels, calculate assumptions, compare saved scenarios |
| [05 Infrastructure inspections](05-infrastructure-inspections/README.md) | 5175 / 3105 | Inspect 3D assets, record observations, generate elevation profiles |

## What it covers

- Rails authorizes writes, ActionCable notifications prompt refreshes, and Sidekiq processes imports, exports, validation, replay, and calculations.
- ArcGIS, CesiumJS, and PostGIS: spatial validation, distance/area queries, geofences, 2D feature interaction, and 3D assets.
- A local run on **2026-10-17** recorded 159 backend tests with 1126 assertions, 58 root frontend tests across 13 files, and 71 standalone domain and storage tests plus 10 interface tests; ESLint reported no problems and Brakeman no warnings ([VERIFICATION.md](VERIFICATION.md#profile-recovery-and-documentation-october-17-2026)).

## Quick start

The verified environment uses Node 24 on Windows, with Ruby 3.4.11, PostgreSQL 16/PostGIS 3.4, and Redis 7 in Ubuntu 24.04 WSL. Install prerequisites and backend gems as described in [HOW_TO_USE.md](HOW_TO_USE.md) before this sequence. From PowerShell in this folder:

```powershell
npm ci
$project = (Get-Location).Path
$wslProject = (wsl -d Ubuntu -- wslpath -a "$project").Trim()
wsl -d Ubuntu -u root -- bash "$wslProject/scripts/bootstrap-wsl.sh"
# Explicit first-time demo setup; startup never seeds or resets data.
wsl -d Ubuntu -u root -- bash "$wslProject/scripts/seed-demo.sh"
```

Keep two terminals open:

```powershell
# Terminal 1: migrations, APIs, and workers
wsl -d Ubuntu -u root -- bash "$wslProject/scripts/start-backends.sh"
```

```powershell
# Terminal 2: all five React frontends
node scripts/dev-frontends.mjs
```

Open each frontend at `http://127.0.0.1:PORT`, using its UI port, and sign in with a [learning account](DETAILS.md#local-accounts).

Main checks:

```powershell
npm test
npm run lint
wsl -d Ubuntu -u root -- bash "$wslProject/scripts/test-backends.sh"
```

## Limits

- These implementations demonstrate techniques; they do not establish production scale, uptime, or business impact.
- Parcel formulas and height warnings are planning exercises; interpolated corridor profiles are not measured terrain or engineering surveys. Fleet movement is simulated, with no guaranteed wall-clock delivery rate.
- Full map rendering requires WebGL and external ArcGIS basemap/asset access.
- Successful builds and Compose parsing do not establish deployment readiness. No load-test result, independent security certification, real-world adoption, or business outcome is claimed.

## Data, credits and license

© 2026 Esad Kopru. Original project material is published with [all rights reserved](LICENSE); public source does not grant an additional reuse or redistribution license. Whoever quotes or uses any part of it, with permission or as the law allows, gives this reference:

> Esad Kopru, Geospatial Web Lab, 2026, https://efkopru.github.io/geospatial-web-lab/

The map basemap is an external Esri service. Third-party software, basemaps, and assets retain their own licenses and terms; see the [preserved notices](standalone/THIRD_PARTY_NOTICES.md).

## More detail

[DETAILS.md](DETAILS.md) keeps the complete write-up: architecture, sessions, setup, containers, verification, backup and restore, and portfolio boundaries. See also [HOW_TO_USE.md](HOW_TO_USE.md), [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md), [VERIFICATION.md](VERIFICATION.md), [AUDIT.md](AUDIT.md), [AUDIT_SECOND_PASS.md](AUDIT_SECOND_PASS.md), and [standalone/README.md](standalone/README.md) (browser editions).
