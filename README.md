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
nsh test .                        # 15 个测试（网络全部由 nsh/test 的 network 桩接管）
nsh run . --target macos          # 原生 macOS 窗口
nsh run . --target ios            # iPhone 模拟器（同一份代码切到手机版式）
```

手机端截图（模拟器 + `nsh test --attach` 驱动）：

```bash
xcrun simctl io booted screenshot phone-list-light.png
printf '%s\n' 'await app.press("id:phone-task-task_…"); await app.waitFor("text:‹ 返回"); await app.screenshot("/tmp/detail.png")' | nsh test --attach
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

侧栏 Bots 列表底部的「＋ 新建 bot」打开弹层（`features/bot-form.tsx`），抄的是 Mira 的「新建助手」：只问名字、一个角色标签、一句话职责，外加一个身份色（5 色，和侧栏头像同一套）；顶部有实时预览。提交打 `POST /bots`。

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
- **连不上就如实说**：`connection = connecting | online | offline`，状态栏 / 手机头部显示"未连接 superdesk（…）"，列表空状态写清楚原因；不拿假数据凑画面。

`nsh.json` 加了 `capabilities`：`network.hosts: ["127.0.0.1", "localhost"]`、`windows: true`、`application: true`（声明 capabilities 后不列出来的都不给，连 `<Window>` 和菜单都要）。

## Coding：小码 = 你本机的 Claude Code

superdesk 内置第四个 bot「小码 写代码」（`kind:"code"`，身份色 chart-4）。coding 任务不走 superdesk 自己的模型，而是交给用户本机装好的 Claude Code（用他自己的登录态/订阅）在项目目录里改文件、跑测试。

- **派活与预判**：`pickBot` 在「小操」之后、「小墨」之前加一类关键词（代码 / coding / bug / 报错 / 重构 / 函数 / 脚本 / 接口 / 组件 / 编译 / 测试 / 仓库 / 实现 / 修复 / 项目…）→ 预判「大概交给 小码 · 需批准」。输入框占位改成「派一个活：查资料、写稿、改代码，或在 Mac 上操作」。
- **步骤与审批卡**：`claude_code` 的步骤名是「用 Claude Code 改 botfloor」（`mode:"plan"` 是「用 Claude Code 看 botfloor」）；审批卡标题「用你的 Claude Code 改 botfloor」，详情是 `task · 可改文件、跑命令 · /绝对路径`。
- **不可用提示**：每轮顺带拉 `GET /coders`，Claude Code 没装/没登录时，侧栏小码下面出现一行琥珀色提示「小码当前不可用：本机 Claude Code 还没登录…」；就绪时安静不显示。`/coders` 失败不影响看板在线判定。
- **批准之后**：superdesk 才真正 spawn `claude -p …`；结果（改了什么、验证、费用）由 Router 写进 `finalText`，详情页「结果」里能看到；Claude Code 报错（例如没登录）也会被 Router 如实带回。

## 手机端

`features/phone.tsx`，`platform.os` 是 `ios` / `android` 时启用；同一套 store、同一个轮询。

- 顶部：`BrandMark + BotFloor`，右侧连接点 +「2 个待批准」/「未连接」。
- 四个文字标签（下划线选中，带计数）：全部 / 待批准 / 进行中 / 已结束。
- 列表排序按"此刻最需要人"：待批准 → 进行中 → 已结束，组内新的在上。
- 待批准的卡片把动作、原因和 **批准 / 拒绝** 两个大按钮直接放在卡片里，不用点进去找。
- 点卡片进整页详情（`‹ 返回` + 状态、bot、大标题、用时·tokens·成本、进度线、步骤、批准区、结果/失败原因），底部派活栏只在列表页。
- 安全区：根视图 `pt-[env(safe-area-inset-top)]`，底部 padding 用 `safeArea().bottom + keyboardFrame().height`（两个 env 不能在一个 `calc()` 里相加）。
- 桌面专属的 `TitleBar` / 原生菜单栏 / 快捷键只在桌面装；手机上不挂 `installCommands`。

## 设计取向

**参考的是 Linear / Things 3 / Zed 这类天天用的专业桌面工具，不是 dashboard。**

