plugins {
  alias(libs.plugins.android.library)
  `maven-publish`
}

android {
  namespace = "br.com.payzu.onboarding"
  compileSdk = 36
  resourcePrefix = "payzu_onboarding_"

  defaultConfig {
    minSdk = 24
    consumerProguardFiles("consumer-rules.pro")
    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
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

  testOptions {
    unitTests.isIncludeAndroidResources = true
  }
}

dependencies {
  api(libs.kotlinx.coroutines.android)
  implementation(libs.androidx.webkit)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.annotation)
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.robolectric)
  testImplementation(libs.org.json)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.junit)
  androidTestImplementation(libs.okhttp.mockwebserver)
}

group = providers.gradleProperty("GROUP").get()
version = providers.gradleProperty("VERSION_NAME").get()

publishing {
  publications {
    register<MavenPublication>("release") {
      groupId = providers.gradleProperty("GROUP").get()
      artifactId = "onboarding"
      version = providers.gradleProperty("VERSION_NAME").get()
      afterEvaluate { from(components["release"]) }
      pom {
        name.set("PayZu Onboarding")
        description.set(
          "SDK Android da abertura de conta PayZu: a jornada embutida numa WebView segura e os eventos dela.",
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
