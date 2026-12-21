# YicanFit · 一餐日记

一款免登录的 Android 运动与饮食日记。在同一个页面看今天练什么、吃什么，记录实际运动、饮食和饮水。点日期栏里的「明天」就能提前看下一天。

**[下载 Android 安装包](https://github.com/HahaXiong0204/YicanFit/releases/download/v2.3.0/YicanFit-2.3.0.apk)**　·　[查看 v2.3.0 发布包](https://github.com/HahaXiong0204/YicanFit/releases/tag/v2.3.0)　·　[数据说明](docs/DATA.md)　·　[复现测试](docs/TESTING.md)

![一餐日记的今日、明日、运动和饮水页面，使用示例数据](docs/images/overview.png)

## 可以做什么

- **今日**　查看已记录的饮食摄入和运动消耗，按日期查看训练与餐单，管理饮水和戒烟提醒。
- **运动**　选择居家跟练、跑步骑行或力量训练。跟练有动作示范，力量训练可以逐组记重量和次数。户外运动支持精确定位和地图轨迹。
- **饮食**　按计划备餐、换菜、搜索食物或拍照核对多道菜。实际吃的餐品和份量可以单独改。
- **搭子**　通过文字和餐照整理记录，调整训练。可选配本地聊天模型或兼容的在线服务。

## 安装与使用

支持 Android 8.0 及以上，随包提供 arm64-v8a 和 x86_64 原生库。应用包名为 `cn.shike.diary`。使用本仓库相同签名版本的用户可以直接更新。请先保留原应用与数据。

[交互预览](https://github.com/HahaXiong0204/YicanFit/releases/download/v2.3.0/YicanFit-2.3.0-preview.html)下载后用浏览器打开。预览使用示例数据。系统提醒、相机和实际 GPS 路线请在安卓端体验。

<details>
<summary>月历、能量明细、饮水提醒与戒烟记录</summary>

![月历、能量说明和提醒设置](docs/images/calendar-and-habits.png)

</details>

日记数据保存在手机应用的私有空间。配置在线模型、查询天气、附近门店和加载地图时，相关功能需要联网。仓库不含个人服务密钥、签名私钥、用户餐照或实际轨迹。食物识别结果需要核对，热量和饮水量均为参考值。具体估算方式见[使用说明](Shike/README.md)。

## 从源码运行

在 Android Studio 中打开 **`Shike/`**。准备 JDK 17 或 21、Android SDK Platform 35 和 Build Tools 35.0.0。第一次构建需要联网下载构建依赖。

```powershell
git clone https://github.com/HahaXiong0204/YicanFit.git
Set-Location YicanFit
./Shike/tools/check-dependencies.ps1
./Shike/gradlew.bat -p Shike :app:assembleDebug
```

调试包位于 `Shike/app/build/outputs/apk/debug/app-debug.apk`。macOS 和 Linux 下使用 `./Shike/gradlew -p Shike :app:assembleDebug`。自行构建的调试包使用不同签名，请在独立测试设备上安装。

## 目录

| 目录 | 内容 |
| --- | --- |
| [Shike](Shike/) | Android 工程、Gradle Wrapper、构建说明与第三方资料 |
| [app/src/main/assets](Shike/app/src/main/assets/) | 页面、离线食物库、图像模型和训练视频 |
| [app/src/main/java](Shike/app/src/main/java/cn/shike/diary/) | 相机、定位、提醒、原生接口与数据存储 |
| [app/src/test](Shike/app/src/test/java/cn/shike/diary/) | Android 本地单元测试 |
| [dev](dev/) | 浏览器用例、预览生成、质量检查、模拟器测试和动作演示制作工具 |
| [scripts](scripts/) | 统一测试入口和用例清单导出 |
| [docs](docs/) | 数据字典、用例索引、截图和验证范围 |

第三方模型、素材和依赖分别遵循各自的许可。来源见[项目说明](Shike/README.md)、[依赖清单](Shike/tools/third-party-dependencies.md)和[配图说明](Shike/美术资源说明.md)。
