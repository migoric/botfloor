# BotFloor

**用 NSH（Native Shell）做的多 bot 派活台**：一个入口派活，superdesk 在背后分派给一群 bot；需要你拍板的地方停下来等你批准。桌面与手机是同一份 TSX、同一个 store，数据全部来自真实的 superdesk 服务。

真正用 `nsh init --template ts` 创建的 NSH 项目——不是 React、不是 Electron、不是 Web 面板。`nsh run . --target macos` 出原生 macOS 窗口，`nsh run . --target ios` 在 iPhone 模拟器上跑同一个 App。

## 跑起来

先起后端（superdesk，默认 `127.0.0.1:8788`）：

```bash
cd ../superdesk
AGENTIA_MOCK=1 npm run dev        # 不花 token 的 mock 模型；填真 key 去掉它即可
```

再起 BotFloor：

```bash
cd ../botfloor
nsh check .                       # 类型检查
nsh test .                        # 23 个测试（网络全部由 nsh/test 的 network 桩接管）
nsh run . --target macos          # 原生 macOS 窗口
nsh run . --target ios            # iPhone 模拟器（同一份代码切到手机版式）
```

手机端截图（模拟器 + `nsh test --attach` 驱动）：

```bash
xcrun simctl io booted screenshot phone-list-light.png
printf '%s\n' 'await app.press("id:phone-task-task_…"); await app.waitFor("id:phone-back"); await app.screenshot("/tmp/detail.png")' | nsh test --attach
```

## 接的是真实服务

`features/api.ts` 只做三件事，和 superdesk 的 HTTP 契约一一对应：

| 动作 | 请求 | 用途 |
| --- | --- | --- |
| 看板 | `GET /board` | 全部任务 + 待审批；App 每 1.5 秒拉一次 |
| bot 名单 | `GET /bots` | 内置 research / writer / ops / coder + 用户新建的专员；和 `/board` 一起轮询 |
| coding CLI 状态 | `GET /coders` | Claude Code 装了没 / 登录了没；失败只当空，不把连接判成 offline |
| 新建 bot | `POST /bots` `{ name, role, brief, hue }` | superdesk 写 `.superdesk/bots.json` 并重建 Router 的 system 名单 |
| 派活 | `POST /dispatch` `{ task, source: "botfloor" }` | 统一入口，Router 决定派给谁 |
| 批准 / 拒绝 | `POST /tasks/:id/approve` `{ decisions: { <tool_use_id>: true/false }, decidedBy }` | 桌面 `decidedBy:"mac"`，手机 `"phone"` |

## 新建 bot

侧栏「助手」分区头右侧的加号打开对话框（`features/bot-form.tsx`，用 `nsh/base` 的 `Dialog` 原生层，Esc / 点背景都能关）。抄的是 Mira 的「新建助手」：只问名字、一个角色标签、一句话职责，外加一个身份色（5 色，和侧栏头像同一套）；顶部有实时预览。提交打 `POST /bots`。

- superdesk 侧（`src/bots.ts`）：内置四条写死在 `SEED`（research / writer / ops / coder），新建的存 `.superdesk/bots.json`（重启不丢，代码升级不冲）；`POST /bots` 校验名字唯一、brief 非空。**自建 bot 只能是纯文本专员**：`kind:"ops"` / `kind:"code"` 会被 400 拒绝——会碰本机、要审批闸的能力不能自建（agentia 不会把 `@SubAgent` 内部的挂起冒泡到 run 层）。
- 路由靠数据：新建后 superdesk 立刻重建 Router（`createApp` 的菜单是装配期固定的），新的 system 名单把「名字（角色）botId=…：职责」列在「用户新建的助手」里；Router 用通用的 `delegate({ botId, task })` 派给它们，`delegate` 的子 agent system 在调用时按 `botId` 从 `BotDef` 现拼——所以加一个 bot 不需要新装饰器、不改代码。
- botfloor 侧：名单每轮从 `GET /bots` 来，不再本地写死（本地只剩「小助」= Router 自己答时的归属）；任务归属遇到 `tool.input.tool === "delegate"` 就取 `input.botId`，步骤名显示「交给小译」。

