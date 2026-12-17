# frozen_string_literal: true

module PayZu
  module Onboarding
    # Os corpos no formato do contrato: um Hash com os nomes da API vira o modelo gerado, conferido antes de sair.
    # @api private
    module Contract
      CONSTANT = /\A[A-Z]\w*\z/
      LIST = /\AArray<(.+)>\z/
      MAP = /\AHash<[^,]+, (.+)>\z/
      SCALARS = {
        'String' => ->(item) { item.is_a?(String) || item.is_a?(Symbol) },
        'Integer' => ->(item) { item.is_a?(Integer) },
        'Float' => ->(item) { item.is_a?(Numeric) },
        'Boolean' => ->(item) { [true, false].include?(item) },
        'Time' => ->(item) { item.is_a?(String) || item.is_a?(Time) || item.is_a?(DateTime) },
        'Date' => ->(item) { item.is_a?(String) || item.is_a?(Date) },
        'Object' => ->(_item) { true }
      }.freeze

      def self.model(type, value)
        return value if value.is_a?(type)
        raise Error.new('Corpo fora do contrato: informe um Hash ou o modelo gerado.', kind: :invalid_request) \
          unless value.is_a?(Hash)

        stray = stray_fields(type, value)
        raise Error.new("Corpo fora do contrato: #{stray.first}.", kind: :invalid_request) unless stray.empty?

        type.build_from_hash(plain(value))
      rescue ArgumentError => e
        raise Error.new("Corpo fora do contrato: #{e.message}", kind: :invalid_request)
      end

      # Os campos do Hash que o modelo não conhece ou cujo valor não é do tipo declarado, com o caminho de cada um,
      # descendo nos modelos aninhados: o construtor gerado descartaria o campo desconhecido em silêncio e converteria
      # o valor errado (`['x']` vira o texto `'["x"]'`, `'abc'` vira `0`). Uma união aceita as chaves de todas as
      # variantes e não é varrida.
      def self.stray_fields(type, value, path = '')
        return [] if type.respond_to?(:openapi_one_of)

        attributes = type.attribute_map.invert
        value.flat_map { |key, item| stray_field(type, attributes, key, item, "#{path}#{key}") }
      end

      def self.stray_field(type, attributes, key, item, path)
        attribute = attributes[key.to_sym] if key.is_a?(String) || key.is_a?(Symbol)
        return ["campo desconhecido '#{path}'"] if attribute.nil?

        declared = type.openapi_types[attribute].to_s
        return ["campo '#{path}' fora do tipo #{declared}"] unless fits?(declared, item)

        item.nil? ? [] : nested_stray_fields(declared, item, path)
      end

      # O valor cabe no tipo declarado; nulo fica para a conferência de obrigatórios do modelo.
      def self.fits?(declared, item)
        return true if item.nil?

        element = declared[LIST, 1] || declared[MAP, 1]
        return SCALARS.fetch(declared) { ->(child) { model_fits?(declared, child) } }.call(item) unless element

        children = children_of(declared, item)
        !children.nil? && children.all? { |child| element_fits?(element, child) }
      end

      # Elemento de lista e valor de mapa não são nulos, salvo em `Object`: o construtor gerado faria de `nil` um
      # texto vazio ou um zero.
      def self.element_fits?(element, child)
        child.nil? ? element == 'Object' : fits?(element, child)
      end

      # Os elementos da lista ou os valores do mapa; nil quando o valor não é a coleção declarada.
      def self.children_of(declared, item)
        return item if declared.match?(LIST) && item.is_a?(Array)

        item.values if declared.match?(MAP) && item.is_a?(Hash)
      end

      # Modelo aceita Hash ou a própria instância; enum com classe e tipo desconhecido seguem para o construtor.
      def self.model_fits?(name, item)
        model = generated_model(name)
        return true unless model.respond_to?(:attribute_map)

        item.is_a?(Hash) || item.is_a?(model)
      end

      # Desce no modelo, em cada elemento da lista ou em cada valor do mapa, com o índice ou a chave no caminho.
      def self.nested_stray_fields(declared, item, path)
        element = declared[LIST, 1]
        value = declared[MAP, 1]
        children = if element
                     item.each_with_index.map { |child, index| [element, child, "#{path}[#{index}]."] }
                   elsif value
                     item.map { |key, child| [value, child, "#{path}.#{key}."] }
                   else
                     [[declared, item, "#{path}."]]
                   end
        children.flat_map { |name, child, prefix| model_stray_fields(name, child, prefix) }
      end

      def self.model_stray_fields(name, item, prefix)
        model = generated_model(name)
        item.is_a?(Hash) && model.respond_to?(:attribute_map) ? stray_fields(model, item, prefix) : []
      end

      # Instância de modelo dentro do Hash vira Hash: o construtor gerado só monta o modelo aninhado a partir de um
      # Hash e descartaria a instância em silêncio.
      def self.plain(value)
        case value
        when Hash then value.transform_values { |item| plain(item) }
        when Array then value.map { |item| plain(item) }
        else value.class.respond_to?(:attribute_map) ? value.to_hash : value
        end
      end

      def self.generated_model(name)
        return unless name.match?(CONSTANT) && PayZuOnboardingGenerated.const_defined?(name, false)

        PayZuOnboardingGenerated.const_get(name, false)
      end
      private_class_method :stray_fields, :stray_field, :fits?, :children_of, :element_fits?, :model_fits?,
                           :nested_stray_fields, :model_stray_fields, :plain, :generated_model
    end
  end
end
