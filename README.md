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

## 设计取向（v10：成熟桌面应用形态）

**参考的是 Linear / Things 3 / Zed 这类天天用的专业桌面工具，不是 dashboard；规范对齐 NSH 的 Design Guides（原生 chrome、有限字号与间距刻度、图标不用字符、状态可见）。**

- **真实的应用外壳**：系统标题栏隐藏，侧栏品牌条和内容顶栏各画自己的 48pt 条，两条 hairline 收在同一水平线；窗口圆角、交通灯、菜单栏都是系统的。
- **三栏**：侧栏（228：四个视图 + 助手名单 + 底部连接状态）｜主区（顶栏：标题 + 数量 + 搜索 + 刷新 → 离线横幅 / 派活行 → 任务列表）｜详情（320）。没有底部状态栏，不再摆快捷键小抄（都在菜单里看得见）。
- **一套 SVG 图标**（`assets/icons/*.svg`，24 网格 1.75 描边，19 个，`ui/icon.tsx`），全部用 `tint-*` 从主题取色。视图、状态、步骤、搜索、刷新、返回、关闭都是图标，没有 `＋ ▾ › ‹ ✕` 文字字符。
- **对齐脊线**：顶栏标题、派活行、分区头、任务行共用 8pt 外边距 + 8pt 内边距；任务行是「状态图标｜标题｜助手（色点+名，64lane）｜用时（48lane 右对齐、等宽数字）」；侧栏视图是「图标｜名字｜数量」。
- **层级靠字号和留白**：11 / 12 / 13 / 15 / 17；正文 13，详情标题 17 semibold；不铺色底、不做胶囊、没有渐变/环境光/弹跳。主按钮墨黑（深色下米白），语义色只出现在状态图标、审批卡警示和「需批准」上。
- **头像**：平涂圆脸 24（侧栏）/ 28（详情）/ 36（预览），在忙呼吸、失败摇头；身份色只在这里和任务行的 6px 小点、预览色板出现。
- **状态用图标**：待批准=琥珀 alert、进行中=蓝 activity、排队=时钟、完成=灰 check-circle（安静）、失败=红 circle-x；步骤同理。文字永远在旁边。
- **审批**是详情里唯一带面的块：描边圆角卡，写清动作 + 原因 + 模式/目录，主按钮「批准」+ 次按钮「拒绝」并排，下面一句「批准后 superdesk 会继续…」。
- **派活行**：列表上方一行（sparkles｜输入框｜预判头像+文字+需批准｜空时 ⏎ 键帽 / 有字时「派活」按钮）。连不上由离线横幅说，不在这行重复。
- **新建助手**：`Dialog` 原生对话框（淡入、遮罩、Esc/背景关闭、焦点回到原来的按钮），不再是手搭的 absolute 遮罩。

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

`theme.json`（shadcn cssVars 格式）两套值：浅色是白纸 + `#f6f6f7` 侧栏 + 墨黑 `#17181b` + 更沉一档的边框/状态色；深色是 `#0e0f11` 画布 + `#111214` 侧栏 + 米白 `#eceef1`。令牌：`background / foreground / card / popover / primary / secondary / muted / muted-foreground / faint / border / input / ring / accent / selected / destructive / sidebar-* / running / approval / failed / done / idle / chart-1…5`。界面代码里没有裸 hex。

- `ui/icon.tsx`：`Icon`（19 个导入的 SVG，`tint-*` 上色，默认 16pt / `tint-muted-foreground`）。
- `ui/button.tsx`：`Button` 四种语义 × 四种尺寸（`xs 28 / sm 28 / md 32 / lg 40`，`lg` 给手机触控）；`IconButton`（24 / 28，必带 `accessibilityLabel`）。
- `ui/badge.tsx`：`StatusBadge` = 6px 圆点 + 12px 文字（安静，不用图标重复）。
- `ui/avatar.tsx`：平涂圆脸（24 / 28 / 36）；`ui/brand.tsx`：品牌方块标。
- `features/toolbar.tsx`：顶栏（TitleBar）——标题 + 数量 + 助手筛选胶囊 + 搜索框 + 刷新。
- `features/store.ts`：翻译 + signals（含 `query` / `searchRef`）+ 轮询 + 真实动作。
- `features/phone.tsx`：手机端版式（列表 / 详情 / 底部派活栏）。

## 目录

```
App.tsx            壳层：Root（轮询 + 平台切换）/ DesktopApp；挂 <Window id="main">
App.test.tsx       23 个测试（桌面 19 + 手机 4，全部走 network 桩）
theme.json         设计令牌（浅 / 深）
nsh.json           应用元数据、首窗口（titleBar hidden 44）、capabilities（network / windows / application）
assets/icons/      19 个单色 SVG 图标（inbox / alert / activity / check-circle / search / refresh / …）
ui/                icon / button（Button + IconButton）/ badge / avatar / brand
features/          api / store / toolbar / composer / sidebar / task-list / inspector / commands / phone / bot-form
screenshot-v10-light.png    桌面浅色（真实窗口：侧栏 视图+助手、顶栏搜索、列表、详情）
screenshot-v10-dark.png     桌面深色
screenshot-v10-search.png   搜索「邮件」：标题旁 3 个结果、列表实时过滤
screenshot-v10-approval.png 选中待批准任务：审批卡（动作/原因/批准/拒绝）
screenshot-v10-botform.png  新建 bot 对话框（原生 Dialog + 30% 遮罩）
phone-list-light.png  phone-list-dark.png              手机模拟器列表
phone-detail-light.png  phone-detail-dark.png          手机模拟器详情
```

截图方式：桌面用 Swift CoreGraphics 取窗口 ID 再 `screencapture -x -l <id>`（直接 `screencapture` 在这台 Mac Mini 上是全黑）；手机用 `xcrun simctl io booted screenshot`（带状态栏）或 attach 测试里的 `app.screenshot()`。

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
