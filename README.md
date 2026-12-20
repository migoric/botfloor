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
- **连不上就如实说**：`connection = connecting | online | offline`——桌面上侧栏底部常驻连接点 + 一句话，断了在主区顶部压一条离线横幅带上地址和「重试」，首次连接时列表给三行骨架；手机头部显示"未连接 superdesk（…）"。不拿假数据凑画面。

`nsh.json` 加了 `capabilities`：`network.hosts: ["127.0.0.1", "localhost"]`、`windows: true`、`application: true`（声明 capabilities 后不列出来的都不给，连 `<Window>` 和菜单都要）。

## Coding：小码 = 你本机的 Claude Code

superdesk 内置第四个 bot「小码 写代码」（`kind:"code"`，身份色 chart-4）。coding 任务不走 superdesk 自己的模型，而是交给用户本机装好的 Claude Code（用他自己的登录态/订阅）在项目目录里改文件、跑测试。

- **派活与预判**：`pickBot` 在「小操」之后、「小墨」之前加一类关键词（代码 / coding / bug / 报错 / 重构 / 函数 / 脚本 / 接口 / 组件 / 编译 / 测试 / 仓库 / 实现 / 修复 / 项目…）→ 预判「大概交给 小码 · 需批准」。派活输入框留白只写「派一个活…」，右侧在有草稿时显示预判。
- **步骤与审批卡**：`claude_code` 的步骤名是「用 Claude Code 改 botfloor」（`mode:"plan"` 是「用 Claude Code 看 botfloor」）；审批卡标题「用你的 Claude Code 改 botfloor」，详情是 `task · 可改文件、跑命令 · /绝对路径`。
- **不可用提示**：每轮顺带拉 `GET /coders`，Claude Code 没装/没登录时，侧栏小码那一行的第二行直接换成琥珀色的「Claude Code 未登录」；就绪时安静显示角色「写代码」。`/coders` 失败不影响看板在线判定。
- **批准之后**：superdesk 才真正 spawn `claude -p …`；结果（改了什么、验证、费用）由 Router 写进 `finalText`，详情页「结果」里能看到；Claude Code 报错（例如没登录）也会被 Router 如实带回。

## 手机端

`features/phone.tsx`，`platform.os` 是 `ios` / `android` 时启用；同一套 store、同一个轮询。

- 顶部：`BrandMark tone="adaptive" + BotFloor`（方印随主题翻转），右侧连接点 +「2 个待批准」/「未连接」。
- 四个文字标签（下划线选中，带计数）：全部 / 待批准 / 进行中 / 已结束。
- 列表排序按"此刻最需要人"：待批准 → 进行中 → 已结束，组内新的在上。
- 待批准的卡片把动作、原因和 **批准 / 拒绝** 两个大按钮直接放在卡片里，不用点进去找。
- 点卡片进整页详情（chevron 图标 +「返回」+ 状态、bot、衬线大标题、用时·tokens·成本、2px 进度线、步骤、批准区、结果/失败原因），底部派活栏只在列表页。
- 安全区：根视图 `pt-[env(safe-area-inset-top)]`，底部 padding 用 `safeArea().bottom + keyboardFrame().height`（两个 env 不能在一个 `calc()` 里相加）。
- 桌面专属的 `TitleBar` / 原生菜单栏 / 快捷键只在桌面装；手机上不挂 `installCommands`。

## 设计取向（v12：墨与米纸 + 松绿 + 衬线阅读版式）

**两块色面定调：左侧常驻的墨色侧栏，右侧米纸工作区；界面全是系统无衬线，只有「要读的东西」（页标题、任务标题、结果正文）用系统衬线（New York + 宋体）。高级感来自材质对比、留白和排版，不来自更多卡片。**

