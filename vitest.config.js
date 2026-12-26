// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import {defineConfig} from 'vitest/config';
export default defineConfig({test:{environment:'jsdom',include:['tests/**/*.test.jsx'],setupFiles:['./tests/setup.js']}});
