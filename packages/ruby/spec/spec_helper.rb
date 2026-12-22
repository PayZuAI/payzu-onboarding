# frozen_string_literal: true

require 'webmock/rspec'
require 'payzu/onboarding'

WebMock.disable_net_connect!

module Fixtures
  BASE_URL = 'https://api.test'

  def self.summary
    {
      id: 'prop_1', clientCode: 'erp:1', type: 'COMPANY', taxId: '12345678000195', contact: '5511999990000',
      status: 'IN_ANALYSIS', delivery: 'LINK', expiresAt: '2026-10-23T18:40:12.000Z',
      submittedAt: '2026-10-16T18:51:03.000Z', decidedAt: nil, version: 3,
      createdAt: '2026-10-16T18:40:12.000Z', updatedAt: '2026-10-16T18:52:41.000Z'
    }
  end

  def self.detail
    summary.merge(metadata: nil, contactVerifiedAt: '2026-10-16T18:40:12.000Z', steps: [], documents: [])
  end

  def self.face
    { id: 'face_1', external_id: 'login-1', status: 'approved', tax_id: '52998224725', rejection_reason: nil,
      finished_at: '2026-12-16T14:02:41.000Z' }
  end

  def self.journey
    {
      proposalId: 'prop_1', status: 'IN_PROGRESS', currentStep: 'MEMBERS',
      steps: [{ step: 'MEMBERS', type: 'MEMBERS', position: 3, status: 'IN_PROGRESS',
                startedAt: '2026-10-16T18:52:41.000Z', completedAt: nil }]
    }
  end

  def self.token_answer(token = 'api-token', expires_in: 900)
    answer = { access_token: token, issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
               token_type: 'Bearer', scope: 'proposals:read proposals:write' }
    expires_in.nil? ? answer : answer.merge(expires_in: expires_in)
  end

  def self.json(status, body)
    { status: status, body: JSON.generate(body),
      headers: { 'Content-Type' => status >= 400 ? 'application/problem+json' : 'application/json' } }
  end
end

RSpec.configure do |config|
  config.disable_monkey_patching!
  config.expect_with(:rspec) { |expectations| expectations.syntax = :expect }
end
