plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "com.vaultlan.app"
    compileSdk {
        version = release(36) {
            minorApiLevel = 1
        }
    }

    defaultConfig {
        applicationId = "com.vaultlan.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }

    buildTypes {
        debug {
            val endpoint = providers.environmentVariable("VAULTLAN_DEV_FEED_URL").orElse("").get()
            require(endpoint.none { it == '"' || it == '\\' || it.isISOControl() })
            buildConfigField("String", "DEV_FEED_URL", "\"$endpoint\"")
            if (endpoint.isNotEmpty()) applicationIdSuffix = ".feedtest"
        }
        release { buildConfigField("String", "DEV_FEED_URL", "\"\"") }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

val syncUserDocs = tasks.register<Copy>("syncUserDocs") {
    from(rootProject.file("../../docs/USER_DOCS.json"))
    into(layout.projectDirectory.dir("src/main/assets"))
    rename("USER_DOCS.json", "user_docs.json")
}

tasks.named("preBuild") {
    dependsOn(syncUserDocs)
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.fragment)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.compose.foundation)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.biometric)
    implementation(libs.androidx.camera.core)
    implementation(libs.androidx.camera.camera2)
    implementation(libs.androidx.camera.lifecycle)
    implementation(libs.androidx.camera.view)
    implementation(libs.okhttp)
    implementation(libs.conscrypt)
    implementation(libs.zxing)
    testImplementation(libs.junit)
    testImplementation(libs.jvm.json)
}
