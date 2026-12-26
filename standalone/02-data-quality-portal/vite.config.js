// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import {fileURLToPath} from 'node:url';
import {standaloneConfig} from '../vite.shared.js';
export default standaloneConfig(fileURLToPath(new URL('.',import.meta.url)),{port:5272,cesium:false});
