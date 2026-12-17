# frozen_string_literal: true

RSpec.describe PayZu::Onboarding::TokenExchange do
  let(:now) { [0.0] }
  let(:http) { Faraday.new(url: Fixtures::BASE_URL) }

  def exchange(scopes: [])
    described_class.new(http: http, audience: 'tenant-a', id_token: -> { 'google-id-token' }, scopes: scopes,
                        clock: -> { now.first })
  end

  def stub_answers(*answers)
    stub_request(:post, "#{Fixtures::BASE_URL}/oauth/token")
      .to_return(*answers.map { |answer| Fixtures.json(200, answer) })
  end

  it 'guarda o token e renova um minuto antes de vencer' do
    stub = stub_answers(Fixtures.token_answer('t1'), Fixtures.token_answer('t2'))
    tokens = exchange
    first = tokens.token
    now[0] = 839.0
    cached = tokens.token
    now[0] = 841.0
    renewed = tokens.token
    expect([first, cached, renewed]).to eq(%w[t1 t1 t2])
    expect(stub).to have_been_requested.twice
  end

  it 'expires_in zero renova na próxima chamada e ausente vale o padrão' do
    stub_answers(Fixtures.token_answer('t1', expires_in: 0), Fixtures.token_answer('t2', expires_in: nil),
                 Fixtures.token_answer('t3'))
    tokens = exchange
    first = tokens.token
    second = tokens.token
    now[0] = 839.0
    expect([first, second, tokens.token]).to eq(%w[t1 t2 t2])
  end

  it 'chamadas juntas fazem uma troca só' do
    stub = stub_request(:post, "#{Fixtures::BASE_URL}/oauth/token").to_return do
      sleep 0.2
      Fixtures.json(200, Fixtures.token_answer)
    end
    tokens = exchange
    values = Array.new(5) { Thread.new { tokens.token } }.map(&:value)
    expect(values.uniq).to eq(['api-token'])
    expect(stub).to have_been_requested.once
  end

  it 'escopos vão na troca' do
    stub = stub_request(:post, "#{Fixtures::BASE_URL}/oauth/token")
           .with(body: { grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
                         subject_token_type: 'urn:ietf:params:oauth:token-type:id_token',
                         subject_token: 'google-id-token', audience: 'tenant-a',
                         scope: 'proposals:read proposals:write' })
           .to_return(Fixtures.json(200, Fixtures.token_answer))
    exchange(scopes: %w[proposals:read proposals:write]).token
    expect(stub).to have_been_requested
  end

  it 'recusa da troca vira erro de autenticação' do
    stub_request(:post, "#{Fixtures::BASE_URL}/oauth/token")
      .to_return(Fixtures.json(400, { error: 'invalid_grant', error_description: 'grant revogado' }))
    expect { exchange.token }.to raise_error(PayZu::Onboarding::Error) { |error|
      expect([error.kind, error.status, error.code]).to eq([:auth, 400, 'invalid_grant'])
    }
  end

  it 'troca que não chega à API é erro de rede' do
    stub_request(:post, "#{Fixtures::BASE_URL}/oauth/token").to_raise(Faraday::ConnectionFailed)
    expect { exchange.token }.to raise_error(PayZu::Onboarding::Error) { |error| expect(error.kind).to eq(:network) }
  end
end
