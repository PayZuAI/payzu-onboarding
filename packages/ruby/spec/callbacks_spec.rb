# frozen_string_literal: true

RSpec.describe PayZu::Onboarding::Callbacks do
  let(:secret) { 'segredo-do-tenant' }
  let(:now) { 1_760_000_000 }
  let(:decided) do
    { id: 'cb_1', event: 'proposal.decided', occurredAt: '2026-10-09T11:59:58.000Z', attempt: 1,
      proposal: Fixtures.summary, data: { status: 'APPROVED' } }
  end

  def verify(body, timestamp: (now - 2).to_s, signature: nil, headers: nil)
    headers ||= { 'X-Callback-Timestamp' => timestamp,
                  'X-Callback-Signature' => signature || described_class.sign(secret, timestamp, body) }
    described_class.verify(headers: headers, body: body, secret: secret, now: now)
  end

  def refusal
    yield
    raise 'esperava PayZu::Onboarding::Error'
  rescue PayZu::Onboarding::Error => e
    e
  end

  it 'aceita a entrega assinada e devolve o evento no tipo dele' do
    event = verify(JSON.generate(decided))
    expect(event).to be_a(PayZuOnboardingGenerated::CallbackProposalDecided)
    expect(event.data.status).to eq('APPROVED')
    expect(event.proposal.id).to eq('prop_1')
  end

  it 'aceita o resultado da autenticação facial, que não tem proposta' do
    updated = { id: 'cb_2', event: 'face_authentication.updated', occurredAt: '2026-10-09T11:59:58.000Z', attempt: 1,
                face_authentication: Fixtures.face, data: { status: 'approved', rejection_reason: nil } }
    event = verify(JSON.generate(updated))
    expect(event).to be_a(PayZuOnboardingGenerated::CallbackFaceAuthenticationUpdated)
    expect([event.face_authentication.external_id, event.data.status]).to eq(%w[login-1 approved])
    without_face = updated.except(:face_authentication).merge(proposal: Fixtures.summary)
    expect(refusal { verify(JSON.generate(without_face)) }.message).to include('fora do formato')
  end

  it 'cabeçalhos valem em qualquer caixa, em lista e no formato do Rack' do
    body = JSON.generate(decided)
    timestamp = (now - 2).to_s
    signature = described_class.sign(secret, timestamp, body)
    [{ 'x-callback-timestamp' => [timestamp], 'X-CALLBACK-SIGNATURE' => [signature] },
     { 'HTTP_X_CALLBACK_TIMESTAMP' => timestamp, 'HTTP_X_CALLBACK_SIGNATURE' => signature }].each do |headers|
      expect(verify(body, headers: headers)).to be_a(PayZuOnboardingGenerated::CallbackProposalDecided)
    end
  end

  it 'recusa assinatura que não confere, com sobra ou ausente' do
    body = JSON.generate(decided)
    timestamp = (now - 2).to_s
    expect(refusal { verify(body, signature: "sha256=#{'0' * 64}") }.message).to include('não confere')
    signed = described_class.sign(secret, timestamp, body)
    expect(refusal { verify(body, signature: "#{signed}00") }.message).to include('não confere')
    missing = refusal do
      described_class.verify(headers: { 'X-Callback-Timestamp' => timestamp }, body: '{}', secret: secret, now: now)
    end
    expect(missing.message).to include('sem assinatura')
  end

  it 'segredo vazio ou ausente é recusa tipada' do
    body = JSON.generate(decided)
    timestamp = (now - 2).to_s
    headers = { 'X-Callback-Timestamp' => timestamp,
                'X-Callback-Signature' => described_class.sign('', timestamp, body) }
    [nil, ''].each do |empty|
      error = refusal { described_class.verify(headers: headers, body: body, secret: empty, now: now) }
      expect(error.message).to include('segredo')
    end
  end

  it 'recusa timestamp fora da janela ou que não é número' do
    body = JSON.generate(decided)
    [(now - 301).to_s, '²', '-5', '99999999999999999999'].each do |timestamp|
      expect(refusal { verify(body, timestamp: timestamp) }.message).to include('fora da janela')
    end
  end

  it 'aceita evento que esta versão não conhece, sem tipo, e recusa o sem envelope' do
    renamed = decided.merge(event: 'proposal.renamed', data: { newName: 'Loja' })
    event = verify(JSON.generate(renamed))
    expect(event).to be_a(described_class::UnknownCallback)
    expect(event.to_h).to include(id: 'cb_1', event: 'proposal.renamed', occurred_at: '2026-10-09T11:59:58.000Z',
                                  attempt: 1, data: { newName: 'Loja' })
    expect(event.proposal[:id]).to eq('prop_1')

    body = JSON.generate(renamed)
    expect(refusal { verify(body, signature: "sha256=#{'0' * 64}") }.message).to include('não confere')
    expect(refusal { verify(body, timestamp: (now - 301).to_s) }.message).to include('fora da janela')
    broken = [renamed.except(:proposal), renamed.merge(data: []), renamed.merge(attempt: '1')]
    broken.each { |envelope| expect(refusal { verify(JSON.generate(envelope)) }.kind).to eq(:invalid_request) }
  end

  it 'evento desconhecido só passa com occurredAt em data e hora RFC 3339' do
    renamed = decided.merge(event: 'proposal.renamed')
    ['2026-10-09T11:59:58Z', '2026-10-09T08:59:58.123456-03:00'].each do |occurred_at|
      event = verify(JSON.generate(renamed.merge(occurredAt: occurred_at)))
      expect(event).to be_a(described_class::UnknownCallback)
      expect(event.occurred_at).to eq(occurred_at)
    end
    ['invalido', '', '2026-10-09', '2026-10-09 11:59:58', '1760000000', '2026-13-45T25:61:61Z'].each do |occurred_at|
      body = JSON.generate(renamed.merge(occurredAt: occurred_at))
      expect(refusal { verify(body) }.kind).to eq(:invalid_request)
    end
  end

  it 'recusa motivo sem código ou com descrição fora do tipo e etapa que não é texto; aceita descrição nula' do
    waiting_data = lambda do |reasons, steps = ['DOCUMENTS']|
      JSON.generate(decided.merge(event: 'proposal.waiting_data',
                                  data: { status: 'WAITING_DATA', reasons: reasons, steps: steps }))
    end
    revoked = ->(reasons) { JSON.generate(decided.merge(event: 'proposal.kyc_revoked', data: { reasons: reasons })) }
    reasons = [{ code: '50', description: nil }]
    expect(verify(waiting_data.call(reasons))).to be_a(PayZuOnboardingGenerated::CallbackProposalWaitingData)
    expect(verify(revoked.call(reasons))).to be_a(PayZuOnboardingGenerated::CallbackProposalKycRevoked)
    bad_reasons = [nil, '50', {}, { description: 'Documento ilegível' },
                   { code: 50, description: 'Documento ilegível' }, { code: nil, description: 'Documento ilegível' },
                   { code: '50' }, { code: '50', description: 5 }]
    bodies = bad_reasons.flat_map { |reason| [waiting_data.call([reason]), revoked.call([reason])] } +
             [waiting_data.call([], [1]), waiting_data.call([], [nil])]
    bodies.each { |body| expect(refusal { verify(body) }.kind).to eq(:invalid_request), body }
  end

  it 'recusa corpo assinado fora do formato do evento' do
    bodies = [JSON.generate(decided.merge(data: {})),
              'texto', '{não é json', '[]', '1', 'null', "\xFF\xFE".b]
    bodies.each { |body| expect(refusal { verify(body) }.kind).to eq(:invalid_request) }
  end
end