`features/store.ts` 把 superdesk 的 `TaskRecord` 翻译成界面要的 `Task`：

- **状态**：`queued / running / suspended / succeeded / failed|cancelled` → 排队中 / 进行中 / 待批准 / 已完成 / 失败。
- **谁在干**：trace 里 `attributes.subagent` 是 `researcher` → 小研、`writer` → 小墨；`tool.input` 是 `delegate` 且带 `botId` → 那个自定义 bot；有 `screen_*` 工具调用 → 小操（本机操作，需批准）；有 `claude_code` 工具调用 → 小码（写代码，调本机 Claude Code，需批准）；都没有 → 小助（统一入口自己答）。名单来自 `GET /bots`，没有编的。
- **步骤时间线**：扫所有 span 的 `events`（`tool.input` / `approval.requested` / `approval.decided` / `tool.output`），按 `time` 排序；挂起的工具调用标成"等你批准"。
- **待批准内容**：`pendingApprovals` 只有 tool_use_id；挂起记录的 trace 里**没有**那条 `tool.input`（批准后才执行），动作和 `why`（或 `claude_code` 的 task / cwd / mode）要从 `spec.messages` 里的 `tool_use` 块翻出来；归属也同时看 `spec.messages`（否则挂起的 coding 任务会被算成小助）。
- **token / 成本 / 用时**：`usageTotal`（输入+输出+缓存，`costEstimate`）；用时是 `finishedAt ?? now − (startedAt ?? createdAt)`。
- **结果 / 失败**：`result.finalText`；`error.message`。
- **连不上就如实说**：`connection = connecting | online | offline`——桌面上侧栏底部常驻连接点 + 一句话，断了在主区顶栏下弹一条离线横幅带上地址和「重试」，首次连接时列表给三行骨架；手机头部显示"未连接 superdesk（…）"。不拿假数据凑画面。

`nsh.json` 加了 `capabilities`：`network.hosts: ["127.0.0.1", "localhost"]`、`windows: true`、`application: true`（声明 capabilities 后不列出来的都不给，连 `<Window>` 和菜单都要）。

## Coding：小码 = 你本机的 Claude Code

superdesk 内置第四个 bot「小码 写代码」（`kind:"code"`，身份色 chart-4）。coding 任务不走 superdesk 自己的模型，而是交给用户本机装好的 Claude Code（用他自己的登录态/订阅）在项目目录里改文件、跑测试。

- **派活与预判**：`pickBot` 在「小操」之后、「小墨」之前加一类关键词（代码 / coding / bug / 报错 / 重构 / 函数 / 脚本 / 接口 / 组件 / 编译 / 测试 / 仓库 / 实现 / 修复 / 项目…）→ 预判「大概交给 小码 · 需批准」。派活输入框留白只写「派一个活…」，右侧在有草稿时显示预判。
- **步骤与审批卡**：`claude_code` 的步骤名是「用 Claude Code 改 botfloor」（`mode:"plan"` 是「用 Claude Code 看 botfloor」）；审批卡标题「用你的 Claude Code 改 botfloor」，详情是 `task · 可改文件、跑命令 · /绝对路径`。
- **不可用提示**：每轮顺带拉 `GET /coders`，Claude Code 没装/没登录时，侧栏小码下面出现一行带琥珀警示图标的灰字「Claude Code 未登录」；就绪时安静不显示。`/coders` 失败不影响看板在线判定。
- **批准之后**：superdesk 才真正 spawn `claude -p …`；结果（改了什么、验证、费用）由 Router 写进 `finalText`，详情页「结果」里能看到；Claude Code 报错（例如没登录）也会被 Router 如实带回。

## 手机端

`features/phone.tsx`，`platform.os` 是 `ios` / `android` 时启用；同一套 store、同一个轮询。

