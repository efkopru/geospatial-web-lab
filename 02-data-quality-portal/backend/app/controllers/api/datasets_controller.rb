# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
module Api
  class DatasetsController < ApplicationController
    before_action :require_user!
    before_action :load_dataset, only: %i[show retry approve export]
    before_action :require_staff!, only: :approve
    rescue_from ArgumentError, with: :render_bad_input

    LIBRARY_LIMIT = 100

    def index
      datasets = accessible.select_summary.includes(:user).order(created_at: :desc).limit(LIBRARY_LIMIT).to_a
      # The library lists the newest datasets. The one the user has open (?selected=id) is listed
      # too when it is older, so reopening an earlier upload keeps it selected.
      selected_id = Integer(params[:selected], exception: false) if params[:selected].is_a?(String)
      if selected_id && datasets.none? { |dataset| dataset.id == selected_id }
        selected = accessible.select_summary.includes(:user).find_by(id: selected_id)
        datasets << selected if selected
      end
      versions = Dataset.version_summaries(datasets.map(&:id))
      render json: { datasets: datasets.map { |dataset| dataset.summary(version: versions[dataset.id]) } }
    end

    def show
      # The browser builds its map preview from the accepted records, so each feature is sent once.
      records = @dataset.dataset_records.order(:ordinal)
      render json: @dataset.summary(version: Dataset.version_summaries([@dataset.id])[@dataset.id]).merge(
        "records" => records.map { |record| record.as_json(only: %i[id ordinal feature accepted validation_errors]) }
      )
    end

    def create
      dataset, created = Dataset.import!(user: current_user, name: params[:name], source_text: params[:source],
                                         required_attributes: params.fetch(:required_attributes, ["asset_id"]))
      # Uploading the same file again also resumes a validation its worker abandoned.
      enqueue(dataset) if created || resume_if_abandoned(dataset)
      render json: { dataset: dataset.summary, duplicate: !created }, status: created ? :created : :ok
    end

    def retry
      @dataset.with_lock do
        unless @dataset.status == "failed" || @dataset.abandoned?
          raise ArgumentError, @dataset.status == "validating" ? "This dataset is still being validated" : "Only failed or abandoned datasets can be retried"
        end
        @dataset.update!(status: "queued", failure_message: nil)
      end
      enqueue(@dataset)
      raise ArgumentError, @dataset.failure_message if @dataset.status == 'failed'
      render json: { dataset: @dataset.summary }
    end

    def approve
      @dataset.approve!(approver: current_user, acknowledge_rejected: params[:acknowledge_rejected] == true)
      @dataset.broadcast_progress
      render json: { dataset: @dataset.reload.summary }
    end

    def export
      version = @dataset.dataset_version
      raise ArgumentError, "Approve the dataset before exporting" unless version
      response.set_header("X-Content-SHA256", version.digest)
      send_data version.export_json, filename: "dataset-#{@dataset.id}-v1.geojson", type: "application/geo+json", disposition: "attachment"
    end

    private

    def resume_if_abandoned(dataset)
      dataset.with_lock { dataset.abandoned? && dataset.update!(status: "queued", failure_message: nil) }
    end

    def enqueue(dataset)
      raise ActiveJob::EnqueueError, 'Validation enqueue was cancelled' unless ValidateDatasetJob.perform_later(dataset.id)
    rescue StandardError => error
      Rails.logger.error("Dataset #{dataset.id} enqueue failed: #{error.class}")
      dataset.with_lock do
        # Redis may accept a job even when its acknowledgment is lost. Preserve
        # validation progress or completion already committed by that worker.
        dataset.update!(status: "failed", failure_message: "The worker queue is unavailable. Retry when the worker is running.") if dataset.status == 'queued'
      end
    end

    def accessible
      current_user.role == "staff" ? Dataset.all : Dataset.where(user: current_user)
    end

    def load_dataset
      # Showing a dataset never needs its stored source; the other actions may.
      scope = action_name == "show" ? accessible.select_summary : accessible
      @dataset = scope.find(params[:id])
    end

    def render_bad_input(error)
      render json: { error: error.message }, status: :unprocessable_entity
    end
  end
end
