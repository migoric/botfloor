# BotFloor

**用 NSH（Native Shell）做的多 bot 派活台**：一个入口派活，一群 bot 各自执行；需要你拍板的地方会停下来等你批准。

真正用 `nsh init --template ts` 创建的 NSH 项目——TSX 写的，跑在 NSH 的 Rust 引擎上，`nsh run . --target macos` 出原生 macOS 窗口。不是 React、不是 Electron、不是 Web 面板。

## 跑起来

```bash
nsh check .                    # 类型检查
nsh test .                     # 10 个测试
nsh run . --target macos       # 原生 macOS 窗口
```

## 设计取向

**参考的是 Linear / Things 3 / Zed 这类天天用的专业桌面工具，不是 dashboard。**

- **平**：没有渐变、没有环境光、没有卡片、没有阴影、没有弹跳（唯一的阴影是右键弹出菜单自带的那一层）。层级只靠三样东西：字号（11 / 12 / 13 / 16）、留白、两档灰。
- **墨色体系**：主按钮是墨黑（深色下是米白），强调色只出现在状态圆点和"需批准"三个字上。全界面只有一种"重量"的按钮。
- **结构**：三栏——侧栏（视图 + bot 名单）、中间（派活行 + 任务列表）、右侧（详情）。没有表头、没有列线、没有统计卡片、没有胶囊徽章。
- **bot 身份色只露两处**：18px 的平涂圆脸头像、详情里 24px 的同款。不发光、不加角标、不渐变。
- **状态**：6px 色点 + 一句中性文字（待批准=琥珀、进行中=蓝、完成=绿、失败=红）。颜色只帮助扫视，意思由文字说。
- **派活行**：不是卡片，就是列表上方的一行——加号 + 输入框 + 实时"交给 小助 · 需批准" + ⏎/派活。像 Things 的快速录入。
- **详情**：一列纯文字。bot → 任务名 → `15s · 412 tokens` 一行 + 一根 2px 进度线 → 步骤 → 一条发丝线 → 需要你做的事（批准/拒绝 或 失败原因/重试）。

## 交互

命令只定义一次（`features/commands.ts` 与 store 的动作），菜单栏、快捷键、右键菜单调用同一个函数：

| 入口 | 行为 |
| --- | --- |
| 菜单栏「任务」 | 派活… ⌘K ・ 批准当前任务 ⌘⏎ ・ 拒绝当前任务 ⌘⌫ ・ 重试当前任务 ⌘R（按当前任务状态自动置灰） |
| 菜单栏「视图」 | 全部/待批准/进行中/已结束 ⌘1–4（带勾选）・ 只看 Bot 子菜单 |
| 快捷键 | 同上，`keymap.bind` |
| 右键任务行 | 原生上下文菜单：批准 / 拒绝 / 重试 / 查看详情 |
| 底部状态栏 | 只列真实存在的三个快捷键 + `5 个 bot · 4 个任务 · 1 待批准` |

动效清单（克制到只剩必要）：

| 变化 | 手段 |
| --- | --- |
| 行 / 按钮 hover、press | `transition-colors` 100ms，洗一层灰、按下一档；无缩放无阴影 |
| 列表 | 无进场动画 |
| 进行中的色点 / 节点 | `animate-pulse` |
| bot 在忙 / 失败 | `breathe`（循环）/ `headShake`（一次） |
| 进度条推进 | `scale: [x, 1]` + `origin-left` + `transition-transform` 300ms |
| 详情切换 | 无动画，直接换内容 |

## 设计系统

`theme.json`（shadcn cssVars 格式）两套值：浅色是白纸 + `#f8f8f9` 侧栏 + 墨黑 `#1b1c1f`；深色是 `#0c0d0f` 画布 + `#0e0f11` 侧栏 + 米白 `#ecedef`。令牌：`background / foreground / muted / muted-foreground / faint / border / accent / selected / primary / destructive / sidebar-* / running / approval / failed / done / idle / chart-1…5`。界面代码里没有裸 hex，也没有任何 `color-mix` / 渐变 / 阴影。

- `ui/button.tsx`：四种语义 × 两种尺寸，纯色平面。
- `ui/badge.tsx`：`StatusBadge` = 6px 圆点 + 12px 文字。
- `ui/avatar.tsx`：平涂色块圆脸；`chart-1…5` 是低饱和的旧纸色（蓝灰 / 陶土 / 灰绿 / 赭石 / 枯玫）。
- `features/store.ts`：领域模型 + 推进 + 命令动作（`focusComposer / setFilter / approveSelected / rejectSelected / retrySelected / routePreview`）。

## 目录

```
App.tsx            壳层：品牌标题栏 + 视图标题 + 派活行 + 两栏 + 底部状态栏
App.test.tsx       10 个测试（含 ⌘2、⌘⏎、右键菜单）
theme.json         设计令牌（浅 / 深）
nsh.json           应用元数据与首窗口配置
ui/                button / badge / avatar
features/          store / composer / sidebar / task-list / inspector / commands（菜单栏 + 快捷键）
screenshot-v6-light.png  screenshot-v6-dark.png   真实原生窗口截图
```

截图方式：Swift CoreGraphics 取窗口 ID，再 `screencapture -x -l <id>`（直接 `screencapture` 在这台 Mac Mini 上是全黑）。

## 踩过的坑

1. **props 不能拆开读**：`function X({ bot })` 只读一次、不跟随变化；用 `props.bot` 在用到的地方读。
2. **动画是命令式副作用**：`motion.play()` 要放 `effect(() => …)` 里才会跟随状态。
3. **`classList` 的值要布尔**；动态 class 用模板字符串即可，NSH 的 JSX 表达式本身是响应式的。
4. **`Input`、`TitleBar` 从 `nsh/base` 导入**；`numberOfLines` 是 style 键。聚焦输入用 `signal<InputRef>()` 传 `ref` 再 `.focus()`。
5. **滚动用 `<Scroll>`**（可加 `fadingEdgeLength`），Tailwind 的 `overflow-auto` 在 NSH 里未知。
6. **测试 `toContain` 是精确匹配**；`press` 选择器必须只命中一个：按钮 `role:button[名字]`、菜单项 `role:menuitem[名字]`、行用 `testID`。
7. **`nsh run` 改了代码不会立刻换界面**：开发宿主只提示 "Update ready"，要重启进程才是新构建。
8. **`ContextMenu` 的菜单项在 headless 测试里 `app.chooseMenuItem` 会报 "no context menu is open"**，用 `await app.press("role:menuitem[批准]")` 可点；`rightClick("id:task-…")` 正常打开。
9. **NSH 样式解析器的限制**：内联 `style` 的 `backgroundImage`/`boxShadow` 不吃 `var()`/`color-mix`；渐变色标不能是 `color-mix`；radial 任意位置语法不认。现在整套 UI 干脆不用渐变和阴影，绕开了全部问题。
