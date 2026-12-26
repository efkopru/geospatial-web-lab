# Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
require 'digest'
class LoginSession < ApplicationRecord
  belongs_to :user
  scope :active, -> { where(revoked_at: nil).where('expires_at > ?', Time.current) }
  # An account keeps this many sessions, so repeated sign-ins cannot fill the table. Signing in
  # beyond it removes revoked sessions first, then signs out the browsers that signed in longest ago.
  MAX_PER_USER = 20

  def self.issue!(user)
    # Expired rows can never authenticate again, so each sign-in clears them out. Revoked
    # rows are kept until they expire.
    where('expires_at <= ?', Time.current).delete_all
    token = SecureRandom.hex(32)
    record = create!(user: user, token_digest: Digest::SHA256.hexdigest(token), expires_at: 24.hours.from_now)
    where(id: where(user: user).order(Arel.sql('revoked_at IS NOT NULL'), id: :desc).offset(MAX_PER_USER).select(:id)).delete_all
    [record, token]
  end

  def self.authenticate(token)
    return unless token.is_a?(String) && token.match?(/\A[0-9a-f]{64}\z/)
    active.includes(:user).find_by(token_digest: Digest::SHA256.hexdigest(token))
  end

  def revoke!
    update!(revoked_at: Time.current)
    begin
      ActionCable.server.remote_connections.where(current_user: user, login_session_id: id).disconnect(reconnect: false)
    rescue StandardError => e
    # Revocation is durable even when the immediate socket notification is unavailable.
      Rails.logger.warn("Session disconnect notification unavailable: #{e.class}")
    end
  end
end
