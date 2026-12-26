# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class ReplayChannel < ApplicationCable::Channel
  def subscribed
    stream_from "fleet_replay"
  end
end
