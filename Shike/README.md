# 一餐日记 2.3.1

面向安卓的本地运动与饮食日记。包名 `cn.shike.diary`，版本号 19。界面由内置 WebView 加载本机资源。相机、照片识别、GPS 记录、文件分享、健康连接和模型请求由 Android 代码处理。无需会员、登录或商品功能。

## 2.3.1 搭子与室内定位

- 在搭子里说「早上吃了肠粉，肉的」，检查餐次、菜名和参考份量。接着说「牛肉的」「只吃了半份」或点卡片改份量，点「确认记入」后才计入当天。没说具体馅料时会显示同类食物的估算说明，见[内置数据说明](../docs/DATA.md)。
- 「帮我分析今天吃得怎么样」「总结最近七天的饮食和运动」会按问题取当天记录或逐日汇总。缺记录的日期留空。也可以问「推荐晚餐」，先看推荐理由和可操作的餐单，确认后再应用。
- 右上角「搭子设置 → 搭子在线分析」显示使用的模型。先选已配置的问答服务，未配置时可沿用计划 AI。你可以切换回本机。查询时只在需要时附带相关餐食或运动摘要、待确认餐品、候选搭配，以及同一服务最近十分钟内最多两轮当日在线对话。七天汇总发送逐日合计，省略具体菜名和历史对话。不会自动附带照片、体重或定位坐标。服务可能计费。
- 分析请求可以停止。断网、密钥错误或无法解析回复时会说明原因，可使用本机估算或重试。模型返回的文字只用于显示，外部服务不能直接写入日记或修改计划。兼容服务需支持聊天补全接口，参见 [DeepSeek 结构化输出说明](https://api-docs.deepseek.com/zh-cn/guides/json_mode)。
- 室内查天气时，同时使用系统可用的卫星、网络和融合定位来源，仍需精确权限。信号弱时可以取消或手动选城市。若没有合格的新位置，约 10 秒后停止等待。仍有精确权限时，可显示六小时内的上次天气与时间，供查看。附近门店、轨迹和训练建议不会把这份缓存当作新位置。参考 [Android LocationManager](https://developer.android.com/reference/android/location/LocationManager)。

## 2.3.0 今日与运动

- 底栏保留「今日」「运动」「我的」。从「今日」点「计划总览」查看完整周期或调整训练，从「饮食详情」查看营养和用餐安排。已记录的食物优先显示，方便核对临时换菜后的摄入量。
- 日期栏以选中日为中心，前后三天都能直接点选。可左右滑动翻周、点日期展开月历、点「今天」回到当天。将来日期用于预览计划，过去日期可以补记饮食和运动，也能查看已记的饮水量、戒烟记录。关闭某个习惯入口后，日历标记和历史摘要会同时隐藏该习惯。查看某天的详情再返回，仍停在那一天。
- 「运动」主图显示今天的安排，进行中或暂停的训练优先提供继续入口。居家、户外和器械分类共用这张主图，选择其他项目时仍能找到正在做的训练。
- 首页的饮水和戒烟入口可以分开隐藏。没有戒烟计划时点戒烟入口设置，启用后可以记录烟瘾和回顾。饮水可按杯记、输入容量、撤销和查看近七天的记录。

### 两个热量数字怎么读

「饮食摄入」只统计已记餐食。「运动消耗」按已保存的运动估算高于静息的额外消耗。参考 [2024 成人身体活动汇编](https://pacompendium.com/adult-compendium/) 和 [MET 与能量单位](https://pacompendium.com/unite-conversions/)，用（活动 MET − 1）× 体重（公斤）× 时长（小时）。这只是近似值，实际强度、体重和时长都会影响结果。

仅给有相关资料的 19–59 岁普通成人估算。记录模式、缺体重或无法确定运动强度时显示缺失或部分估算。未完成的计划、步数和全天基础代谢不计入。两个数字分别显示，不拿运动估算抵扣饮食目标。

### 设置饮水提醒

从「今日 → 饮水」进入饮水计划。提醒默认关闭，保存时按需开启手机通知。可选每天、工作日、周末或自选星期，设置起止时间、间隔、免打扰时段和单杯容量。可暂停今天的提醒，也可在达到目标后停止当天提醒。撤销饮水后会重新计算。旧版只设过一个时间的用户仍按原时间提醒，主动修改后才采用新安排。

饮水参考来自[北京市卫生健康委对《中国居民膳食指南（2022）》的解读](https://wjw.beijing.gov.cn/xwzx_20031/xwfb/202610/t20261021_4913349.html)与[湖北省卫健委饮水问答](https://wjw.hubei.gov.cn/bmdt/jkhb/spyy/202006/t20200605_2379105.shtml)。适用场景是温和气候、低活动量的普通成年人。资料符合应用估算条件时，每日饮水参考为男性 1700 毫升、女性 1500 毫升。未选分组时只显示范围。可选择自定义目标或仅记录。运动、出汗及特殊健康情况会改变需求，应用不会依照运动热量强制加量。需要限制液体摄入时请遵医嘱。

提醒时间按手机本地时钟推算。系统节电或后台管理可能延迟通知，应用未申请精确闹钟权限。当天喝水、修改计划和点通知进入饮水页都无须登录。

## 2.2.0 新增内容

### 精确位置

- 首次在「今日」点「定位看天气」，或进入「附近用餐」时选择精确位置。安卓首次可能同时提供精确和大概两项，详见 [Android 定位权限](https://developer.android.com/develop/sensors-and-location/location/permissions/runtime)。应用检查精确位置授权，只有大概位置时不读取坐标、不查附近门店、不开启路线记录。可以点「应用定位权限」回到系统设置。
- 自动定位只接受系统报告的水平误差大于 0 米且不超过 30 米、距采样时间不超过 12 秒的定位点。显示的米数为手机估计值，室内或高层建筑附近可能一直等不到合格信号。前台开启跟随位置天气后会自动刷新。「手动选择城市」仅查询指定城市的天气，不会作为附近用餐或运动路线的出发点。
- 临时位置用于查询气象、城市和附近门店。自动获取的经纬度不写入天气日记。天气服务及所选查店服务会接收查询坐标，按六位小数传递，系统地名查询使用定位点。饮食搭配建议只使用城市、区等位置文字，不附定位坐标。高德导航由外部应用独立处理定位。

### 运动地图

- 进入「运动 → 户外」，可选择健走、户外跑步、骑行、徒步和越野跑。手机定位开启后，首个合格定位点到来才加载地图。「全程」适配整条路线，「跟随」回到最新位置。拖动、缩放会暂时停用跟随。右上角可全屏，按返回键先退出全屏。
- 路线使用 GPS 坐标，在本机日记中保存。暂停、长时间失去有效信号会分段，恢复定位后不跨断点累计距离。失去信号时标注最后的位置。没有有效点时仍可保留时长。关闭「记录轨迹」可只计时。
- 「街道地图」使用可视区域的地图编号在线请求底图，服务端可由编号推知查看的区域。可在开始运动前关闭，也可在地图左上角切换。未联网且没有可用缓存时仍可看轨迹。运动详情可收藏、导航到起点或导出 GPX。导出文件含精确路线，分享前请考虑是否涉及家庭、学校和工作地点。
- 交互预览使用本地生成的示例街区与模拟轨迹。安卓版使用 [Leaflet 1.9.4](https://leafletjs.com/reference.html) 和 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 数据，遵循[标准地图服务使用说明](https://operations.osmfoundation.org/policies/tiles/)。地图组件和许可存放在 `app/src/main/assets/vendor`。公开大规模部署前应评估容量和服务商。底图可用性受网络和地区影响。

### 运动专注

在「我的 → 我的设置 → 运动专注」自选「超过热量参考时提醒」，默认关闭。仅在当日实记高于已设参考时显示可关闭的提示，可核对记录、休息或选择轻松活动。只记录模式和未达到年龄要求的用户不显示这条提示。

运动中点「专注」并确认，可用 [Android 屏幕固定](https://support.google.com/android/answer/9455138?hl=zh-Hans) 临时留在当前页面。实际固定后计时 5 分钟。可随时点「退出专注」，也可使用系统手势。暂停、结束或离开训练页会请求解除固定。记餐不会触发屏幕固定，不需要完成运动才允许退出。运动专注不请求设备管理员或无障碍权限，拒绝系统确认仍可继续记录。旧版的「点单暂停」是独立的可选功能，经用户另行启用无障碍服务后可在指定外卖应用打开时提醒。

## 搭子、运动和选餐

在「今日」进入搭子，点相机或用文字输入。安卓端也可用系统的语音输入，识别后的文字可以修改，发送后才执行。常用指令在本机解析，无需下载模型。自由问答与计划操作相互独立，模型的文本回复不会直接操作日记。

- 拍照时按选定的餐次或离拍摄时间最近的一餐归类。只有在前台主动使用应用相机，当天、该餐次未记录且没有冲突草稿，识别分区和高分菜名一致、没有重复或未确认菜品时，才会按参考份量自动记入。可从搭子右上角关闭自动记餐。没有后台拍摄或遍历相册。
- 导入相册、识别不确定、补记往日、同餐追加、手动改过或处于记录模式时，需要用户核对。每个区域可放大对照，核对后接着选下一道。可以放下草稿，再记新的一餐。草稿列表按日期和餐次区分，最多暂存 20 份。
- 说「午餐吃了半碗米饭和一个鸡蛋」可一次整理多道菜。刚保存后接着说「米饭只吃了半碗」「这餐只吃了一半」或「还喝了一杯牛奶」，先在原餐草稿中调整，确认更新后替换。修改途中原记录仍在。点「撤销修改」只恢复上一个保存版本。原始回执上的「撤销记餐」会移除这笔记录。
- 从搭子右上角进入「到点提醒我」，打开「搭子提醒拍照」并保存。提醒默认关闭，依赖手机允许通知，按早餐、午餐和晚餐时间安排。已记餐会跳过。点通知可进入对应餐次或继续核对。
- 说「推荐一节工位坐姿训练」先看预览。说「今天只有 15 分钟，改成室内练」可改当天课表。说「今天加班，把训练挪到明天」会预览顺延至一周内下一个可用休息日的安排。「今天和明天的训练对调」只互换两天。涉及多个日期时先预览再确认。撤销时校验原安排、当前进度与这次操作的标记。
- 说「推荐晚餐，食堂想吃牛肉」「晚餐换成外卖，不要鸡蛋」可选一餐。食谱先过滤已设定的饮食方式和忌口，再根据场景、常见食材、偏好、目标和最近吃过的内容排序。预算影响推荐排序，餐厅售卖情况、价格与配料请向店家核实。餐品图只作示意。食物过敏和医疗限制需自行与专业人员核实。
- 运动页提供 60 节课程、60 项动作示范、9 套器械模板和 8 个专项，课程及动作分别计数。饮食详情有 184 套搭配，其中 24 套为新增的免开火组合，可按食材搜索或收藏。动作库新增工位、轻有氧、站姿和哑铃练习，返回时保留筛选。新增配图见[美术资源说明](美术资源说明.md)。


## 日常使用

- 首次设置中途离开，回到「今日」点「继续设置计划」，从上次确认的步骤接着填。确定周期时可直接更换目标、场地和用餐方式。
- 暂停训练后，今日与计划总览提供同一条续练入口。训练完成后可直接查看记录。短距离显示为米，跑步显示每公里配速，骑行显示时速。
- 从「今日 → 搜食物」一次输入「半碗米饭、两个鸡蛋、100克西兰花」。匹配结果需要核对，没识别的菜可以改名或补录。通过常用份量换算出的克数可编辑。页面上也能复用近 14 天相同餐次的最近一餐，金额和照片不会复制。
- 搜索过程中返回或重启可继续清单。按实际分量记录后，计划仍可查看，已记的餐不会再整份叠加。误记一顿可立即撤销，多道菜同时撤回。手动补记保留选中日期。
- 在「我的 → 我的设置 → 首页快捷入口」选择是否显示喝水和戒烟。启动后无须创建账号。

## 从周期开始

选择主要目标后，按身高、年龄、体重和期望周数依次设置。各页可以拖动刻度、点数字输入或用加减键。小于 19 岁的用户不使用本版自动估算。孕期、产后恢复、哺乳期或遵医嘱场景保留记录模式。

- 周期支持 1 到 26 个整周，从确认预览所用的本地日期开始。4、8、12 周是便于复盘的产品默认值。用户选择的周数不会改变每日能量调整幅度，也不代表体重达标期限。
- 配置「计划与餐照 AI」后，点击生成会优先通过它编排。仅配置问答服务且未单独移除计划服务时会沿用问答接口。未配置时用本机规则。只有用户点击生成才请求服务。
- 每段最多 14 天，末段可以是 7 天。每次提交周期长度、当前阶段、近期安排、目标、能量参考、场地经验、训练时间限制、用餐偏好与本机筛选后的候选编号。应用不向此接口发送姓名、体重、精确位置、餐照或聊天记录。请求可能计费。餐照功能有独立发送确认。
- 服务返回逐日课程或器械模板、时长与四份食谱编号。本机检查候选范围、天数、日期、休息安排和时长。每段验证通过后保存在本机。进入后台后不再自动请求下一段。当天重开可主动续编或改用本机编排。跨日或改变条件后会重新编排，未完成的草稿也要求沿用原服务地址和模型。中断前未回复的请求可能已计费。
- 只有整周期通过并点击开始，数据才会写入日记。覆盖已安排的日程会结束当前专项，不删除已完成的饮食、体重和运动记录。启用新专项或手动调换后，以新的日历为准。天气条件会影响户外项目当日的室内替代。
- 旧版七天 AI 计划保留读取路径，旧用户可在「今日 → 计划总览 → 调整计划 → 安排新周期」开始。普通计划换周期后，可在该菜单一次性恢复上一版计划和偏好，已完成的记录保留。记录模式不开放此操作。生效后点「完整周期」，选周次看训练表或餐单，选日期看动作和各餐分量。

## 主要文件

| 位置 | 作用 |
| --- | --- |
| app/src/main/assets/agenda.js、agenda.css、activity-energy.js | 今日、选日、实记摄入和运动消耗 |
| app/src/main/assets/water.js、water.css | 按杯记录、七天趋势、目标与提醒配置 |
| Android Hydration.java、WaterSchedule.java、Reminders.java | 饮水配置、下次提醒推算、调度与通知 |
| app/src/main/assets/guide-setup.js、drafts.js | 单项刻度输入、目标与估算、草稿和提交 |
| app/src/main/assets/plan-ai.js、cycle.js、cycle.css | 周期建议、分段编排、校验、整周及单日明细 |
| app/src/main/assets/program.js、series.js | 训练日历、手动替换、专项安排 |
| app/src/main/assets/moves.js、pose.js、player.js、gym.js | 课程拆分、离线 3D 示范、跟练、器械记组与计时 |
| app/src/main/assets/chat.js、buddy-ai.js、buddy-draft.js、buddy-actions.js、buddy-coach.js、buddy-reschedule.js、buddy-food.js | 搭子对话、按日调整与撤销、换餐 |
| app/src/main/assets/buddy-photo.js、meal-inbox.js、meal-check.js、meal-batch.js、schedule.js | 主动记餐、核对与更正、待处理草稿、按时提醒 |
| app/src/main/assets/discovery.js、library.js、meal-ideas.js、market.js | 运动库、动作课程互查、食谱推荐与筛选 |
| app/src/main/java/cn/shike/diary/DishPrediction.java、MealRegions.java、Reminders.java | 菜名判定、餐盘分区、安卓通知 |
| app/src/main/assets/fuel.js、guide-menu.js、basket.js、meal-text.js、food-zh.js | 餐单、营养、食物搜索、中文份量与多菜核对 |
| app/src/main/java/cn/shike/diary/MealAI.java、BuddyAnalysis.java、MainActivity.java、ServicePreferences.java | API 请求、Android 数据桥接与凭据保存 |
| app/src/main/java/cn/shike/diary/TrackService.java、PreciseLocation.java、LocationQuality.java | 精确权限、信号与运动轨迹过滤 |
| app/src/main/java/cn/shike/diary/TrainingWeather.java、DiningPlaces.java、DiningNavigation.java | 气象、附近门店、路线起点导航 |
| app/src/main/assets/route-map.js、outdoor.js 和 Android MapTiles.java | 运动中地图、路线回看与底图缓存 |
| app/src/main/assets/workout-focus.js 和 Android WorkoutFocus.java | 可选提醒与运动页固定 |

数据和设置在 Android 应用私有空间内。本版没有云同步。卸载或清空数据会删除本地记录。源码包与 APK 均不内置私人 API 密钥。本机配置的服务令牌用 [Android Keystore](https://developer.android.com/privacy-and-security/keystore) 管理的密钥加密。旧版明文令牌在迁移时转换，改用其他服务地址需要重新提供令牌。不要分发含个人凭证的构建。

## 构建

1. 准备 JDK 17 或兼容的 JBR 21、Android SDK Platform 35 和 Build Tools 35.0.0。Java 编译目标为 17。在本目录运行 `./tools/check-dependencies.ps1` 校验本地依赖。详见[依赖清单与来源](tools/third-party-dependencies.md)。
2. 在 Android Studio 中打开本目录，或设置好 ANDROID_HOME 后运行 `gradlew.bat :app:assembleDebug`。第一次构建需下载 Gradle 和 Android 构建插件。
3. 正式版请运行 `gradlew.bat :app:assembleRelease`，再用自己的 Android 签名密钥签名。不同签名的安装包无法覆盖安装。

项目附带 Java、界面脚本、离线食物库、视觉模型、运行库 AAR 和两种 64 位 CPU 对应的语言模型 JNI 库。生成式聊天权重单独分发。若需重新编译 JNI，可使用 llama-cpp-python 0.3.8 源码包中的 vendor/llama.cpp 作为 LLAMA_SOURCE_DIR，以 Android NDK 26.1、CMake 3.28 和 native/CMakeLists.txt 构建 shike_chat。预编译库已满足普通 APK 构建需求。

## 素材与数据来源

- 美国农业部 SR Legacy 2018 营养素按每百克计算，常用中文名称映射到原始 FDC 条目。保留食物编号和原营养数据。常见混合菜另列为做法估值。可使用 tools/food_data.py 从 SR Legacy CSV 压缩包生成食物表。[USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/)
- 食物照片先由 Google Mobile Food Segmenter V1（Apache 2.0）分区，再逐区通过 AIY Food V1 与量化 Swin Food-101 匹配菜名。分割模型输出含背景、餐具在内的 26 类，近似区域、重叠食物与混合菜仍需人工核对。用户可增加遗漏食物、删除重复项和修正名称。克数按食物参考份量预填，最终根据实际吃下的量估算热量。[Google Mobile Food Segmenter](https://www.kaggle.com/models/google/mobile-food-segmenter-v1) · [Google AIY](https://www.kaggle.com/models/google/aiy/tfLite/vision-classifier-food-v1/1) · [Swin Food-101](https://huggingface.co/onnx-community/swin-finetuned-food101-ONNX)
- 自由聊天模型是 Apache 2.0 许可的 Qwen2.5 0.5B Instruct Q4_K_M，使用 MIT 许可的 llama.cpp 推理。[Qwen GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) · [llama.cpp](https://github.com/ggml-org/llama.cpp)
- 成人每日能量维持需要量估算来自加拿大卫生部 19 岁及以上成人公式。[公式表](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html)
- 餐食图标使用 MIT 许可的 Fluent Emoji，界面图标使用 Apache 2.0 许可的 Material Icons。许可文本随 APK 及源码提供。[Fluent Emoji](https://github.com/microsoft/fluentui-emoji) · [Material Icons](https://github.com/google/material-design-icons)
- 动作示范以 [Grab3D Female Athlete](https://grab3d.com/models/characters/female-athlete/) 的 CC0 骨骼模型为基础，自行编排动作、摄影机与器械，使用 [Three.js](https://threejs.org/) r176 渲染。依赖的 MIT 许可见源码包 dev/motion/package/LICENSE。训练和专项封面为此项目生成的插图。未使用 Keep 课程视频或标志。
- 训练时间与分组参考 [NHS 跑走课程](https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan/)、[NHS 坐姿练习](https://www.nhs.uk/live-well/exercise/sitting-exercises/)、[NHS 力量练习](https://www.nhs.uk/live-well/exercise/strength-exercises/) 和 [CDC 成人活动](https://www.cdc.gov/physical-activity-basics/adding-adults/what-counts.html)。运动消耗参考 [2024 Adult Compendium](https://pacompendium.com/adult-compendium/)，只作估算。
- 餐食多样性参考 [WHO 健康饮食](https://www.who.int/news-room/fact-sheets/detail/healthy-diet)。饮食和身体数据参考 [国家卫生健康委体重管理指导原则（2024 年版）](https://www.nhc.gov.cn/wjw/ylyjs/202412/b3d40e0141834897808ce6c9dce76a60/files/1736390749000_59785.pdf)、[中国营养学会膳食指南](https://dg.cnsoc.org/article/04/K7tlcs-UQh67DBC5XY1Jqw.html)。
- AI 服务参数见 [DeepSeek 模型文档](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) 和 [JSON 输出说明](https://api-docs.deepseek.com/zh-cn/guides/json_mode)。计划只要求文本模型的结构化输出。照片核对需要模型支持图像。

## 复现与验证

源码包解压后，用 Android Studio 打开 Shike。构建 APK 无需渲染工具。以下命令从 Shike 与 dev 的共同上级目录执行。开发机使用 PowerShell 7、Node.js 24、pnpm 11 及 Chrome，可通过 CHROME_PATH 指定 Chrome 可执行文件。

先完成一次 Android 构建并缓存依赖，配置 JAVA_HOME 和 ANDROID_HOME。质量检查的 Node 依赖仅用于开发。中文目录下建议通过 lint.ps1 运行单元测试，该脚本会为 Windows 调整 Gradle 测试进程的启动参数。

```powershell
pnpm --dir dev/quality install --frozen-lockfile
if ($LASTEXITCODE) { throw 'pnpm' }
foreach ($task in 'format','review') {
    node "dev/quality/$task.mjs"
    if ($LASTEXITCODE) { throw $task }
}
./dev/quality/xml.ps1
./dev/lint.ps1
if ($LASTEXITCODE) { throw 'Android' }
node dev/preview.mjs
if ($LASTEXITCODE) { throw 'preview' }
foreach ($test in 'agenda','flows','edges','focus','cyclecheck','usability','buddy','experience','routefocus','layout','quality/accessibility','previewtest','board') {
    node dev/browsertest.mjs $test
    if ($LASTEXITCODE -ne 0) { throw $test }
}
```

网页预览使用固定样例与本地模拟结果，没有 API 访问。测试使用独立的临时浏览器目录。Android 合约测试可在完成 cyclecheck 后运行 dev/contract.ps1，还需名为 FitnessQA 的安卓 15 模拟器（默认 emulator-5574）。执行 dev/service-check.ps1 可在该模拟器独立测试应用中检查令牌迁移、服务变更和清除。计划合约测试只在独立测试进程中使用内存响应，覆盖 7 天、14 天、格式错误与服务报错。通过 dev/flow-check.ps1 可另外验证 WebView、安卓模型请求、日记保存与模拟网络定位，详见[测试说明](../docs/TESTING.md)。项目的 60 段示范均已内置。要重新渲染，请安装含 libx264 的 FFmpeg 并执行 `node dev/motion/run.mjs make`，也可在 make 后追加单个动作 ID。

已验证签名、Android 15 模拟器覆盖安装与本机记录恢复、首次设置恢复、训练播放、器械组数、模拟轨迹、跨年周期和页面布局。云端实付调用、手机相机精度、户外 GPS 精度、第三方地图实际路线和特定手机的后台管理需在各自设备和服务环境复测。
