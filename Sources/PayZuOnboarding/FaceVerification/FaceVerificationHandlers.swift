#if os(iOS)
  struct FaceVerificationHandlers {
    let onEvent: (FaceVerificationEvent) -> Void
    let onReturn: (ReturnHint) -> Void
  }
#endif