- **平**：没有渐变、没有环境光、没有卡片、没有阴影、没有弹跳（唯一的阴影是右键弹出菜单自带的那一层）。层级只靠字号（11 / 12 / 13 / 16）、留白、两档灰。
- **墨色体系**：主按钮是墨黑（深色下是米白），强调色只出现在状态圆点和"需批准"三个字上。
- **结构**：桌面三栏——侧栏（视图 + bot 名单）、中间（派活行 + 任务列表）、右侧（详情）。
- **bot 身份色只露两处**：18px 的平涂圆脸头像、详情里 24px 的同款。不发光、不加角标、不渐变。
- **状态**：6px 色点 + 一句中性文字（待批准=琥珀、进行中=蓝、完成=绿、失败=红）。
- **派活行**：不是卡片，就是列表上方的一行——加号 + 输入框 + 按 Router 规则实时预判"大概交给 小研/小墨/小操/小码 · 需批准" + ⏎/派活。

## 交互

命令只定义一次（`features/commands.ts` 与 store 的动作），菜单栏、快捷键、右键菜单调用同一个函数：

| 入口 | 行为 |
| --- | --- |
| 菜单栏「任务」 | 派活… ⌘K ・ 批准当前任务 ⌘⏎ ・ 拒绝当前任务 ⌘⌫（按当前任务状态自动置灰） |
| 菜单栏「视图」 | 全部/待批准/进行中/已结束 ⌘1–4（带勾选）・ 只看 Bot 子菜单 |
| 快捷键 | 同上，`keymap.bind` |
| 右键任务行 | 原生上下文菜单：批准 / 拒绝 / 查看详情 |
| 底部状态栏 | 三个快捷键 + 连接点 + `4 个 bot · 3 个任务 · 2 待批准`（断线显示未连接地址） |

动效清单（克制到只剩必要）：

| 变化 | 手段 |
| --- | --- |
| 行 / 按钮 hover、press | `transition-colors` 100ms，洗一层灰、按下一档；无缩放无阴影 |
| 进行中的色点 / 节点 | `animate-pulse` |
| bot 在忙 / 失败 | `breathe`（循环）/ `headShake`（一次） |
| 进度条推进 | `scale: [x, 1]` + `origin-left` + `transition-transform` 300ms |

## 设计系统

`theme.json`（shadcn cssVars 格式）两套值：浅色是白纸 + `#f8f8f9` 侧栏 + 墨黑 `#1b1c1f`；深色是 `#0c0d0f` 画布 + `#0e0f11` 侧栏 + 米白 `#ecedef`。令牌：`background / foreground / muted / muted-foreground / faint / border / accent / selected / primary / destructive / sidebar-* / running / approval / failed / done / idle / chart-1…5`。界面代码里没有裸 hex。

- `ui/button.tsx`：四种语义 × 三种尺寸（`sm / md / lg`，`lg` 给手机触控）。
- `ui/badge.tsx`：`StatusBadge` = 6px 圆点 + 12px 文字。
- `ui/avatar.tsx`：平涂色块圆脸；`ui/brand.tsx`：品牌方块标。
- `features/store.ts`：翻译 + signals + 轮询 + 真实动作。
- `features/phone.tsx`：手机端版式（列表 / 详情 / 底部派活栏）。

## 目录

```
App.tsx            壳层：Root（轮询 + 平台切换）/ DesktopApp；挂 <Window id="main">
App.test.tsx       20 个测试（桌面 16 + 手机 4，全部走 network 桩）
theme.json         设计令牌（浅 / 深）
nsh.json           应用元数据、首窗口、capabilities（network / windows / application）
ui/                button / badge / avatar / brand
features/          api / store / composer / sidebar / task-list / inspector / commands / phone / bot-form
screenshot-v9-coding-light.png   桌面真实窗口：侧栏多了「小码 写代码」+ 未登录提示（来自 GET /coders）
screenshot-v9-coding-route.png   派活行输入 coding 任务：实时预判「大概交给 小码 · 需批准」
screenshot-v9-coding-approval.png  coding 任务挂起：步骤「用 Claude Code 改 superdesk 等你批准」，审批卡写明任务/模式/项目目录
screenshot-v9-coding-result.png   批准后真实 claude（v2.1.319）因未登录报错：步骤标「失败」，结果给出 /login 指引
screenshot-v8-light.png  screenshot-v8-dark.png        桌面真实窗口（侧栏已有新建的「小译」）
botform-light.png  botform-dark.png                    新建 bot 弹层（真实应用 attach 驱动填写后截图）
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
14. **`--target ios` 的输出在模拟器里**：`xcrun simctl io booted screenshot` 截真屏；要交互 / 看详情，用 `nsh test --attach` 从标准输入喂 `app.press(...)` / `app.screenshot(...)`，不用手点。
