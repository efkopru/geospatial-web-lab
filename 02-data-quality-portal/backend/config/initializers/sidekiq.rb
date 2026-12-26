# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
Sidekiq.configure_server { |c| c.redis = {url: ENV.fetch("REDIS_URL", "redis://127.0.0.1:6379/1")} }
Sidekiq.configure_client { |c| c.redis = {url: ENV.fetch("REDIS_URL", "redis://127.0.0.1:6379/1")} }
