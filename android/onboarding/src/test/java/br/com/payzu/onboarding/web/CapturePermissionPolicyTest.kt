package br.com.payzu.onboarding.web

import br.com.payzu.onboarding.web.CapturePermissionPolicy.Decision
import br.com.payzu.onboarding.web.CapturePermissionPolicy.MediaType
import org.junit.Assert.assertEquals
import org.junit.Test

class CapturePermissionPolicyTest {
  @Test
  fun cameraEmHttpsSempreConcedida() {
    val policy = CapturePermissionPolicy(CapturePermission.DENY, microphoneDeclared = false)
    assertEquals(Decision.GRANT, policy.decision("https", "captura.example", MediaType.CAMERA))
    assertEquals(Decision.DENY, policy.decision("http", "captura.example", MediaType.CAMERA))
    assertEquals(Decision.DENY, policy.decision(null, null, MediaType.CAMERA))
  }

  @Test
  fun microfoneSegueAOpcaoEAPermissaoDoApp() {
    val automatic = CapturePermissionPolicy(CapturePermission.AUTOMATIC, microphoneDeclared = false)
    assertEquals(Decision.DENY, automatic.decision("https", "x", MediaType.CAMERA_AND_MICROPHONE))
    val declared = CapturePermissionPolicy(CapturePermission.AUTOMATIC, microphoneDeclared = true)
    assertEquals(Decision.GRANT, declared.decision("https", "x", MediaType.MICROPHONE))
    val granted = CapturePermissionPolicy(CapturePermission.GRANT, microphoneDeclared = false)
    assertEquals(Decision.GRANT, granted.decision("https", "x", MediaType.MICROPHONE))
    val denied = CapturePermissionPolicy(CapturePermission.DENY, microphoneDeclared = true)
    assertEquals(Decision.DENY, denied.decision("https", "x", MediaType.MICROPHONE))
  }

  @Test
  fun localhostEmHttpSoQuandoLiberado() {
    val strict = CapturePermissionPolicy(CapturePermission.AUTOMATIC, microphoneDeclared = false)
    assertEquals(Decision.DENY, strict.decision("http", "localhost", MediaType.CAMERA))
    val dev =
      CapturePermissionPolicy(CapturePermission.AUTOMATIC, microphoneDeclared = false, allowsInsecureLocalhost = true)
    assertEquals(Decision.GRANT, dev.decision("http", "localhost", MediaType.CAMERA))
    assertEquals(Decision.DENY, dev.decision("http", "exemplo.local", MediaType.CAMERA))
  }
}
