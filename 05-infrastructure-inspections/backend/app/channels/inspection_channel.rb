# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class InspectionChannel < ApplicationCable::Channel
  def subscribed
    stream_from "infrastructure_inspections"
    stream_from "infrastructure_profiles_#{current_user.id}"
  end
end
