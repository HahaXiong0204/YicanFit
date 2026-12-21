# 构建依赖核对

发布时将下表 11 个文件与 Google Maven 或 Maven Central 的对应文件逐个比对，SHA-256 全部一致。文件路径相对 `Shike/app`，链接指向上游依赖说明和原始文件。许可条款见各项目的 POM、源码及包内许可文件。food_data、模型和训练素材的来源另见 [README](../README.md)。

| 文件 | Maven 坐标与元数据 | 上游文件 |
| --- | --- | --- |
| `libs/annotation-jvm-1.8.1.jar` | [androidx.annotation:annotation-jvm:1.8.1](https://dl.google.com/dl/android/maven2/androidx/annotation/annotation-jvm/1.8.1/annotation-jvm-1.8.1.pom) | [annotation-jvm-1.8.1.jar](https://dl.google.com/dl/android/maven2/androidx/annotation/annotation-jvm/1.8.1/annotation-jvm-1.8.1.jar) |
| `libs/annotations-23.0.0.jar` | [org.jetbrains:annotations:23.0.0](https://repo.maven.apache.org/maven2/org/jetbrains/annotations/23.0.0/annotations-23.0.0.pom) | [annotations-23.0.0.jar](https://repo.maven.apache.org/maven2/org/jetbrains/annotations/23.0.0/annotations-23.0.0.jar) |
| `libs/exifinterface-1.4.2.aar` | [androidx.exifinterface:exifinterface:1.4.2](https://dl.google.com/dl/android/maven2/androidx/exifinterface/exifinterface/1.4.2/exifinterface-1.4.2.pom) | [exifinterface-1.4.2.aar](https://dl.google.com/dl/android/maven2/androidx/exifinterface/exifinterface/1.4.2/exifinterface-1.4.2.aar) |
| `libs/jspecify-1.0.0.jar` | [org.jspecify:jspecify:1.0.0](https://repo.maven.apache.org/maven2/org/jspecify/jspecify/1.0.0/jspecify-1.0.0.pom) | [jspecify-1.0.0.jar](https://repo.maven.apache.org/maven2/org/jspecify/jspecify/1.0.0/jspecify-1.0.0.jar) |
| `libs/kotlin-stdlib-2.0.21.jar` | [org.jetbrains.kotlin:kotlin-stdlib:2.0.21](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/2.0.21/kotlin-stdlib-2.0.21.pom) | [kotlin-stdlib-2.0.21.jar](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/2.0.21/kotlin-stdlib-2.0.21.jar) |
| `libs/onnxruntime.aar` | [com.microsoft.onnxruntime:onnxruntime-android:1.22.0](https://repo.maven.apache.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/1.22.0/onnxruntime-android-1.22.0.pom) | [onnxruntime-android-1.22.0.aar](https://repo.maven.apache.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/1.22.0/onnxruntime-android-1.22.0.aar) |
| `libs/tensorflow-lite-api.aar` | [org.tensorflow:tensorflow-lite-api:2.16.1](https://repo.maven.apache.org/maven2/org/tensorflow/tensorflow-lite-api/2.16.1/tensorflow-lite-api-2.16.1.pom) | [tensorflow-lite-api-2.16.1.aar](https://repo.maven.apache.org/maven2/org/tensorflow/tensorflow-lite-api/2.16.1/tensorflow-lite-api-2.16.1.aar) |
| `libs/tensorflow-lite.aar` | [org.tensorflow:tensorflow-lite:2.16.1](https://repo.maven.apache.org/maven2/org/tensorflow/tensorflow-lite/2.16.1/tensorflow-lite-2.16.1.pom) | [tensorflow-lite-2.16.1.aar](https://repo.maven.apache.org/maven2/org/tensorflow/tensorflow-lite/2.16.1/tensorflow-lite-2.16.1.aar) |
| `test-libs/hamcrest-core-1.3.jar` | [org.hamcrest:hamcrest-core:1.3](https://repo.maven.apache.org/maven2/org/hamcrest/hamcrest-core/1.3/hamcrest-core-1.3.pom) | [hamcrest-core-1.3.jar](https://repo.maven.apache.org/maven2/org/hamcrest/hamcrest-core/1.3/hamcrest-core-1.3.jar) |
| `test-libs/json-20250517.jar` | [org.json:json:20250517](https://repo.maven.apache.org/maven2/org/json/json/20250517/json-20250517.pom) | [json-20250517.jar](https://repo.maven.apache.org/maven2/org/json/json/20250517/json-20250517.jar) |
| `test-libs/junit-4.13.2.jar` | [junit:junit:4.13.2](https://repo.maven.apache.org/maven2/junit/junit/4.13.2/junit-4.13.2.pom) | [junit-4.13.2.jar](https://repo.maven.apache.org/maven2/junit/junit/4.13.2/junit-4.13.2.jar) |

`libs` 用于运行，`test-libs` 仅用于单元测试。正式应用中的 JSON 解析使用 Android 系统提供的实现，测试另用独立 JVM 版本和安卓模拟器做交叉验证。

## 本地校验

在 Shike 目录用 PowerShell 执行 `./tools/check-dependencies.ps1`。脚本读取 [SHA-256 清单](dependency-sha256.txt)，检查缺失、多余及内容变化的 JAR 和 AAR。更新依赖时先核实上游版本、来源和许可，再更新清单和本表，重新执行构建与回归测试。首次获取构建插件仍需要联网。

Gradle Wrapper 版本为 8.12。`gradle/wrapper/gradle-wrapper.properties` 已固定二进制分发包 SHA-256，并校验分发地址。Wrapper JAR 可用 `Get-FileHash gradle/wrapper/gradle-wrapper.jar` 与 [Gradle 发布校验值](https://gradle.org/release-checksums/) 逐项比较。参见 [Wrapper 校验说明](https://docs.gradle.org/8.12/userguide/gradle_wrapper.html#sec:verification)。
