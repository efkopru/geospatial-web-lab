# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class DatasetChannel < ApplicationCable::Channel
  def subscribed
    stream_for current_user
    stream_from "dataset_staff" if current_user.role == "staff"
  end
end
