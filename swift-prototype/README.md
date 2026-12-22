# SwiftUI 原生原型（验证分支）

> 分支：`experiment/swiftui-native` · 基于 Xcode 27.3 / Swift 6.4.4 / macOS 27.2 · 2026-12-22

这是一个**验证性原型**：用 SwiftUI 原生设计语言复刻 BotFloor 的「此刻」工作台，接真实后端 8788 的 `/board` 与 `/bots` 数据。目的不是重写整个应用，而是回答一个问题——**换成 Swift/SwiftUI，苹果设计感是不是真的更好？值不值得迁移？**

## 怎么跑

```bash
# 编译（本环境必须带 --disable-sandbox，Swift macro/插件服务器需要）
SDKROOT=/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk \
  swift build --disable-sandbox --package-path BotFloorSwift -c debug

# 运行（需先启动 superdesk 8788 mock 后端）
AGENTIA_MOCK=1 PORT=8788 npm run dev   # 在 superdesk 目录
BotFloorSwift/.build/debug/BotFloorSwift                      # 浅色「此刻」
BotFloorSwift/.build/debug/BotFloorSwift -dark                # 强制深色
BotFloorSwift/.build/debug/BotFloorSwift -view=governance     # 治理与可观测
BotFloorSwift/.build/debug/BotFloorSwift -view=hive           # 蜂巢
BotFloorSwift/.build/debug/BotFloorSwift -view=hive -dark     # 蜂巢深色
```

`-view=` 可取值：`now` / `tasks` / `hive` / `automate` / `governance`，用于确定性截图，省去点击侧栏。

## 已复刻的屏

| 屏 | 数据源 | 实现要点 |
|---|---|---|
| 此刻 | `/board` + `/bots` | 审批卡内联浮现、常驻玻璃输入、时间线入场 |
| 任务 | `/board` | `.inset` 列表 |
| 治理与可观测 | `/gateway/policy` `/memory` `/audit` | L0–L3 网关分级、记忆分层、append-only 审计；旁路端点失败置 nil |
| 蜂巢 | `/hive` | `Path` 六顶点画六边形（替代 TSX 的三角拼接 hack）、身份色描边、专员档案侧栏、错峰弹簧入场 |
| 自动化 | — | 占位 |

## 原型里用到的 Apple 原生设计原语

| 维度 | SwiftUI 实现 | 对照 NSH v23 手写 |
|---|---|---|
| 双栏骨架 | `NavigationSplitView` + `.balanced` | 手写 `View` + `flex-row` |
| 材质 | `.glassEffect(.regular.interactive())` | `glassEffect` + 手写 `backdrop-blur-xl` |
| 字阶 | 系统 `Dynamic Type`，正文 13 / 标题 26 | 手写 `text-[13.5px]` 等 12 种字号 |
| 强调色 | `.tint(.accentColor)` + `Color(accentForNSColor:)` | 手写 `#e8562a` 硬编码多处 |
| 控件 | `.buttonStyle(.glass / .glassProminent)` | 自绘 `ui/button.tsx` |
| 动效 | `.spring(response:0.45, dampingFraction:0.8)` + `.transition` | 手写 `createMotion` spring 480/32 |
| 图标 | SF Symbols（系统矢量） | 自绘 `ui/icon.tsx` |
| 状态色 | `.orange / .green` 语义色 | 手写 token |
| 列表行 | `.listStyle(.inset)` | 自绘 `task-list.tsx` |

## 验证结论（客观对比）

### SwiftUI 确实更好的地方

1. **字阶/材质/控件零手工调校**：系统 Dynamic Type、`.glassEffect`、`.buttonStyle(.glass)` 直接就是 HIG 标准，不存在"12 种字号 / 6 种圆角 / token 名存实亡"的问题——苹果专家给 NSH 开的三个药方，SwiftUI 从框架层就内置了。
2. **原生控件语义免费**：`NavigationSplitView` 的折叠、`.listStyle(.inset)` 的选中、SF Symbols 的可访问性标签、菜单/工具栏的原生行为，全部不用自己写。
3. **深色模式自动**：系统色 + 语义色，切换零成本，不会出现"某张卡在深色下翻白"的问题。
4. **动效语法正确**：`.spring` 是可中断的、保留动量的，`.transition` 的空间一致性与 HIG 一致。

### SwiftUI 没有优势 / 反而更麻烦的地方

1. **玻璃折射感在真机窗口里有限**：这个原型是 SwiftPM 裸 executable，没有正式 `.app` bundle 和 `NSGlassEffectView` 窗口配置，侧栏背后没有实际内容可透，所以截图里玻璃层次不明显。要拿到 WWDC 演示那种通透感，仍需正式 Xcode 工程 + 窗口材质配置——这部分成本没被验证。
2. **数据层要全部重写**：`Store.swift` 用 `@Observable` + `async/await` 重写了 NSH 的 signals 响应式；botfloor 有 219 个 TS 文件，完整迁移是一次全量重写。
3. **跨平台丢失**：SwiftUI 只覆盖 Apple 平台，NSH 一套跑 macOS/iOS/Windows/Linux/Web。
4. **后端的 6 张架构图能力（工具网关/记忆/审计等）与 UI 框架无关**，迁移不带来任何收益。

