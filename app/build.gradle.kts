plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "org.familyguard.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.familyguard.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1"
    }

    buildTypes {
        // Keep test builds separate from the original FamilyGuard installation.
        // This protects its app data while testing the consent-based icon feature.
        debug {
            applicationIdSuffix = ".safetytest"
        }
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
