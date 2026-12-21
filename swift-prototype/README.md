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
BotFloorSwift/.build/debug/BotFloorSwift          # 浅色
BotFloorSwift/.build/debug/BotFloorSwift -dark    # 强制深色
```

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

## 截图

- `screenshot-swift-now-light.png`：浅色「此刻」，审批卡内联浮现（真实数据）
- `screenshot-swift-now-dark.png`：深色「此刻」，系统语义色 + 玻璃侧栏

## 与 NSH v23 对比图

主分支 `screenshot-v23-now-live.png` / `screenshot-v23-dark-now.png` 是 NSH 版本的同视图，可直接对照。