- **墨色侧栏**（232pt，`bg-sidebar`）：浅色和深色模式下侧栏都是墨色——交通灯、象牙印章、暖白字都压在墨上；选中的视图/助手是压在墨上的一张**象牙签**（`bg-sidebar-active` + 墨字），未选中项是暖灰（`sidebar-muted-foreground`）；分组小标题「任务 / 助手」10.5 semibold。助手行在墨底上用**漆面圆章**头像（`surface="ink"`：整块身份色 + 墨色五官），在深底上依然亮。
- **米纸工作区**（`bg-background` 浅 `#f6f2e9` / 深 `#14120f`）：去掉整条全宽顶栏和圆角面板——列表列（388pt）与详情栏共享同一张纸，中间只隔一条 hairline `border-s`。纸面上只有三样「抬起的白纸」：**派活卡、选中任务行、审批卡**（`border + bg-card + shadow-sm`）。
- **配色**：行动色是**松绿**（浅 `#1f5b47` / 深 `#63b28f`）——只给主按钮、进度条、sparkles、焦点描边；**琥珀**只给审批，红只给失败/离线，完成是安静的绿。`running` 用靛蓝和松绿分开；bot 身份色 5 个：陶土 / 石青 / 苔绿 / 赭石 / 紫檀。米纸、墨、松绿三色定调，没有蓝色 SaaS 渐变。
- **衬线只给文档**：`ui/type.ts` 导出 `SERIF = ui-serif, 'New York', 'Songti SC', 'STSong', 'Noto Serif CJK SC', serif`。列表列标题 22、详情标题 26 / 1.32 / 最多 3 行、结果正文 15 / 1.9、空态与新建 bot 标题 18–19。按钮、标签、行摘要、元信息一律系统无衬线。中文落到宋体，西文落到 New York。
- **列头**（`features/toolbar.tsx`，不再用 `TitleBar`）：衬线页标题 + 「5 个任务」；右侧无边框搜索（平时只剩图标和底纹，聚焦浮成白纸并挂 `⌘F` 键帽，有字换 ×）和刷新。列头、派活卡、列表共用约 20pt 边距和 5pt 网格。
- **派活卡**（`features/composer.tsx`）：列表列里的白纸卡，一行：松绿 sparkles + 13.5pt 输入 +（空）`⏎` 键帽 /（有稿）松绿「派活」。有草稿时卡片底部展开一条 hairline 预判行：身份色点 +「大概交给 小码」+ 琥珀「需批准」。不再是横跨整窗的长条。
- **列表**（`features/task-list.tsx`）：纸面上的无边框行——`状态图标｜标题 13 + [身份色点 + 助手名 · 摘要]｜用时`。选中行抬成白纸卡（`rounded-[10px] border bg-card shadow-sm`），其余 hover 只是洗一层 5% 墨。分组头是「小标签 + 一条细线 + 计数」，待批准那组线和数字是琥珀。
- **详情**（`features/inspector.tsx`）是阅读版式，不是仪表盘：bot 行 → 衬线 26 标题 → 一行元信息 `用时 11h 55m · 40 tokens · $0.00052`（没有三格统计卡）+ 右端百分比 + 2px 细进度线 → 「步骤」小标题 + **点状时间线**（6px 圆点 + 1px 连线，等批准的点带琥珀光环）→ **审批卡**：左侧 3px 琥珀条的白纸圆角卡，内部分隔线之下是提示 + 右对齐的「拒绝」ghost /「批准」松绿 / `⌘⏎` 键帽 → 独立分隔线 → **结果**（衬线 15 / 1.9 正文）或 **失败原因**（2px 红色竖线 + 13.5 正文）。
- **状态**仍然是「色点 + 文字」，不铺色底；空态是有设计的状态：纸面空态用圆形图块，详情空态用松绿 sparkles 图块 + 衬线标题 + 三枚键帽。
- **克制**：hover/按下只换底色（100ms）；running 色点 pulse；进度条 `scale + 300ms`；头像呼吸/摇头；没有发光、没有渐变、没有弹跳。

## 交互

命令只定义一次（`features/commands.ts` 与 store 的动作），菜单栏、快捷键、右键菜单调用同一个函数：