- 顶部：`BrandMark + BotFloor`，右侧连接点 +「2 个待批准」/「未连接」。
- 四个文字标签（下划线选中，带计数）：全部 / 待批准 / 进行中 / 已结束。
- 列表排序按"此刻最需要人"：待批准 → 进行中 → 已结束，组内新的在上。
- 待批准的卡片把动作、原因和 **批准 / 拒绝** 两个大按钮直接放在卡片里，不用点进去找。
- 点卡片进整页详情（chevron 图标 +「返回」+ 状态、bot、大标题、用时·tokens·成本、进度线、步骤、批准区、结果/失败原因），底部派活栏只在列表页。
- 安全区：根视图 `pt-[env(safe-area-inset-top)]`，底部 padding 用 `safeArea().bottom + keyboardFrame().height`（两个 env 不能在一个 `calc()` 里相加）。
- 桌面专属的 `TitleBar` / 原生菜单栏 / 快捷键只在桌面装；手机上不挂 `installCommands`。

## 设计取向（v11：暖纸墨色 + 钴蓝 + 原生材质）

**从「三栏白板」升级成一台有材质感的 macOS 原生工作台：侧栏坐在系统的 sidebar 材质上，右侧是一张抬起的暖纸面板；墨色负责骨架，钴蓝只负责「动」和「拍板」，琥珀、绿、红只负责状态。**

- **窗口材质**：`nsh.json` 的 `window.backdrop: "sidebar"` 让窗口由 AppKit 的 `NSVisualEffectView` 打底（透出桌面毛玻璃）；根视图不铺底色，只有左侧栏留在材质上；右侧内容面板是不透明的 `bg-background`，`rounded-tl-[10px]` + 左侧 hairline 收边——就是 Mail / Notes / Things 那套「半透侧栏 + 实心内容」的原生双材质结构。交通灯、圆角、阴影仍是系统的。
- **配色**：浅色是暖纸 `#faf8f4`（不是纯白）+ 白卡片 `#ffffff` + 墨 `#1e1c18`；深色是暖石墨 `#161512` + `#1d1c18` 卡片 + 米白 `#efebe2`。**钴蓝**（浅 `#2f55d4` / 深 `#7290ff`）是唯一的行动色：品牌章、主按钮、焦点描边、进度条、手机选中下划线；**琥珀**（`#a8650a` / `#e0a23c`）只给审批，绿 `#1e8a5c` 只给完成，红 `#c4433c` 只给失败。bot 身份色换成 5 个大地色（陶土 / 石青 / 鼠尾草 / 赭石 / 紫李），只出现在头像和 6px 小点上。
- **四个材质层级**（几何解释包含关系）：① 侧栏材质 → ② 暖纸内容底 → ③ 白卡片（派活框、统计条、结果卡、选中行、空态图块；`border + shadow-sm`，不叠阴影）→ ④ 浮层（Dialog / 菜单，`shadow-lg`）。分区之间用留白和 hairline，不用嵌套卡片。
- **字号比例**：页标题 20 semibold（-0.02em）｜详情标题 21 semibold（1.35 行高）｜正文 13｜行摘要 11｜小标题 11 semibold 宽字距（中文 0.08em）｜统计值 14 semibold 等宽数字｜标签 10。数字全部 `tabular-nums`。
- **三栏结构**：侧栏 236（材质上，品牌章 + 四个源列表视图 + 双行助手名册 + 底部连接点）｜浏览列 372（固定宽，`border-e`）｜详情 `flex-1`（阅读栏，`p-6`）。选中行/选中视图是一块**抬起的白色小卡**（`border-border/70 bg-card/90 shadow-sm`）——系统源列表的语法。
- **任务行是双行**：`状态图标 16 ｜ 标题 13 + [身份色点 + 助手名 · 摘要] ｜ 用时`。摘要（`store.summaryOf`）说清这条任务的状态含义：待批准写要批的动作，进行中写当前步骤，已完成写结果首句，失败写错误——不是重复标题。`visibleTasks()` 按「待批准 → 进行中 → 已结束，组内新的在上」排序，所以默认选中的就是屏幕第一行。
- **详情是阅读栏**：bot 头（头像 + 名 + 角色 + 状态）→ 21pt 标题（最多 3 行）→ 三格**统计条**（用时 / Tokens / 费用，白卡 + 竖线分隔）+ 1px 钴蓝进度条与百分比 → **执行步骤**时间线（图标 + 竖向连线 + 状态词，状态词按语义着色）→ **审批卡**（`border-approval/40 bg-approval/10`，最重的一块：alert 图标 + 「需要你批准」+ 14pt 动作 + 原因 + 并排的钴蓝「批准」/ 白「拒绝」+ 提示与 `⌘⏎` 键帽）→ **结果**白卡（13/1.75 行高）或**失败原因**红洗色卡。
- **派活框**是抬起的白卡片（`h-12 rounded-xl border bg-card shadow-sm`，聚焦描边变钴蓝）：钴蓝 sparkles｜14pt 输入｜预判（小头像 +「大概交给 小码」+ 琥珀「需批准」小胶囊）｜有字时钴蓝「派活」，空时一个 `⏎` 键帽。
- **顶栏 52**：20pt 页标题 + 计数 +（按助手筛选时）带身份色点的胶囊；右侧白底搜索框（空时挂 `⌘F` 键帽，有字换成 × 清除），刷新按钮。侧栏品牌条同高：钴蓝圆角方章里的白 `B` + 「BotFloor」。
- **键盘提示**是 `ui/kbd.tsx` 的真实键帽：搜索 `⌘F`、派活 `⏎`、审批 `⌘⏎`、空详情里的 `⌘K / ⌘F / ⌘⏎` 三枚——每一个都对应 `commands.ts` 里真实绑定的键位。
- **空态**是有设计的状态：列表空态是白卡圆角图块 + 说明；详情空态是钴蓝 sparkles 图块 + 「还没有选中任务」+ 三枚键帽，而不是一块白板。
- **动效仍克制**：hover/按下只换底色（100ms）；running 的点与图标 `animate-pulse`；进度 `scale + transition-transform 300ms`；头像呼吸/摇头；没有渐变、没有发光、没有弹跳。

