import XCTest
@testable import PayZuOnboarding

final class CapturePermissionPolicyTests: XCTestCase {
  func testCameraEmHttpsSempreConcedida() {
    let policy = CapturePermissionPolicy(microphone: .deny, microphoneUsageDeclared: false)
    XCTAssertEqual(policy.decision(scheme: "https", host: "captura.example", type: .camera), .grant)
    XCTAssertEqual(policy.decision(scheme: "http", host: "captura.example", type: .camera), .deny)
    XCTAssertEqual(policy.decision(scheme: nil, host: nil, type: .camera), .deny)
  }

  func testMicrofoneSegueAOpcaoEOPlist() {
    XCTAssertEqual(
      CapturePermissionPolicy(microphone: .automatic, microphoneUsageDeclared: false)
        .decision(scheme: "https", host: "x", type: .cameraAndMicrophone), .deny)
    XCTAssertEqual(
      CapturePermissionPolicy(microphone: .automatic, microphoneUsageDeclared: true)
        .decision(scheme: "https", host: "x", type: .microphone), .grant)
    XCTAssertEqual(
      CapturePermissionPolicy(microphone: .grant, microphoneUsageDeclared: false)
        .decision(scheme: "https", host: "x", type: .microphone), .grant)
    XCTAssertEqual(
      CapturePermissionPolicy(microphone: .deny, microphoneUsageDeclared: true)
        .decision(scheme: "https", host: "x", type: .microphone), .deny)
  }

  func testLocalhostEmHttpSoQuandoLiberado() {
    let strict = CapturePermissionPolicy(microphone: .automatic, microphoneUsageDeclared: false)
    XCTAssertEqual(strict.decision(scheme: "http", host: "localhost", type: .camera), .deny)
    let dev = CapturePermissionPolicy(
      microphone: .automatic, microphoneUsageDeclared: false, allowsInsecureLocalhost: true)
    XCTAssertEqual(dev.decision(scheme: "http", host: "localhost", type: .camera), .grant)
    XCTAssertEqual(dev.decision(scheme: "http", host: "exemplo.local", type: .camera), .deny)
  }
}