| 入口 | 行为 |
| --- | --- |
| 菜单栏「任务」 | 派活… ⌘K ・ 搜索任务… ⌘F ・ 批准当前任务 ⌘⏎ ・ 拒绝当前任务 ⌘⌫（按当前任务状态自动置灰） |
| 菜单栏「视图」 | 全部/待批准/进行中/已结束 ⌘1–4（带勾选）・ 只看 Bot 子菜单 |
| 快捷键 | 同上，`keymap.bind` |
| 列头搜索 | 按标题 / 结果 / 失败原因 / 步骤 / 助手名 / 待批准动作实时过滤；有查询时标题旁显示「N 个结果」，× 清空；搜不到给空状态 |
| 列头刷新 | 立刻重新拉一次 /board、/bots、/coders |
| 右键任务行 | 原生上下文菜单：批准 / 拒绝 / 查看详情 |
| 侧栏底部 | 常驻连接状态点 + 「已连接 / 正在连接… / 未连接 superdesk」 |
| 离线横幅 | 主区顶部一条：wifi-off 图标 +「未连接 superdesk（地址）」+ 重试 |

动效清单（克制到只剩必要）：

| 变化 | 手段 |
| --- | --- |
| 行 / 按钮 hover、press | `transition-colors` 100ms，洗一层 5% 墨、按下一档；无缩放无阴影 |
| 进行中的色点 / 节点 | `animate-pulse` |
| bot 在忙 / 失败 | `breathe`（循环）/ `headShake`（一次） |
| 进度条推进 | `scale: [x, 1]` + `origin-left` + `transition-transform` 300ms |

## 设计系统

`theme.json` 两套值，界面没有裸 hex：浅色 `background #f6f2e9` / `card #fffdf8` / 墨 `#1d1a16` / 松绿 primary `#1f5b47` / **墨色侧栏 `sidebar #1a1815` + `sidebar-active #f2ecdf`（象牙签）**；深色 `background #14120f` / `card #1e1b17` / primary `#63b28f` / `sidebar #0b0a08` + `sidebar-active #25231e`。令牌：`background / foreground / card / popover / primary / secondary / muted / muted-foreground / faint / border / input / ring / accent / selected / destructive / sidebar / sidebar-foreground / sidebar-border / sidebar-muted-foreground / sidebar-active / sidebar-active-foreground / running / approval / failed / done / idle / chart-1…5`。

- `ui/type.ts` — `SERIF` 字族（给 `style={{ fontFamily: SERIF }}`）与 `EYEBROW` 小标题类。
- `ui/icon.tsx` — 19 个单色 SVG，`tint-*` 从主题取色（侧栏里用 `tint-sidebar-muted-foreground` / `tint-sidebar-active-foreground`）。
- `ui/kbd.tsx` — `Kbd` 键帽（19pt 高，`rounded-[4px]`，`border-border bg-card`）。
- `ui/button.tsx` — `Button` 4 语义 × 4 尺寸（`xs 24 / sm 28 / md 32 / lg 36`，primary 走松绿 `bg-primary`）；`IconButton` 24 / 28，必带 `accessibilityLabel`。
- `ui/badge.tsx` — `StatusBadge` = 6px 色点 + 11.5 文字。
- `ui/avatar.tsx` — 平涂圆脸（24 / 28 / 36），`surface="paper" | "ink"`；`ui/brand.tsx` — 方印 `B`（默认象牙印给墨侧栏，`tone="adaptive"` 给手机顶栏随主题翻转）。
- `features/toolbar.tsx` — 列表列头（衬线标题 + 计数 + 无边框搜索 + 刷新）。
- `features/composer.tsx` — 派活白纸卡（聚焦松绿描边，预判行嵌在卡内）。
- `features/store.ts` — 翻译 + signals（含 `query` / `searchRef`）+ 轮询 + `summaryOf` / `formatTokens` + 真实动作。
- `features/phone.tsx` — 手机端版式（列表 / 详情 / 底部派活栏；衬线详情标题、2px 进度、松绿主按钮）。

## 目录