## 交互

命令只定义一次（`features/commands.ts` 与 store 的动作），菜单栏、快捷键、右键菜单调用同一个函数：

| 入口 | 行为 |
| --- | --- |
| 菜单栏「任务」 | 派活… ⌘K ・ 搜索任务… ⌘F ・ 批准当前任务 ⌘⏎ ・ 拒绝当前任务 ⌘⌫（按当前任务状态自动置灰） |
| 菜单栏「视图」 | 全部/待批准/进行中/已结束 ⌘1–4（带勾选）・ 只看 Bot 子菜单 |
| 快捷键 | 同上，`keymap.bind` |
| 顶栏搜索 | 按标题 / 结果 / 失败原因 / 步骤 / 助手名 / 待批准动作实时过滤；有查询时标题旁显示「N 个结果」，× 清空；搜不到给空状态 |
| 顶栏刷新 | 立刻重新拉一次 /board、/bots、/coders |
| 右键任务行 | 原生上下文菜单：批准 / 拒绝 / 查看详情 |
| 侧栏底部 | 常驻连接状态点 + 「已连接 / 正在连接… / 未连接 superdesk」 |
| 离线横幅 | 主区顶栏下一条：wifi-off 图标 +「未连接 superdesk（地址）」+ 重试 |

动效清单（克制到只剩必要）：

| 变化 | 手段 |
| --- | --- |
| 行 / 按钮 hover、press | `transition-colors` 100ms，洗一层灰、按下一档；无缩放无阴影 |
| 进行中的色点 / 节点 | `animate-pulse` |
| bot 在忙 / 失败 | `breathe`（循环）/ `headShake`（一次） |
| 进度条推进 | `scale: [x, 1]` + `origin-left` + `transition-transform` 300ms |

## 设计系统

`theme.json`（shadcn cssVars 格式）两套值，界面代码里没有裸 hex：浅色暖纸 `#faf8f4` / 白卡 / 墨 `#1e1c18` / 钴蓝 primary `#2f55d4`；深色暖石墨 `#161512` / 卡 `#1d1c18` / 米白 `#efebe2` / primary `#7290ff`。令牌：`background / foreground / card / popover / primary / secondary / muted / muted-foreground / faint / border / input / ring / accent / selected / destructive / sidebar-* / running / approval / failed / done / idle / chart-1…5`。`ring` 就是钴蓝焦点色；`running` 与 `primary` 同族（活跃 = 行动色），其余语义色互不串用。

