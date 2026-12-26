# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class TelemetryPoint < ApplicationRecord
  belongs_to :vehicle
end