```
App.tsx            壳层：Root（轮询 + 平台切换）/ DesktopApp（墨侧栏 232 + 米纸工作区：列表列 388｜详情）
App.test.tsx       23 个测试（桌面 19 + 手机 4，全部走 network 桩）
theme.json         设计令牌（米纸 + 墨侧栏 + 松绿，浅 / 深）
nsh.json           应用元数据、首窗口（titleBar hidden 52）、capabilities（network / windows / application）
ui/                type / icon / kbd / button / badge / avatar / brand
features/          api / store / toolbar / composer / sidebar / task-list / inspector / commands / phone / bot-form
screenshot-v12-light.png    桌面浅色整窗（墨侧栏 + 米纸 + 衬线标题 + 审批卡）
screenshot-v12-dark.png     桌面深色整窗
screenshot-v12-search.png   搜索「报」：2 个结果、列表过滤（attach 截图）
screenshot-v12-route.png    coding 派活预判：「大概交给 小码 · 需批准」
screenshot-v12-botform.png  新建 bot 对话框（衬线标题 + 预览 + 5 色色板）
screenshot-v12-result.png   已完成任务详情（衬线结果正文）
phone-list-light.png  phone-list-dark.png              手机列表
phone-detail-light.png  phone-detail-dark.png          手机详情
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
17. **窗口材质（v11 试过，v12 改成不透明墨色侧栏）**：`nsh.json` 的 `window.backdrop` 取 `"none" | "window" | "sidebar" | "popover" | "hud"`（macOS 落到 `NSVisualEffectView`）；配 `backdrop: "sidebar"` 后根视图别再铺 `bg-*`，否则材质被盖住。同一时间 8790 端口只能挂一个开发会话——`nsh run --target ios` 会把正在跑的 macOS 宿主顶掉（反之亦然），切换后要重启另一端。
18. **抬起的卡片不用 ring**：NSH 的 Tailwind 里没有 `ring-1`；层级用 `border border-border bg-card shadow-sm`。颜色透明度可用（`bg-approval/10`、`border-approval/40`、`bg-card/90`、`bg-card/80`），但 `shadow-*` 只留给真正浮起的面（模态、菜单、选中卡、输入卡），不要每张卡都加。
19. **attach 截图 vs 窗口截图**：`app.screenshot(path)` 只出应用内容区（无窗框、无材质背景实时透桌面）；要看整窗圆角/交通灯/材质，用 `screencapture -x -l <windowID>`。切 macOS 深色用 osascript 改 `appearance preferences`，切 iOS 模拟器用 `xcrun simctl ui booted appearance dark|light`。
20. **CJK 小标题字距别太宽**：`tracking-[0.12em]` 用在两个汉字上会散成「执 行 步 骤」，0.08em 刚好；拉丁小标签（`DESK`）才用更宽的字距。
21. **衬线字体**：用 `style={{ fontFamily: SERIF }}`（`ui/type.ts`）；Tailwind 的 `font-serif` 只管西文。让中文也落衬线，栈里显式放 `'Songti SC'`、`'STSong'`、`'Noto Serif CJK SC'`，前面放 `ui-serif` / `New York` 管西文。宋体上 `font-semibold` 会落成粗宋，标题 22–26 刚好。
22. **侧栏令牌**：`sidebar-muted-foreground`、`sidebar-active`、`sidebar-active-foreground` 以及 `tint-sidebar-*` 都由 `theme.json` 的键直接生成；墨侧栏两套主题恒深，所以固定用 `bg-sidebar-*`，不复用会翻色的 `foreground`。手机那种随主题翻转的表面，用 `bg-foreground text-background` 的 `tone="adaptive"` 方印。
23. **深底头像**：`chart-N/25` 叠在墨底上会成泥色；`BotAvatar surface="ink"` 用整块 `bg-chart-N` 脸 + `bg-sidebar` 五官。`bg-foreground/25`、`bg-approval/20` 这类 alpha 类在 NSH 都可用。
24. **列头不要套 `TitleBar`**：隐藏系统标题栏后，窗口拖拽由侧栏顶部的 `TitleBar` 负责；内容区列头是普通 `View`，再套 `TitleBar` 会被当成窗口条处理。
