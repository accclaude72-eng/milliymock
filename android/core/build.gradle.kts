plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Server the apps talk to. Override for local testing: ./gradlew assembleRelease -Pmm.base=http://10.0.2.2:3005
val base = (project.findProperty("mm.base") as String?) ?: "https://bestacademyweb.vercel.app"

android {
    namespace = "uz.milliymock.core"
    compileSdk = 36
    defaultConfig {
        minSdk = 26
        buildConfigField("String", "BASE_URL", "\"$base\"")
        consumerProguardFiles("consumer-rules.pro")
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
}

kotlin { jvmToolchain(21) }

dependencies {
    val bom = platform("androidx.compose:compose-bom:2025.06.01")
    api(bom)
    api("androidx.compose.ui:ui")
    api("androidx.compose.ui:ui-graphics")
    api("androidx.compose.foundation:foundation")
    api("androidx.compose.material3:material3")
    api("androidx.compose.material:material-icons-core")
    api("androidx.compose.material:material-icons-extended")
    api("androidx.activity:activity-compose:1.10.1")
    api("androidx.core:core-ktx:1.16.0")
    api("androidx.lifecycle:lifecycle-runtime-compose:2.9.1")
    api("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    api("androidx.webkit:webkit:1.14.0")
    api("androidx.work:work-runtime-ktx:2.10.2")
    implementation("com.google.firebase:firebase-messaging:24.1.2")
    implementation("com.google.zxing:core:3.5.3")
}
