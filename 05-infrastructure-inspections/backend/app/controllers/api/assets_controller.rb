# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
module Api
  class AssetsController < ApplicationController
    before_action :require_user!

    def index
      render json: { assets: InfrastructureAsset.payloads, source: "Synthetic corridor assets and elevations" }
    end

    def show
      asset = InfrastructureAsset.find(params[:id])
      render json: { asset: asset.payload, inspections: asset.inspections.includes(:author, :resolved_by, inspection_events: :actor).order(created_at: :desc).map(&:payload) }
    end
  end
end
