#if os(iOS)
  /// O que o app ouve da página: os eventos da jornada e a volta ao app.
  struct AccountOpeningHandlers {
    let onEvent: (AccountOpeningEvent) -> Void
    let onReturn: (ReturnHint) -> Void
  }
#endif
