# frozen_string_literal: true

require 'payzu_onboarding_generated'
require_relative 'onboarding/version'
require_relative 'onboarding/error'
require_relative 'onboarding/google_id_tokens'
require_relative 'onboarding/token_exchange'
require_relative 'onboarding/auth'
require_relative 'onboarding/contract'
require_relative 'onboarding/resource'
require_relative 'onboarding/proposals'
require_relative 'onboarding/face_authentications'
require_relative 'onboarding/settings'
require_relative 'onboarding/callbacks'
require_relative 'onboarding/account_opening'

# SDK de backend da abertura de conta PayZu.
module PayZu
  module Onboarding
  end
end
