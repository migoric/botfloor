# BotFloor

**用 NSH（Native Shell）做的多 bot 派活台**：一个入口派活，一群 bot 各自执行；需要你拍板的地方会停下来等你批准。

真正用 `nsh init --template ts` 创建的 NSH 项目——TSX 写的，跑在 NSH 的 Rust 引擎上，`nsh run . --target macos` 出原生 macOS 窗口。不是 React、不是 Electron、不是 Web 面板。

## 跑起来

```bash
nsh check .                    # 类型检查
nsh test .                     # 6 个测试
nsh run . --target macos       # 原生 macOS 窗口
```

## 界面

三栏工作台，窗口标题栏由应用自己画（系统标题栏隐藏）：

- **侧栏**：任务筛选（全部 / 待批准 / 进行中 / 已结束，带计数）和 bot 名单；点一个 bot 只看它的任务；底部可以再招募一个 bot
- **任务列表**：三条泳道（待批准 / 进行中 / 已结束），每行五列固定栏位——状态、任务、Bot、tokens、用时，数字右对齐
- **详情**：选中任务的用时 / tokens / 进度、步骤时间线；待批准的显示批准卡（批准 / 拒绝），失败的显示原因和重试

标题栏右侧是派活输入框：一句话，按关键词分派给合适的 bot。会动到外部世界的 bot（本机操作、日常助理）走到最后一步会停下等批准；其余的直接做完。

头像用 NSH 的 `View` 自绘成小圆脸：等批准和失败带角标，在忙会呼吸，失败会摇头。

## 设计系统

颜色、圆角全部来自 `theme.json` 的语义令牌（`background` / `muted-foreground` / `border` / `primary` / `approval` / `failed` / `done` / `running` / `idle` / `chart-1…5`），浅色深色各一套，界面代码里没有裸 hex。`ui/` 是应用自己的组件层（`Button` 四种语义两种尺寸、`StatusBadge`、`BotAvatar`），`features/` 只做组合和布局，不各自调样式。

## 目录

```
App.tsx            壳层：两段标题栏 + 三栏
App.test.tsx       6 个测试（桌面视口 1180×760）
theme.json         设计令牌（浅 / 深）
nsh.json           应用元数据与首窗口配置
ui/                button / badge / avatar
features/          store（领域模型 + 任务推进）/ sidebar / task-list / inspector
screenshot-v4-light.png  screenshot-v4-dark.png   真实原生窗口截图
```

截图方式：Swift CoreGraphics 取窗口 ID，再 `screencapture -x -l <id>`（直接 `screencapture` 在这台 Mac Mini 上是全黑）。

## 踩过的坑

1. **props 不能拆开读**：`function X({ bot })` 只读一次、不跟随变化；用 `props.bot` 在用到的地方读。
2. **动画是命令式副作用**：`motion.play()` 要放 `effect(() => …)` 里才会跟随状态。
3. **`classList` 的值要布尔**；动态 class 用模板字符串即可，NSH 的 JSX 表达式本身是响应式的。
4. **`Input`、`TitleBar` 从 `nsh/base` 导入**；`numberOfLines` 是 style 键。
5. **滚动用 `<Scroll>`**（可加 `fadingEdgeLength`），Tailwind 的 `overflow-auto` 在 NSH 里未知。
6. **测试 `toContain` 是精确匹配**；`press` 的选择器必须只命中一个，按钮用 `role:button[名字]`，行用 `testID`。
7. **`nsh run` 改了代码不会立刻换界面**：开发宿主会提示 “Update ready”，重启一次才是新构建。
