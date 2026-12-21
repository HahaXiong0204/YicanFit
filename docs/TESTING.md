# 验证与测试用例

[返回项目首页](../README.md)　·　[查看 510 项用例和源码路径](test-cases.csv)　·　[数据字典](DATA.md)

## v2.3.0 实测范围

使用 PowerShell 7、Node.js 24、Chrome、pnpm 11、JBR 21 和 Android SDK 35。Debug 和 Release 均可构建。Release 版 Android Lint 为 0 个错误和 1 条启用 WebView JavaScript 的提示。应用使用内置脚本，限制了导航及文件访问。

| 验证项 | 结果 | 主要内容 |
| --- | ---: | --- |
| [Android 单元测试](../Shike/app/src/test/java/cn/shike/diary/) | 36 项通过 | 饮水提醒调度、位置精度、地图瓦片、餐食接口与搭子 |
| [今日、饮水、跨周和回顾](../dev/agenda.mjs) | 53 项通过 | 日期切换、摄入与消耗、达标暂停、撤销、隐私设置 |
| [搭子](../dev/buddy.mjs) | 87 项通过 | 记餐、纠错、换课、服务边界 |
| [路线与专注](../dev/routefocus.mjs) | 75 项通过 | 轨迹、地图交互、定位失效和暂停恢复 |
| [综合体验](../dev/experience.mjs) | 67 项通过 | 课程、食物份量、修改和撤销 |
| [可用性](../dev/usability.mjs) | 52 项通过 | 快捷流程、返回、训练与摘要 |
| [周期安排](../dev/cyclecheck.mjs) | 34 项通过 | 计划生成、跨周和分段校验 |
| [离线预览](../dev/previewtest.mjs) | 34 项通过 | 预览跳转、交互和重置 |
| [界面重点](../dev/focus.mjs) | 27 项通过 | 主要操作在不同宽度下的可达性 |
| [日常流程](../dev/flows.mjs) | 24 项通过 | 从设置到记录 |
| [边界条件](../dev/edges.mjs) | 21 项通过 | 专项安排、饮食偏好和动作计时 |

上述浏览器检查共 474 项，另有 [540 个布局组合](../dev/layout.mjs) 和 [105 个页面的自动无障碍扫描](../dev/quality/accessibility.mjs)，本轮均未发现异常。它们不重复计入 510 项用例。

## 运行

先按[构建说明](../README.md)完成一次 Android 构建以缓存依赖。Windows 下把 `JAVA_HOME` 和 `ANDROID_HOME` 分别指向 JDK 和 Android SDK 安装目录。Chrome 位于非标准路径时用 `CHROME_PATH` 指向可执行文件。进入仓库根目录运行。

```powershell
pnpm --dir dev/quality install --frozen-lockfile --ignore-scripts
./scripts/Test-YicanFit.ps1
./scripts/Export-TestCases.ps1
```

```powershell
# 单独运行某一组
./scripts/Test-YicanFit.ps1 -Suite Android
./scripts/Test-YicanFit.ps1 -Suite Web
./scripts/Test-YicanFit.ps1 -Suite Quality
node dev/browsertest.mjs agenda
```

浏览器用例启用临时 Chrome 配置并依次执行。多个用例共用 `dev/checks/frame.html`，不要同时启动多组。日志写到 `dev/checks/`，用例导出到 `outputs/data/test-cases.csv`。预览文件可用 `node dev/preview.mjs` 生成。

## 模拟器与实机

额外的模拟器测试需要运行名为 `FitnessQA` 的 Android 15 测试 AVD。它们会向模拟器上传测试数据并安装临时测试应用，默认测试套件不执行这一步。可通过 `-Device` 指定序列号。

```powershell
./scripts/Test-YicanFit.ps1 -Suite Emulator -Device emulator-5574
```

本轮通过了 [7 天和 14 天计划合约](../dev/PlanContract.java)、空输入、非法 JSON、401 和 429 模拟响应，以及[服务配置测试](../dev/qaapp/CheckServices.java)。模拟器上也验证了签名覆盖安装、饮水提醒通知跳转、跨天记录、按周滑动和跨年选日。

复测真实用户场景时仍需关注不同手机上的通知延迟、相机识别、户外定位精度与外部地图导航。模型合约使用测试响应，不能替代真实服务的准确率评测。
