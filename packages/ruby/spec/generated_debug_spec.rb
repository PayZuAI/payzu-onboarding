# frozen_string_literal: true

require 'stringio'

RSpec.describe PayZuOnboardingGenerated::OAuthApi do
  let(:output) { StringIO.new }
  let(:config) do
    PayZuOnboardingGenerated::Configuration.new do |settings|
      settings.host = 'api.test'
      settings.logger = Logger.new(output)
      settings.logger.formatter = proc { |_, _, _, message| "#{message}\n" }
    end
  end
  let(:client) { PayZuOnboardingGenerated::ApiClient.new(config) }
  let(:api) { described_class.new(client) }
  let(:exchange) { stub_request(:post, "#{Fixtures::BASE_URL}/oauth/token") }
  let(:request) { { subject_token: 'private-request' } }

  def expect_summary(status)
    expect(output.string).to match(/\Aoperation=OAuthApi\.exchange_token status=#{status} durationMs=\d+\n\z/)
  end

  it 'não registra nada por padrão' do
    exchange.to_return(Fixtures.json(200, Fixtures.token_answer))
    api.exchange_token(request)
    expect(output.string).to be_empty
  end

  it 'registra só um resumo da troca sem tokens ou cabeçalhos' do
    config.debugging = true
    exchange.to_return(Fixtures.json(200, Fixtures.token_answer('private-response')))
    token = api.exchange_token(request, header_params: { 'Authorization' => 'Bearer private-header' })
    expect(token.access_token).to eq('private-response')
    expect_summary(200)
  end

  it 'preserva o erro HTTP sem imprimir o corpo' do
    config.debugging = true
    exchange.to_return(Fixtures.json(400, { error: 'invalid_grant', error_description: 'private' }))
    expect { api.exchange_token(request) }.to raise_error(PayZuOnboardingGenerated::ApiError) do |error|
      expect(error.code).to eq(400)
    end
    expect_summary(400)
  end

  it 'não imprime uma operação livre nem o caminho na chamada direta' do
    config.debugging = true
    stub_request(:get, "#{Fixtures::BASE_URL}/private-path").to_return(status: 204)
    client.call_api(:GET, '/private-path', operation: :'private-operation', header_params: {}, auth_names: [])
    expect(output.string).to match(/\Aoperation=unknown status=204 durationMs=\d+\n\z/)
  end

  it 'não inventa status no timeout' do
    config.debugging = true
    exchange.to_timeout
    expect { api.exchange_token(request) }.to raise_error(PayZuOnboardingGenerated::ApiError)
    expect_summary('unknown')
  end
end
