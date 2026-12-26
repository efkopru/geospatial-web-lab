// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({plugins:[react()],server:{proxy:{'/api':{target:'http://127.0.0.1:3103',changeOrigin:false},'/up':{target:'http://127.0.0.1:3103',changeOrigin:false},'/cable':{target:'ws://127.0.0.1:3103',ws:true,changeOrigin:false}}},build:{chunkSizeWarningLimit:2000}});
