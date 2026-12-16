# ICTime Plus（铁牛时间与稀有链计算）

基于 [ICTime](https://greasyfork.org/zh-CN/scripts/573779-ictime)（by `dakonglong`）在 MIT 协议下重构与扩展的 *Milky Way Idle*（MWI）用户脚本，面向铁牛（IronCow）玩法深度增强 **战斗掉落 EPH 模拟接入**、**稀有转化马尔可夫链全链路规划** 与 **工时计算准确性**。

---

## 📦 安装方式

1. 安装浏览器脚本管理器（推荐 **Violentmonkey** 或 **Tampermonkey**）。
2. 点击或导入以下脚本直链进行安装：
   - 👉 https://raw.githubusercontent.com/nazocthun/ic-time-plus/main/dist/ICTime.user.js
3. 支持的游戏域名：
   - `https://www.milkywayidle.com/*` / `https://test.milkywayidle.com/*`
   - `https://www.milkywayidlecn.com/*` / `https://test.milkywayidlecn.com/*`

> **提示**：本脚本使用独立命名空间 `@namespace https://github.com/nazocthun/ic-time-plus`，与原版 ICTime 不冲突；但为避免界面重复渲染，**请勿同时启用原版 ICTime 与本脚本**。

---

## ✨ 核心功能与增强

### ⚔️ 战斗掉落 EPH 与内嵌战斗模拟器
- **真实战斗引擎集成**：内嵌 [shykai/MWICombatSimulatorTest](https://shykai.github.io/MWICombatSimulatorTest/dist/) 计算核心，支持多套配装自动择优，一键批量模拟所有 `1P` 单刷/星球地图 `T0–T5`。
- **死亡上限剪枝**：支持 `0` 与 `≤1` 次/小时两种死亡上限策略，当低阶已达到上限或无遭遇战时自动剪枝跳过更高阶，节省大量模拟时间。
- **单人 / 组队独立管理**：单一怪物图严格限制 `1P`；星球图支持 `1P / 2P / 3P` 配置，且 `1P` 批量模拟更新不会覆盖手动配置好的 `2P / 3P` 数据；所有已接入地图与阶数按全图最低单件工时自动参与材料定价。
- **消耗品与掉落加成**：支持战斗饮料与食物消耗（各上限 3 个），并自动识别与支持手动覆盖 **幸运咖啡（掉落率，含饮品浓度加成）** 及 **社区 Buff（掉落数量）**。
- **星球分组与中文化**：55 张非地牢战斗地图按 11 个星球折叠分组（支持全部展开/折叠），统一展示官方中文名称。

### ⚗️ 稀有转化链规划（马尔可夫链精确求解）
- **10 组预设入口**：固定展示 9 条核心稀有链（太阳石、暴饮能量、至高催化剂、精通之油、专精之线、洞察之枝、保护之镜、保护碎片、贤者之石）+ `自定义目标`（内置贪食能量、太阳石碎片、贤者之石碎片、火风暴等快捷选择及全物品搜索）。
- **背包清仓产出（正推）**：直接读取实时背包数量与可调循环回收策略，给出 `无加成`、`仅催化茶`、`转化催化剂`、`转化+茶`、`至高+茶` 5 种方案的期望产出、标准差及总工时对比。
- **最省工时路线（倒推）**：自动展平 **无 / 转化(+15%) / 至高(+25%)** 三种催化剂方案统一排序，完整计入上游原料制备、催化剂制作耗时（含节约率）、炼金动作与催化茶成本。
- **全链路拆解弹窗**：点击任意最省工时路线，弹窗展示 4 项总工时公式拆分、可逐级展开的上游原料递归成本树，以及逐阶段马尔可夫状态转移表。

### 🔮 贤者之石双路线与无限工时边界（`∞`）
- **贤者之石路线开关**：在设置页提供迷宫路线开关（默认关闭，按纯转化路线兜底计算；开启且迷宫层数 ≥ 7 时切换为迷宫采集者披风路线，并标注 `需 X 趟迷宫`）。
- **未配置材料按 `∞` 计价**：对于无采集/制作动作且未在「⚔️ 战斗掉落 EPH」或特殊来源中配置获取方式的材料，统一按无限时间（`null` / `∞`）处理并向所有下游配方传播，防止未配置战斗料以 `0s` 干扰最省路线排序。

### 🗺️ 地牢设置与架构交互优化
- **平铺地牢配置**：精简地牢宝箱与精炼宝箱为平铺卡片，自动计入开箱钥匙耗时；刷新按钮统一收纳至设置页。
- **性能与交互细节**：全局合并为单个 `MutationObserver`、重绘保持滚动位置、消除嵌套滚动条、全部搜索框支持中文输入法（IME）防抖与一键清空 `×`。

---

## 🛠️ 本地开发与验证

### 目录结构

```text
├── ICTime.orig.user.js                # 原版 ICTime v1.0.37 基准脚本
├── build.mjs                          # 零依赖打包器，生成 dist/ICTime.user.js
├── dist/ICTime.user.js                # 最终输出的完整单文件用户脚本
├── src/
│   ├── core/
│   │   ├── dom-hub.js                 # 全局单 DOM Observer、防滚跳与 IME 搜索框工具
│   │   ├── transmute-engine.js        # 反向转化图、马尔可夫链求解器与稀有链定价
│   │   ├── combat-drop-engine.js      # 战斗 EPH、掉落 Buff、消耗品与最低单价汇总
│   │   └── combat-sim-engine.js       # 内嵌 shykai 战斗模拟 Web Worker 调度器
│   ├── ui/
│   │   ├── combat-eph-panel.js        # ⚔️ 战斗掉落 EPH 面板
│   │   ├── rare-chain-panel.js        # ⚗️ 稀有转化链面板与拆解弹窗
│   │   └── timecalc-settings-panel.js # 顶栏时间计算、地牢平铺配置与迷宫开关设置
│   └── vendor/
│       └── shykai-combat-sim-chunks.js # 战斗模拟核心代码块
├── scripts/extract-sim-chunks.mjs     # 战斗模拟代码块提取脚本
└── test/
    ├── verify.mjs                     # 21 项 Node VM 自动化验证套件
    └── fixtures/                      # 自包含测试数据夹具
```

### 构建与测试

需要 Node.js（支持 ESM）：

```bash
node build.mjs && node --check dist/ICTime.user.js && node test/verify.mjs
```

---

## 📄 开源协议与致谢

本项目基于 **MIT License** 开源，详见 [LICENSE](LICENSE)。

- 感谢 `dakonglong` 开发原版 **ICTime**。
- 感谢 [shykai/MWICombatSimulatorTest](https://github.com/shykai/MWICombatSimulatorTest) 提供的战斗模拟核心引擎（MIT License）。
- 感谢 [SoloSim](https://greasyfork.org/en/scripts/568289-solosim-milky-way-idle-solo-combat-simulator)（by `frotty`）在早期战斗模拟接入设计上的启发。