### 一句话结论

**病根是设计纪律，不是框架。** SwiftUI 把"字阶/圆角/材质/语义色"做成了框架默认值，所以它天然不会犯 NSH 版本那些错——这是它的真实价值。但 NSH 版本只要**建立一套 token 约束组件层**（4 档字阶、3 档圆角、单一 accent 推导、玻璃只在导航层），同样能治好这些问题，且不用重写 219 个文件、不丢跨平台、48 个测试不动。

**迁移是"用几周重写换一套免费的设计默认值"；在 NSH 内建组件层是"用几天补上设计纪律"。后者性价比明显更高。**

## 全量迁移工作量评估（基于已复刻屏外推）

### 实测数据

| 项 | NSH / TSX | Swift 原型 | 折算 |
|---|---|---|---|
| 已复刻屏 | 此刻 + 任务 + 治理 + 蜂巢 | 同 4 屏 | — |
| 对应 TSX | 324 + 246 + 193 + 807 = **1570 行** | — | — |
| 对应 Swift | — | ContentView 442 + GovernanceView 276 + HiveView 495 + 模型 312 | **~1525 行含模型**，视图净 ~1213 行 |
| 换算比 | 1570 行 | 1213 行视图 | **0.77×**（Swift 更短，主要省在材质/字阶/动效手写代码） |

### 全量外推

| 分类 | TSX 文件 | 行数 | Swift 估算（×0.77） | 备注 |
|---|---|---|---|---|
| 已复刻 | now / task-list / governance / hive | 1570 | 1213（实测） | 4 屏 |
| 待复刻·大屏 | session 621 / sidebar 497 / phone 497 / inspector 434 / quick 336 / bot-form 335 / palette 333 / composer 311 / market 272 | 3636 | ~2800 | 会话、侧栏、手机预览、详情、快捷派活、专员表单、命令面板、输入、市场 |
| 待复刻·小屏 | automations 211 / toolbar 135 | 346 | ~266 | |
| UI 组件层 | button / progress / avatar / icon / kbd / brand / badge | 364 | 0 | SwiftUI 系统控件直接替代，这是最大的省账项 |
| 状态/API 层 | store.ts 1682 + api.ts 487 + commands 103 | 2272 | ~1750 | `@Observable` 重写 signals；部分可复用现有 Models/Store 模式 |
| 动效/材质 | motion 53 + atmosphere 36 + type 8 | 97 | 0 | `.spring` / `.glassEffect` 系统内置 |
| **合计** | **29 文件** | **8543 行** | **~6030 行 Swift** | 约 **4 屏/2 天** 的实测节奏 → 全量 **~10–14 个工作日** |

### 结论

- **代码量省 30%**：Swift 视图净代码比 TSX 少约 1/4，省的全是材质、字阶、动效这些「设计纪律税」——这部分本来就是 NSH 版本最容易失控的地方。
- **但省下的不是免费午餐**：`store.ts` 1682 行 signals + `api.ts` 487 行要完整重写成 `@Observable`，这块 **2272 行没有捷径**，且是全量迁移里最容易出 bug 的部分（并发、去重、轮询、降级）。
- **真正的成本不在代码，在生态**：
  - 丢跨平台（NSH 一套跑 macOS/iOS/Windows/Linux/Web，SwiftUI 只覆盖 Apple）；
  - 61 个 `App.test.tsx` 测试要重写成 XCTest，且没有 NSH 那套 `nsh test` 的确定性 mock；
  - 玻璃通透感要拿到 WWDC 效果仍需正式 `.app` bundle + `NSGlassEffectView` 窗口配置，本原型的裸 executable 没验证这部分。
- **判断**：如果目标是「治好 low 感」，在 NSH 里建一层 token 约束组件（4 档字阶、3 档圆角、单一 accent 推导、玻璃只在导航层）性价比更高；只有当「Apple 平台原生」本身是产品目标（比如要上架 Mac App Store、深度集成系统）时，全量迁移才划算。

## 截图

- `screenshot-swift-now-light.png` / `screenshot-swift-now-dark.png`：浅色/深色「此刻」，审批卡内联浮现（真实数据）
- `screenshot-swift-governance-light.png` / `screenshot-swift-governance-dark.png`：治理三卡（网关分级 / 记忆 / 审计）
- `screenshot-swift-hive-light.png` / `screenshot-swift-hive-dark.png`：蜂巢六边形网格 + 专员档案侧栏

## 与 NSH v23 对比图

主分支 `screenshot-v23-now-live.png` / `screenshot-v23-dark-now.png` 是 NSH 版本的同视图，可直接对照。