- `ui/icon.tsx`：`Icon`（19 个导入的 SVG，`tint-*` 上色，默认 16pt / `tint-muted-foreground`）。
- `ui/kbd.tsx`：`Kbd` 键帽（20pt 高、`rounded-[5px]`、`border-border bg-card`）。
- `ui/button.tsx`：`Button` 四种语义 × 四种尺寸（`xs 28 / sm 28 / md 32 / lg 36`，`lg` 用于审批与手机；primary 走 `bg-primary`）；`IconButton`（24 / 28，必带 `accessibilityLabel`）。
- `ui/badge.tsx`：`StatusBadge` = 6px 圆点 + 12px medium 文字（安静，不用图标重复）。
- `ui/avatar.tsx`：平涂圆脸（24 / 28 / 36）；`ui/brand.tsx`：钴蓝方章 + 白 `B` 品牌标。
- `features/toolbar.tsx`：顶栏（TitleBar 52）——20pt 标题 + 数量 + 助手筛选胶囊 + 白底搜索框（⌘F）+ 刷新。
- `features/store.ts`：翻译 + signals（含 `query` / `searchRef`）+ 轮询 + `summaryOf` / `formatTokens` + 真实动作。
- `features/phone.tsx`：手机端版式（列表 / 详情 / 底部派活栏；下划线、进度、主按钮随主题换成钴蓝）。

## 目录

```
App.tsx            壳层：Root（轮询 + 平台切换）/ DesktopApp（材质侧栏 + 圆角暖纸面板）；挂 <Window id="main">
App.test.tsx       23 个测试（桌面 19 + 手机 4，全部走 network 桩）
theme.json         设计令牌（暖纸墨色 + 钴蓝，浅 / 深）
nsh.json           应用元数据、首窗口（titleBar hidden 52、backdrop sidebar）、capabilities（network / windows / application）
assets/icons/      19 个单色 SVG 图标（inbox / alert / activity / check-circle / search / refresh / …）
ui/                icon / kbd / button（Button + IconButton）/ badge / avatar / brand
features/          api / store / toolbar / composer / sidebar / task-list / inspector / commands / phone / bot-form
screenshot-v11-light.png    桌面浅色（真实窗口：半透材质侧栏、钴蓝品牌章、抬起的白卡、审批卡）
screenshot-v11-dark.png     桌面深色
screenshot-v11-search.png   搜索「报」：标题旁 2 个结果、列表实时过滤（attach 截图，无窗框）
screenshot-v11-route.png    派活框里输入 coding 任务：预判「大概交给 小码 · 需批准」+ 钴蓝派活
screenshot-v11-botform.png  新建 bot 对话框（原生 Dialog + 30% 遮罩 + 5 色色板）
phone-list-light.png  phone-list-dark.png              手机模拟器列表（下划线/批准按钮为钴蓝）
phone-detail-light.png  phone-detail-dark.png          手机模拟器详情
```

截图方式：桌面窗口用 Swift CoreGraphics 取窗口 ID 再 `screencapture -x -l <id>`（带窗框/圆角/阴影；直接 `screencapture` 在这台 Mac Mini 上是全黑）；无窗框的界面状态用 `printf '…app.screenshot("/tmp/x.png")…' | nsh test --attach`；手机用 `xcrun simctl io booted screenshot`。切外观：`osascript -e 'tell application "System Events" to tell appearance preferences to set dark mode to true'`；模拟器 `xcrun simctl ui booted appearance dark|light`。

## 踩过的坑

