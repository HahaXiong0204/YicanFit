# 验证与测试用例

[返回项目首页](../README.md)　·　[查看 548 项用例和源码路径](test-cases.csv)　·　[数据字典](DATA.md)

## v2.3.1 实测范围

使用 PowerShell 7、Node.js 24、Chrome、pnpm 11、JBR 21 和 Android SDK 35。Debug 和 Release 均可构建。Release 版 Android Lint 为 0 个错误和 1 条启用 WebView JavaScript 的提示。应用使用内置脚本，限制了导航及文件访问。

| 验证项 | 结果 | 主要内容 |
| --- | ---: | --- |
| [Android 单元测试](../Shike/app/src/test/java/cn/shike/diary/) | 40 项通过 | 饮水提醒调度、位置精度、地图瓦片、餐食接口与搭子 |
| [今日、饮水、跨周和回顾](../dev/agenda.mjs) | 53 项通过 | 日期切换、摄入与消耗、达标暂停、撤销、隐私设置 |
| [搭子](../dev/buddy.mjs) | 115 项通过 | 口语记餐、追问、份量修正、周分析、撤销、换课和服务异常 |
| [路线与专注](../dev/routefocus.mjs) | 80 项通过 | 轨迹、地图交互、定位失效和暂停恢复 |
| [综合体验](../dev/experience.mjs) | 67 项通过 | 课程、食物份量、修改和撤销 |
| [可用性](../dev/usability.mjs) | 52 项通过 | 快捷流程、返回、训练与摘要 |
| [周期安排](../dev/cyclecheck.mjs) | 34 项通过 | 计划生成、跨周和分段校验 |
| [离线预览](../dev/previewtest.mjs) | 35 项通过 | 预览跳转、交互和重置 |
| [界面重点](../dev/focus.mjs) | 27 项通过 | 主要操作在不同宽度下的可达性 |
| [日常流程](../dev/flows.mjs) | 24 项通过 | 从设置到记录 |
| [边界条件](../dev/edges.mjs) | 21 项通过 | 专项安排、饮食偏好和动作计时 |

上述浏览器检查共 508 项，另有 [544 个布局组合](../dev/layout.mjs) 和 [106 个页面的自动无障碍扫描](../dev/quality/accessibility.mjs)，本轮均未发现异常。它们不重复计入 548 项用例。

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

除 [7 天和 14 天计划合约](../dev/PlanContract.java)、空输入、非法 JSON、401 和 429 模拟响应及 [22 项服务配置检查](../dev/qaapp/CheckServices.java) 外，本轮还执行了 [Android 对话与定位联调](../dev/flow/DiaryFlow.java)。可单独运行 `./dev/flow-check.ps1`。请在已开启系统定位、没有其他模拟位置源的专用 FitnessQA 模拟器中运行。脚本只安装独立包 `cn.shike.diary.flowqa`，完成后卸载。该测试包去掉了联网权限，使用内存响应。正式 APK 不含该测试入口。

| 测试操作 | 实测结果 |
| --- | --- |
| 只配置计划 AI，发「早上吃了肠粉，肉的」 | 发送一次模型请求，出现一份待确认的肉肠粉 |
| 问「这份热量怎么算的」，再说「只吃了半份」 | 同一张卡片变为 100 克，确认后读回一条早餐 |
| 问最近七天记录，再关闭在线分析 | 摘要涵盖指定日期，关闭后不再调用服务 |
| 不提供 GPS，仅返回误差 115 米的网络点 | 提示信号较弱，约 10 秒结束等待，保留重试入口 |
| 重试后返回误差 19 米的网络点 | 接收有效位置，天气地点不保存经纬度 |

另在 Android 15 模拟器检查了从 2.3.0 到 2.3.1 的同签名覆盖安装，原有训练进度保留。未用用户密钥调用付费服务。模型回复质量、手机室内外定位精度、相机、通知延迟和外部地图路线仍受设备与实际服务影响。
