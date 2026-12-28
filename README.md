# ICTime Plus（铁牛时间与稀有链计算）

基于 [ICTime](https://greasyfork.org/zh-CN/scripts/573779-ictime)（by `dakonglong`）在 MIT 协议下重构与扩展的 *Milky Way Idle*（MWI）用户脚本，面向铁牛（IronCow）玩法深度增强 **战斗掉落 EPH 模拟接入**、**稀有转化马尔可夫链全链路规划**、**精华来源多维对比**、**铁牛强化工时计算** 与 **工时计算准确性**。

---

## 安装方式

1. 安装浏览器脚本管理器（推荐 **Violentmonkey** 或 **Tampermonkey**）。
2. 从 Greasy Fork 安装（推荐，自动更新）：
   - 👉 https://greasyfork.org/zh-CN/scripts/612319-ictime-plus
   - 或通过 GitHub 直链安装：https://raw.githubusercontent.com/nazocthun/ic-time-plus/main/dist/ICTime.user.js
3. 支持的游戏域名：
   - `https://www.milkywayidle.com/*` / `https://test.milkywayidle.com/*`
   - `https://www.milkywayidlecn.com/*` / `https://test.milkywayidlecn.com/*`

> **提示**：本脚本使用独立命名空间 `@namespace https://github.com/nazocthun/ic-time-plus`，与原版 ICTime 不冲突；但为避免界面重复渲染，**请勿同时启用原版 ICTime 与本脚本**。

---

## 核心功能与增强

顶栏统一提供 6 个独立功能页签：**地牢配置**｜**战斗配置**｜**炼金配置**｜**精华来源**｜**强化计算**｜**设置**，并采用游戏原生 SVG 图标与 **450px 窄屏响应式布局**（容器查询 + 首列吸顶横向滚动）。

### 1. 战斗配置（战斗掉落 EPH 与内嵌战斗模拟器）
- **真实战斗引擎集成（已同步巨龙星球 & 星座神殿正式版）**：内嵌 [shykai/MWICombatSimulatorTest](https://shykai.github.io/MWICombatSimulatorTest/dist/) 最新计算核心，完整支持 **腰带与符石（Talisman）**、新版 T1–T5 怪物倍率、新武器特效与多套配装自动择优，一键批量模拟所有 `1P` 单刷/星球地图 `T0–T5`。
- **深度性能提速（综合提速 5–10×）**：零分配 `getBuffBoost`、原生二叉最小堆 `EventQueue`、同步事件主循环、死亡超限数学早停、自适应多核 Worker 池（桌面端最多 12 线程）与事件驱动队列，配合 `0` / `≤1` 次/小时死亡上限自动剪枝跳过更高阶。
- **单人 / 组队独立管理**：单一怪物图严格限制 `1P`；星球图支持 `1P / 2P / 3P` 配置，且 `1P` 批量模拟更新不会覆盖手动配置好的 `2P / 3P` 数据；所有已接入地图与阶数按全图最低单件工时自动参与材料定价。
- **消耗品与掉落加成**：支持战斗饮料与食物消耗（各上限 3 个），并自动识别与支持手动覆盖 **幸运咖啡（掉落率，含饮品浓度加成）** 及 **社区 Buff（掉落数量）**。
- **星球分组与中文化**：59 张非地牢战斗地图按 12 个星球折叠分组（含**巨龙星球**及常青龙/冰火龙/天空龙，支持全部展开/折叠），统一展示官方中文名称与原生怪物/星球图标。

### 2. 炼金配置（稀有转化链规划与马尔可夫链精确求解）
- **10 组预设入口**：固定展示 9 条核心稀有链（太阳石、暴饮能量、至高催化剂、精通之油、专精之线、洞察之枝、保护之镜、保护碎片、贤者之石）+ `自定义目标`（内置贪食能量、太阳石碎片、贤者之石碎片、火风暴等快捷选择及全物品搜索）。
- **背包清仓产出（正推）**：读取实时背包数量与可调循环回收策略，给出 `无加成`、`仅催化茶`、`转化催化剂`、`转化+茶`、`至高+茶` 5 种方案的期望产出、标准差及总工时对比。
- **最省工时路线（倒推）**：自动展平 **无 / 转化(+15%) / 至高(+25%)** 三种催化剂方案统一排序，完整计入上游原料制备、催化剂制作耗时（含节约率）、炼金动作、催化茶成本及可选附带稀有产出抵扣；支持「不含稀有掉落」与「仅已计价」筛选。
- **全链路拆解弹窗**：点击任意路线，弹窗展示总工时公式拆分、可逐级展开的上游原料递归成本树，以及逐阶段马尔可夫状态转移表。
- **9×9 宝石联立求解与宝箱来源**：联立求解基础宝石/太阳石/宝箱开箱与转化路线，支持茶叶转化兜底。

### 3. 精华来源（生活 / 战斗 / 地牢多来源工时对比）
- **三大分类总览**：集中展示 **生活精华（10）**、**战斗精华（10）** 与 **地牢精华含迷宫（5）** 的全来源工时对比表（分解×3 催化剂 / 战斗 EPH / 地牢宝箱分摊）。
- **生产附带精华抵扣**：生活精华分解支持开启「计入生产附带精华」，自动抵扣采集/制作原料过程中附带产出的同种精华（含精华发现加成）。
- **灵活筛选与开关**：支持冲泡/裁缝全局分解源切换、战斗精华 EPH 计价开关（未配图回退零工时），以及战斗/生活精华「不含稀有掉落」过滤（自动排除低掉率战斗稀有掉落物及其衍生合成装备）。

### 4. 强化计算（铁牛工时版强化模拟器）
- **铁牛工时体系**：参考 [Milkonomy 强化计算](https://www.milkonomy.top/#/enhancer)，将金币体系重构为铁牛时间成本体系，基于精确马尔可夫链计算期望强化次数、保护次数、经验与单件总工时。
- **What-If 参数覆盖**：支持读取角色实时强化等级、茶饮与配装，也支持临时覆盖参数进行模拟对比。
- **多视角对比**：提供「保护等级对比」「`+1 ~ +20` 阶梯总览」与「保护之镜直购对比」，支持点击查看材料明细与上游工时链路。

### 5. 地牢配置、采集溢出与交互优化
- **平铺地牢配置**：精简地牢宝箱与精炼宝箱为平铺卡片，自动计入开箱钥匙耗时。
- **新采集溢出与副产物加工抵扣（同步上游 ICTime `v1.0.61`）**：支持神圣牛奶/神秘原木/光辉纤维「溢出按 0」及永恒牛奶/远古原木/空灵纤维「副产物加工抵扣」细粒度开关，以及线性加工期望公式、Broyden 暖启动宝石联立加速与 `scheduler.yield()` 异步分帧茶饮推荐。
- **贤者之石双路线与无限工时边界（`∞`）**：设置页提供迷宫路线开关（默认关闭按转化兜底；开启且层数 ≥ 7 时切换为迷宫路线并标注 `需 X 趟迷宫`）；未配置的战斗/特殊材料按 `∞` 计价防止干扰排序。
- **统一 JSON 导入导出**：在设置页集中支持地牢与战斗 EPH 数据的复制、下载 `.json`、粘贴与文件导入。
- **宽窄屏自适应与交互细节**：自动适配宽屏右侧栏与窄屏主窗口内嵌页（窗口缩放或切页自动迁移）；全局合并为单个 `MutationObserver`、重绘保持滚动位置、消除嵌套滚动条、全部搜索框支持中文输入法（IME）防抖与一键清空 `×`。

---

## 本地开发与验证

### 目录结构

```text
├── ICTime.orig.user.js                # 原版 ICTime v1.0.61 基准脚本
├── build.mjs                          # 零依赖打包器，生成 dist/ICTime.user.js
├── dist/ICTime.user.js                # 最终输出的完整单文件用户脚本
├── src/
│   ├── core/
│   │   ├── dom-hub.js                 # 全局单 DOM Observer、防滚跳与 IME 搜索框工具
│   │   ├── transmute-engine.js        # 反向转化图、马尔可夫链求解器与稀有链定价
│   │   ├── combat-drop-engine.js      # 战斗 EPH、掉落 Buff、消耗品与最低单价汇总
│   │   ├── combat-sim-engine.js       # 内嵌 shykai 战斗模拟 Web Worker 调度器
│   │   └── enhancing-engine.js        # 铁牛强化马尔可夫链与保护策略计算引擎
│   ├── ui/
│   │   ├── combat-eph-panel.js        # 战斗配置面板（EPH 模拟与原生 SVG 图标）
│   │   ├── rare-chain-panel.js        # 炼金配置面板与全链路拆解弹窗
│   │   ├── essence-source-panel.js    # 精华来源多维对比面板
│   │   ├── enhancing-calc-panel.js    # 强化计算面板
│   │   └── timecalc-settings-panel.js # 顶栏分页、地牢平铺配置与设置面板
│   └── vendor/
│       └── shykai-combat-sim-chunks.js # 战斗模拟核心代码块
├── scripts/extract-sim-chunks.mjs     # 战斗模拟代码块提取脚本
└── test/
    ├── verify.mjs                     # 36 项 Node VM 自动化验证套件
    └── fixtures/                      # 自包含测试数据夹具
```

### 构建与测试

需要 Node.js（支持 ESM）：

```bash
node build.mjs && node --check dist/ICTime.user.js && node test/verify.mjs
```

---

## 开源协议与致谢

本项目基于 **MIT License** 开源，详见 [LICENSE](LICENSE)。

- 感谢 `dakonglong` 开发原版 **ICTime**。
- 感谢 [shykai/MWICombatSimulatorTest](https://github.com/shykai/MWICombatSimulatorTest) 提供的战斗模拟核心引擎（MIT License）。
- 感谢 [SoloSim](https://greasyfork.org/en/scripts/568289-solosim-milky-way-idle-solo-combat-simulator)（by `frotty`）在早期战斗模拟接入设计上的启发。
- 感谢 [Milkonomy](https://www.milkonomy.top/#/enhancer) 在强化计算交互设计上的参考。