1. **props 不能拆开读**：`function X({ bot })` 只读一次、不跟随变化；用 `props.bot` 在用到的地方读。
2. **动画是命令式副作用**：`motion.play()` 要放 `effect(() => …)` 里才会跟随状态。
3. **`classList` 的值要布尔**；动态 class 用模板字符串即可。
4. **`Input`、`TitleBar` 从 `nsh/base` 导入**；`numberOfLines` 是 style 键。
5. **滚动用 `<Scroll>`**；Tailwind 的 `overflow-auto` 在 NSH 里未知。
6. **测试 `toContain` 是精确匹配**；`press` 选择器必须只命中一个：按钮 `role:button[名字]`、菜单项 `role:menuitem[名字]`、行用 `testID`。
7. **`nsh run` 改了代码不会立刻换界面**：开发宿主只提示 "Update ready"，要重启进程才是新构建。
8. **`ContextMenu` 在 headless 测试里**用 `app.press("role:menuitem[批准]")` 点，别用 `chooseMenuItem`。
9. **`capabilities` 一旦声明就是白名单**：网络主机、`windows: true`（`<Window>`）、`application: true`（主窗口/菜单）都要列；漏了 `windows` 会直接抛 "windows of the app's own are not granted"。
10. **`nsh/test` 的 `open(..., { network })` 是测真实 HTTP 契约的正路**：按 `"METHOD URL"` 配路由（`*` 通配路径段），函数路由拿得到 `request.body`，`app.requests()` 可断言真的打了哪些端点、带了什么 body；没配的请求一律失败，测试不会偷偷连网。`toContain('"tu_click":true')` 断言 JSON 字段不用自己 parse。
11. **挂起记录里没有 `tool.input`**：superdesk/agentia 的 `suspended` 记录只有 `approval.requested`，等批准的那个工具调用要从 `spec.messages` 的 `tool_use` 块取 `name` 和 `input`（`{ id, why }`）。
12. **两个 `env()` 不能在一个任意值 `calc()` 里相加**：`pb-[calc(env(safe-area-inset-bottom)+env(keyboard-inset-height))]` 解析不了；根视图用内联 `style={{ paddingBottom: safeArea().bottom + keyboardFrame().height }}`。
13. **iOS 运行时不在本机**：`nsh component add ios` 要从 GitHub 下（这台机器直连 GitHub 超时）；用 `ghproxy.net` 镜像下 `nsh-ios-macos-arm64.tar.gz` + 同名 `.sha256` 校验后 `tar -xzf -C ~/.nsh` 即可，`nsh component list` 显示 installed。
14. **SVG 图标**：`import x from "./x.svg"` 给的是 `ImageAsset`；用 `<Image src={x} class="size-4 tint-muted-foreground" />`，`tint-*` 会把单色像素重染成主题色（需要 `class` 给尺寸，不给默认按 intrinsic 24pt）。
15. **`Dialog` 在 TSX 里**：`open` 控制显隐，`onOpenChange({ open })` 同步状态，桌面端内容用 `class="m-auto w-[400px] …"` 居中，遮罩走 `backdropClass="bg-black/30"`；按 Esc 会走原生关闭并回调 `onOpenChange(false)`。
16. **`--target ios` 的输出在模拟器里**：`xcrun simctl io booted screenshot` 截真屏；要交互 / 看详情，用 `nsh test --attach` 从标准输入喂 `app.press(...)` / `app.screenshot(...)`，不用手点。
17. **窗口材质**：`nsh.json` 的 `window.backdrop` 取 `"none" | "window" | "sidebar" | "popover" | "hud"`（macOS 落到 `NSVisualEffectView`）；配 `backdrop: "sidebar"` 后根视图别再铺 `bg-*`，否则材质被盖住。同一时间 8790 端口只能挂一个开发会话——`nsh run --target ios` 会把正在跑的 macOS 宿主顶掉（反之亦然），切换后要重启另一端。
18. **抬起的卡片不用 ring**：NSH 的 Tailwind 里没有 `ring-1`；层级用 `border border-border bg-card shadow-sm`。颜色透明度可用（`bg-approval/10`、`border-approval/40`、`bg-card/90`、`bg-card/80`），但 `shadow-*` 只留给真正浮起的面（模态、菜单、选中卡、输入卡），不要每张卡都加。
19. **attach 截图 vs 窗口截图**：`app.screenshot(path)` 只出应用内容区（无窗框、无材质背景实时透桌面）；要看整窗圆角/交通灯/材质，用 `screencapture -x -l <windowID>`。切 macOS 深色用 osascript 改 `appearance preferences`，切 iOS 模拟器用 `xcrun simctl ui booted appearance dark|light`。
20. **CJK 小标题字距别太宽**：`tracking-[0.12em]` 用在两个汉字上会散成「执 行 步 骤」，0.08em 刚好；拉丁小标签（`DESK`）才用更宽的字距。
