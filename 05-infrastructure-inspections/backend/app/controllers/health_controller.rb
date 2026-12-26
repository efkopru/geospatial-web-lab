# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class HealthController < ActionController::Base
 def show
  ActiveRecord::Base.connection.execute("SELECT 1")
  render json: {status: "ok", application: "infrastructure-inspections"}
 end
end
