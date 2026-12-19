# BotFloor

**用 NSH（Native Shell）做的多 bot 工作台**：一个入口派活，一群 bot 各自干活；头像本身就是状态。

这是真正用 `nsh init --template ts` 创建的 NSH 项目——TSX 写的，跑在 NSH 的 Rust 引擎上，`nsh run --target macos` 出原生 macOS 窗口。不是 React、不是 Electron、不是 Web 面板。

## 为什么是 NSH

你从一开始就说要用 NSH 做项目，前面我误用 agentia + React 跑了偏，这里纠正回来。NSH 在这里落在它真正擅长的位置：一份 TSX 出各平台原生 UI，Rust 引擎负责响应式、布局、动画，UI 线程跑动画不用 JS 参与。

Bloub 是 React 组件库，塞不进 NSH。头像用 NSH 自己的 `View` + Tailwind 自绘，动画用 `createMotion`（`shake` / `pulse`），效果对齐你描述的"活的 bot"：

| bot 状态 | 表现 |
|---|---|
| `idle` | 静止表情 |
| `thinking` | 三个跳动圆点 + pulse 动画 |
| `needs_approval` | 右上蓝角标 + 蓝色描边 |
| `failed` | 感叹号 + shake 动画 |
| `asleep` | 闭眼（— —）+ Zzz + 灰色 |

## 跑起来

```bash
nsh check .                    # 类型检查
nsh test .                     # 3 个测试
nsh run . --target macos       # 原生 macOS 窗口
nsh run . --target web         # 浏览器（若 web 后端可用）
```

## 界面

- 顶部：标题 + 实时统计（bot 数、总 tokens、待批准数）
- 派活输入框：一句话，按关键词分派给对应 bot（写→writer，操作→ops，其余→research）
- 工位图：5 个 bot 卡片，头像显示状态，点卡片切换状态（演示用）
- 派活后 2 秒自动进入 `needs_approval`，演示状态流转

## 关键实现点（踩过的坑）

1. **props 不能拆开读**：`function BotAvatar({ bot })` 会被 NSH 警告"props 读一次不跟随"——状态变化不更新。必须 `function BotAvatar(props)`，在用到的地方 `props.bot()`。
2. **动画是命令式副作用**：`m.play()` 放在组件体里只在首次执行，要放 `effect(() => { ... })` 里跟随状态变化。
3. **`classList` 的值要布尔，不是函数**：动态 class 用 `` class={`...${cond() ...}`} `` 即可，NSH 的 JSX 表达式本身是响应式的。
4. **`Input` 从 `nsh/base` 导入**，不在 `nsh` 主包；`numberOfLines` 放 `style` 里不是 prop。
5. **滚动用 `<Scroll>`**，Tailwind 的 `overflow-auto` 在 NSH 里未知。
6. **测试 `toContain` 是精确匹配**：断言 `"空闲 → 思考中"` 不会匹配数组里的 `"小操：空闲 → 思考中"`，要用完整字符串。

## 与 superdesk 的关系

`superdesk/`（另一个项目，agentia HTTP 服务）是后台：统一入口、Router 分派、审批续跑、持久化。BotFloor 是它的原生 UI 层——目前用 mock 数据（5 个 bot 的固定状态），下一步接 superdesk 的 `/board` 和 `/dispatch`，让头像显示真实任务状态。

状态映射：`queued/running → thinking`、`suspended → needs_approval`、`succeeded → done`、`failed → failed`、空闲超时 → `asleep`。

## 目录

```
App.tsx          整个 UI（工位图 + 状态机 + 自绘头像）
App.test.tsx     3 个测试
nsh.json         应用元数据
.nsh/types/      NSH 生成的类型声明
```
