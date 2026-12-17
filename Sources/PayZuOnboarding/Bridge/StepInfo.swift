/// A etapa em que a jornada está.
public struct StepInfo: Hashable, Sendable {
  public let step: String
  public let stepType: String
  public let position: Int
  public let total: Int
  public let viewport: Viewport

  public init(step: String, stepType: String, position: Int, total: Int, viewport: Viewport) {
    self.step = step
    self.stepType = stepType
    self.position = position
    self.total = total
    self.viewport = viewport
  }
}
