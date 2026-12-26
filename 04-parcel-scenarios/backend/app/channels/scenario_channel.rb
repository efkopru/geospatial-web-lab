# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class ScenarioChannel < ApplicationCable::Channel
 def subscribed
  stream_from "scenarios_#{current_user.id}"
 end
end
