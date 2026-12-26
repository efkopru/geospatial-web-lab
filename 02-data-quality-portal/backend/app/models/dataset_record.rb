# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
class DatasetRecord < ApplicationRecord
  self.ignored_columns += ["geom"]
  belongs_to :dataset
  validates :ordinal, uniqueness: { scope: :dataset_id }
end
