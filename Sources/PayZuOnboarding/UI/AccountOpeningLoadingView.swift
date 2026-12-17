#if os(iOS)
  import SwiftUI

  /// A tela padrão enquanto a página carrega. Troque pelo seu componente com o parâmetro `loading`.
  public struct AccountOpeningLoadingView: View {
    static let spacing: CGFloat = 12

    public init() {}

    public var body: some View {
      VStack(spacing: Self.spacing) {
        ProgressView()
        Text("Carregando…").foregroundStyle(.secondary)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.systemBackground))
      .accessibilityElement(children: .combine)
    }
  }
#endif
