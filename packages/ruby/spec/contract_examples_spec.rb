# frozen_string_literal: true

# O contrato ao lado do pacote: o do serviço aqui, o `openapi.json` da raiz no repositório de distribuição.
CONTRACT = [File.expand_path('../../../../docs/api/openapi.sdk.json', __dir__),
            File.expand_path('../../../openapi.json', __dir__)].find { |path| File.file?(path) }

RSpec.describe 'exemplos do contrato' do
  operations = JSON.parse(File.read(CONTRACT), symbolize_names: true)[:paths].values.flat_map(&:values)
  examples = operations.flat_map do |operation|
    next [] unless operation.is_a?(Hash) && operation[:responses]

    operation[:responses].filter_map do |status, response|
      content = response.dig(:content, :'application/json')
      next unless status.to_s.start_with?('2') && content&.dig(:schema, :$ref) && content[:example].is_a?(Hash)

      ["#{operation[:operationId]} #{status}", content[:schema][:$ref].split('/').last, content[:example]]
    end
  end

  it 'o contrato tem exemplos de resposta' do
    expect(examples).not_to be_empty
  end

  examples.each do |name, schema, example|
    it "exemplo de resposta #{name} passa na montagem do SDK" do
      type = PayZuOnboardingGenerated.const_get(schema)
      expect(type.build_from_hash(example)).to be_a(type)
    end
  end
end
