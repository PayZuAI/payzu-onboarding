plugins {
  alias(libs.plugins.android.library)
  alias(libs.plugins.compose.compiler)
  `maven-publish`
}

android {
  namespace = "br.com.payzu.onboarding.compose"
  compileSdk = 36

  defaultConfig {
    minSdk = 24
  }

  buildTypes {
    release {
      isMinifyEnabled = false
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  buildFeatures {
    compose = true
  }

  lint {
    abortOnError = true
    warningsAsErrors = true
    disable += setOf("AndroidGradlePluginVersion", "GradleDependency", "NewerVersionAvailable")
  }

  publishing {
    singleVariant("release") {
      withSourcesJar()
      withJavadocJar()
    }
  }
}

dependencies {
  api(project(":onboarding"))
  implementation(platform(libs.androidx.compose.bom))
  implementation(libs.androidx.compose.foundation)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.activity.compose)
  testImplementation(libs.junit)
}

group = providers.gradleProperty("GROUP").get()
version = providers.gradleProperty("VERSION_NAME").get()

publishing {
  publications {
    register<MavenPublication>("release") {
      groupId = providers.gradleProperty("GROUP").get()
      artifactId = "onboarding-compose"
      version = providers.gradleProperty("VERSION_NAME").get()
      afterEvaluate { from(components["release"]) }
      pom {
        name.set("PayZu Onboarding Compose")
        description.set(
          "A jornada de abertura de conta PayZu como composable, com as permissões e o upload ligados ao Activity.",
        )
        url.set("https://github.com/PayZuAI/payzu-onboarding")
        licenses {
          license {
            name.set("MIT")
            url.set("https://opensource.org/licenses/MIT")
          }
        }
        developers {
          developer {
            name.set("PayZu")
            email.set("suporte@payzu.com.br")
          }
        }
        scm {
          url.set("https://github.com/PayZuAI/payzu-onboarding")
          connection.set("scm:git:https://github.com/PayZuAI/payzu-onboarding.git")
        }
      }
    }
  }
  repositories {
    maven {
      name = "distribution"
      val output = providers.gradleProperty("distributionDir").getOrElse("build/maven")
      url = rootProject.file(output).toURI()
    }
  }
}
