# frozen_string_literal: true

require_relative 'lib/payzu/onboarding/version'

Gem::Specification.new do |spec|
  spec.name = 'payzu-onboarding'
  spec.version = PayZu::Onboarding::VERSION
  spec.authors = ['PayZu']
  spec.email = ['suporte@payzu.com.br']
  spec.summary = 'SDK de backend da abertura de conta PayZu.'
  spec.description = 'Propostas, jornada por link ou embutida e callbacks da API de abertura de conta PayZu.'
  spec.homepage = 'https://github.com/PayZuAI/payzu-onboarding'
  spec.metadata['source_code_uri'] = spec.homepage
  spec.metadata['documentation_uri'] = 'https://docs.payzu.com.br/docs/onboarding/consultar-proposta'
  spec.license = 'MIT'
  spec.required_ruby_version = '>= 3.1'
  spec.files = Dir['lib/**/*.rb', 'generated/**/*.rb', 'README.md']
  spec.require_paths = %w[lib generated]
  spec.metadata['rubygems_mfa_required'] = 'true'

  spec.add_dependency 'faraday', '>= 2.0', '< 3'
  spec.add_dependency 'faraday-multipart', '~> 1.0'
  spec.add_dependency 'marcel', '~> 1.0'
end
