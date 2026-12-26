// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
export default defineConfig({
 resolve:{alias:[{find:'@geo/shared/map-files.jsx',replacement:fileURLToPath(new URL('./shared/map-files.jsx',import.meta.url))},{find:/^@geo\/shared$/,replacement:fileURLToPath(new URL('./shared/index.jsx',import.meta.url))}]},
 test:{environment:'jsdom',include:['tests/**/*.test.jsx'],setupFiles:['./tests/ui-setup.js']}
});
