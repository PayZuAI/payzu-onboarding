// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "PayZuOnboarding",
  platforms: [.iOS(.v15), .macOS(.v13)],
  products: [.library(name: "PayZuOnboarding", targets: ["PayZuOnboarding"])],
  targets: [
    .target(
      name: "PayZuOnboarding",
      resources: [.copy("Resources/PrivacyInfo.xcprivacy")],
      swiftSettings: [.enableUpcomingFeature("ExistentialAny")]
    ),
    .testTarget(name: "PayZuOnboardingTests", dependencies: ["PayZuOnboarding"]),
  ],
  swiftLanguageModes: [.v6]
)
