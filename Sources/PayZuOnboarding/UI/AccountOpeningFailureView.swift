#if os(iOS)
  import SwiftUI

  /// A tela padrão quando a página não carrega, com "Tentar novamente". Troque pela sua com o parâmetro `failure`.
  public struct AccountOpeningFailureView: View {
    static let spacing: CGFloat = 12
    static let padding: CGFloat = 24

    public let failure: PageFailure
    public let retry: () -> Void

    public init(failure: PageFailure, retry: @escaping () -> Void) {
      self.failure = failure
      self.retry = retry
    }

    public var body: some View {
      VStack(spacing: Self.spacing) {
        Text("Não foi possível carregar a abertura de conta.").font(.headline).multilineTextAlignment(.center)
        Text(hint).foregroundStyle(.secondary).multilineTextAlignment(.center)
        if retryable {
          Button("Tentar novamente", action: retry).buttonStyle(.borderedProminent)
        }
      }
      .padding(Self.padding)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.systemBackground))
    }

    private var retryable: Bool {
      switch failure {
      case .network, .httpStatus, .processTerminated: return true
      case .cameraUsageDescriptionMissing, .invalidEmbedURL: return false
      }
    }

    private var hint: String {
      switch failure {
      case .network: return "Verifique a conexão e tente de novo."
      case .httpStatus(let status): return "O serviço respondeu com erro \(status). Tente de novo em instantes."
      case .processTerminated: return "A página parou de responder. Tente de novo."
      case .cameraUsageDescriptionMissing: return "O app precisa declarar NSCameraUsageDescription no Info.plist."
      case .invalidEmbedURL: return "Este link não é de app: crie a proposta com embed.host = \"app\"."
      }
    }
  }
#endif
