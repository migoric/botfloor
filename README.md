# BotFloor

**用 NSH（Native Shell）做的多 bot 派活台**：一个入口派活，一群 bot 各自执行；需要你拍板的地方会停下来等你批准。

真正用 `nsh init --template ts` 创建的 NSH 项目——TSX 写的，跑在 NSH 的 Rust 引擎上，`nsh run . --target macos` 出原生 macOS 窗口。不是 React、不是 Electron、不是 Web 面板。

## 跑起来

```bash
nsh check .                    # 类型检查
nsh test .                     # 7 个测试
nsh run . --target macos       # 原生 macOS 窗口
```

## 设计主张

**安静的专业工具底座 + 有生命的 bot 身份色。**

底座（侧栏、表格、详情）保持低饱和、细发丝线、等宽数字；生命的部分全部交给 bot 的身份色：主区顶部有一团环境光，选中谁的任务就染成谁的色；头像是对角渐变的圆脸，不是平涂。状态从不只靠颜色表达——色点旁边永远有词。

- **派活台是主角**：一句话入口做成带阴影和聚焦态的卡片，输入时实时预判「将交给谁」，并提前提示这个 bot 最后一步会不会动到外部世界、需要你批准。
- **侧栏只有一块选中底**，跟着当前筛选上下滑动，而不是每行各自亮一下。
- **任务行**：选中有一条主色刻线，进行中的行底部有一条随步骤推进的细进度线，hover 洗色并露出 chevron。
- **详情**：统计做成小卡片，进度是主色到 chart-2 的渐变条；步骤是带连接线的时间线，执行中和等批准的节点有 ping。
- **批准卡 / 失败卡**：状态色的渐变底 + 状态色描边 + 抬升阴影，是页面上唯一被允许"跳"出来的元素。

## 动效清单

| 变化 | 手段 |
| --- | --- |
| 按钮 / 行的 hover、press | `transition-all` + `active:scale-[0.97]`（150ms，`motion-reduce` 下不缩） |
| 侧栏选中项移动 | 一块选中底，`translate` + `opacity` 过渡（200ms） |
| 任务行进/退场 | `createMotion({ enter: "fadeInUp" })`，每行延迟 40ms、最多算到第 8 行 |
| 进行中 / 等批准 | 色点与节点 `animate-ping`，bot 头像 `breathe`、失败 `headShake` |
| 进度推进 | `scale: [x, 1]` + `origin-left` + `transition-transform`（500ms），不动布局 |
| 批准卡出现 | `fadeInUp` 220ms |

## 设计系统

颜色、圆角全部来自 `theme.json` 的语义令牌（`background` / `muted-foreground` / `border` / `primary` / `approval` / `failed` / `done` / `running` / `idle` / `chart-1…5` / `ambient-1…5`），浅色深色各一套，界面代码里没有裸 hex。`ambient-*` 是身份色的 15% 透明度版本，专供环境光。

`ui/` 是应用自己的组件层：`Button`（四种语义两种尺寸）、`StatusBadge`、`BotAvatar`、`surface.ts`（环境光 / 状态渐变 / 阴影 / 身份色映射的唯一出处）。`features/` 只做组合和布局。

## 目录

```
App.tsx            壳层：品牌标题栏 + 环境光 + 三栏
App.test.tsx       7 个测试（桌面视口 1180×760）
theme.json         设计令牌（浅 / 深）
nsh.json           应用元数据与首窗口配置
ui/                button / badge / avatar / surface
features/          store（领域模型 + 任务推进 + 路由预判）/ composer / sidebar / task-list / inspector
screenshot-v5-light.png  screenshot-v5-dark.png   真实原生窗口截图
```

截图方式：Swift CoreGraphics 取窗口 ID，再 `screencapture -x -l <id>`（直接 `screencapture` 在这台 Mac Mini 上是全黑）。

## 踩过的坑

1. **props 不能拆开读**：`function X({ bot })` 只读一次、不跟随变化；用 `props.bot` 在用到的地方读。
2. **动画是命令式副作用**：`motion.play()` 要放 `effect(() => …)` 里才会跟随状态。
3. **`classList` 的值要布尔**；动态 class 用模板字符串即可，NSH 的 JSX 表达式本身是响应式的。
4. **`Input`、`TitleBar` 从 `nsh/base` 导入**；`numberOfLines` 是 style 键。
5. **滚动用 `<Scroll>`**（可加 `fadingEdgeLength`），Tailwind 的 `overflow-auto` 在 NSH 里未知。
6. **测试 `toContain` 是精确匹配**；`press` 的选择器必须只命中一个，按钮用 `role:button[名字]`，行用 `testID`。
7. **`nsh run` 改了代码不会立刻换界面**：开发宿主会提示 "Update ready"，重启一次才是新构建。
8. **内联 `style` 的 `backgroundImage` / `boxShadow` 不吃 `var()`**；要写渐变和阴影就用 class。
9. **渐变类的色标不能是 `color-mix()`**，`bg-radial-[尺寸_位置]` 和任意值 radial 的位置语法也不认。可靠组合：任意值阴影 `shadow-[...color-mix(...)]` 可以用；环境光用绝对定位的圆形 View + `bg-radial from-token to-transparent`；线性渐变用 `bg-linear-[160deg] from-token/10 to-transparent`。
