# 内置数据与导出

[查看 v2.3.1 发布包](https://github.com/HahaXiong0204/YicanFit/releases/tag/v2.3.1)　·　[返回项目首页](../README.md)

应用直接使用 [assets](../Shike/app/src/main/assets/) 下的静态数据。导出表可用 Excel 或其他支持 UTF-8 的工具打开。表格是开发用快照，修改它们不会改变 APK 内的数据。

| 导出文件 | 记录数 | 源数据与字段 |
| --- | ---: | --- |
| `foods.csv` | 7,890 | [foods.js](../Shike/app/src/main/assets/foods.js) 和 [regional-food.js](../Shike/app/src/main/assets/regional-food.js) 的食物索引、每百克营养、参考份量和来源 |
| `recipes.csv` | 184 | [guide-menu.js](../Shike/app/src/main/assets/guide-menu.js) 的餐次、食谱、准备时间和做法 |
| `recipe-ingredients.csv` | 778 | 连接食谱序号与食物索引，每行一种食材及其参考克数 |
| `movements.csv` | 60 | [moves.js](../Shike/app/src/main/assets/moves.js) 和 [gym.js](../Shike/app/src/main/assets/gym.js) 中的 48 个常规动作、12 个器械动作和对应视频路径 |
| `classes.csv` | 60 | 跟练课程、类别、时长、难度和动作顺序 |
| `strength.csv` | 9 | 力量训练模板和动作顺序 |
| `programs.csv` | 189 | [series.js](../Shike/app/src/main/assets/series.js) 中的 8 个专项，共 27 周，按日展开并保留休息日 |
| `test-cases.csv` | 548 | [用例清单](test-cases.csv)，按测试组列出检查内容和脚本路径 |

## 食物与食谱

食物索引从 0 开始，食谱序号从 1 开始。营养值按可食部分每 100 克计，份量列以克为单位。食物可有多个中文名称或共享原始编号，行数不等于不重复的原料数。7,852 行有 FDC 编号，32 行标为 `estimate`，其余 6 行为本版追加的肠粉条目。避免直接重排已有索引，旧日记和食谱会引用它们。

牛肉、叉烧、鲜虾、带子和罗汉斋肠粉的每百克参考值取自[香港食物安全中心《中式点心的营养素含量》附表](https://www.cfs.gov.hk/english/programme/programme_rafs/files/20070227_ra_dim_sum_pdf_full_e.pdf#page=35)。只说「肉的」时暂用牛肉和叉烧两项的均值，标记为 `estimate-meat-roll`。每份 200 克是可修改的输入初值，不代表店家实际份量。测试中提到的 125 千卡对应此估值的 100 克，另加的酱料需单独记录。

[生成脚本](../Shike/tools/food_data.py)读取 [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/) 的 SR Legacy 2018 CSV 压缩包。仓库已包含生成结果。若要更新源库，先在独立工作副本运行并核对索引变化。

## 模型与动作文件

- `plates.tflite`、`food.tflite`、`common.onnx` 及标签文件用于餐照分区和食物候选匹配。来源、许可说明与使用限制见[项目说明](../Shike/README.md)。
- 可选聊天模型由用户单独下载或导入。仓库中只保留聊天接口、原生运行库和使用说明。
- [films](../Shike/app/src/main/assets/films/) 内每段视频以动作 ID 命名。跟练课程会组合多个动作。视频制作工具见 [dev/motion](../dev/motion/)。
- 导出工具只读取内置数据结构。表格中没有个人体重、餐照、真实地点、设备日志、服务密钥或用户运动轨迹。

## 重新导出

按[测试说明](TESTING.md)准备 Node、Chrome 和 PowerShell 环境。从仓库根目录执行以下命令。

```powershell
node dev/browsertest.mjs export-data
./scripts/Test-YicanFit.ps1
./scripts/Export-TestCases.ps1
```

文件写到 `outputs/data/`。用例清单取自已经执行的 Android 单元测试和浏览器断言。布局扫描、自动无障碍检查和模拟器验证单独统计。
