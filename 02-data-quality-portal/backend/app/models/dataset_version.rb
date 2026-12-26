# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class DatasetVersion < ApplicationRecord
  belongs_to :dataset
  belongs_to :approved_by, class_name: "User"
  def readonly?
    persisted?
  end
end
