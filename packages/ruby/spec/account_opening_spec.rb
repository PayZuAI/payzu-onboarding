# frozen_string_literal: true

RSpec.describe PayZu::Onboarding::AccountOpening do
  let(:client) do
    described_class.new(base_url: "#{Fixtures::BASE_URL}/", audience: 'tenant-a',
                        auth: PayZu::Onboarding::Auth.static_token('api-token'))
  end

  def refusal
    yield
    raise 'esperava PayZu::Onboarding::Error'
  rescue PayZu::Onboarding::Error => e
    e
  end

  it 'monta rota, query e Bearer das leituras' do
    proposals = stub_request(:get, "#{Fixtures::BASE_URL}/v1/proposals")
                .with(query: 'limit=10&cursor=c_1&status=IN_ANALYSIS&status=WAITING_DATA',
                      headers: { 'Authorization' => 'Bearer api-token' })
                .to_return(Fixtures.json(200, { items: [Fixtures.summary], nextCursor: nil }))
    journey = stub_request(:get, "#{Fixtures::BASE_URL}/v1/proposals/prop_1/journey")
              .to_return(Fixtures.json(200, Fixtures.journey))
    files = stub_request(:get, "#{Fixtures::BASE_URL}/v1/proposals/prop_1/files")
            .with { |request| request.headers['User-Agent'].start_with?('payzu-onboarding-ruby/') }
            .to_return(Fixtures.json(200, { proposalId: 'prop_1', files: [] }))
    page = client.proposals.list(status: %w[IN_ANALYSIS WAITING_DATA], limit: 10, cursor: 'c_1')
    steps = client.proposals.journey('prop_1').steps
    client.proposals.files('prop_1')
    expect(page.items.first.id).to eq('prop_1')
    expect(page.items.first.status).to eq('IN_ANALYSIS')
    expect(steps.map(&:step)).to eq(['MEMBERS'])
    [proposals, journey, files].each { |stub| expect(stub).to have_been_requested }
  end

  it 'autenticação facial: cria embutida, lista com filtros e consulta por id' do
    capture_url = 'https://verificacao.cliente.com.br/embed/k3N9xQ2vL7bT5wR8?h=app&s=y'
    request = { external_id: 'login-1', tax_id: '52998224725', embed: { host: 'app', return_url: 'meuapp://face' } }
    base = "#{Fixtures::BASE_URL}/v1/face/authentications"
    creation = stub_request(:post, base).with(body: request, headers: { 'Authorization' => 'Bearer api-token' })
                                        .to_return(Fixtures.json(201, { id: 'face_1', external_id: 'login-1',
                                                                        status: 'pending', capture_url: capture_url,
                                                                        expires_at: '2026-12-16T14:15:00.000Z' }))
    listing = stub_request(:get, base)
              .with(query: { status: 'approved', created_from: '2026-12-16T00:00:00-03:00', limit: 10 })
              .to_return(Fixtures.json(200, { items: [], next_cursor: 'c_2' }))
    reading = stub_request(:get, "#{base}/face_1").to_return(Fixtures.json(200, Fixtures.face))
    faces = client.face_authentications
    expect(faces.create(request).capture_url).to eq(capture_url)
    page = faces.list(status: 'approved', created_from: Time.new(2026, 12, 16, 0, 0, 0, '-03:00'), limit: 10)
    expect(page.next_cursor).to eq('c_2')
    expect(faces.get('face_1')).to have_attributes(external_id: 'login-1', status: 'approved', tax_id: '52998224725')
    [creation, listing, reading].each { |stub| expect(stub).to have_been_requested }
  end

  it 'consulta por id ou clientCode em GET' do
    { { id: 'prop/1' } => { 'id' => 'prop/1' },
      { client_code: 'erp:1' } => { 'clientCode' => 'erp:1' } }.each do |lookup, query|
      found = stub_request(:get, "#{Fixtures::BASE_URL}/v1/proposals/lookup")
              .with(query: query, headers: { 'Authorization' => 'Bearer api-token' })
              .to_return(Fixtures.json(200, Fixtures.detail))
      expect(client.proposals.get(**lookup)).to be_a(PayZuOnboardingGenerated::ProposalDetail)
      expect(found).to have_been_requested
    end
  end

  it 'envia o CPF apenas no corpo do POST' do
    found = stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals/lookup")
            .with(body: { taxId: '123.456.789-09' },
                  headers: { 'Authorization' => 'Bearer api-token', 'Content-Type' => 'application/json' })
            .to_return(Fixtures.json(200, Fixtures.detail))
    expect(client.proposals.get(tax_id: '123.456.789-09')).to be_a(PayZuOnboardingGenerated::ProposalDetail)
    expect(found).to have_been_requested.once
  end

  it 'mantém o documento fora da URL e do erro quando a proposta não existe' do
    document = '12345678000195'
    stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals/lookup")
      .with(body: { taxId: document })
      .to_return(Fixtures.json(404, { code: 'proposal_not_found' }))
    error = refusal { client.proposals.get(tax_id: document) }
    expect([error.status, error.code]).to eq([404, 'proposal_not_found'])
    expect(error.message).not_to include(document)
  end

  it 'consulta sem exatamente um identificador é recusada sem ir à API' do
    [{}, { id: '' }, { client_code: ' ' }, { tax_id: ' ' },
     { id: 'prop_1', tax_id: '12345678909' }, { id: 'prop_1', client_code: 'erp:1', tax_id: '12345678909' }]
      .each do |lookup|
        error = refusal { client.proposals.get(**lookup) }
        expect([error.kind, error.message]).to eq([:invalid_request, 'Informe só um entre id, clientCode e taxId.'])
      end
    expect(WebMock::RequestRegistry.instance.requested_signatures.hash).to be_empty
    expect(client.proposals).not_to respond_to(:search)
  end

  it 'corpo em Hash sai no formato do contrato' do
    created = stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals")
              .with(body: { clientCode: 'erp:1', type: 'COMPANY', taxId: '12345678000195',
                            callbackUrl: 'https://erp.exemplo.com.br/callbacks' })
              .to_return(Fixtures.json(201, Fixtures.summary.merge(status: 'CREATED',
                                                                   journeyUrl: 'https://p/k3N9xQ2vL7', embedUrl: nil)))
    proposal = client.proposals.create(
      clientCode: 'erp:1', type: 'COMPANY', taxId: '12345678000195', callbackUrl: 'https://erp.exemplo.com.br/callbacks'
    )
    expect(proposal.journey_url).to eq('https://p/k3N9xQ2vL7')
    expect(proposal.embed_url).to be_nil
    expect(proposal.delivery).to eq('LINK')
    expect(created).to have_been_requested
  end

  it 'domínio próprio: pede, lê e remove' do
    url = "#{Fixtures::BASE_URL}/v1/settings/domain"
    domain = { active: nil, pending: { host: 'conta.loja.exemplo', status: 'pending_dns', problem: 'cname_not_found',
                                       record: { type: 'CNAME', name: 'conta.loja.exemplo',
                                                 value: '4f1c.dominios.exemplo' },
                                       requested_at: '2026-12-22T14:00:00.000Z', last_checked_at: nil } }
    asked = stub_request(:put, url).with(body: { host: 'conta.loja.exemplo' }).to_return(Fixtures.json(200, domain))
    read = stub_request(:get, url).to_return(Fixtures.json(200, domain))
    removed = stub_request(:delete, url).to_return(status: 204)
    client.settings.update_domain(host: 'conta.loja.exemplo')
    settings = client.settings.domain
    expect(settings.active).to be_nil
    expect(settings.pending.record.value).to eq('4f1c.dominios.exemplo')
    expect(client.settings.delete_domain).to be_nil
    [asked, read, removed].each { |stub| expect(stub).to have_been_requested }
  end

  it 'jornada embutida: cadastro, criação só com embed e link novo para o app' do
    embed_url = 'https://p/embed/t?o=https%3A%2F%2Ferp.exemplo.com.br&s=y'
    settings = { allowedOrigins: ['https://erp.exemplo.com.br'], returnUrls: ['meuapp://abertura'] }
    embedded = Fixtures.summary.merge(status: 'CREATED', delivery: 'EMBEDDED', journeyUrl: nil, embedUrl: embed_url)
    saved = stub_request(:put, "#{Fixtures::BASE_URL}/v1/settings/embed")
            .with(body: settings)
            .to_return(Fixtures.json(200, settings))
    read = stub_request(:get, "#{Fixtures::BASE_URL}/v1/settings/embed").to_return(Fixtures.json(200, settings))
    created = stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals")
              .with(body: { clientCode: 'erp:2', type: 'COMPANY', taxId: '12345678000195',
                            embed: { origin: 'https://erp.exemplo.com.br' } })
              .to_return(Fixtures.json(201, embedded))
    moved = stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals/prop_1/actions/issue-link")
            .with(body: { embed: { host: 'app', returnUrl: 'meuapp://abertura' } })
            .to_return(Fixtures.json(200, embedded))
    expect(client.settings.update_embed(settings).allowed_origins).to eq(['https://erp.exemplo.com.br'])
    client.settings.embed
    proposal = client.proposals.create(clientCode: 'erp:2', type: 'COMPANY', taxId: '12345678000195',
                                       embed: { origin: 'https://erp.exemplo.com.br' })
    link = client.proposals.issue_link('prop_1', embed: { host: 'app', returnUrl: 'meuapp://abertura' })
    expect([proposal.delivery, proposal.journey_url, proposal.embed_url]).to eq(['EMBEDDED', nil, embed_url])
    expect(link.embed_url).to eq(embed_url)
    [saved, read, created, moved].each { |stub| expect(stub).to have_been_requested }
  end

  it 'modelo aninhado dentro do Hash sai no corpo' do
    created = stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals")
              .with(body: { clientCode: 'erp:1', type: 'COMPANY', taxId: '12345678000195',
                            prefill: { terms: { accepted: true } } })
              .to_return(Fixtures.json(201, Fixtures.summary.merge(status: 'CREATED', journeyUrl: 'https://p/k3N9xQ2vL7',
                                                                   embedUrl: nil)))
    prefill = PayZuOnboardingGenerated::CreateProposalRequestPrefill.new(
      terms: PayZuOnboardingGenerated::CreateProposalRequestPrefillTerms.new(accepted: true)
    )
    client.proposals.create(clientCode: 'erp:1', type: 'COMPANY', taxId: '12345678000195', prefill: prefill)
    expect(created).to have_been_requested
  end

  it 'corpo fora do contrato é recusado sem ir à API' do
    error = refusal { client.proposals.create(clientCode: 'erp:1') }
    expect(error.kind).to eq(:invalid_request)
    nested = refusal do
      client.proposals.create(clientCode: 'erp:1', type: 'PERSON', taxId: '52998224725',
                              prefill: { members: { members: [{ role: 'ADMIN' }] } })
    end
    expect(nested.kind).to eq(:invalid_request)
    expect(WebMock::RequestRegistry.instance.requested_signatures.hash).to be_empty
  end

  it 'campo desconhecido é recusado com o caminho sem ir à API' do
    base = { clientCode: 'erp:1', type: 'PERSON', taxId: '52998224725' }
    member = { taxId: '52998224725', name: 'Ana Lima', role: 'ADMIN', nome: 'x' }
    {
      'clientcode' => base.merge(clientcode: 'erp:1'),
      'prefill.terms.aceito' => base.merge(prefill: { terms: { accepted: true, aceito: true } }),
      'prefill.members.members[0].nome' => base.merge(prefill: { members: { members: [member] } }),
      '1' => base.merge(1 => 'x')
    }.each do |path, body|
      error = refusal { client.proposals.create(body) }
      expect(error.kind).to eq(:invalid_request)
      expect(error.message).to include("'#{path}'")
    end
    expect(WebMock::RequestRegistry.instance.requested_signatures.hash).to be_empty
  end

  it 'campo com valor fora do tipo é recusado com o caminho sem ir à API' do
    base = { clientCode: 'erp:1', type: 'PERSON', taxId: '52998224725' }
    [
      ['clientCode', base.merge(clientCode: ['erp:1'])],
      ['taxId', base.merge(taxId: { k: 'v' })],
      ['expiresInHours', base.merge(expiresInHours: '24')],
      [
        'prefill.complianceQuestions.monthlyIncome',
        base.merge(prefill: { complianceQuestions: { monthlyIncome: ['24'] } })
      ],
      ['prefill.members.members', base.merge(prefill: { members: { members: [nil] } })],
      ['prefill.terms.accepted', base.merge(prefill: { terms: { accepted: 'sim' } })]
    ].each do |path, body|
      error = refusal { client.proposals.create(body) }
      expect(error.kind).to eq(:invalid_request)
      expect(error.message).to include("'#{path}'")
    end
    expect(WebMock::RequestRegistry.instance.requested_signatures.hash).to be_empty
  end

  it 'prefixo da URL base vale para a troca de token e para a API' do
    exchange = stub_request(:post, "#{Fixtures::BASE_URL}/onboarding/oauth/token")
               .to_return(Fixtures.json(200, Fixtures.token_answer))
    files = stub_request(:get, "#{Fixtures::BASE_URL}/onboarding/v1/proposals/prop_1/files")
            .to_return(Fixtures.json(200, { proposalId: 'prop_1', files: [] }))
    described_class.new(base_url: "#{Fixtures::BASE_URL}/onboarding", audience: 'tenant-a',
                        auth: PayZu::Onboarding::Auth.id_token('google-id-token')).proposals.files('prop_1')
    expect(exchange).to have_been_requested
    expect(files).to have_been_requested
  end

  it 'data que não abre na resposta vira erro da API' do
    stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals/prop_1/actions/cancel")
      .to_return(Fixtures.json(200, Fixtures.summary.merge(createdAt: 'não é data')))
    expect(refusal { client.proposals.cancel('prop_1', expectedVersion: 3) }.kind).to eq(:api)
  end

  it 'argumento fora do contrato é recusado sem ir à API' do
    expect(refusal { client.proposals.list(limit: 1000) }.kind).to eq(:invalid_request)
    expect(refusal { client.proposals.get(tax_id: '123') }.kind).to eq(:invalid_request)
    %i[type client_code created_from created_to].each do |filter|
      expect { client.proposals.list(filter => 'x') }.to raise_error(ArgumentError, /#{filter}/)
    end
    expect(WebMock::RequestRegistry.instance.requested_signatures.hash).to be_empty
  end

  it 'Problem Details vira erro com código' do
    stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals/prop_1/actions/issue-link")
      .to_return(Fixtures.json(410, { type: 'about:blank', title: 'proposal_expired', status: 410,
                                      code: 'proposal_expired', detail: 'O prazo da proposta venceu.',
                                      requestId: 'req_1' }))
    error = refusal { client.proposals.issue_link('prop_1') }
    expect([error.kind, error.status, error.code, error.request_id]).to eq([:api, 410, 'proposal_expired', 'req_1'])
    expect(error.message).to eq('O prazo da proposta venceu.')
    expect(error.problem['code']).to eq('proposal_expired')
  end

  it 'resposta de sucesso fora do contrato vira erro da API' do
    stub_request(:get, "#{Fixtures::BASE_URL}/v1/proposals/lookup?id=prop_1")
      .to_return(Fixtures.json(200, { inesperado: true }))
    expect(refusal { client.proposals.get(id: 'prop_1') }.kind).to eq(:api)
  end

  it 'API fora do ar é erro de rede' do
    lookup = "#{Fixtures::BASE_URL}/v1/proposals/lookup?id=prop_1"
    stub_request(:get, lookup).to_raise(Faraday::ConnectionFailed)
    expect(refusal { client.proposals.get(id: 'prop_1') }.kind).to eq(:network)
    stub_request(:get, lookup).to_timeout
    expect(refusal { client.proposals.get(id: 'prop_1') }.kind).to eq(:network)
  end

  it 'opções obrigatórias' do
    error = refusal do
      described_class.new(base_url: ' ', audience: 'tenant-a', auth: PayZu::Onboarding::Auth.static_token('t'))
    end
    expect(error.kind).to eq(:invalid_request)
  end

  it 'credencial só sai por https fora do próprio computador' do
    auth = PayZu::Onboarding::Auth.static_token('t')
    ['http://api.exemplo.com.br', 'ftp://api', 'api.exemplo.com.br'].each do |base_url|
      error = refusal { described_class.new(base_url: base_url, audience: 'tenant-a', auth: auth) }
      expect(error.message).to include('https')
    end
    ['http://localhost:8090', 'http://127.0.0.1:8090', 'http://[::1]:8090'].each do |base_url|
      expect(described_class.new(base_url: base_url, audience: 'tenant-a', auth: auth).token).to eq('t')
    end
  end

  it 'ID token é trocado antes da primeira chamada' do
    exchange = stub_request(:post, "#{Fixtures::BASE_URL}/oauth/token")
               .with(body: hash_including(subject_token: 'google-id-token', audience: 'tenant-a'))
               .to_return(Fixtures.json(200, Fixtures.token_answer))
    cancel = stub_request(:post, "#{Fixtures::BASE_URL}/v1/proposals/prop_1/actions/cancel")
             .with(body: { expectedVersion: 3 }, headers: { 'Authorization' => 'Bearer api-token' })
             .to_return(Fixtures.json(200, Fixtures.summary))
    described_class.new(base_url: Fixtures::BASE_URL, audience: 'tenant-a',
                        auth: PayZu::Onboarding::Auth.id_token('google-id-token'))
                   .proposals.cancel('prop_1', expectedVersion: 3)
    expect(exchange).to have_been_requested.once
    expect(cancel).to have_been_requested
  end
end
