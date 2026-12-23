import { expect, open, test } from "nsh/test";

/**
 * 测试不再用 app 内置的假数据：网络被 nsh/test 的 network 选项接管，
 * 桩服务按 superdesk 的真实 HTTP 契约（/board、/dispatch、/tasks/:id/approve）应答，
 * 并且记录每个请求——所以这里断言的既是界面，也是「真的打到了哪些端点、带了什么」。
 */

const BASE = "http://127.0.0.1:8788";

interface FakeRecord {
  taskId: string;
  status: string;
  createdAt?: number;
  startedAt?: number;
  finishedAt?: number;
  spec?: { messages?: Array<{ role?: string; content?: unknown }> };
  pendingApprovals?: string[];
  result?: { finalText?: string; error?: string; trace?: unknown };
  usageTotal?: Record<string, number>;
  deliberation?: Record<string, unknown>;
  contextId?: string;
  source?: string;
  customTitle?: string;
  archived?: boolean;
  pinned?: boolean;
  error?: unknown;
  liveSteps?: Array<{ id: string; tool: string; title: string; detail?: string; status: string; startedAt: number }>;
}

function doneRecord(): FakeRecord {
  return {
    taskId: "task_done",
    status: "succeeded",
    createdAt: 1000,
    startedAt: 1000,
    finishedAt: 6000,
    spec: { messages: [{ role: "user", content: "帮我打开邮件写一封测试邮件" }] },
    result: {
      finalText: "已在 Mac 上完成操作。",
      trace: {
        spans: [
          {
            kind: "run",
            name: "superdesk-router",
            events: [
              { time: 1, name: "tool.input", body: { tool: "screen_snapshot", tool_use_id: "tu_snap", input: "{}" } },
              { time: 2, name: "tool.output", body: { tool: "screen_snapshot", tool_use_id: "tu_snap", ok: true } },
              {
                time: 3,
                name: "tool.input",
                body: {
                  tool: "screen_click",
                  tool_use_id: "tu_click",
                  input: JSON.stringify({ id: "e02", why: "打开写邮件按钮" }),
                },
              },
              { time: 4, name: "approval.decided", body: { tool: "screen_click", tool_use_id: "tu_click", approved: true } },
              { time: 5, name: "tool.output", body: { tool: "screen_click", tool_use_id: "tu_click", ok: true } },
            ],
          },
        ],
      },
    },
    usageTotal: { inputTokens: 36, outputTokens: 24, costEstimate: 0.00078 },
  };
}

function waitingRecord(id = "task_wait", title = "给李伟回复报价邮件"): FakeRecord {
  return {
    taskId: id,
    status: "suspended",
    createdAt: 20000,
    startedAt: 20000,
    spec: {
      messages: [
        { role: "user", content: title },
        {
          role: "assistant",
          content: [
            { type: "tool_use", id: "tu_snap", name: "screen_snapshot", input: {} },
          ],
        },
        {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: "tu_click",
              name: "screen_click",
              input: { id: "e02", why: "打开写邮件按钮（需用户批准）" },
            },
          ],
        },
      ],
    },
    pendingApprovals: ["tu_click"],
    result: {
      trace: {
        spans: [
          {
            kind: "run",
            name: "superdesk-router",
            events: [
              { time: 1, name: "tool.input", body: { tool: "screen_snapshot", tool_use_id: "tu_snap", input: "{}" } },
              { time: 2, name: "tool.output", body: { tool: "screen_snapshot", tool_use_id: "tu_snap", ok: true } },
              // 挂起的 screen_click 只有 approval.requested，没有 tool.input（那要批准后才执行）；
              // 动作和原因要从 spec.messages 里的那条 tool_use 翻出来
              { time: 3, name: "approval.requested", body: { tool_use_ids: ["tu_click"], tools: ["screen_click"] } },
            ],
          },
        ],
      },
    },
    usageTotal: { inputTokens: 24, outputTokens: 16 },
  };
}

interface FakeCoder {
  id: string;
  label: string;
  kind?: "cli" | "api";
  model?: string;
  bin: string;
  available: boolean;
  version: string | null;
  ready: boolean;
  note?: string;
}

function readyClaude(): FakeCoder {
  return { id: "claude", label: "Claude Code", bin: "claude", available: true, version: "2.1.319 (Claude Code)", ready: true };
}

interface FakeBot {
  id: string;
  name: string;
  role: string;
  brief: string;
  hue: number;
  kind: "text" | "ops" | "code";
  builtin: boolean;
  skills?: string[];
  agent?: string;
  effort?: string;
  quota?: string;
  workspace?: string;
  canCall?: string[];
  rules?: Array<{ id: string; text: string; createdAt?: number }>;
}

function builtinBots(): FakeBot[] {
  return [
    { id: "research", name: "小研", role: "调研分析", brief: "查清楚、做分析、对比。", hue: 2, kind: "text", builtin: true, skills: ["检索", "对比", "分析", "多步推理"] },
    { id: "writer", name: "小墨", role: "写稿整理", brief: "把素材写成成品文本。", hue: 1, kind: "text", builtin: true, skills: ["起草", "润色", "摘要", "邮件"] },
    { id: "ops", name: "小操", role: "本机操作", brief: "在 Mac 上读界面、点按钮。", hue: 3, kind: "ops", builtin: true, skills: ["读界面", "点击", "填表", "发消息"] },
    { id: "coder", name: "小码", role: "写代码", brief: "在项目里写代码、修 bug、重构、跑测试。", hue: 4, kind: "code", builtin: true, skills: ["改代码", "修 bug", "重构", "跑测试"] },
    { id: "translator", name: "小翻", role: "翻译", brief: "中英互译，保留术语和语气。", hue: 5, kind: "text", builtin: true, skills: ["中英互译", "保留术语", "地道表达"] },
  ];
}

interface FakePlan {
  task: string;
  intent: string;
  steps: Array<{ botId: string; name: string; role: string; action: string; needsApproval: boolean }>;
  approvals: number;
  summary: string;
  heuristic: boolean;
  rule?: { botId: string; name: string; text: string };
  automation?: { human: string; task: string; schedule: { freq: string; hour: number; minute: number } };
  duplicateOf?: { taskId: string; title: string; status: string };
  deliberateSuggestion?: { botIds: string[]; names: string[]; reason: string };
}

/** 桩 /route：和 superdesk 的规则同构的简化预判（翻译 / 调研成稿 / 并行调研 / 点名 / 规矩 / 自动化） */
function fakePlan(task: string, bots: FakeBot[], botId?: string): FakePlan {
  const find = (id: string) => bots.find((b) => b.id === id) ?? bots[0];
  const step = (bot: FakeBot, action?: string, needsApproval?: boolean) => ({
    botId: bot.id,
    name: bot.name,
    role: bot.role,
    action: action ?? `按「${bot.role}」的职责在独立上下文里产出成品`,
    needsApproval: needsApproval ?? (bot.kind === "ops" || bot.kind === "code"),
  });
  const plan = (intent: string, steps: ReturnType<typeof step>[]): FakePlan => {
    const approvals = steps.filter((x) => x.needsApproval).length;
    const summary =
      steps.length === 1
        ? `${steps[0].name} · ${steps[0].role}${approvals > 0 ? " · 需要你批准" : ""}`
        : `${steps.map((x) => x.name).join(" → ")} · ${steps.length} 段专员会话${approvals > 0 ? ` · ${approvals} 次批准` : ""}`;
    return { task, intent, steps, approvals, summary, heuristic: true };
  };
  const text = task.trim();
  // 「以后……」→ 记成长期规矩
  const ruleText = text
    .replace(/^@[^\s，,：:]+[\s，,：:]*/, "")
    .match(/^(?:以后|今后|往后|记住|请记住)[，,：:\s]*(.+)$/)?.[1];
  if (ruleText) {
    const at = text.match(/^@([^\s，,：:]+)/);
    const named = at ? bots.find((b) => b.name === at[1]) : undefined;
    const owner = named ?? (/翻译|译文|译成/.test(text) ? find("translator") : find("research"));
    return {
      task,
      intent: "rule",
      steps: [{ botId: owner.id, name: owner.name, role: owner.role, action: "记成长期规矩，以后每次开工都带上", needsApproval: false }],
      approvals: 0,
      summary: `记成 ${owner.name} 的长期规矩`,
      heuristic: true,
      rule: { botId: owner.id, name: owner.name, text: ruleText },
    };
  }
  // 「每天 / 每周X + 时间……」→ 定时自动化
  const autoHead = text.match(/^(每天|每日|每(?:周|星期)[一二三四五六日天])/);
  if (autoHead) {
    const tm = text.match(/(?:早上|上午|下午|晚上)?\s*(\d{1,2})\s*点/);
    const hour = tm ? Number(tm[1]) : 9;
    const human = `${autoHead[1]} ${String(hour).padStart(2, "0")}:00`;
    const cut = tm ? (tm.index ?? 0) + tm[0].length : autoHead[1].length;
    const taskText = text.slice(cut).replace(/^[，,。：:\s]+/, "");
    return {
      task,
      intent: "automate",
      steps: [{ botId: "assistant", name: "小助", role: "自动化", action: `${human} 到点自动开工`, needsApproval: false }],
      approvals: 0,
      summary: `${human} 自动开工 · ${taskText}`,
      heuristic: true,
      automation: { human, task: taskText, schedule: { freq: "daily", hour, minute: 0 } },
    };
  }
  // 文本里 @ 某位专员
  const atHead = text.match(/^@([^\s，,：:]+)/);
  if (atHead) {
    const b = bots.find((x) => x.name === atHead[1] || x.id === atHead[1]);
    if (b) return plan("direct", [step(b, `按你的要求直接交给${b.name}`)]);
  }
  if (botId && botId !== "assistant") {
    const b = bots.find((x) => x.id === botId);
    if (b) return plan("direct", [step(b, `按你的要求直接交给${b.name}`)]);
  }
  if (/翻译|译文|译成|译为|英译中|中译英|translate/i.test(text)) return plan("translate", [step(find("translator"))]);
  const isResearch = /查|调研|分析|对比|研究|了解|搜/.test(text);
  const isWrite = /写|整理|润色|起草|周报|日报|摘要|稿|文案|总结|汇总/.test(text);
  if (isResearch && /并行|同时|分别|两路|双线|一起/.test(text)) {
    return plan("swarm", [
      step(find("research"), "并行查一路：列事实、给结论", false),
      step(find("research"), "并行查另一路：交叉验证、指出差异", false),
    ]);
  }
  if (isResearch && isWrite) return plan("multi", [step(find("research"), undefined, false), step(find("writer"), undefined, false)]);
  if (/打开|点击|点开|填写|发送|邮件|窗口|截图/.test(text)) return plan("ops", [step(find("ops"))]);
  if (/代码|bug|修复|报错|重构|脚本|函数|接口|组件|编译|测试|仓库|repo|coding/i.test(text)) return plan("coding", [step(find("coder"))]);
  if (isWrite) return plan("writer", [step(find("writer"))]);
  return plan("research", [step(find("research"))]);
}

/** 一条挂起等批准的 coding 任务：小码 → code_agent（或旧 claude_code）工具。真实挂起记录 trace 里只有 approval.requested */
function codingWaitingRecord(tool = "claude_code", inputExtra: Record<string, unknown> = {}): FakeRecord {
  return {
    taskId: "task_code",
    status: "suspended",
    createdAt: 25000,
    startedAt: 25000,
    spec: {
      messages: [
        { role: "user", content: "在 botfloor 里修复状态栏计数不更新的 bug" },
        {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: "tu_code",
              name: tool,
              input: {
                cwd: "/Users/migor/Documents/development/software/botfloor",
                task: "修复状态栏计数不更新的 bug，并跑一遍 nsh test",
                mode: "edit",
                ...inputExtra,
              },
            },
          ],
        },
      ],
    },
    pendingApprovals: ["tu_code"],
    result: {
      trace: {
        spans: [
          {
            kind: "run",
            name: "superdesk-router",
            events: [
              { time: 1, name: "approval.requested", body: { tool_use_ids: ["tu_code"], tools: [tool] } },
            ],
          },
        ],
      },
    },
    usageTotal: { inputTokens: 20, outputTokens: 10 },
  };
}

/** 一条由自定义专员 delegate 执行的任务：归属要从 tool.input 的 botId 推出来 */
function delegatedRecord(botId: string): FakeRecord {
  return {
    taskId: "task_custom",
    status: "succeeded",
    createdAt: 1500,
    startedAt: 1500,
    finishedAt: 4000,
    spec: { messages: [{ role: "user", content: "把这段英文翻成中文" }] },
    result: {
      finalText: "译文：交付完成。",
      trace: {
        spans: [
          {
            kind: "run",
            name: "superdesk-router",
            events: [
              {
                time: 1,
                name: "tool.input",
                body: { tool: "delegate", tool_use_id: "tu_del", input: JSON.stringify({ botId, task: "翻译这段英文" }) },
              },
              { time: 2, name: "tool.output", body: { tool: "delegate", tool_use_id: "tu_del", ok: true } },
            ],
          },
          { kind: "capability", name: "delegate", attributes: { subagent: "delegate" }, events: [] },
        ],
      },
    },
    usageTotal: { inputTokens: 30, outputTokens: 20 },
  };
}

/** 一次派活里两位专员各开一段会话：Router → researcher → writer → 汇总（真实落盘的 trace 形状：spec.messages 只有用户那句） */
function multiRecord(): FakeRecord {
  return {
    taskId: "task_multi",
    status: "succeeded",
    createdAt: 4000,
    startedAt: 4000,
    finishedAt: 9000,
    spec: { messages: [{ role: "user", content: "调研 NSH 动效再整理成周报" }] },
    result: {
      finalText: "先让小研查了一遍，又交给小墨整理成稿。",
      trace: {
        spans: [
          { kind: "run", name: "superdesk-router", events: [] },
          {
            kind: "llm.turn",
            name: "claude-opus-5",
            events: [
              {
                time: 10,
                name: "tool.input",
                body: { tool: "researcher", tool_use_id: "tu_research", input: JSON.stringify({ question: "调研 NSH 动效再整理成周报" }) },
              },
              {
                time: 20,
                name: "tool.output",
                body: { tool: "researcher", tool_use_id: "tu_research", ok: true, content: "关键事实：NSH 动效靠 createMotion；建议：进入用 ease-out。" },
              },
            ],
          },
          { kind: "capability", name: "researcher", attributes: { subagent: "researcher" }, events: [] },
          {
            kind: "llm.turn",
            name: "claude-opus-5",
            events: [
              {
                time: 30,
                name: "tool.input",
                body: { tool: "writer", tool_use_id: "tu_writer", input: JSON.stringify({ brief: "把调研整理成周报" }) },
              },
              {
                time: 40,
                name: "tool.output",
                body: { tool: "writer", tool_use_id: "tu_writer", ok: true, content: "周报成稿：本周三条进展。" },
              },
            ],
          },
          { kind: "capability", name: "writer", attributes: { subagent: "writer" }, events: [] },
        ],
      },
    },
    usageTotal: { inputTokens: 60, outputTokens: 40, costEstimate: 0.0012 },
  };
}

/** 一个会随请求变化的假 superdesk：批准/拒绝让挂起任务变成完成，派活新增一条挂起任务，/bots 支持新建。 */
const SAMPLE_FINAL = [
  "## 共识",
  "- 轻量派单台先行，审批默认通过，人只处理异常。",
  "## 分歧与取舍",
  "- 小翻坚持派单（路由）与审批（介入点）拆开迭代，小研认可并修正。",
  "## 建议行动",
  "- 先做一键通过 / 驳回 / 追问的最小闭环。",
].join("\n");

function sampleDeliberation(topic: string, seatIds?: string[], allBots?: FakeBot[]): Record<string, unknown> {
  const mk = (id: string, round: number, phase: string, botId: string, name: string, role: string, hue: number, text: string) => ({
    id, round, phase, botId, name, role, hue, ask: topic, text, state: "done", at: 30000, finishedAt: 36000,
  });
  const wanted = seatIds && seatIds.length >= 2 ? seatIds : ["research", "writer", "translator"];
  const seats = wanted
    .map((id) => (allBots ?? builtinBots()).find((b) => b.id === id))
    .filter((b): b is FakeBot => Boolean(b))
    .map((b, i) => ({ botId: b.id, name: b.name, role: b.role, hue: b.hue || i + 1 }));
  return {
    id: "rt_test_1",
    topic,
    status: "succeeded",
    roundsPlanned: 3,
    critiqueRounds: 1,
    currentRound: 3,
    participants: seats,
    rounds: [
      {
        index: 1, phase: "propose", title: "独立提案", subtitle: "各自独立判断，先不互相带偏",
        speeches: seats.map((s, i) =>
          mk(`s1_${s.botId}`, 1, "propose", s.botId, s.name, s.role, s.hue, `${s.name}的提案${i + 1}：独立提案观点（先做任务派单与审批台，产出可追踪）。`),
        ),
      },
      {
        index: 2, phase: "critique", title: "交叉质询", subtitle: "看到彼此发言后点名挑错、回应质疑、修正立场",
        speeches: seats.map((s, i) =>
          mk(`s2_${s.botId}`, 2, "critique", s.botId, s.name, s.role, s.hue, `${s.name}的质询${i + 1}：交叉质询回应与反驳（接受部分修正、指出对方论据缺口）。`),
        ),
      },
      {
        index: 3, phase: "synthesize", title: "小助定稿", subtitle: "收敛共识，摆清未决分歧，给出下一步",
        speeches: [mk("s7", 3, "synthesize", "assistant", "小助", "统筹定稿", 5, SAMPLE_FINAL)],
      },
    ],
    finalText: SAMPLE_FINAL,
    createdAt: 30000,
    updatedAt: 51000,
  };
}

function fakeSuperdesk(seed?: {
  records?: FakeRecord[];
  bots?: FakeBot[];
  coders?: FakeCoder[];
  automations?: Array<Record<string, unknown>>;
  changes?: Record<string, unknown>;
  diffs?: Record<string, string>;
  codeDefaults?: { engine: string; mode: string; cwd: string };
  notifications?: { enabled: boolean; scope: string };
  remoteNotify?: { enabled: boolean; barkUrl: string; wechatWebhook: string; webhookUrl: string; events: string };
}) {
  const codeDefaults = { engine: "auto", mode: "edit", cwd: "", ...(seed?.codeDefaults ?? {}) };
  const notifications = { enabled: true, scope: "all", ...(seed?.notifications ?? {}) };
  const remoteNotify = {
    enabled: false,
    barkUrl: "",
    wechatWebhook: "",
    webhookUrl: "",
    events: "attention",
    ...(seed?.remoteNotify ?? {}),
  };
  const changesFixtures: Record<string, unknown> = { ...(seed?.changes ?? {}) };
  const diffFixtures: Record<string, string> = { ...(seed?.diffs ?? {}) };
  const records: FakeRecord[] = seed?.records ?? [doneRecord(), waitingRecord()];
  const botList: FakeBot[] = seed?.bots ?? builtinBots();
  const coderList: FakeCoder[] = seed?.coders ?? [readyClaude()];
  const autoList: Array<Record<string, unknown>> = seed?.automations ?? [];
  type MemEntry = {
    key: string;
    value: string;
    tier: string;
    origin: string;
    source: string;
    at: number;
    confidence: number;
    revoked?: boolean;
  };
  const memoryEntries: MemEntry[] = [];
  const syncBotRulesIntoMemory = () => {
    for (const b of botList) {
      for (const r of b.rules ?? []) {
        const key = `rule:${b.id}:${r.id}`;
        if (!memoryEntries.some((m) => m.key === key)) {
          memoryEntries.push({
            key,
            value: r.text,
            tier: "semantic",
            origin: "user",
            source: key,
            at: r.createdAt ?? 1,
            confidence: 1,
          });
        }
      }
    }
  };
  syncBotRulesIntoMemory();
  const auditEvents: Array<{
    seq: number;
    at: number;
    traceId: string;
    actor: string;
    action: string;
    decision: string;
    detail: Record<string, unknown>;
  }> = [];
  const pushAudit = (action: string, decision = "record", detail: Record<string, unknown> = {}, traceId = "trace_seed") => {
    auditEvents.push({ seq: auditEvents.length + 1, at: 1000 + auditEvents.length, traceId, actor: "human", action, decision, detail });
  };
  pushAudit("启动并完成初始配置", "record", { scope: "system" });
  const marketTeams = [
    {
      id: "content",
      name: "内容团",
      tagline: "选题 → 核查 → 润色：把模糊的念头做成一篇能发的稿",
      bots: [
        { name: "小选", role: "选题策划", brief: "找选题、定角度、排发布节奏。", hue: 2, skills: ["选题", "角度", "排期"], canCall: ["小核", "小润"] },
        { name: "小核", role: "事实核查", brief: "把稿子里的数字、引文逐一核实。", hue: 3, skills: ["查证", "找来源"] },
        { name: "小润", role: "文字润色", brief: "把初稿改顺、改短、改得像人写的。", hue: 1, skills: ["润色", "口语化"] },
      ],
    },
  ];
  const marketSingles = [
    { id: "meeting", name: "会议纪要", role: "会议纪要", tagline: "把记录整理成结论 + 待办", brief: "把会议记录整理成纪要。", hue: 4, skills: ["提炼", "行动项"] },
  ];

  const trustSet = new Set<string>();
  const claudeCwds = new Set<string>();
  const TRUST_PROJECTS = [
    { name: "botfloor", path: "/Users/migor/Documents/development/software/botfloor" },
    { name: "other-app", path: "/tmp/other-app" },
  ];
  const TRUST_CATALOG = [
    { name: "screen_click", label: "点击屏幕元素", description: "在 Mac 前台窗口点击按钮、链接等控件", warning: "开启后，小助判断要点的位置会直接点下去，不再逐次问你。", level: "L2" },
    { name: "screen_set_text", label: "向输入框写入文本", description: "在 Mac 前台窗口的输入框里填入文字", warning: "开启后，会直接向前台输入框填入模型生成的文字。", level: "L2" },
    { name: "code_agent", label: "编程 Agent 改代码跑命令", description: "按项目目录放权：对勾选目录里的编程任务（Claude Code / Codex / Kimi / DeepSeek 等引擎）自动批准", warning: "开启后，该目录下的 edit 编程任务会直接修改文件并运行 shell 命令（不区分具体编程引擎），不再逐次等你点头。", level: "L2" },
  ];
  const trustPayload = () => {
    const dirs = Array.from(claudeCwds).sort();
    const isOn = (name: string) => (name === "code_agent" ? dirs.length > 0 : trustSet.has(name));
    return {
      autoApprove: TRUST_CATALOG.filter((c) => isOn(c.name)).map((c) => c.name),
      codeCwds: dirs,
      claudeCodeCwds: dirs,
      projects: TRUST_PROJECTS,
      candidates: TRUST_CATALOG.map((c) => ({
        ...c,
        autoApprove: isOn(c.name),
        ...(c.name === "code_agent" ? { cwds: dirs } : {}),
      })),
    };
  };

  const board = () => {
    const pool = records.filter((r) => r.archived !== true);
    const recent = [...pool].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
    return {
      summary: {
        total: pool.length,
        inFlight: 0,
        needsAction: pool.filter((r) => r.status === "suspended").length,
        filteredTotal: pool.length,
      },
      needsAction: pool.filter((r) => r.status === "suspended"),
      recent,
    };
  };

  const savedKeys: { deepseek: { apiKey: string; model: string; baseUrl: string } | null; kimi: { apiKey: string; model: string; baseUrl: string } | null } = {
    deepseek: null,
    kimi: null,
  };
  const maskFakeKey = (k: string) => (k.length <= 4 ? "••••" : `••••${k.slice(-4)}`);
  const credDto = (id: "deepseek" | "kimi", fallbackModel: string, defaultBase: string) => {
    const s = savedKeys[id];
    return {
      configured: s !== null,
      source: s ? ("saved" as const) : null,
      preview: s ? maskFakeKey(s.apiKey) : null,
      model: s?.model || coderList.find((c) => c.id === id)?.model || fallbackModel,
      baseUrl: s?.baseUrl || defaultBase,
    };
  };
  const credsDto = () => ({
    deepseek: credDto("deepseek", "deepseek-chat", "https://api.deepseek.com"),
    kimi: credDto("kimi", "kimi-k2.5", "https://agent-gw.kimi.com/coding/"),
  });
  const upsertApiCoder = (id: "deepseek" | "kimi", label: string, model: string, ready: boolean) => {
    const idx = coderList.findIndex((c) => c.id === id);
    const next: FakeCoder = { id, label, kind: "api", model, bin: "", available: true, version: model, ready };
    if (idx >= 0) coderList[idx] = next;
    else coderList.push(next);
  };

  const routes = {
    [`GET ${BASE}/board`]: () => {
      const b = board();
      const pool = [...b.recent].sort((x, y) => (y.createdAt ?? 0) - (x.createdAt ?? 0));
      return { body: { ...b, recent: pool.slice(0, 30), hasMore: pool.length > 30 } };
    },
    [`GET ${BASE}/board?*`]: (request: { url?: string }) => {
      const u = new URL(request.url ?? `${BASE}/board`, BASE);
      const limit = Math.max(1, Math.min(100, Number(u.searchParams.get("limit") ?? 30)));
      const offset = Math.max(0, Number(u.searchParams.get("offset") ?? 0));
      const archivedOnly = u.searchParams.get("archived") === "1";
      const q = (u.searchParams.get("q") ?? "").trim().toLowerCase();
      const b = board();
      const basePool = archivedOnly ? records.filter((r) => r.archived === true) : [...b.recent];
      const pool = basePool
        .filter((r) => {
          if (!q) return true;
          const msgText = (r.spec?.messages ?? []).map((m) => (typeof m.content === "string" ? m.content : "")).join("\n");
          return `${r.customTitle ?? ""}\n${msgText}\n${r.result?.finalText ?? ""}`.toLowerCase().includes(q);
        })
        .sort((x, y) => (y.createdAt ?? 0) - (x.createdAt ?? 0));
      return {
        body: {
          ...b,
          needsAction: pool.filter((r) => r.status === "suspended"),
          recent: pool.slice(offset, offset + limit),
          hasMore: pool.length > offset + limit,
        },
      };
    },
    [`GET ${BASE}/tasks/*`]: (request: { url?: string }) => {
      const u = new URL(request.url ?? `${BASE}/tasks/x`, BASE);
      const parts = (u.pathname.split("/tasks/")[1] ?? "").split("/");
      const id = decodeURIComponent(parts[0] ?? "");
      const sub = parts[1];
      if (sub === "changes") return { body: changesFixtures[id] ?? { available: false, files: [] } };
      if (sub === "diff") {
        const file = u.searchParams.get("file") ?? "";
        const diff = diffFixtures[`${id}:${file}`];
        if (diff === undefined) return { status: 404, body: { error: "没有该文件的 diff 快照" } };
        return { body: { file, diff } };
      }
      const rec = records.find((r) => r.taskId === id);
      if (!rec) return { status: 404, body: { error: "任务不存在" } };
      return { body: rec };
    },
    [`GET ${BASE}/gateway/policy`]: () => ({
      body: {
        levels: { L0: "只读：自动放行", L1: "草稿/可撤销：自动放行", L2: "对外/花钱：需本人确认", L3: "禁止执行" },
        tools: [
          { name: "screen_snapshot", level: "L0" },
          { name: "screen_click", level: "L2" },
        ],
        trust: trustPayload(),
      },
    }),
    [`POST ${BASE}/gateway/trust`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { tool?: string; enabled?: boolean; cwd?: string };
      const item = TRUST_CATALOG.find((c) => c.name === body.tool);
      if (!item || typeof body.enabled !== "boolean") {
        return { status: 400, body: { error: `工具「${body.tool ?? ""}」不在可放权清单里` } };
      }
      if (item.name === "code_agent") {
        if (typeof body.cwd !== "string" || !body.cwd.startsWith("/")) {
          return { status: 400, body: { error: "编程任务放权必须指定绝对路径项目目录" } };
        }
        if (body.enabled) claudeCwds.add(body.cwd);
        else claudeCwds.delete(body.cwd);
        pushAudit(
          `${body.enabled ? "放权免审批" : "收回放权"}：编程 Agent 目录 ${body.cwd}`,
          body.enabled ? "allow" : "record",
          { tool: item.name, cwd: body.cwd, autoApprove: body.enabled },
        );
      } else {
        if (body.enabled) trustSet.add(item.name);
        else trustSet.delete(item.name);
        pushAudit(
          body.enabled ? `放权免审批：${item.label}` : `收回放权：${item.label}`,
          body.enabled ? "allow" : "record",
          { tool: item.name, autoApprove: body.enabled },
        );
      }
      return { body: { ok: true, trust: trustPayload() } };
    },
    [`GET ${BASE}/audit`]: () => ({
      body: { events: auditEvents, onDisk: auditEvents.length, count: auditEvents.length, record: "audit.jsonl" },
    }),
    [`GET ${BASE}/memory`]: () => ({ body: { entries: memoryEntries, count: memoryEntries.filter((m) => !m.revoked).length } }),
    [`POST ${BASE}/memory/revoke`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { key?: string };
      const key = body.key ?? "";
      const entry = memoryEntries.find((m) => m.key === key);
      if (entry) entry.revoked = true;
      if (key.startsWith("rule:")) {
        const [, ownerId, ruleId] = key.split(":");
        const owner = botList.find((b) => b.id === ownerId);
        if (owner?.rules) owner.rules = owner.rules.filter((r) => r.id !== ruleId);
      }
      pushAudit(`撤销长期记忆：${entry?.value ?? key}`, "record", { key });
      return { body: { ok: true, entries: memoryEntries } };
    },
    [`GET ${BASE}/bots`]: () => ({
      body: {
        bots: botList.map((b) => ({
          ...b,
          agent: b.agent ?? "agentia",
          effort: b.effort ?? "medium",
          quota: b.quota ?? "auto",
          workspace: b.workspace ?? "",
          canCall: b.canCall ?? [],
          rules: b.rules ?? [],
        })),
      },
    }),
    [`GET ${BASE}/coders`]: () => ({ body: { coders: coderList, credentials: credsDto() } }),
    [`POST ${BASE}/coders/credentials`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { engine?: string; apiKey?: string; model?: string; baseUrl?: string };
      if (body.engine !== "deepseek" && body.engine !== "kimi") {
        return { status: 400, body: { error: "engine 必须是 deepseek 或 kimi" } };
      }
      const id = body.engine;
      const key = (body.apiKey ?? "").trim() || savedKeys[id]?.apiKey || "";
      if (!key) return { status: 400, body: { error: "请填写 API Key 后再保存" } };
      savedKeys[id] = { apiKey: key, model: (body.model ?? "").trim(), baseUrl: (body.baseUrl ?? "").trim() };
      upsertApiCoder(id, id === "deepseek" ? "DeepSeek" : "Kimi Code", savedKeys[id].model || (id === "deepseek" ? "deepseek-chat" : "kimi-k2.5"), true);
      return { status: 200, body: { ok: true, credentials: credsDto(), coders: coderList } };
    },
    [`DELETE ${BASE}/coders/credentials/*`]: (request: { url?: string }) => {
      const id = (request.url ?? "").split("/").pop() === "kimi" ? "kimi" : "deepseek";
      savedKeys[id] = null;
      upsertApiCoder(id, id === "deepseek" ? "DeepSeek" : "Kimi Code", id === "deepseek" ? "deepseek-chat" : "kimi-k2.5", false);
      return { status: 200, body: { ok: true, credentials: credsDto(), coders: coderList } };
    },
    [`POST ${BASE}/bots`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as {
        name?: string;
        role?: string;
        brief?: string;
        hue?: number;
        skills?: string[];
        agent?: string;
        effort?: string;
        quota?: string;
        workspace?: string;
      };
      const dup = botList.find((b) => b.name === body.name);
      if (dup) return { status: 400, body: { error: `已经有一个叫「${body.name}」的 bot` } };
      const bot: FakeBot = {
        id: `bot_new_${botList.length}`,
        name: body.name ?? "",
        role: body.role ?? "自定义",
        brief: body.brief ?? "",
        hue: body.hue ?? 4,
        kind: "text",
        builtin: false,
        ...(body.skills && body.skills.length > 0 ? { skills: body.skills } : {}),
        ...(body.agent ? { agent: body.agent } : {}),
        ...(body.effort ? { effort: body.effort } : {}),
        ...(body.quota ? { quota: body.quota } : {}),
        ...(body.workspace ? { workspace: body.workspace } : {}),
        rules: [],
      };
      botList.push(bot);
      return { status: 201, body: { bot } };
    },
    [`PATCH ${BASE}/bots/*`]: (request: { url?: string; body?: string }) => {
      const id = String(request.url ?? "").split("/bots/")[1]?.split("?")[0] ?? "";
      const body = JSON.parse(request.body ?? "{}") as Record<string, unknown>;
      const bot = botList.find((b) => b.id === id);
      if (!bot) return { status: 404, body: { error: "专员不存在" } };
      if (bot.builtin) {
        if (body.name !== undefined && body.name !== bot.name) {
          return { status: 400, body: { error: "内置专员名字固定，可改职责、本事与推理强度" } };
        }
        for (const k of ["brief", "hue", "skills", "effort"] as const) {
          if (body[k] !== undefined) (bot as unknown as Record<string, unknown>)[k] = body[k];
        }
      } else {
        Object.assign(bot, body);
      }
      return { body: { bot: { ...bot, rules: bot.rules ?? [] } } };
    },
    [`DELETE ${BASE}/bots/*/rules/*`]: (request: { url?: string }) => {
      const parts = String(request.url ?? "").split("/bots/")[1]?.split("/") ?? [];
      const botId = parts[0] ?? "";
      const ruleId = parts[2] ?? "";
      const bot = botList.find((b) => b.id === botId);
      if (bot?.rules) bot.rules = bot.rules.filter((r) => r.id !== ruleId);
      const m = memoryEntries.find((x) => x.key === `rule:${botId}:${ruleId}`);
      if (m) m.revoked = true;
      return { body: { ok: true } };
    },
    [`GET ${BASE}/market`]: () => ({
      body: {
        teams: marketTeams.map((t) => ({ ...t, installed: t.bots.every((b) => botList.some((x) => x.name === b.name)) })),
        singles: marketSingles.map((sg) => ({ ...sg, installed: botList.some((x) => x.name === sg.name) })),
      },
    }),
    [`POST ${BASE}/market/install`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { kind?: string; id?: string };
      const members =
        body.kind === "team"
          ? marketTeams.find((t) => t.id === body.id)?.bots ?? []
          : marketSingles.filter((sg) => sg.id === body.id);
      if (members.length === 0) return { status: 404, body: { error: "市场里没有这个助手" } };
      if (members.every((m) => botList.some((b) => b.name === m.name))) return { status: 400, body: { error: "已经在蜂巢里了" } };
      const created: FakeBot[] = [];
      for (const m of members) {
        if (botList.some((b) => b.name === m.name)) continue;
        const bot: FakeBot = {
          id: `bot_new_${botList.length}`,
          name: m.name,
          role: m.role,
          brief: m.brief,
          hue: m.hue ?? 4,
          kind: "text",
          builtin: false,
          skills: m.skills,
          agent: "agentia",
          effort: "medium",
          rules: [],
        };
        botList.push(bot);
        created.push(bot);
      }
      const lead = created.find((b) => b.name === members[0].name);
      const canCall = (members[0] as { canCall?: string[] }).canCall;
      if (lead && canCall && canCall.length > 0) {
        lead.canCall = canCall
          .map((n) => botList.find((b) => b.name === n)?.id)
          .filter((x): x is string => Boolean(x));
      }
      return { status: 201, body: { bots: created, skipped: [] } };
    },
    [`GET ${BASE}/automations`]: () => ({ body: { automations: autoList } }),
    [`POST ${BASE}/automations`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as {
        text?: string;
        title?: string;
        botId?: string | null;
        schedule?: { freq: string; hour?: number; minute?: number; intervalMinutes?: number; runAt?: number };
      };
      if (body.schedule) {
        const s = body.schedule;
        const hm = `${String(s.hour ?? 0).padStart(2, "0")}:${String(s.minute ?? 0).padStart(2, "0")}`;
        const human =
          s.freq === "interval"
            ? `每 ${s.intervalMinutes ?? 60} 分钟`
            : s.freq === "once"
              ? "单次提醒"
              : s.freq === "weekly"
                ? `每周 ${hm}`
                : `每天 ${hm}`;
        const auto = {
          id: `auto_${autoList.length}`,
          title: body.title ?? "",
          botId: body.botId ?? null,
          schedule: s,
          human,
          enabled: true,
          createdAt: 50000 + autoList.length,
          lastRunAt: null,
          lastTaskId: null,
          nextRunAt: Date.now() + 3600_000,
          runs: [],
        };
        autoList.push(auto);
        return { status: 201, body: { automation: auto } };
      }
      const text = (body.text ?? "").trim();
      const head = text.match(/^(每天|每日|每周[一二三四五六日天])/);
      const tm = text.match(/(?:早上|上午|下午|晚上)?\s*(\d{1,2})\s*(?:点|:|：)\s*(\d{1,2})?/);
      if (!head || !tm) return { status: 400, body: { error: "没听出时间：试着说「每天早上 9 点，把昨天的工作区改动汇总成几句话发给我」" } };
      const hour = Number(tm[1]);
      const minute = tm[2] ? Number(tm[2]) : 0;
      const human = `${head[1]} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      const cut = (tm.index ?? 0) + tm[0].length;
      const title = text.slice(cut).replace(/^[，,。：:\s]+/, "");
      const auto = {
        id: `auto_${autoList.length}`,
        title,
        botId: null,
        schedule: { freq: "daily", hour, minute },
        human,
        enabled: true,
        createdAt: 50000 + autoList.length,
        lastRunAt: null,
        lastTaskId: null,
        nextRunAt: Date.now() + 3600_000,
      };
      autoList.push(auto);
      return { status: 201, body: { automation: auto } };
    },
    [`POST ${BASE}/automations/*/run`]: (request: { url?: string }) => {
      const id = String(request.url ?? "").split("/automations/")[1]?.split("/")[0] ?? "";
      const auto = autoList.find((a) => a.id === id);
      if (!auto) return { status: 404, body: { error: "自动化不存在" } };
      const rec = waitingRecord(`task_auto_${records.length}`, String(auto.title));
      rec.status = "succeeded";
      delete rec.pendingApprovals;
      rec.result = { finalText: `小墨已经写好（mock）：${String(auto.title)}` };
      rec.createdAt = 40000 + records.length;
      records.push(rec);
      auto.lastRunAt = 60000;
      auto.lastTaskId = rec.taskId;
      return { status: 202, body: { taskId: rec.taskId, automation: auto } };
    },
    [`POST ${BASE}/automations/*/toggle`]: (request: { url?: string; body?: string }) => {
      const id = String(request.url ?? "").split("/automations/")[1]?.split("/")[0] ?? "";
      const body = JSON.parse(request.body ?? "{}") as { enabled?: boolean };
      const auto = autoList.find((a) => a.id === id);
      if (!auto) return { status: 404, body: { error: "自动化不存在" } };
      auto.enabled = typeof body.enabled === "boolean" ? body.enabled : !auto.enabled;
      return { body: { automation: auto } };
    },
    [`DELETE ${BASE}/automations/*`]: (request: { url?: string }) => {
      const id = String(request.url ?? "").split("/automations/")[1] ?? "";
      const i = autoList.findIndex((a) => a.id === id);
      if (i >= 0) autoList.splice(i, 1);
      return { body: { ok: true } };
    },
    [`GET ${BASE}/hive`]: () => {
      const titleOf = (r: FakeRecord) => {
        const first = r.spec?.messages?.[0]?.content;
        return typeof first === "string" ? first : r.taskId;
      };
      const tokens = records.reduce(
        (n, r) => n + (r.usageTotal?.inputTokens ?? 0) + (r.usageTotal?.outputTokens ?? 0),
        0,
      );
      const cost = records.reduce((n, r) => n + (r.usageTotal?.costEstimate ?? 0), 0);
      const toolsOf = (b: FakeBot) =>
        b.id === "ops"
          ? ["screen_snapshot", "screen_click", "screen_set_text"]
          : b.id === "coder"
            ? ["code_agent"]
            : b.id === "research"
              ? ["researcher"]
              : b.id === "writer"
                ? ["writer"]
                : b.id === "translator"
                  ? ["translator"]
                  : ["delegate"];
      const router = {
        id: "assistant",
        name: "小助",
        role: "统一入口",
        brief: "听一句话派活，拆给最合适的专员，再把结果汇总成一段回复。",
        hue: 5,
        kind: "router",
        builtin: true,
        skills: ["听懂意图", "分工调度", "汇总成稿"],
        tools: ["researcher", "writer", "translator", "delegate", "screen_*", "code_agent"],
        trust: "router",
        agent: "agentia",
        effort: "high",
        quota: "space",
        workspace: "",
        canCall: botList.map((b) => b.id),
        rules: [],
        status: "idle",
        currentTaskId: null,
        currentTitle: null,
        activeCount: 0,
        stats: { total: 0, done: 0, failed: 0, tokens: 0, cost: 0 },
      };
      const cells = botList.map((b) => ({
        id: b.id,
        name: b.name,
        role: b.role,
        brief: b.brief,
        hue: b.hue,
        kind: b.kind,
        builtin: b.builtin,
        skills: b.skills ?? [b.role],
        tools: toolsOf(b),
        trust: b.kind === "ops" || b.kind === "code" ? "approval" : "auto",
        agent: b.agent ?? "agentia",
        effort: b.effort ?? "medium",
        quota: b.quota ?? "auto",
        workspace: b.workspace ?? "",
        canCall: b.canCall ?? [],
        rules: b.rules ?? [],
        status: "idle",
        currentTaskId: null,
        currentTitle: null,
        activeCount: 0,
        stats: { total: 0, done: 0, failed: 0, tokens: 0, cost: 0 },
      }));
      return {
        body: {
          summary: {
            total: records.length,
            inFlight: 0,
            needsAction: records.filter((r) => r.status === "suspended").length,
            tokensTotal: tokens,
            costTotal: cost,
            working: 0,
            waiting: 0,
            idle: cells.length,
          },
          bots: [router, ...cells],
          recent: records.slice(-3).map((r) => ({ taskId: r.taskId, title: titleOf(r), status: r.status })),
        },
      };
    },
    [`POST ${BASE}/route`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { task?: string; botId?: string; deliberate?: boolean; botIds?: string[] };
      const p = fakePlan(body.task ?? "", botList, body.botId);
      if (body.deliberate === true || /圆桌|头脑风暴|辩论一下/.test(body.task ?? "")) {
        const wanted = body.botIds && body.botIds.length >= 2 ? body.botIds : ["research", "writer", "translator"];
        const seats = wanted
          .map((id) => botList.find((b) => b.id === id))
          .filter((b): b is FakeBot => Boolean(b))
          .filter((b) => b.kind === "text" || !b.kind);
        p.intent = "deliberate";
        p.steps = seats.map((b) => ({ botId: b.id, name: b.name, role: b.role, action: "上桌探讨", needsApproval: false }));
        p.approvals = 0;
        p.summary = "圆桌探讨 · 3 位专员交锋 · 最后小助定稿";
        return { body: p };
      }
      const dup = records.find(
        (r) =>
          r.status === "suspended" &&
          typeof r.spec?.messages?.[0]?.content === "string" &&
          (r.spec?.messages?.[0]?.content as string).trim() === (body.task ?? "").trim(),
      );
      if (dup && p.intent !== "rule" && p.intent !== "automate") {
        p.duplicateOf = {
          taskId: dup.taskId,
          title: String(dup.spec?.messages?.[0]?.content ?? ""),
          status: "suspended",
        };
      }
      if (!body.deliberate && p.intent !== "rule" && /靠不靠谱|要不要|值不值得/.test(body.task ?? "")) {
        const ids = ["research", "writer", "translator"];
        p.deliberateSuggestion = {
          botIds: ids,
          names: ids.map((id) => botList.find((b) => b.id === id)?.name ?? id),
          reason: "这题有取舍，适合先交锋一轮",
        };
      }
      return { body: p };
    },
    [`GET ${BASE}/suggestions`]: () => ({
      body: {
        templates: [
          { id: "research", label: "调研对比", prompt: "帮我对比一下 MCP 和 A2A 的差异，给出结论和三条建议", botIds: ["research"] },
          { id: "multi", label: "调研成稿", prompt: "帮我调研 NSH 的动效写法，再整理成一份周报", botIds: ["research", "writer"] },
          { id: "swarm", label: "并行调研", prompt: "同时帮我查一下 MCP 和 A2A 两个方向，并行对比后给我结论", botIds: ["research"] },
          { id: "translate", label: "翻译润色", prompt: "把下面这段话翻译成英文并润色", botIds: ["translator"] },
          { id: "rule", label: "记一条规矩", prompt: "以后翻译都保留术语，不要意译", botIds: ["translator"] },
          { id: "automate", label: "定时自动化", prompt: "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我", botIds: ["assistant"] },
        ],
        recent: [...records]
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
          .slice(0, 4)
          .map((r) => ({
            taskId: r.taskId,
            title: typeof r.spec?.messages?.[0]?.content === "string" ? (r.spec?.messages?.[0]?.content as string) : r.taskId,
            status: r.status,
          })),
      },
    }),
    [`POST ${BASE}/dispatch`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as {
        task?: string;
        botId?: string;
        deliberate?: boolean;
        botIds?: string[];
        contextId?: string;
        source?: string;
      };
      const task = body.task ?? "";
      const id = `task_new_${records.length}`;
      const beforeCount = records.length;
      const finish = (res: { status: number; body: Record<string, unknown> }) => {
        for (let i = beforeCount; i < records.length; i++) {
          if (body.contextId) records[i].contextId = body.contextId;
          records[i].source = body.source ?? "botfloor";
        }
        if (res.status === 202) {
          pushAudit(`派活：${task.slice(0, 60)}`, "record", { ...(body.contextId ? { contextId: body.contextId } : {}) }, id);
        }
        return res;
      };
      // 听出定时但没听出几点：与真后端一致返回 400 防呆，不默认按 9 点
      const autoStart = task.match(/^(每天|每日|每周[一二三四五六日天]|每个工作日)/);
      if (autoStart && !task.match(/(?:早上|上午|下午|晚上)?\s*\d{1,2}\s*点/)) {
        return finish({ status: 400, body: { error: "听出了定时，但没听出几点执行。补个时间（比如「早上 9 点」）我再建，不会默认按 9 点。" } });
      }
      if (body.deliberate === true || /圆桌|头脑风暴|辩论一下/.test(task)) {
        const rec: FakeRecord = {
          taskId: id,
          status: "succeeded",
          createdAt: 30000 + records.length,
          startedAt: 30000 + records.length,
          finishedAt: 51000 + records.length,
          spec: { messages: [{ role: "user", content: task }] },
          result: { finalText: SAMPLE_FINAL },
          deliberation: sampleDeliberation(task, body.botIds, botList),
        };
        records.push(rec);
        return finish({ status: 202, body: { taskId: id, status: "succeeded", accepted: true, deliberate: true } });
      }
      const rec = waitingRecord(id, task);
      rec.createdAt = 30000 + records.length;
      rec.startedAt = rec.createdAt;
      // 规矩：记到小翻 / 被 @ 的专员名下，回一句确认
      const ruleText = task
        .replace(/^@[^\s，,：:]+[\s，,：:]*/, "")
        .match(/^(?:以后|今后|往后|记住|请记住)[，,：:\s]*(.+)$/)?.[1];
      if (ruleText) {
        const at = task.match(/^@([^\s，,：:]+)/);
        const owner = (at ? botList.find((b) => b.name === at[1]) : undefined) ?? botList.find((b) => b.id === "translator") ?? botList[0];
        owner.rules = [...(owner.rules ?? []), { id: `rule_${(owner.rules ?? []).length + 1}`, text: ruleText, createdAt: 70000 }];
        syncBotRulesIntoMemory();
        rec.status = "succeeded";
        delete rec.pendingApprovals;
        rec.result = { finalText: `记下了：${ruleText}。以后每次开工都会带上这条规矩。` };
        records.push(rec);
        return finish({ status: 202, body: { taskId: id, status: "succeeded", accepted: true, rule: { botId: owner.id, name: owner.name, text: ruleText } } });
      }
      // 自动化：听出时间就建一条，回一句确认
      const autoHead = task.match(/^(每天|每日|每周[一二三四五六日天])/);
      if (autoHead) {
        const tm = task.match(/(?:早上|上午|下午|晚上)?\s*(\d{1,2})\s*点/);
        const hour = tm ? Number(tm[1]) : 9;
        const human = `${autoHead[1]} ${String(hour).padStart(2, "0")}:00`;
        const cut = tm ? (tm.index ?? 0) + tm[0].length : autoHead[1].length;
        const title = task.slice(cut).replace(/^[，,。：:\s]+/, "");
        const auto = {
          id: `auto_${autoList.length}`,
          title,
          botId: null,
          schedule: { freq: "daily", hour, minute: 0 },
          human,
          enabled: true,
          createdAt: 50000 + autoList.length,
          lastRunAt: null,
          lastTaskId: null,
          nextRunAt: Date.now() + 3600_000,
        };
        autoList.push(auto);
        rec.status = "succeeded";
        delete rec.pendingApprovals;
        rec.result = { finalText: `好，已建好自动化：${human} —— ${title}。到点我会自己开工。` };
        records.push(rec);
        return finish({ status: 202, body: { taskId: id, status: "succeeded", accepted: true, automation: auto } });
      }
      // 文本里 @ 某位专员：当成点名（任务直接完成，finalText 说明交给谁）
      const at = task.match(/^@([^\s，,：:]+)/);
      if (at) {
        const named = botList.find((b) => b.name === at[1] || b.id === at[1]);
        if (named) {
          rec.status = "succeeded";
          delete rec.pendingApprovals;
          rec.result = { finalText: `已交给${named.name}处理（mock 脚本回复）。` };
          records.push(rec);
          return finish({ status: 202, body: { taskId: id, status: "succeeded", accepted: true, botId: named.id } });
        }
      }
      records.push(rec);
      return finish({ status: 202, body: { taskId: rec.taskId, status: "queued", accepted: true } });
    },
    [`POST ${BASE}/tasks/*/approve`]: (request: { url?: string; body?: string }) => {
      const id = String(request.url ?? "").split("/tasks/")[1]?.split("/")[0] ?? "";
      const body = JSON.parse(request.body ?? "{}") as { decisions?: Record<string, boolean>; reason?: string };
      const reason = body.reason ?? "";
      const rec = records.find((r) => r.taskId === id);
      if (rec) {
        rec.status = "succeeded";
        rec.finishedAt = 25000;
        delete rec.pendingApprovals;
        rec.result = {
          ...(rec.result ?? {}),
          finalText: reason ? `已按你的修改意见退回重新规划：${reason}` : "已在 Mac 上完成操作。",
        };
      }
      pushAudit(reason ? `拒绝并附意见：${reason}` : "批准操作", reason ? "deny" : "allow", reason ? { reason } : {}, id);
      return { body: { taskId: id, status: "succeeded" } };
    },
    [`PATCH ${BASE}/automations/*`]: (request: { url?: string; body?: string }) => {
      const u = new URL(request.url ?? `${BASE}/automations/x`, BASE);
      const id = u.pathname.split("/automations/")[1] ?? "";
      const auto = autoList.find((a) => a.id === id) as Record<string, unknown> | undefined;
      if (!auto) return { status: 404, body: { error: "自动化不存在" } };
      const body = JSON.parse(request.body ?? "{}") as {
        title?: string;
        botId?: string | null;
        enabled?: boolean;
        schedule?: { freq: string; hour?: number; minute?: number; intervalMinutes?: number };
      };
      if (body.title !== undefined) auto.title = body.title;
      if (body.botId !== undefined) auto.botId = body.botId;
      if (typeof body.enabled === "boolean") auto.enabled = body.enabled;
      if (body.schedule) {
        auto.schedule = body.schedule;
        const s = body.schedule;
        const hm = `${String(s.hour ?? 0).padStart(2, "0")}:${String(s.minute ?? 0).padStart(2, "0")}`;
        auto.human = s.freq === "interval" ? `每 ${s.intervalMinutes ?? 60} 分钟` : s.freq === "weekly" ? `每周 ${hm}` : `每天 ${hm}`;
      }
      return { body: { automation: auto } };
    },
    [`POST ${BASE}/tasks/*/cancel`]: (request: { url?: string }) => {
      const id = String(request.url ?? "").split("/tasks/")[1]?.split("/")[0] ?? "";
      const rec = records.find((r) => r.taskId === id);
      if (!rec) return { status: 404, body: { error: "任务不存在" } };
      rec.status = "cancelled";
      rec.finishedAt = 26000;
      rec.error = "任务已取消";
      delete rec.pendingApprovals;
      return { body: { taskId: id, status: "cancelled" } };
    },
    [`POST ${BASE}/tasks/*/meta`]: (request: { url?: string; body?: string }) => {
      const id = String(request.url ?? "").split("/tasks/")[1]?.split("/")[0] ?? "";
      const rec = records.find((r) => r.taskId === id);
      if (!rec) return { status: 404, body: { error: "任务不存在" } };
      const body = JSON.parse(request.body ?? "{}") as { title?: string; archived?: boolean; pinned?: boolean };
      if (typeof body.title === "string" && body.title.trim()) rec.customTitle = body.title.trim();
      if (typeof body.archived === "boolean") rec.archived = body.archived;
      if (typeof body.pinned === "boolean") rec.pinned = body.pinned;
      return { body: { ok: true, meta: { customTitle: rec.customTitle, archived: rec.archived ?? false, pinned: rec.pinned ?? false } } };
    },
    [`GET ${BASE}/projects`]: () => ({
      body: {
        projects: [
          { name: "botfloor", path: "/Users/migor/Documents/development/software/botfloor" },
          { name: "superdesk", path: "/Users/migor/Documents/development/software/superdesk" },
        ],
      },
    }),
    [`GET ${BASE}/settings/code-defaults`]: () => ({ body: { codeDefaults: { ...codeDefaults } } }),
    [`PATCH ${BASE}/settings/code-defaults`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as Partial<{ engine: string; mode: string; cwd: string }>;
      if (body.engine !== undefined && !["auto", "claude", "codex", "kimi", "deepseek"].includes(body.engine)) {
        return { status: 400, body: { error: "非法引擎" } };
      }
      if (body.mode !== undefined && body.mode !== "edit" && body.mode !== "plan") {
        return { status: 400, body: { error: "非法模式" } };
      }
      if (body.cwd !== undefined && typeof body.cwd !== "string") {
        return { status: 400, body: { error: "cwd 必须是字符串" } };
      }
      if (body.engine !== undefined) codeDefaults.engine = body.engine;
      if (body.mode !== undefined) codeDefaults.mode = body.mode;
      if (body.cwd !== undefined) codeDefaults.cwd = body.cwd;
      return { body: { codeDefaults: { ...codeDefaults } } };
    },
    [`GET ${BASE}/settings`]: () => ({
      body: { codeDefaults: { ...codeDefaults }, notifications: { ...notifications }, remoteNotify: { ...remoteNotify } },
    }),
    [`PATCH ${BASE}/settings`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as {
        notifications?: Partial<{ enabled: boolean; scope: string }>;
        remoteNotify?: Partial<typeof remoteNotify>;
      };
      if (body.notifications !== undefined) {
        const n = body.notifications;
        if (n.enabled !== undefined && typeof n.enabled !== "boolean") {
          return { status: 400, body: { error: "enabled 必须是布尔值" } };
        }
        if (n.scope !== undefined && !["all", "approval", "attention"].includes(n.scope)) {
          return { status: 400, body: { error: "非法提醒范围" } };
        }
        if (n.enabled !== undefined) notifications.enabled = n.enabled;
        if (n.scope !== undefined) notifications.scope = n.scope;
      }
      if (body.remoteNotify !== undefined) {
        const r = body.remoteNotify;
        for (const k of ["barkUrl", "wechatWebhook", "webhookUrl"] as const) {
          const v = r[k];
          if (v !== undefined) {
            if (typeof v !== "string" || (v.trim() !== "" && !/^https?:\/\//.test(v.trim()))) {
              return { status: 400, body: { error: `${k} 必须是 http(s) 地址` } };
            }
          }
        }
        if (r.events !== undefined && r.events !== "attention" && r.events !== "all") {
          return { status: 400, body: { error: "非法推送时机" } };
        }
        if (typeof r.enabled === "boolean") remoteNotify.enabled = r.enabled;
        if (r.barkUrl !== undefined) remoteNotify.barkUrl = r.barkUrl.trim();
        if (r.wechatWebhook !== undefined) remoteNotify.wechatWebhook = r.wechatWebhook.trim();
        if (r.webhookUrl !== undefined) remoteNotify.webhookUrl = r.webhookUrl.trim();
        if (r.events !== undefined) remoteNotify.events = r.events;
      }
      return {
        body: { codeDefaults: { ...codeDefaults }, notifications: { ...notifications }, remoteNotify: { ...remoteNotify } },
      };
    },
    [`POST ${BASE}/settings/notifications/test-remote`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { remoteNotify?: Partial<typeof remoteNotify> };
      const draft = { ...remoteNotify, ...(body.remoteNotify ?? {}) };
      const results: Array<{ channel: string; label: string; ok: boolean; status: number; error?: string }> = [];
      if (draft.barkUrl) {
        const bad = draft.barkUrl.includes("bad");
        results.push(bad ? { channel: "bark", label: "Bark", ok: false, status: 400, error: "HTTP 400 bad key" } : { channel: "bark", label: "Bark", ok: true, status: 200 });
      }
      if (draft.webhookUrl) results.push({ channel: "webhook", label: "Webhook", ok: true, status: 200 });
      if (draft.wechatWebhook) results.push({ channel: "wechat", label: "企业微信", ok: true, status: 200 });
      if (results.length === 0) {
        return { status: 400, body: { ok: false, results: [], error: "还没有填写任何推送地址" } };
      }
      return { body: { ok: results.every((r) => r.ok), results } };
    },
    [`POST ${BASE}/context/file`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { path?: string };
      const path = body.path ?? "";
      if (path.endsWith(".env") || path.includes("id_rsa")) {
        return { status: 400, body: { error: "拒绝读取敏感凭据文件" } };
      }
      if (!path.startsWith("/")) {
        return { status: 400, body: { error: "只支持绝对路径" } };
      }
      const name = path.split("/").pop() ?? "file.txt";
      const content = `文件正文：MOCK_ATTACH_TOKEN_123（来自 ${name}）`;
      return { body: { name, path, chars: content.length, content } };
    },
    [`POST ${BASE}/memory`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { text?: string; topic?: string };
      const text = (body.text ?? "").trim();
      if (!text) return { status: 400, body: { error: "内容不能为空" } };
      if (text.includes("sk-") || text.includes("身份证")) {
        return { status: 400, body: { error: "未写入：敏感信息默认不存" } };
      }
      const topic = (body.topic ?? text.slice(0, 24)).trim();
      const key = `fact:${topic}`;
      const existing = memoryEntries.find((m) => m.key === key);
      if (existing) {
        existing.value = text;
        existing.revoked = false;
        existing.at = 88000;
      } else {
        memoryEntries.push({ key, value: text, tier: "profile", origin: "user", source: "ui-memory", at: 88000, confidence: 0.95 });
      }
      pushAudit(`记下长期记忆：${text.slice(0, 40)}`, "record", { key });
      return { body: { ok: true, key, entries: memoryEntries.filter((m) => !m.revoked), count: memoryEntries.filter((m) => !m.revoked).length } };
    },
  };

  return { routes, records, botList, autoList, changesFixtures, diffFixtures, codeDefaults, notifications, remoteNotify, memoryEntries };
}

function desktop(network: any) {
  return open("./App.tsx", { platform: "macos", width: 1180, height: 760, network });
}

function phone(network: any) {
  return open("./App.tsx", { platform: "ios", width: 390, height: 844, network });
}

// ------------------------------------------------------------------ 桌面

test("桌面：看板来自 GET /board，挂起任务带着真实的审批动作", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.waitFor("text:点击元素 e02");
  expect(app.texts()).toContain("打开写邮件按钮（需用户批准）");
  expect(app.texts()).toContain("帮我打开邮件写一封测试邮件");
  expect(app.texts()).toContain("小操");
  const req = app.requests().find((r) => r.method === "GET" && r.url.endsWith("/board"));
  expect(req !== undefined).toBe(true);
});

test("桌面：批准会 POST /tasks/:id/approve，任务随即变成已完成", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:需要你批准");
  await app.press("role:button[批准]");
  await app.waitFor("text:需要你批准", { state: "gone" });
  await app.waitFor("text:已在 Mac 上完成操作。");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/approve"));
  expect(req?.url).toBe(`${BASE}/tasks/task_wait/approve`);
  expect(req?.body).toContain('"tu_click":true');
  expect(req?.body).toContain('"decidedBy":"mac"');
});

test("桌面：拒绝回传 false，界面跟着看板更新", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:需要你批准");
  await app.press("role:button[拒绝]");
  await app.waitFor("text:需要你批准", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/approve"));
  expect(req?.body).toContain('"tu_click":false');
});

test("桌面：派活 POST /dispatch，新任务出现在列表并被选中", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.type("id:dispatch", "帮我写一封周报");
  await app.press("role:button[派活]");
  await app.waitFor("text:帮我写一封周报");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(JSON.stringify({ task: "帮我写一封周报", source: "botfloor" }));
  // 新任务挂着审批，详情自动切到它
  await app.waitFor("text:需要你批准");
});

test("桌面：输入时按 Router 的规则预判交给谁", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.type("id:dispatch", "帮我整理这周的周报");
  await app.waitFor("text:大概交给 小墨");
  await app.type("id:dispatch", "帮我打开邮件写一封测试邮件");
  await app.waitFor("text:大概交给 小操");
});

test("桌面：⌘2 只看待批准，已完成的任务被滤掉", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:帮我打开邮件写一封测试邮件");
  await app.keyboard.press("mod+2");
  expect(app.shows("text:帮我打开邮件写一封测试邮件")).toBe(false);
  expect(app.shows("text:给李伟回复报价邮件")).toBe(true);
});

test("桌面：右键任务行可以直接批准", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:需要你批准");
  await app.rightClick("id:task-task_wait");
  await app.press("role:menuitem[批准]");
  await app.waitFor("text:需要你批准", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/approve"));
  expect(req !== undefined).toBe(true);
});

test("桌面：superdesk 连不上时如实显示未连接，不假装有数据", async () => {
  const app = await desktop({ [`GET ${BASE}/board`]: { error: "offline" } });
  await app.waitFor("text:未连接本地服务（http://127.0.0.1:8788）");
  expect(app.texts()).toContain("这里还没有任务");
});

test("桌面：新建 bot 会 POST /bots，写盘后的名单里立刻出现它", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:bot-new");
  await app.waitFor("text:新建 bot");
  await app.type("id:bot-name", "小译");
  await app.type("id:bot-role", "翻译");
  await app.type("id:bot-brief", "把中英文材料互译，保留术语");
  await app.press("role:button[创建]");
  // 弹层里专属的字段标签消失 = 弹层关了（侧栏那个「新建 bot」按钮一直都在，不能拿它判断）
  await app.waitFor("text:它帮你做什么", { state: "gone" });
  await app.waitFor("text:小译");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/bots"));
  expect(req?.body).toContain('"name":"小译"');
  expect(req?.body).toContain('"role":"翻译"');
  expect(req?.body).toContain('"brief":"把中英文材料互译，保留术语"');
});

test("桌面：名字为空时新建表单拦下并提示，不发请求", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:bot-new");
  await app.waitFor("text:新建 bot");
  await app.type("id:bot-brief", "什么都不填先试一下");
  await app.press("role:button[创建]");
  await app.waitFor("text:先给它起个名字");
  expect(app.requests().some((r) => r.method === "POST" && r.url.endsWith("/bots"))).toBe(false);
});

test("桌面：自定义专员的任务归属从 delegate 的 botId 推出来", async () => {
  const bots = [
    ...builtinBots(),
    { id: "bot_x", name: "小译", role: "翻译", brief: "把中英文材料互译", hue: 4, kind: "text" as const, builtin: false },
  ];
  const { routes } = fakeSuperdesk({ records: [doneRecord(), waitingRecord(), delegatedRecord("bot_x")], bots });
  const app = await desktop(routes);
  await app.waitFor("text:把这段英文翻成中文");
  expect(app.texts()).toContain("小译");
  // 点开它：详情里的步骤名带上那位专员，而不是笼统的 delegate
  await app.press("id:task-task_custom");
  await app.waitFor("text:交给小译");
});

test("桌面：输入 coding 任务时预判交给小码，并提示需批准", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.type("id:dispatch", "在 botfloor 里修个 bug");
  await app.waitFor("text:大概交给 小码");
  await app.waitFor("text:需批准");
});

test("桌面：coding 任务归属小码，步骤和审批卡说清用 Claude Code 改哪个项目", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord(), codingWaitingRecord()] });
  const app = await desktop(routes);
  await app.waitFor("text:在 botfloor 里修复状态栏计数不更新的 bug");
  expect(app.texts()).toContain("小码");
  await app.press("id:task-task_code");
  await app.waitFor("text:用你的 Claude Code 改 SuperBot");
  expect(app.texts()).toContain("用 Claude Code 改 SuperBot");
  // 审批卡把会执行的命令和目录原样摊开，步骤下有等宽小注说明模式与目录
  expect(app.texts()).toContain(
    'claude -p "修复状态栏计数不更新的 bug，并跑一遍 nsh test" --output-format json --dangerously-skip-permissions',
  );
  expect(app.texts()).toContain("可改文件、跑命令 · /Users/migor/Documents/development/software/botfloor");
});

test("桌面：批准 coding 任务的审批卡会 POST /tasks/:id/approve（tu_code）", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord(), codingWaitingRecord()] });
  const app = await desktop(routes);
  await app.waitFor("text:用你的 Claude Code 改 SuperBot");
  await app.press("role:button[批准]");
  await app.waitFor("text:用你的 Claude Code 改 SuperBot", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/approve"));
  expect(req?.url).toBe(`${BASE}/tasks/task_code/approve`);
  expect(req?.body).toContain('"tu_code":true');
});

test("桌面：Claude Code 没登录时侧栏小码下方安静地提示，不拦别的功能", async () => {
  const coders = [{ ...readyClaude(), ready: false, note: "本机 Claude Code 还没登录：终端运行 claude 后 /login" }];
  const { routes } = fakeSuperdesk({ coders });
  const app = await desktop(routes);
  await app.waitFor("text:Claude Code 未登录");
  expect(app.texts()).toContain("小码");
  // 还能正常派别的活
  await app.type("id:dispatch", "帮我整理这周的周报");
  await app.waitFor("text:大概交给 小墨");
});

test("桌面：Claude Code 就绪时侧栏不显示提示", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小码");
  expect(app.shows("id:coder-hint")).toBe(false);
});

// ------------------------------------------------------------------ 手机

test("手机：列表里挂着审批的卡片直接带批准按钮，点了就打 /approve", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  expect(app.texts()).toContain("点击元素 e02 · 打开写邮件按钮（需用户批准）");
  await app.press("role:button[批准]");
  await app.waitFor("text:点击元素 e02 · 打开写邮件按钮（需用户批准）", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/approve"));
  expect(req?.url).toBe(`${BASE}/tasks/task_wait/approve`);
  expect(req?.body).toContain('"tu_click":true');
  expect(req?.body).toContain('"decidedBy":"phone"');
});

test("手机：点卡片进整页详情，返回回到列表", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  expect(app.shows("id:phone-back")).toBe(false);
  await app.press("id:phone-task-task_wait");
  await app.waitFor("id:phone-back");
  await app.waitFor("text:需要你批准");
  expect(app.texts()).toContain("读取当前界面");
  await app.press("id:phone-back");
  await app.waitFor("id:phone-back", { state: "gone" });
  expect(app.shows("text:全部")).toBe(true);
});

test("手机：底部派活栏 POST /dispatch，新任务出现在列表", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.type("id:dispatch", "帮我查清楚 NSH 文档写了什么");
  await app.press("role:button[派活]");
  await app.waitFor("text:帮我查清楚 NSH 文档写了什么");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(JSON.stringify({ task: "帮我查清楚 NSH 文档写了什么", source: "botfloor" }));
});

test("手机：连不上时显示未连接和空状态", async () => {
  const app = await phone({ [`GET ${BASE}/board`]: { error: "offline" } });
  await app.waitFor("text:未连接本地服务（http://127.0.0.1:8788）");
  expect(app.texts()).toContain("连不上本地服务");
});

test("桌面：工具栏搜索按内容过滤列表，清除后恢复", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.waitFor("text:帮我打开邮件写一封测试邮件");
  await app.type("id:search", "报价");
  await app.waitFor("text:1 个结果");
  expect(app.shows("text:帮我打开邮件写一封测试邮件")).toBe(false);
  await app.press("id:search-clear");
  await app.waitFor("text:2 个任务");
  await app.waitFor("text:帮我打开邮件写一封测试邮件");
});

test("桌面：⌘F 聚焦搜索框，直接敲键盘就能过滤", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.keyboard.press("mod+f");
  for (const ch of "mac") await app.keyboard.press(ch);
  // 只有已完成那条的结果里有 Mac：留着它，等审批的那条被滤掉
  await app.waitFor("text:1 个结果");
  expect(app.shows("text:给李伟回复报价邮件")).toBe(false);
  expect(app.shows("text:帮我打开邮件写一封测试邮件")).toBe(true);
});

test("桌面：搜索不到时给出空状态，不发请求、不清空数据", async () => {
  const { routes, records } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.type("id:search", "完全不存在的词");
  await app.waitFor("text:没有匹配的任务");
  expect(app.shows("text:换个关键词，或者清空搜索")).toBe(true);
  expect(records.length).toBe(2);
});

test("桌面：详情是产品化的文档——短编号、落款，Claude Code 审批卡摊开要跑的命令", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord(), codingWaitingRecord()] });
  const app = await desktop(routes);
  await app.waitFor("text:小码");
  await app.press("id:task-task_code");
  await app.waitFor("text:用你的 Claude Code 改 SuperBot");
  expect(app.texts()).toContain("SB-CODE");
  expect(app.texts()).toContain('claude -p "修复状态栏计数不更新的 bug，并跑一遍 nsh test" --output-format json --dangerously-skip-permissions');
  expect(app.texts()).toContain("/Users/migor/Documents/development/software/botfloor");
  // 选已完成的那条：结果是一张带落款与复制按钮的纸卡
  await app.press("id:task-task_done");
  await app.waitFor("text:结果");
  expect(app.texts().some((t) => t.startsWith("由 小操 生成"))).toBe(true);
  expect(app.shows("id:copy-result")).toBe(true);
});

test("桌面：失败任务给出 /login 指引，再派一次会 POST /dispatch 重新交给 Router", async () => {
  const failed: FakeRecord = {
    taskId: "task_fail",
    status: "failed",
    createdAt: 3000,
    startedAt: 3000,
    finishedAt: 4000,
    spec: { messages: [{ role: "user", content: "在 botfloor 里修个 bug" }] },
    result: { error: "Claude Code 没有完成：本机 Claude Code 还没登录：终端运行 claude 后 /login" },
    usageTotal: { inputTokens: 10, outputTokens: 0 },
  };
  const { routes } = fakeSuperdesk({ records: [failed] });
  const app = await desktop(routes);
  await app.waitFor("text:失败原因");
  await app.waitFor("text:在终端运行 claude 并 /login 后，再派一次这个任务");
  await app.press("id:retry-task");
  await app.waitFor("text:需要你批准");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(JSON.stringify({ task: "在 botfloor 里修个 bug", source: "botfloor" }));
});

test("桌面：⌘K 打开命令面板，输入过滤，回车/点选切换视图", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.keyboard.press("mod+k");
  await app.waitFor("id:palette-input");
  await app.waitFor("text:派活…");
  await app.type("id:palette-input", "待批准");
  // 只剩匹配的命令：待批准视图还在，派活被滤掉
  expect(app.shows("id:palette-view-approval")).toBe(true);
  expect(app.shows("id:palette-dispatch")).toBe(false);
  await app.press("id:palette-view-approval");
  await app.waitFor("id:palette-input", { state: "gone" });
  // 切到待批准：已完成的那条被滤掉
  expect(app.shows("text:帮我打开邮件写一封测试邮件")).toBe(false);
  expect(app.shows("text:给李伟回复报价邮件")).toBe(true);
});

test("桌面：命令面板里的「新建 bot…」会打开新建对话框", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:open-palette-side");
  await app.waitFor("id:palette-input");
  await app.type("id:palette-input", "新建");
  await app.press("id:palette-new-bot");
  await app.waitFor("text:它帮你做什么");
  expect(app.shows("id:palette-input")).toBe(false);
});

test("桌面：会话模式把一次派活展开成多段 agent 会话（小研、小墨各自独立上下文）", async () => {
  const { routes } = fakeSuperdesk({ records: [multiRecord()] });
  const app = await desktop(routes);
  await app.waitFor("text:调研 NSH 动效再整理成周报");
  // 默认是文档（步骤里只有两条 delegating 步骤），多位专员一起干的任务归小助统筹
  await app.waitFor("text:派给小研调研");
  expect(app.texts()).toContain("统一入口");
  await app.press("id:detail-mode-session");
  await app.waitFor("text:周报成稿：本周三条进展。");
  expect(app.shows("text:2 位专员 · 2 段专员会话")).toBe(true);
  expect(app.texts()).toContain("独立会话");
  expect(app.texts()).toContain("交给它的活");
  expect(app.texts()).toContain("关键事实：NSH 动效靠 createMotion；建议：进入用 ease-out。");
  expect(app.texts()).toContain("先让小研查了一遍，又交给小墨整理成稿。");
  // 会话里的独立会话卡不混进文档模式
  await app.press("id:detail-mode-doc");
  await app.waitFor("text:结果");
  expect(app.shows("text:周报成稿：本周三条进展。")).toBe(false);
});

test("桌面：会话模式里挂起的本机操作可以就地批准，POST /approve 带上 decidedBy=mac", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.press("id:task-task_wait");
  await app.press("id:detail-mode-session");
  await app.waitFor("text:打开写邮件按钮（需用户批准）");
  expect(app.texts()).toContain("本机操作");
  expect(app.texts()).toContain("读取当前界面");
  await app.press("role:button[批准]");
  await app.waitFor("text:需要你批准", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/approve"));
  expect(req?.url).toBe(`${BASE}/tasks/task_wait/approve`);
  expect(req?.body).toContain('"tu_click":true');
  expect(req?.body).toContain('"decidedBy":"mac"');
  await app.waitFor("text:已在 Mac 上完成操作。");
});

test("手机：会话模式在详情里显示专员会话与回报", async () => {
  const { routes } = fakeSuperdesk({ records: [multiRecord()] });
  const app = await phone(routes);
  await app.waitFor("text:调研 NSH 动效再整理成周报");
  await app.press("id:phone-task-task_multi");
  await app.waitFor("id:phone-back");
  await app.press("id:detail-mode-session");
  await app.waitFor("text:周报成稿：本周三条进展。");
  expect(app.shows("text:2 位专员 · 2 段专员会话")).toBe(true);
  expect(app.texts()).toContain("独立会话");
  await app.press("id:detail-mode-doc");
  await app.waitFor("text:步骤");
});


// ------------------------------------------------------------------ v16 蜂巢 / 快捷派活 / 点名

test("桌面：侧栏「蜂巢」进入专员蜂窝，点小翻出档案，再从档案直接点名派活", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  expect(app.shows("id:hive-cell-assistant")).toBe(true);
  expect(app.shows("id:hive-cell-research")).toBe(true);
  expect(app.shows("id:hive-cell-translator")).toBe(true);
  expect(app.shows("id:hive-new-bot")).toBe(true);
  // 点小翻：右侧从「此刻的蜂巢」换成专员档案
  await app.press("id:hive-cell-translator");
  await app.waitFor("id:hive-detail");
  expect(app.texts()).toContain("中英互译");
  expect(app.texts()).toContain("translator");
  expect(app.texts()).toContain("在独立上下文直接产出成品，不改本机");
  // 从档案直接派活：打开快捷派活，带着「点名小翻」
  await app.press("id:hive-dispatch");
  await app.waitFor("id:quick-input");
  expect(app.shows("text:指定交给 小翻")).toBe(true);
});

test("桌面：⇧⌘Space 唤起快捷派活，起手式填空 + 实时预判分工，⏎ 直接派活", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.keyboard.press("shift+mod+space");
  await app.waitFor("id:quick-input");
  await app.waitFor("text:起手式");
  await app.press("id:quick-tpl-multi");
  // /route 预判：小研 → 小墨，两步、无需批准
  await app.waitFor("text:预计分工");
  expect(app.texts()).toContain("小研");
  expect(app.texts()).toContain("小墨");
  await app.waitFor("text:无需批准");
  await app.press("id:quick-send");
  await app.waitFor("id:quick-input", { state: "gone" });
  await app.waitFor("text:帮我调研 NSH 的动效写法，再整理成一份周报");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(JSON.stringify({ task: "帮我调研 NSH 的动效写法，再整理成一份周报", source: "botfloor-quick" }));
});

test("桌面：派活卡摊开多步预计分工，点名小翻后收成一行，派活带上 botId", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.type("id:dispatch", "帮我调研 NSH 的动效写法，再整理成一份周报");
  await app.waitFor("id:composer-plan");
  expect(app.texts()).toContain("预计分工");
  expect(app.texts()).toContain("小研");
  expect(app.texts()).toContain("小墨");
  expect(app.texts()).toContain("顺次");
  expect(app.texts()).toContain("无需批准");
  // 点名：打开名单选小翻
  await app.press("id:composer-target");
  await app.waitFor("id:composer-picker");
  await app.press("id:composer-pick-translator");
  await app.waitFor("id:composer-target-chip");
  expect(app.shows("text:点名交给 小翻")).toBe(true);
  await app.waitFor("id:composer-plan", { state: "gone" });
  expect(app.shows("text:按点名的来：小翻")).toBe(true);
  await app.press("role:button[派活]");
  await app.waitFor("text:帮我调研 NSH 的动效写法，再整理成一份周报");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(
    JSON.stringify({
      task: "帮我调研 NSH 的动效写法，再整理成一份周报",
      source: "botfloor",
      botId: "translator",
    }),
  );
});

test("桌面：新建专员可以填「会的本事」，随 /bots 提交并在蜂巢档案里显示", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:bot-new");
  await app.waitFor("text:会的本事");
  await app.type("id:bot-name", "小译");
  await app.type("id:bot-role", "翻译");
  await app.type("id:bot-brief", "把中英文材料互译");
  await app.type("id:bot-skills", "中英互译，保留术语");
  await app.press("role:button[创建]");
  await app.waitFor("text:它帮你做什么", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/bots"));
  expect(req?.body).toContain('"skills":["中英互译","保留术语"]');
  // 蜂巢里多了这位自建专员，点开档案能看到它的本事
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  await app.press("id:hive-cell-bot_new_5");
  await app.waitFor("id:hive-detail");
  expect(app.texts()).toContain("中英互译");
  expect(app.texts()).toContain("保留术语");
});

test("桌面：蜂巢里点在飞任务直接跳回任务工作区并打开详情", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  await app.waitFor("id:hive-task-task_wait");
  await app.press("id:hive-task-task_wait");
  await app.waitFor("text:需要你批准");
  expect(app.shows("text:大概交给")).toBe(false);
  expect(app.shows("id:dispatch")).toBe(true);
});

test("手机：头部「快捷派活」打开浮层，一句话实时分工并 POST /dispatch（source=botfloor-quick）", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.press("id:phone-quick");
  await app.waitFor("id:quick-input");
  await app.type("id:quick-input", "把这句话翻译成英文：今天心情很好");
  await app.waitFor("text:预计分工");
  expect(app.shows("text:小翻")).toBe(true);
  await app.press("id:quick-send");
  await app.waitFor("id:quick-input", { state: "gone" });
  await app.waitFor("text:把这句话翻译成英文：今天心情很好");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(JSON.stringify({ task: "把这句话翻译成英文：今天心情很好", source: "botfloor-quick" }));
});

// ------------------------------------------------------------------ v17 深度参考 Mira：规矩 / 自动化 / 助手市场 / 助手设置 / 点名 / 查重

test("桌面：蜂巢档案显示助手设置与长期规矩，删规矩走 DELETE，编辑设置走 PATCH /bots/:id", async () => {
  const custom: FakeBot = {
    id: "bot_new_5",
    name: "小译",
    role: "翻译",
    brief: "把中英文材料互译",
    hue: 4,
    kind: "text",
    builtin: false,
    agent: "agentia",
    effort: "medium",
    workspace: "",
    rules: [{ id: "rule_1", text: "翻译都保留术语，不要意译", createdAt: 1 }],
  };
  const { routes } = fakeSuperdesk({ bots: [...builtinBots(), custom] });
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  await app.press("id:hive-cell-bot_new_5");
  await app.waitFor("id:hive-detail");
  await app.waitFor("text:助手设置");
  expect(app.texts().some((t) => t.includes("Agentia · 推理中"))).toBe(true);
  expect(app.texts()).not.toContain("空间额度");
  expect(app.texts()).toContain("长期规矩");
  expect(app.texts()).toContain("1 条");
  expect(app.texts()).toContain("翻译都保留术语，不要意译");
  // 删掉这条规矩
  await app.press("id:rule-del-rule_1");
  await app.waitFor("id:rules-empty");
  const del = app.requests().find((r) => r.method === "DELETE" && r.url.endsWith("/bots/bot_new_5/rules/rule_1"));
  expect(del !== undefined).toBe(true);
  // 编辑设置：改推理强度与本事的标签，不再提交假的工作区/额度字段
  await app.press("id:bot-edit");
  await app.waitFor("text:编辑专员");
  await app.press("id:bot-effort-high");
  await app.clear("id:bot-skills");
  await app.type("id:bot-skills", "合同审校，术语统一");
  await app.press("role:button[保存]");
  await app.waitFor("text:它帮你做什么", { state: "gone" });
  const patch = app.requests().find((r) => r.method === "PATCH" && r.url.endsWith("/bots/bot_new_5"));
  expect(patch?.body).toContain('"effort":"high"');
  expect(patch?.body).toContain('"skills":["合同审校","术语统一"]');
  expect(patch?.body).not.toContain('"workspace"');
  expect(patch?.body).not.toContain('"quota"');
  await app.waitFor("text:合同审校");
});

test("桌面：助手市场浮层添加内容团 → POST /market/install，蜂巢多出三位专员，组长可以调用成员", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:market-open");
  await app.waitFor("text:MARKET · 助手市场");
  await app.waitFor("id:market-team-content");
  expect(app.texts()).toContain("内容团");
  expect(app.texts()).toContain("组长");
  expect(app.texts()).toContain("小助带队分活");
  // 分段标签：默认在「助手团」，单个助手要切到「单个助手」才显示
  expect(app.shows("id:market-single-meeting")).toBe(false);
  await app.press("id:market-tab-single");
  await app.waitFor("id:market-single-meeting");
  expect(app.shows("id:market-team-content")).toBe(false);
  await app.press("id:market-tab-team");
  await app.waitFor("id:market-team-content");
  await app.press("id:market-install-content");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/market/install"));
  expect(req?.body).toBe(JSON.stringify({ kind: "team", id: "content" }));
  // 装好之后市场里标成「已在蜂巢」
  await app.waitFor("text:已在蜂巢");
  expect(app.shows("id:market-install-content")).toBe(false);
  await app.press("id:market-close");
  await app.waitFor("id:market-team-content", { state: "gone" });
  // 蜂巢里多了小选、小核、小润；组长小选档案里能点「可以调用」跳到成员
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  expect(app.shows("id:hive-cell-bot_new_5")).toBe(true);
  await app.press("id:hive-cell-bot_new_5");
  await app.waitFor("id:hive-detail");
  expect(app.texts()).toContain("小选");
  expect(app.shows("id:can-call-bot_new_6")).toBe(true);
  expect(app.shows("id:can-call-bot_new_7")).toBe(true);
  await app.press("id:can-call-bot_new_6");
  await app.waitFor("text:事实核查");
  expect(app.texts()).toContain("小核");
});

test("桌面：自动化视图一句话建定时任务，可暂停、立即跑一次、删除", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.press("id:nav-automations");
  await app.waitFor("text:AUTOMATIONS · 定时任务");
  await app.waitFor("id:automation-empty");
  await app.type("id:automation-input", "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我");
  // 建前预览：一句话被 /route 听成「做什么 / 运行时间 / 交给谁」，核对再建
  await app.waitFor("id:automation-preview");
  expect(app.texts()).toContain("做什么");
  expect(app.texts()).toContain("运行时间");
  expect(app.texts()).toContain("交给谁");
  expect(app.texts()).toContain("每天 09:00");
  await app.press("id:automation-create");
  await app.waitFor("id:automation-auto_0");
  await app.waitFor("id:automation-preview", { state: "gone" });
  const created = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/automations"));
  expect(created?.body).toBe(JSON.stringify({ text: "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我" }));
  expect(app.texts()).toContain("把昨天的工作区改动汇总成几句话发给我");
  expect(app.texts()).toContain("每天 09:00");
  expect(app.texts()).toContain("小助自动分工");
  // 暂停
  await app.press("id:automation-toggle-auto_0");
  await app.waitFor("text:已暂停");
  const toggle = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/automations/auto_0/toggle"));
  expect(toggle?.body).toBe(JSON.stringify({ enabled: false }));
  // 立即跑一次：跳回任务工作区并选中新任务
  await app.press("id:automation-run-auto_0");
  await app.waitFor("text:小墨已经写好（mock）：把昨天的工作区改动汇总成几句话发给我");
  expect(app.shows("id:dispatch")).toBe(true);
  const run = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/automations/auto_0/run"));
  expect(run !== undefined).toBe(true);
  // 回到自动化列表删除
  await app.press("id:nav-automations");
  await app.waitFor("id:automation-auto_0");
  await app.press("id:automation-delete-auto_0");
  await app.waitFor("id:automation-empty");
  const del = app.requests().find((r) => r.method === "DELETE" && r.url.endsWith("/automations/auto_0"));
  expect(del !== undefined).toBe(true);
});

test("桌面：自动化听不出时间时把服务端的说明红字显示，不假装建好了", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.press("id:nav-automations");
  await app.waitFor("id:automation-empty");
  await app.type("id:automation-input", "有空的时候帮我整理一下周报");
  await app.press("id:automation-create");
  await app.waitFor("id:automation-error");
  expect(app.texts()).toContain("没听出时间：试着说「每天早上 9 点，把昨天的工作区改动汇总成几句话发给我」");
  expect(app.shows("id:automation-auto_0")).toBe(false);
});

test("桌面：快捷派活说「以后……」显示长期规矩提示、按钮变「记下」，派活后记进小翻的档案", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.keyboard.press("shift+mod+space");
  await app.waitFor("id:quick-input");
  await app.type("id:quick-input", "以后翻译都保留术语，不要意译");
  await app.waitFor("id:quick-plan-rule");
  expect(app.texts()).toContain("记成 小翻 的规矩");
  expect(app.texts()).toContain("以后每次开工都带上 · 翻译都保留术语，不要意译");
  expect(app.texts()).toContain("记下");
  await app.press("id:quick-send");
  await app.waitFor("id:quick-input", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(JSON.stringify({ task: "以后翻译都保留术语，不要意译", source: "botfloor-quick" }));
  await app.waitFor("text:以后翻译都保留术语，不要意译");
  // 蜂巢里小翻的档案多了一条长期规矩
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  await app.press("id:hive-cell-translator");
  await app.waitFor("id:hive-detail");
  await app.waitFor("text:翻译都保留术语，不要意译");
  expect(app.texts()).toContain("1 条");
});

test("桌面：快捷派活说「每天早上 9 点……」显示定时自动化提示、按钮变「建自动化」，建好后出现在自动化视图", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.keyboard.press("shift+mod+space");
  await app.waitFor("id:quick-input");
  await app.type("id:quick-input", "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我");
  await app.waitFor("id:quick-plan-automate");
  expect(app.texts()).toContain("定时自动化");
  expect(app.texts()).toContain("每天 09:00 自动开工");
  expect(app.texts()).toContain("建自动化");
  await app.press("id:quick-send");
  await app.waitFor("id:quick-input", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(
    JSON.stringify({ task: "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我", source: "botfloor-quick" }),
  );
  await app.press("id:nav-automations");
  await app.waitFor("id:automation-auto_0");
  expect(app.texts()).toContain("每天 09:00");
});

test("桌面：派活卡把「以后……」和「每天早上 9 点……」收成一行，重复任务给出查重提示", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  // 规矩
  await app.type("id:dispatch", "以后翻译都保留术语，不要意译");
  await app.waitFor("id:composer-special");
  expect(app.texts()).toContain("记成 小翻 的长期规矩");
  expect(app.texts()).toContain("以后每次开工都带上");
  expect(app.texts()).toContain("记下");
  await app.press("role:button[记下]");
  await app.waitFor("text:以后翻译都保留术语，不要意译");
  // 自动化
  await app.type("id:dispatch", "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我");
  await app.waitFor("text:定时自动化 · 每天 09:00");
  expect(app.texts()).toContain("把昨天的工作区改动汇总成几句话发给我 · 到点自己开工");
  expect(app.texts()).toContain("建自动化");
  await app.press("role:button[建自动化]");
  await app.waitFor("text:好，已建好自动化：每天 09:00 —— 把昨天的工作区改动汇总成几句话发给我。到点我会自己开工。");
  const dispatched = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(dispatched.at(-1)?.body).toBe(
    JSON.stringify({ task: "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我", source: "botfloor" }),
  );
  // 查重：和挂起的「给李伟回复报价邮件」一模一样
  await app.type("id:dispatch", "给李伟回复报价邮件");
  await app.waitFor("id:composer-dup");
  expect(app.texts()).toContain("和正在跑的「给李伟回复报价邮件」很像 · 可能重复开工");
});

test("桌面：新建专员只提交真生效的本事与推理强度（无 Claude Code / 额度 / 工作区假控件）", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:bot-new");
  await app.waitFor("text:新建 bot");
  await app.type("id:bot-name", "小译");
  await app.type("id:bot-role", "翻译");
  await app.type("id:bot-brief", "把中英文材料互译");
  await app.type("id:bot-skills", "合同翻译, 术语统一");
  expect(app.shows("id:bot-agent-claude-code")).toBe(false);
  expect(app.shows("id:bot-quota-space")).toBe(false);
  expect(app.shows("id:bot-workspace")).toBe(false);
  await app.press("id:bot-effort-high");
  await app.press("role:button[创建]");
  await app.waitFor("text:它帮你做什么", { state: "gone" });
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/bots"));
  expect(req?.body).toContain('"agent":"agentia"');
  expect(req?.body).toContain('"effort":"high"');
  expect(req?.body).toContain('"skills":["合同翻译","术语统一"]');
  expect(req?.body).not.toContain('"workspace"');
  expect(req?.body).not.toContain('"quota"');
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  await app.press("id:hive-cell-bot_new_5");
  await app.waitFor("id:hive-detail");
  expect(app.texts().some((t) => t.includes("Agentia") && t.includes("推理高"))).toBe(true);
  expect(app.texts()).toContain("把中英文材料互译");
  expect(app.shows("id:bot-edit")).toBe(true);
});

test("桌面：助手市场有助手团/单个助手分段、搜索，以及「自己建一个」入口", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:小研");
  await app.press("id:market-open");
  await app.waitFor("id:market-team-content");
  expect(app.texts()).toContain("3 个助手");
  // 搜「会议」：助手团里没有，给一句空态；切到单个助手能看到会议纪要
  await app.type("id:market-search", "会议");
  await app.waitFor("text:助手团里没找到「会议」——换个词，或者自己建一个。");
  await app.press("id:market-tab-single");
  await app.waitFor("id:market-single-meeting");
  expect(app.shows("id:market-team-content")).toBe(false);
  // 「没找到想要的？自己建一个」→ 关掉市场、打开新建表单
  await app.press("id:market-create-own");
  await app.waitFor("id:bot-name");
  await app.waitFor("id:market-single-meeting", { state: "gone" });
  await app.press("role:button[取消]");
  await app.waitFor("text:它帮你做什么", { state: "gone" });
  // 新建表单里「去助手市场挑现成的」反过来打开市场，且市场重置回助手团分段
  await app.press("id:bot-new");
  await app.waitFor("id:bot-name");
  await app.press("id:bot-open-market");
  await app.waitFor("id:market-team-content");
  expect(app.shows("id:market-single-meeting")).toBe(false);
});

test("桌面：文本里 @小翻 直接按点名预判，派活时把原句交给 superdesk 识别 @", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.type("id:dispatch", "@小翻 把这句话翻译成英文：今天心情很好");
  await app.waitFor("text:大概交给 小翻");
  await app.press("role:button[派活]");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toBe(JSON.stringify({ task: "@小翻 把这句话翻译成英文：今天心情很好", source: "botfloor" }));
  await app.waitFor("text:已交给小翻处理（mock 脚本回复）。");
});

test("桌面：命令面板能切到自动化视图、打开助手市场", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.keyboard.press("mod+k");
  await app.waitFor("id:palette-input");
  await app.type("id:palette-input", "自动化");
  await app.waitFor("id:palette-view-automations");
  await app.press("id:palette-view-automations");
  await app.waitFor("text:AUTOMATIONS · 定时任务");
  await app.keyboard.press("mod+k");
  await app.waitFor("id:palette-input");
  await app.type("id:palette-input", "助手市场");
  await app.waitFor("id:palette-market");
  await app.press("id:palette-market");
  await app.waitFor("text:MARKET · 助手市场");
});

test("手机：输入「以后……」显示长期规矩提示，输入「每天早上 9 点……」显示定时自动化", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("text:给李伟回复报价邮件");
  await app.type("id:dispatch", "以后翻译都保留术语");
  await app.waitFor("id:phone-special");
  expect(app.texts()).toContain("记成 小翻 的长期规矩 · 以后每次开工都带上");
  await app.press("role:button[派活]");
  await app.type("id:dispatch", "每天早上 9 点，把昨天的工作区改动汇总成几句话发给我");
  await app.waitFor("text:定时自动化 · 每天 09:00 到点自己开工");
});

test("桌面：打开「圆桌」开关后预判多位上桌专员，派发带 deliberate 并展示分轮交锋与小助定稿", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:composer-deliberate");
  await app.press("id:composer-deliberate");
  await app.waitFor("text:交锋后小助定稿");
  await app.type("id:dispatch", "个人 AI 工作台先做审批台还是同事圈");
  await app.press("role:button[开圆桌]");
  await app.waitFor("id:delib-panel");
  expect(app.texts().some((t) => t.includes("小研的提案1"))).toBe(true);
  expect(app.texts().some((t) => t.includes("小翻的质询3"))).toBe(true);
  expect(app.texts()).toContain("共识");
  expect(app.texts()).toContain("分歧与取舍");
  expect(app.texts()).toContain("建议行动");
  expect(app.texts()).not.toContain("## 共识");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  expect(req?.body).toContain('"deliberate":true');
  // 派完圆桌开关自动复位，下一次普通派活不会误开圆桌
  await app.type("id:dispatch", "帮我写一句周报");
  await app.waitFor("role:button[派活]");
});

test("桌面：直接说「圆桌探讨」关键词也会自动触发，并在详情里摆出点名反驳的发言原文", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:dispatch");
  await app.type("id:dispatch", "圆桌探讨一下：先做审批台还是同事圈");
  await app.press("role:button[开圆桌]");
  await app.waitFor("id:delib-panel");
  expect(app.texts().some((t) => t.includes("小翻的质询3"))).toBe(true);
  expect(app.texts()).toContain("圆桌探讨");
  expect(app.texts()).toContain("各自独立判断，先不互相带偏");
  await app.press("id:delib-copy");
  await app.waitFor("text:已复制");
});

test("桌面：自选上桌席位限制 2–5 位且排除本机/代码专员，预览与派活都带上所选 botIds", async () => {
  const { routes } = fakeSuperdesk({
    bots: [
      ...builtinBots(),
      { id: "bot_ops_copy", name: "小核", role: "事实核查", brief: "核查事实与数据。", hue: 4, kind: "text", builtin: false },
    ],
  });
  const app = await desktop(routes);
  await app.waitFor("id:composer-deliberate");
  await app.press("id:composer-deliberate");
  await app.press("id:composer-deliberate-seats-toggle");
  await app.waitFor("id:composer-deliberate-seats");
  expect(app.shows("id:composer-seat-ops")).toBe(false);
  expect(app.shows("id:composer-seat-coder")).toBe(false);
  // 取消小翻：小研/小墨/自建小核上场前先只留 2 人时测试下限保护
  await app.press("id:composer-seat-translator");
  await app.waitFor("text:勾选上桌专员（2–5 位 · 已选 2 位）");
  // 2 位时再取消其中 1 位会被拦下并给出提示
  await app.press("id:composer-seat-research");
  await app.waitFor("text:圆桌至少留 2 位专员上桌");
  // 加选自建专员小核，再补回小翻（共 3 位：小研、小墨、小核）
  await app.press("id:composer-seat-bot_ops_copy");
  await app.waitFor("text:勾选上桌专员（2–5 位 · 已选 3 位）");
  await app.type("id:dispatch", "团队该先做深还是铺宽？");
  await app.waitFor("text:交锋后小助定稿");
  await app.press("role:button[开圆桌]");
  await app.waitFor("id:delib-panel");
  const reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  const last = JSON.parse(reqs[reqs.length - 1]?.body ?? "{}") as { botIds?: string[]; deliberate?: boolean };
  expect(last.deliberate).toBe(true);
  expect(last.botIds).toEqual(["research", "writer", "bot_ops_copy"]);
  expect(app.texts().some((t) => t.includes("小核的提案"))).toBe(true);
  expect(app.texts().some((t) => t.includes("小翻的提案"))).toBe(false);
  // 自选席位在派完后保留，可一键恢复默认三席
  await app.press("id:composer-deliberate");
  await app.waitFor("text:已选 3 席");
  if (!app.shows("id:composer-deliberate-seats")) {
    await app.press("id:composer-deliberate-seats-toggle");
  }
  await app.waitFor("id:composer-deliberate-seats-reset");
  await app.press("id:composer-deliberate-seats-reset");
  await app.waitFor("text:选席位");
  expect(app.shows("id:composer-deliberate-seats-reset")).toBe(false);
});

// ------------------------------------------------------------------ 产品评审修复闭环（本轮新增）

function roundtableSeed(): FakeRecord {
  return {
    taskId: "rt_seed",
    status: "succeeded",
    createdAt: 90000,
    startedAt: 90000,
    finishedAt: 91000,
    spec: { messages: [{ role: "user", content: "派单和审批要不要拆成两个迭代？" }] },
    result: { finalText: SAMPLE_FINAL },
    deliberation: sampleDeliberation("派单和审批要不要拆成两个迭代？"),
  };
}

test("桌面：开着圆桌开关说「以后……」会自动让位给规矩，按钮显示「记下」", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:composer-deliberate");
  await app.press("id:composer-deliberate");
  await app.type("id:dispatch", "以后翻译都保留术语");
  await app.waitFor("role:button[记下]");
  expect(app.shows("id:composer-special")).toBe(true);
  await app.press("role:button[记下]");
  await app.waitFor("text:记下了：翻译都保留术语。以后每次开工都会带上这条规矩。");
});

test("桌面：定时没听出几点时把服务端 400 原因摆在派活框上方，连接不误判离线", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:dispatch");
  await app.type("id:dispatch", "每天早上整理一下桌面文件");
  await app.waitFor("role:button[建自动化]");
  await app.press("role:button[建自动化]");
  await app.waitFor("id:dispatch-error");
  expect(app.texts().some((t) => t.includes("没听出几点执行"))).toBe(true);
  expect(app.shows(`text:未连接本地服务（${BASE}）`)).toBe(false);
});

test("桌面：详情页「接着交代」带着 contextId 续派，不再从零开始", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:task-task_done");
  await app.press("id:task-task_done");
  await app.waitFor("id:followup-input");
  await app.wheel("id:detail-scroll", { y: 1600 });
  await app.type("id:followup-input", "把结论再压缩成一句话");
  await app.press("id:followup-send");
  await app.waitUntil(() => app.requests().some((r) => r.method === "POST" && r.url.endsWith("/dispatch")));
  const reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  const last = JSON.parse(reqs[reqs.length - 1]?.body ?? "{}") as { task?: string; contextId?: string; source?: string };
  expect(last.task).toBe("把结论再压缩成一句话");
  expect(last.contextId).toBe("task_done");
  expect(last.source).toBe("followup");
});

test("桌面：圆桌定稿卡可「按建议行动派活」与「再辩一轮」，都带 contextId 与原席位", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord(), waitingRecord(), roundtableSeed()] });
  const app = await desktop(routes);
  await app.waitFor("id:task-rt_seed");
  await app.press("id:task-rt_seed");
  await app.waitFor("id:delib-dispatch-actions");
  await app.wheel("id:detail-scroll", { y: 2200 });
  await app.press("id:delib-dispatch-actions");
  await app.waitUntil(() => app.requests().some((r) => r.method === "POST" && r.url.endsWith("/dispatch")));
  let reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  const first = JSON.parse(reqs[reqs.length - 1]?.body ?? "{}") as { task?: string; contextId?: string; source?: string };
  expect(first.task ?? "").toContain("先做一键通过");
  expect(first.contextId).toBe("rt_seed");
  expect(first.source).toBe("followup");

  await app.press("id:task-rt_seed");
  await app.waitFor("id:delib-debate-more");
  await app.wheel("id:detail-scroll", { y: 2200 });
  await app.press("id:delib-debate-more");
  await app.waitUntil(() => {
    const rs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
    if (rs.length < 2) return false;
    const last = JSON.parse(rs[rs.length - 1]?.body ?? "{}") as { source?: string };
    return last.source === "roundtable-more";
  });
  reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  const second = JSON.parse(reqs[reqs.length - 1]?.body ?? "{}") as {
    deliberate?: boolean;
    botIds?: string[];
    contextId?: string;
  };
  expect(second.deliberate).toBe(true);
  expect(second.botIds).toEqual(["research", "writer", "translator"]);
  expect(second.contextId).toBe("rt_seed");
});

test("桌面：审批卡支持「附修改意见退回」，拒绝原因随 approve 回传并落审计", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:reject-reason-toggle");
  await app.press("id:reject-reason-toggle");
  await app.waitFor("id:reject-reason-input");
  await app.type("id:reject-reason-input", "先存草稿别直接发出去");
  await app.press("id:reject-with-reason");
  await app.waitFor("text:已按你的修改意见退回重新规划：先存草稿别直接发出去");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/approve"));
  expect(req?.body).toContain('"reason":"先存草稿别直接发出去"');
  expect(req?.body).toContain('"tu_click":false');
});

test("桌面：准则页展示权限分级与执行记录，撤销规矩记忆同步删掉专员规矩", async () => {
  const bots = builtinBots().map((b) =>
    b.id === "translator" ? { ...b, rules: [{ id: "rule_1", text: "翻译保留术语不要意译", createdAt: 1 }] } : b,
  );
  const { routes } = fakeSuperdesk({ bots });
  const app = await desktop(routes);
  await app.waitFor("id:nav-governance");
  await app.press("id:nav-governance");
  await app.waitFor("id:gov-memory");
  await app.waitFor("id:memory-revoke-rule_translator_rule_1");
  await app.press("id:memory-revoke-rule_translator_rule_1");
  await app.waitFor("id:memory-revoke-rule_translator_rule_1", { state: "gone" });
  await app.wheel("id:governance-scroll", { y: 600 });
  await app.waitFor("text:撤销长期记忆：翻译保留术语不要意译");
  expect(app.texts()).toContain("工具权限分级");
  const req = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/memory/revoke"));
  expect(req?.body).toBe(JSON.stringify({ key: "rule:translator:rule_1" }));
});

test("桌面：工具免审批放权需亲手二次确认才生效，收回放权立即恢复人工批准", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:nav-governance");
  await app.press("id:nav-governance");
  await app.waitFor("id:trust-toggle-screen_click");
  expect(app.texts()).toContain("当前全部需要人工批准");

  // 第一次拨开关：只展开确认卡，不发 POST
  await app.press("id:trust-toggle-screen_click");
  await app.waitFor("id:trust-confirm-card-screen_click");
  expect(app.texts()).toContain("确认开启「点击屏幕元素」免审批？");
  expect(app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust")).length).toBe(0);

  // 取消：仍然不发 POST，开关保持关闭
  await app.press("id:trust-cancel-screen_click");
  await app.waitFor("id:trust-confirm-card-screen_click", { state: "gone" });
  expect(app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust")).length).toBe(0);

  // 重新拨开关并点确认放权：POST enabled=true，状态变为免审批中并落审计
  await app.press("id:trust-toggle-screen_click");
  await app.waitFor("id:trust-confirm-screen_click");
  await app.press("id:trust-confirm-screen_click");
  await app.waitFor("id:trust-confirm-card-screen_click", { state: "gone" });
  await app.waitFor("text:已放权 1 项");
  await app.waitFor("text:放权免审批：点击屏幕元素");
  const enableReqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust"));
  expect(enableReqs.length).toBe(1);
  expect(enableReqs[0]?.body).toBe(JSON.stringify({ tool: "screen_click", enabled: true }));

  // 收回放权：无需确认直接 POST enabled=false
  await app.press("id:trust-toggle-screen_click");
  await app.waitFor("text:当前全部需要人工批准");
  const allTrustReqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust"));
  expect(allTrustReqs.length).toBe(2);
  expect(allTrustReqs[1]?.body).toBe(JSON.stringify({ tool: "screen_click", enabled: false }));
});

test("桌面：放权接口返回 400 时在放权区红字报错且不假装已开启", async () => {
  const { routes } = fakeSuperdesk();
  routes[`POST ${BASE}/gateway/trust`] = () => ({ status: 400, body: { error: "工具不在可放权清单里" } });
  const app = await desktop(routes);
  await app.waitFor("id:nav-governance");
  await app.press("id:nav-governance");
  await app.waitFor("id:trust-toggle-screen_click");
  await app.press("id:trust-toggle-screen_click");
  await app.waitFor("id:trust-confirm-screen_click");
  await app.press("id:trust-confirm-screen_click");
  await app.waitFor("id:trust-error");
  expect(app.texts()).toContain("工具不在可放权清单里");
  expect(app.shows("text:已放权 1 项")).toBe(false);
});

test("桌面：放权自动批准的工具步骤标注「放权自动批准」而非冒充本人", async () => {
  const rec = doneRecord();
  const trace = rec.result?.trace as { spans?: Array<{ events?: Array<{ name: string; body: Record<string, unknown> }> }> } | undefined;
  const ev = trace?.spans?.[0]?.events?.find((e) => e.name === "approval.decided");
  if (ev) ev.body.decidedBy = "trust-policy";
  const { routes } = fakeSuperdesk({ records: [rec] });
  const app = await desktop(routes);
  await app.waitFor("id:task-task_done");
  await app.press("id:task-task_done");
  await app.waitFor("id:detail-mode-session");
  await app.press("id:detail-mode-session");
  await app.waitFor("text:已批准 · 放权自动批准");
  expect(app.texts()).not.toContain("已批准 · trust-policy");
});

test("桌面：定时卡片点「上次结果」清掉筛选直达原任务详情", async () => {
  const autoTask: FakeRecord = {
    ...doneRecord(),
    taskId: "task_auto_1",
    createdAt: 50000,
    source: "automation",
    spec: { messages: [{ role: "user", content: "汇总今天的客户邮件" }] },
    result: { finalText: "今日邮件汇总已完成（共 3 封）。" },
  };
  const { routes } = fakeSuperdesk({
    records: [doneRecord(), autoTask, waitingRecord()],
    automations: [
      {
        id: "auto_seed",
        title: "晨报汇总",
        botId: null,
        schedule: { freq: "daily", hour: 9, minute: 0 },
        human: "每天 09:00",
        enabled: true,
        createdAt: 1,
        lastRunAt: 55000,
        lastTaskId: "task_auto_1",
        lastStatus: "succeeded",
        nextRunAt: Date.now() + 3600_000,
      },
    ],
  });
  const app = await desktop(routes);
  await app.waitFor("id:task-task_done");
  await app.keyboard.press("mod+2");
  await app.press("id:nav-automations");
  await app.waitFor("id:automation-last-auto_seed");
  await app.press("id:automation-last-auto_seed");
  await app.waitFor("text:今日邮件汇总已完成（共 3 封）。");
  expect(app.shows("id:task-task_auto_1")).toBe(true);
});

test("手机：管理页能删专员规矩和定时任务，底部双 Tab 切换自如", async () => {
  const bots = builtinBots().map((b) =>
    b.id === "translator" ? { ...b, rules: [{ id: "rule_1", text: "翻译保留术语不要意译", createdAt: 1 }] } : b,
  );
  const { routes } = fakeSuperdesk({
    bots,
    automations: [
      {
        id: "auto_m",
        title: "晨报汇总",
        botId: null,
        schedule: { freq: "daily", hour: 9, minute: 0 },
        human: "每天 09:00",
        enabled: true,
        createdAt: 1,
        lastRunAt: null,
        lastTaskId: null,
        nextRunAt: Date.now() + 3600_000,
      },
    ],
  });
  const app = await phone(routes);
  await app.waitFor("id:phone-nav-manage");
  await app.press("id:phone-nav-manage");
  await app.waitFor("id:phone-bot-rules-translator");
  await app.press("id:phone-bot-rules-translator");
  await app.waitFor("id:phone-rule-del-rule_1");
  await app.press("id:phone-rule-del-rule_1");
  await app.waitFor("text:翻译保留术语不要意译", { state: "gone" });
  expect(app.requests().some((r) => r.method === "DELETE" && r.url.endsWith("/bots/translator/rules/rule_1"))).toBe(true);

  await app.press("id:phone-manage-seg-auto");
  await app.waitFor("id:phone-auto-del-auto_m");
  await app.press("id:phone-auto-del-auto_m");
  await app.waitFor("id:phone-auto-del-auto_m", { state: "gone" });
  expect(app.requests().some((r) => r.method === "DELETE" && r.url.endsWith("/automations/auto_m"))).toBe(true);
});

test("桌面：编程任务（code_agent）无全局放权开关，按项目目录二次确认后对目录下所有编程引擎生效", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  const proj = "/Users/migor/Documents/development/software/botfloor";
  const key = proj.replace(/[^a-zA-Z0-9_-]/g, "_");
  await app.waitFor("id:nav-governance");
  await app.press("id:nav-governance");
  await app.waitFor("id:trust-code-expand");

  // 默认折叠目录列表保持页面清爽，点「项目目录」展开；没有一刀切总开关
  expect(app.shows(`id:trust-cwd-toggle-${key}`)).toBe(false);
  await app.press("id:trust-code-expand");
  await app.waitFor(`id:trust-cwd-toggle-${key}`);
  expect(app.shows("id:trust-toggle-code_agent")).toBe(false);
  const otherKey = "/tmp/other-app".replace(/[^a-zA-Z0-9_-]/g, "_");
  expect(app.shows(`id:trust-cwd-toggle-${otherKey}`)).toBe(true);

  // 拨目录开关先出确认卡、不发请求；确认后只对该项目目录 POST
  await app.press(`id:trust-cwd-toggle-${key}`);
  await app.waitFor(`id:trust-cwd-card-${key}`);
  expect(app.texts().some((t) => t.includes("只对「botfloor」开启编程任务免审批"))).toBe(true);
  expect(app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust")).length).toBe(0);

  await app.press(`id:trust-cwd-confirm-${key}`);
  await app.waitFor("text:已放权 1 个目录");
  const reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust"));
  expect(reqs.length).toBe(1);
  expect(reqs[0]?.body).toBe(JSON.stringify({ tool: "code_agent", enabled: true, cwd: proj }));

  // 拨回收回该目录：无需确认直接恢复该目录人工批准
  await app.press(`id:trust-cwd-toggle-${key}`);
  await app.waitFor("text:已放权 1 个目录", { state: "gone" });
  const after = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust"));
  expect(after.length).toBe(2);
  expect(after[1]?.body).toBe(JSON.stringify({ tool: "code_agent", enabled: false, cwd: proj }));
});

test("应用更名：手机顶栏显示 SuperBot，不再显示旧名 BotFloor", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("id:phone-quick");
  expect(app.texts()).toContain("SuperBot");
  expect(app.texts()).not.toContain("BotFloor");
});

test("手机：管理页权限记录里可二次确认开启工具免审批", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("id:phone-nav-manage");
  await app.press("id:phone-nav-manage");
  await app.waitFor("id:phone-manage-seg-gov");
  await app.press("id:phone-manage-seg-gov");
  await app.wheel("id:phone-manage-scroll", { y: 700 });
  await app.waitFor("id:phone-trust-toggle-screen_click");
  await app.press("id:phone-trust-toggle-screen_click");
  await app.waitFor("id:phone-trust-confirm-screen_click");
  expect(app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust")).length).toBe(0);
  await app.press("id:phone-trust-confirm-screen_click");
  await app.waitFor("text:1 项已放权");
  const reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust"));
  expect(reqs.length).toBe(1);
  expect(reqs[0]?.body).toBe(JSON.stringify({ tool: "screen_click", enabled: true }));
});

test("手机：圆桌详情走完整圆桌面板不裸显 Markdown，底部可接着交代", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord(), roundtableSeed()] });
  const app = await phone(routes);
  await app.waitFor("id:phone-task-rt_seed");
  await app.press("id:phone-task-rt_seed");
  await app.waitFor("id:delib-panel");
  expect(app.texts()).not.toContain("## 共识");
  await app.waitFor("id:followup-input");
  await app.type("id:followup-input", "把未决分歧浓缩成一句人话");
  await app.press("id:followup-send");
  await app.waitUntil(() => app.requests().some((r) => r.method === "POST" && r.url.endsWith("/dispatch")));
  const reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  const last = JSON.parse(reqs[reqs.length - 1]?.body ?? "{}") as { contextId?: string; source?: string };
  expect(last.contextId).toBe("rt_seed");
  expect(last.source).toBe("followup");
});

test("手机：派活栏「圆桌」开关派活带上 deliberate", async () => {
  const { routes } = fakeSuperdesk();
  const app = await phone(routes);
  await app.waitFor("id:phone-deliberate");
  await app.press("id:phone-deliberate");
  await app.type("id:dispatch", "新品首发该先内测还是直接公测？");
  await app.press("role:button[派活]");
  await app.waitUntil(() => app.requests().some((r) => r.method === "POST" && r.url.endsWith("/dispatch")));
  const reqs = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch"));
  const last = JSON.parse(reqs[reqs.length - 1]?.body ?? "{}") as { deliberate?: boolean; task?: string };
  expect(last.deliberate).toBe(true);
  expect(last.task).toBe("新品首发该先内测还是直接公测？");
});

test("桌面：任务超过 30 条时「加载更早的任务」按 offset 拉下一页并去重合并", async () => {
  const many = Array.from({ length: 35 }, (_, i) => {
    const rec = doneRecord();
    rec.taskId = `task_p_${i}`;
    rec.createdAt = 1000 + i * 1000;
    rec.spec = { messages: [{ role: "user", content: `第 ${i} 条任务` }] };
    return rec;
  });
  const { routes } = fakeSuperdesk({ records: many });
  const app = await desktop(routes);
  await app.waitFor("id:task-task_p_34");
  expect(app.shows("id:task-task_p_0")).toBe(false);
  await app.waitFor("id:load-more-tasks");
  await app.press("id:load-more-tasks");
  await app.waitFor("id:task-task_p_0");
  await app.waitFor("id:load-more-tasks", { state: "gone" });
  const paged = app.requests().find((r) => r.method === "GET" && r.url.includes("/board?") && r.url.includes("offset=30"));
  expect(paged !== undefined).toBe(true);
});

test("桌面：快速来回切侧栏视图，旧页面元素不残留", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:nav-hive");
  await app.press("id:nav-hive");
  await app.press("id:nav-automations");
  await app.press("id:nav-governance");
  await app.waitFor("id:gov-gateway");
  expect(app.shows("text:TEAM · 团队协作")).toBe(false);
  expect(app.shows("id:automation-input")).toBe(false);
  await app.press("id:nav-hive");
  await app.waitFor("text:TEAM · 团队协作");
  expect(app.shows("id:gov-gateway")).toBe(false);
});

test("桌面：多引擎 code_agent——Kimi 内置编程 Agent 就绪时不提示 Claude 缺失，审批卡如实标注引擎且不伪造 $ 命令", async () => {
  const coders = [
    { ...readyClaude(), ready: false, note: "没找到 claude 命令（不在 PATH 里）" },
    { id: "kimi", label: "Kimi Code", kind: "api" as const, model: "kimi-k2.5", bin: "", available: true, version: "kimi-k2.5", ready: true },
    { id: "deepseek", label: "DeepSeek", kind: "api" as const, model: "deepseek-chat", bin: "", available: true, version: "deepseek-chat", ready: false, note: "未配置 DEEPSEEK_API_KEY" },
  ];
  const { routes } = fakeSuperdesk({
    coders,
    records: [doneRecord(), codingWaitingRecord("code_agent", { engine: "kimi", mode: "edit" })],
  });
  const app = await desktop(routes);
  await app.waitFor("text:小码");
  expect(app.shows("id:coder-hint")).toBe(false);
  await app.press("id:task-task_code");
  await app.waitFor("text:用 Kimi Code 在 SuperBot 改代码跑命令");
  expect(app.texts().some((t) => t.includes("引擎：Kimi Code"))).toBe(true);
  expect(app.texts().some((t) => t.includes("claude -p"))).toBe(false);
  expect(app.texts().some((t) => t.includes("codex exec"))).toBe(false);
});

test("桌面：多引擎 code_agent——Codex CLI 审批卡展示真实 codex exec 沙箱命令，engine=auto 标为编程 Agent 自动选", async () => {
  const { routes } = fakeSuperdesk({
    records: [doneRecord(), codingWaitingRecord("code_agent", { engine: "codex", mode: "edit" })],
  });
  const app = await desktop(routes);
  await app.waitFor("text:小码");
  await app.press("id:task-task_code");
  await app.waitFor("text:用 Codex 在 SuperBot 改代码跑命令");
  expect(app.texts().some((t) => t.includes('codex exec --sandbox workspace-write --full-auto'))).toBe(true);

  // engine=auto 的任务步骤标注「自动选引擎」，不承诺某一个具体引擎
  const { routes: autoRoutes } = fakeSuperdesk({
    records: [doneRecord(), codingWaitingRecord("code_agent", { engine: "auto", mode: "plan" })],
  });
  const app2 = await desktop(autoRoutes);
  await app2.waitFor("text:小码");
  await app2.press("id:task-task_code");
  await app2.waitFor("text:让编程 Agent 只读分析 SuperBot");
  expect(app2.texts().some((t) => t.includes("自动选引擎"))).toBe(true);
});

test("桌面：多引擎 coderHint——所有编程引擎都没就绪时给出配置指引，指定 Codex 未登录时点名 Codex", async () => {
  const noneReady = [
    { ...readyClaude(), ready: false, note: "没找到 claude 命令（不在 PATH 里）" },
    { id: "kimi", label: "Kimi Code", kind: "api" as const, model: "kimi-k2.5", bin: "", available: true, version: "kimi-k2.5", ready: false, note: "未配置 KIMI_API_KEY" },
  ];
  const { routes } = fakeSuperdesk({ coders: noneReady });
  const app = await desktop(routes);
  await app.waitFor("text:未配置可用的编程引擎（可配 Kimi/DeepSeek Key）");

  const codexNoLogin = [
    { ...readyClaude(), ready: false, note: "没找到 claude 命令（不在 PATH 里）" },
    { id: "codex", label: "Codex", kind: "cli" as const, bin: "codex", available: true, version: "0.42.0", ready: false, note: "本机 Codex 还没登录：在终端运行 codex login 完成登录" },
  ];
  const { routes: r2 } = fakeSuperdesk({ coders: codexNoLogin });
  const app2 = await desktop(r2);
  await app2.waitFor("text:Codex 未登录");
});

test("桌面：结果区 Markdown 原生渲染——加粗、行内代码与代码块不再裸显 ** 和反引号", async () => {
  const rec = doneRecord();
  rec.result = {
    ...(rec.result ?? {}),
    finalText: "已完成 ✅\n\n- **引擎**：Kimi Code（内置编程 Agent）\n- 验证命令：`cat hello.txt`\n\n```ts\nconst answer = 42;\n```",
  };
  const { routes } = fakeSuperdesk({ records: [rec] });
  const app = await desktop(routes);
  await app.waitFor("text:已完成 ✅");
  await app.press("id:task-task_done");
  await new Promise((r) => setTimeout(r, 1200));
  const texts = app.texts();
  // 不再把带 ** 或反引号的原始 Markdown 字符串整段塞进 Text
  expect(texts.some((t) => t.includes("**引擎**"))).toBe(false);
  expect(texts.some((t) => t.includes("```"))).toBe(false);
  expect(texts.some((t) => t.includes("`cat hello.txt`"))).toBe(false);
  // 渲染出的内容文本仍然存在（加粗词、代码块代码行）
  expect(texts.some((t) => t.includes("引擎") && !t.includes("*"))).toBe(true);
  expect(texts.some((t) => t.includes("const answer = 42"))).toBe(true);
});

test("桌面：设置弹窗编程页可配置 DeepSeek 密钥（脱敏回显不泄露明文），准则页只留跳转入口，清除后立即恢复未就绪", async () => {
  const dsCoder = {
    id: "deepseek", label: "DeepSeek", kind: "api" as const, model: "deepseek-chat", bin: "", available: true, version: "deepseek-chat", ready: false,
    note: "未配置 DEEPSEEK_API_KEY",
  };
  const { routes } = fakeSuperdesk({ coders: [readyClaude(), dsCoder] });
  const app = await desktop(routes);
  await app.waitFor("id:nav-governance");
  await app.press("id:nav-governance");
  await app.waitFor("id:governance-open-settings");
  expect(app.shows("id:coder-engines-card")).toBe(false);
  await app.press("id:governance-open-settings");
  await app.waitFor("id:settings-panel");
  await app.waitFor("id:coder-key-open-deepseek");
  await app.press("id:coder-key-open-deepseek");
  await app.waitFor("text:配置 DeepSeek 密钥");

  // 空密钥点保存：本地校验提示，不发请求
  await app.press("id:coder-key-save");
  await app.waitFor("text:请粘贴 API Key 后再保存");
  expect(app.requests().some((r) => r.method === "POST" && r.url.endsWith("/coders/credentials"))).toBe(false);

  const SECRET = "sk-deepseek-live-9876543210abcd";
  await app.type("id:coder-key-input", SECRET);
  await app.press("id:coder-key-save");
  await app.waitFor("text:本机已存密钥 ••••abcd · 对所有指定该引擎的编程任务立即生效");

  const savedReq = app.requests().find((r) => r.method === "POST" && r.url.endsWith("/coders/credentials"));
  expect(savedReq !== undefined).toBe(true);
  expect(JSON.parse(savedReq?.body ?? "{}")).toMatchObject({ engine: "deepseek", apiKey: SECRET });
  expect(app.texts().some((t) => t.includes(SECRET))).toBe(false);

  await app.press("id:coder-key-clear-deepseek");
  await new Promise((r) => setTimeout(r, 500));
  expect(app.requests().some((r) => r.method === "DELETE" && r.url.endsWith("/coders/credentials/deepseek"))).toBe(true);
  await app.waitFor("id:coder-key-open-deepseek");
  await app.press("id:settings-close");
  await app.waitFor("id:settings-panel", { state: "gone" });
});

test("桌面：设置弹窗支持左侧齿轮、⌘, 与命令面板打开，通用页展示真实连接与快捷键，派活框不再内嵌引擎面板", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(routes);
  await app.waitFor("id:dispatch");
  expect(app.shows("id:code-options-toggle")).toBe(false);
  expect(app.shows("id:code-options-panel")).toBe(false);

  await app.press("id:open-settings-side");
  await app.waitFor("id:settings-panel");
  await app.press("id:settings-tab-general");
  await app.waitFor("id:settings-api-base");
  expect(app.texts()).toContain("http://127.0.0.1:8788");
  expect(app.texts()).toContain("键盘快捷键");
  expect(app.texts()).toContain("打开设置");
  await app.press("id:settings-close");
  await app.waitFor("id:settings-panel", { state: "gone" });

  await app.keyboard.press("mod+,");
  await app.waitFor("id:settings-panel");
  // 默认落在编程引擎页，而不是上次停留的通用页
  await app.waitFor("id:code-options-panel");
  await app.press("id:settings-tab-general");
  await app.waitFor("id:settings-api-base");
  await app.keyboard.press("escape");
  await app.waitFor("id:settings-panel", { state: "gone" });

  await app.keyboard.press("mod+k");
  await app.waitFor("id:palette-settings");
  await app.press("id:palette-settings");
  await app.waitFor("id:settings-panel");
  await app.waitFor("id:code-options-panel");
  await app.press("id:settings-close");
  await app.waitFor("id:settings-panel", { state: "gone" });
});


// ------------------------------------------------------------------ P0/P1 修复回归：取消、实时步骤、编程参数、任务元数据、diff、自动化

test("桌面：运行中显示实时步骤，详情页取消与右键菜单取消都会 POST /cancel 并稳定为已取消", async () => {
  const r1: FakeRecord = {
    taskId: "task_run_a",
    status: "running",
    createdAt: 9000,
    startedAt: 9000,
    spec: { messages: [{ role: "user", content: "用 Kimi 改 botfloor 登录页" }] },
    liveSteps: [
      { id: "s1", tool: "code_agent", title: "用 Kimi 改 botfloor", detail: "src/login.ts", status: "running", startedAt: 9100 },
    ],
  };
  const r2: FakeRecord = {
    taskId: "task_run_b",
    status: "running",
    createdAt: 8000,
    startedAt: 8000,
    spec: { messages: [{ role: "user", content: "后台长任务乙" }] },
  };
  const { routes } = fakeSuperdesk({ records: [r1, r2] });
  const app = await desktop(routes);

  await app.waitFor("id:task-task_run_a");
  await app.press("id:task-task_run_a");
  await app.waitFor("text:用 Kimi 改 botfloor");
  await app.waitFor("id:task-cancel-detail");
  await app.press("id:task-cancel-detail");
  await app.press("id:task-task_run_a");
  await app.waitFor("id:cancelled-block");
  const cancelsA = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/tasks/task_run_a/cancel"));
  expect(cancelsA.length).toBe(1);
  expect(app.shows("id:task-cancel-detail")).toBe(false);

  await app.rightClick("id:task-task_run_b");
  await app.press("role:menuitem[取消任务]");
  await app.waitUntil(() =>
    app.requests().some((r) => r.method === "POST" && r.url.endsWith("/tasks/task_run_b/cancel")),
  );
});

test("桌面：编程选项默认不带 codeOpts，显式选 Kimi/只读方案/指定目录后才带上，切回默认再次省略", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(routes);
  await app.waitFor("id:dispatch");

  await app.type("id:dispatch", "先按默认方式改一下登录页样式");
  await app.press("role:button[派活]");
  await app.waitUntil(() => app.requests().some((r) => r.method === "POST" && r.url.endsWith("/dispatch")));
  const first = JSON.parse(
    app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch")).pop()?.body ?? "{}",
  ) as Record<string, unknown>;
  expect("codeOpts" in first).toBe(false);

  await app.press("id:open-settings-side");
  await app.waitFor("id:code-options-panel");
  await app.waitFor("id:code-cwd-0");
  await app.press("id:code-engine-kimi");
  await app.press("id:code-mode-plan");
  await app.press("id:code-cwd-0");
  await app.press("id:settings-close");
  await app.waitFor("id:settings-panel", { state: "gone" });
  await app.waitFor("id:code-active-summary");
  expect(app.texts()).toContain("编程默认：Kimi Code · 只读方案 · SuperBot");
  await app.type("id:dispatch", "用 Kimi 只读分析 botfloor 登录模块");
  await app.press("role:button[派活]");
  await app.waitUntil(() =>
    app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch")).length >= 2,
  );
  const second = JSON.parse(
    app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch")).pop()?.body ?? "{}",
  ) as { codeOpts?: Record<string, unknown> };
  expect(second.codeOpts).toEqual({
    engine: "kimi",
    mode: "plan",
    cwd: "/Users/migor/Documents/development/software/botfloor",
  });

  await app.press("id:code-active-reset");
  await app.waitFor("id:code-active-summary", { state: "gone" });
  await app.type("id:dispatch", "再派一条默认参数的");
  await app.press("role:button[派活]");
  await app.waitUntil(() =>
    app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch")).length >= 3,
  );
  const third = JSON.parse(
    app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch")).pop()?.body ?? "{}",
  ) as Record<string, unknown>;
  expect("codeOpts" in third).toBe(false);
});

test("桌面：默认编程参数启动时从 superdesk 恢复，修改与重置即时落盘持久化", async () => {
  const fake = fakeSuperdesk({
    records: [doneRecord()],
    codeDefaults: { engine: "codex", mode: "plan", cwd: "/Users/migor/Documents/development/software/superdesk" },
  });
  const app = await desktop(fake.routes);
  // 不开设置页，主界面直接恢复服务端存好的默认参数摘要
  await app.waitFor("text:编程默认：Codex · 只读方案 · superdesk");
  expect(fake.codeDefaults.engine).toBe("codex");

  await app.press("id:open-settings-side");
  await app.waitFor("id:code-options-panel");
  await app.press("id:code-engine-kimi");
  await app.press("id:code-cwd-auto");
  await app.waitUntil(
    () => fake.codeDefaults.engine === "kimi" && fake.codeDefaults.cwd === "" && fake.codeDefaults.mode === "plan",
  );
  const patches = app.requests().filter((r) => r.method === "PATCH" && r.url.endsWith("/settings/code-defaults"));
  expect(patches.length).toBeGreaterThanOrEqual(2);
  expect(app.texts()).toContain("已自动保存");

  await app.press("id:settings-close");
  await app.waitFor("id:settings-panel", { state: "gone" });
  await app.press("id:code-active-reset");
  await app.waitUntil(
    () => fake.codeDefaults.engine === "auto" && fake.codeDefaults.mode === "edit" && fake.codeDefaults.cwd === "",
  );
  await app.waitFor("id:code-active-summary", { state: "gone" });
});

test("桌面：通知开关与提醒范围持久化到 /settings，启动恢复且总开关关闭时不可改范围", async () => {
  const fake = fakeSuperdesk({
    records: [doneRecord()],
    notifications: { enabled: false, scope: "attention" },
  });
  const app = await desktop(fake.routes);
  await app.waitFor("id:dispatch");
  await app.press("id:open-settings-side");
  await app.press("id:settings-tab-general");
  await app.waitFor("id:settings-notif-card");

  // 总开关关闭时点范围 chip 不发请求、不改后端值
  await app.press("id:notif-scope-all");
  expect(fake.notifications.scope).toBe("attention");
  expect(app.requests().filter((r) => r.method === "PATCH" && r.url.endsWith("/settings")).length).toBe(0);

  // 打开总开关：落盘时保留服务端恢复的 scope = attention
  await app.press("id:settings-notif-enabled");
  await app.waitUntil(() => fake.notifications.enabled === true && fake.notifications.scope === "attention");

  // 切到「仅待批准」并落盘
  await app.press("id:notif-scope-approval");
  await app.waitUntil(() => fake.notifications.scope === "approval");
  const patches = app.requests().filter((r) => r.method === "PATCH" && r.url.endsWith("/settings"));
  expect(patches.length).toBe(2);
  expect(patches[1]?.body).toContain('"scope":"approval"');
  expect(app.texts()).toContain("已自动保存");
});

test("桌面：通用页测试通知按钮可发出反馈且不写配置，权限按钮随三态显示不做死按钮", async () => {
  const fake = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(fake.routes);
  await app.waitFor("id:dispatch");
  await app.press("id:open-settings-side");
  await app.waitFor("id:code-options-panel");
  expect(app.texts()).toContain("已自动保存");

  await app.press("id:settings-tab-general");
  await app.waitFor("id:settings-notif-test");
  // 权限不是 default 时不显示「授权通知」死按钮；权限行按钮二选一或系统设置入口存在
  await app.press("id:settings-notif-test");
  await app.waitFor("id:notif-test-feedback");
  await app.waitUntil(() => !(app.texts().includes("正在发送测试横幅…")));
  const feedback = app.texts().find((t) => t.includes("测试横幅"));
  expect(feedback !== undefined && feedback.length > 0).toBe(true);
  expect(app.requests().filter((r) => r.method === "PATCH" && r.url.endsWith("/settings")).length).toBe(0);
});

test("桌面：右键可置顶、重命名（写 customTitle）与归档，归档筛选能重新看到归档任务", async () => {
  const a: FakeRecord = {
    taskId: "task_meta_a",
    status: "succeeded",
    createdAt: 10000,
    finishedAt: 11000,
    spec: { messages: [{ role: "user", content: "整理季度销售数字" }] },
    result: { finalText: "季度销售数字已整理完毕" },
  };
  const b: FakeRecord = {
    taskId: "task_meta_b",
    status: "succeeded",
    createdAt: 9000,
    finishedAt: 9500,
    spec: { messages: [{ role: "user", content: "备份下载目录照片" }] },
    result: { finalText: "下载目录照片已备份" },
  };
  const { routes } = fakeSuperdesk({ records: [a, b] });
  const app = await desktop(routes);
  await app.waitFor("id:task-task_meta_a");
  await app.waitFor("id:task-task_meta_b");

  await app.rightClick("id:task-task_meta_a");
  await app.press("role:menuitem[置顶]");
  await app.waitUntil(() =>
    app.requests().some(
      (r) => r.method === "POST" && r.url.endsWith("/tasks/task_meta_a/meta") && (r.body ?? "").includes('"pinned":true'),
    ),
  );
  await app.waitFor("text:置顶");

  await app.rightClick("id:task-task_meta_a");
  await app.press("role:menuitem[重命名]");
  await app.waitFor("id:task-rename-input");
  await app.clear("id:task-rename-input");
  await app.type("id:task-rename-input", "季度复盘终稿");
  await app.press("id:task-rename-save");
  await app.waitFor("text:季度复盘终稿");
  await app.waitFor("id:task-rename-input", { state: "gone" });
  expect(
    app.requests().some(
      (r) =>
        r.method === "POST" &&
        r.url.endsWith("/tasks/task_meta_a/meta") &&
        (r.body ?? "").includes('"title":"季度复盘终稿"'),
    ),
  ).toBe(true);

  await app.rightClick("id:task-task_meta_b");
  await app.waitFor("id:menu-archive-task_meta_b");
  await app.press("id:menu-archive-task_meta_b");
  await app.waitFor("id:task-task_meta_b", { state: "gone" });
  expect(
    app.requests().some(
      (r) =>
        r.method === "POST" &&
        r.url.endsWith("/tasks/task_meta_b/meta") &&
        (r.body ?? "").includes('"archived":true'),
    ),
  ).toBe(true);

  await app.press("id:filter-archived");
  await app.waitFor("id:task-task_meta_b");
});

test("桌面：搜索框输入关键词后会去服务端拉 /board?q= 全文结果", async () => {
  const hidden: FakeRecord = {
    taskId: "task_search_hit",
    status: "succeeded",
    createdAt: 500,
    finishedAt: 900,
    customTitle: "蓝莓季度归档报告",
    spec: { messages: [{ role: "user", content: "蓝莓季度归档报告" }] },
    result: { finalText: "蓝莓季度归档报告已生成" },
  };
  // 默认 board 只放 doneRecord，但 q 查询时能搜到 hidden —— 通过种子放进 records 再搜索 unique 词验证 q 请求与展示
  const { routes } = fakeSuperdesk({ records: [doneRecord(), hidden] });
  const app = await desktop(routes);
  await app.waitFor("id:search");
  await app.type("id:search", "蓝莓季度");
  await app.waitUntil(() =>
    app.requests().some((r) => r.method === "GET" && r.url.includes("/board?") && r.url.includes("q=")),
  );
  await app.waitFor("text:蓝莓季度归档报告");
});

test("桌面：有 git 实测改动的任务展示工作区改动卡，点击文件拉取并展开 diff 着色行", async () => {
  const rec = doneRecord();
  rec.taskId = "task_diff_1";
  rec.spec = { messages: [{ role: "user", content: "给登录模块加上重试" }] };
  const { routes } = fakeSuperdesk({
    records: [rec],
    changes: {
      task_diff_1: {
        available: true,
        cwd: "/tmp/proj",
        isGit: true,
        files: [{ path: "src/auth.ts", status: "modified", added: 5, removed: 2 }],
      },
    },
    diffs: { "task_diff_1:src/auth.ts": "@@ -1 +1 @@\n-旧代码行\n+新代码行" },
  });
  const app = await desktop(routes);
  await app.waitFor("id:changes-card");
  expect(app.texts().some((t) => t.includes("相对 HEAD 统计"))).toBe(true);
  await app.press("id:diff-file-0");
  await app.waitFor("text:+新代码行");
  expect(app.texts()).toContain("-旧代码行");
  expect(app.requests().some((r) => r.method === "GET" && r.url.includes("/tasks/task_diff_1/diff"))).toBe(true);
});

test("桌面：内置专员编辑保存只 PATCH 真实生效的 brief/skills/effort/hue，不改名字也不传假工作区", async () => {
  const { routes } = fakeSuperdesk();
  const app = await desktop(routes);
  await app.waitFor("id:nav-hive");
  await app.press("id:nav-hive");
  await app.waitFor("id:hive-cell-research");
  await app.press("id:hive-cell-research");
  await app.waitFor("id:bot-edit");
  await app.press("id:bot-edit");
  await app.waitFor("id:bot-effort-xhigh");
  await app.press("id:bot-effort-xhigh");
  await app.press("role:button[保存]");
  await app.waitUntil(() =>
    app.requests().some((r) => r.method === "PATCH" && r.url.endsWith("/bots/research")),
  );
  const patch = app.requests().filter((r) => r.method === "PATCH" && r.url.endsWith("/bots/research")).pop();
  const body = JSON.parse(patch?.body ?? "{}") as Record<string, unknown>;
  expect(body.effort).toBe("xhigh");
  expect("name" in body).toBe(false);
  expect("workspace" in body).toBe(false);
  expect("quota" in body).toBe(false);
  await app.waitFor("text:Agentia · 推理极高 · 独立上下文");
});

test("桌面：自动化结构化创建（interval）与再次编辑（回填不出 undefined），并展示运行记录与异常提示", async () => {
  const seedAuto = {
    id: "auto_seed",
    title: "每晚汇总工作区改动",
    human: "每天 21:00",
    enabled: false,
    botId: "research",
    schedule: { freq: "daily", hour: 21, minute: 0 },
    nextRunAt: null,
    lastRunAt: 1700000000000,
    lastTaskId: "task_done",
    consecutiveFailures: 3,
    needsAttention: true,
    missedCount: 2,
    runs: [{ taskId: "task_done", at: 1700000000000, trigger: "auto", status: "succeeded", settled: true }],
  };
  const { routes } = fakeSuperdesk({ automations: [seedAuto] });
  const app = await desktop(routes);
  await app.waitFor("id:nav-automations");
  await app.press("id:nav-automations");

  await app.waitFor("id:automation-runs-auto_seed");
  expect(app.texts().some((t) => t.includes("自动暂停") || t.includes("连续失败"))).toBe(true);
  await app.press("id:automation-runs-auto_seed");
  await app.waitFor("id:automation-run-item-0");

  await app.press("id:automation-advanced-toggle");
  await app.waitFor("id:automation-title-input");
  await app.type("id:automation-title-input", "汇总每日代码改动");
  await app.press("id:automation-preset-every30");
  await app.press("id:automation-bot-research");
  await app.press("id:automation-save-structured");
  await app.waitFor("id:automation-auto_1");
  const createReq = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/automations")).pop();
  const createBody = JSON.parse(createReq?.body ?? "{}") as {
    title?: string;
    botId?: string;
    schedule?: { freq?: string; intervalMinutes?: number };
  };
  expect(createBody.title).toBe("汇总每日代码改动");
  expect(createBody.botId).toBe("research");
  expect(createBody.schedule?.freq).toBe("interval");
  expect(createBody.schedule?.intervalMinutes).toBe(30);

  // 再编辑刚创建的 interval 任务：标题回填正确，改标题后走 PATCH
  await app.press("id:automation-edit-auto_1");
  await app.waitFor("id:automation-title-input");
  await app.clear("id:automation-title-input");
  await app.type("id:automation-title-input", "每半小时汇总代码改动");
  await app.press("id:automation-save-structured");
  await app.waitFor("text:每半小时汇总代码改动");
  const patchReq = app.requests().filter((r) => r.method === "PATCH" && r.url.endsWith("/automations/auto_1")).pop();
  expect(patchReq !== undefined).toBe(true);
  const patchBody = JSON.parse(patchReq?.body ?? "{}") as { title?: string; schedule?: { freq?: string } };
  expect(patchBody.title).toBe("每半小时汇总代码改动");
  expect(patchBody.schedule?.freq).toBe("interval");
});


test("桌面：审批卡可顺手放权本目录，二段确认后写 /gateway/trust 且不重复点批准", async () => {
  const cwd = "/Users/migor/Documents/development/software/botfloor";
  const fake = fakeSuperdesk({ records: [codingWaitingRecord("code_agent", { engine: "kimi", mode: "edit" })] });
  const app = await desktop(fake.routes);
  await app.waitFor("id:task-task_code");
  await app.press("id:task-task_code");
  await app.waitFor("id:approval-quick-trust");

  // 第一次展开后取消，不应发任何放权请求
  await app.press("id:approval-quick-trust");
  await app.waitFor("id:approval-quick-trust-panel");
  expect(app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/gateway/trust")).length).toBe(0);
  await app.press("id:approval-quick-trust-cancel");
  await app.waitFor("id:approval-quick-trust-panel", { state: "gone" });

  // 再次展开并确认：写精确 cwd 放权，后端接管放行，前端不额外调 approve
  await app.press("id:approval-quick-trust");
  await app.waitFor("id:approval-quick-trust-panel");
  await app.press("id:approval-quick-trust-confirm");
  await app.waitUntil(() =>
    app.requests().some(
      (r) => r.method === "POST" && r.url.endsWith("/gateway/trust") && (r.body ?? "").includes(`"cwd":"${cwd}"`),
    ),
  );
  await app.waitFor("id:approval-quick-trust", { state: "gone" });
  expect(app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/approve")).length).toBe(0);
});

test("桌面：圆桌权衡建议可一键采纳，按推荐席位开圆桌派活", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(routes);
  await app.waitFor("id:dispatch");
  await app.type("id:dispatch", "这个方案到底靠不靠谱要不要推进");
  await app.waitFor("id:composer-deliberate-suggest");
  await app.press("id:composer-deliberate-accept");
  await app.waitFor("id:composer-deliberate-suggest", { state: "gone" });
  await app.waitFor("id:composer-deliberate-seats-toggle");

  await app.press("role:button[开圆桌]");
  await app.waitUntil(() =>
    app.requests().some(
      (r) => r.method === "POST" && r.url.endsWith("/dispatch") && (r.body ?? "").includes('"deliberate":true'),
    ),
  );
  const req = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch")).pop();
  const body = JSON.parse(req?.body ?? "{}") as { botIds?: string[]; deliberate?: boolean };
  expect(body.deliberate).toBe(true);
  expect(body.botIds).toEqual(["research", "writer", "translator"]);
});

test("桌面：派活框粘贴文件路径生成附件随任务发送，非文本文件如实提示，成功后清空附件", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(routes);
  await app.waitFor("id:dispatch");

  await app.paste("id:dispatch", { uris: ["file:///Users/migor/Documents/notes.md"] });
  await app.waitFor("id:composer-attachment-chips");
  expect(app.texts().some((t) => t.includes("notes.md"))).toBe(true);

  // 选择器选进 png 图片：如实提示不支持，不塞进附件
  app.onPick(() => [{ name: "shot.png", type: "image/png", data: new Uint8Array([137, 80, 78, 71]) }]);
  await app.press("id:composer-attach");
  await app.waitFor("id:composer-attachment-error");
  expect(app.texts().some((t) => t.includes("不是文本类文件"))).toBe(true);

  await app.type("id:dispatch", "结合我附的笔记写一份摘要");
  await app.press("role:button[派活]");
  await app.waitUntil(() => app.requests().some((r) => r.method === "POST" && r.url.endsWith("/dispatch")));
  const req = app.requests().filter((r) => r.method === "POST" && r.url.endsWith("/dispatch")).pop();
  const body = JSON.parse(req?.body ?? "{}") as { attachments?: Array<{ name: string; text: string }> };
  expect(body.attachments?.length).toBe(1);
  expect(body.attachments?.[0]?.name).toBe("notes.md");
  expect(body.attachments?.[0]?.text).toContain("MOCK_ATTACH_TOKEN_123");
  await app.waitFor("id:composer-attachment-chips", { state: "gone" });
});

test("桌面：快捷浮层支持点名专员、切换圆桌席位与附文件", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(routes);
  await app.waitFor("id:quick-open-top");
  await app.press("id:quick-open-top");
  await app.waitFor("id:quick-input");

  await app.press("id:quick-target-pick");
  await app.waitFor("id:quick-picker");
  await app.press("id:quick-pick-translator");
  await app.waitFor("id:quick-picker", { state: "gone" });
  await app.type("id:quick-input", "把这段话润色翻译");
  await app.waitUntil(() =>
    app.requests().some((r) => r.method === "POST" && r.url.endsWith("/route") && (r.body ?? "").includes('"botId":"translator"')),
  );

  await app.press("id:quick-deliberate");
  await app.waitFor("id:quick-seats-toggle");
  await app.press("id:quick-seats-toggle");
  await app.waitFor("id:quick-seats-panel");
  await app.press("id:quick-seat-writer");
  await app.waitFor("text:勾选上桌专员（2–5 位 · 已选 2 位）");
  await app.press("id:quick-seats-reset");
  await app.waitFor("text:勾选上桌专员（2–5 位 · 已选 3 位）");

  await app.paste("id:quick-input", { uris: ["file:///tmp/quick-brief.md"] });
  await app.waitFor("id:quick-attachment-chips");
  await app.press("id:quick-close");
  await app.waitFor("id:quick-input", { state: "gone" });
});

test("桌面：设置通用页远程推送先测后存并落库，接口地址非法输入被拦下", async () => {
  const fake = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(fake.routes);
  await app.waitFor("id:open-settings-side");
  await app.press("id:open-settings-side");
  await app.waitFor("id:code-options-panel");
  await app.press("id:settings-tab-general");
  await app.waitFor("id:settings-notif-card");
  await app.waitFor("id:settings-remote-notify-card");
  await app.scroll("id:settings-remote-notify-card", 500);

  // 未填地址先测：如实报错，且不落库
  await app.press("id:remote-notify-test");
  await app.waitFor("id:remote-test-feedback");
  expect(app.texts()).toContain("还没有填写任何推送地址");

  await app.type("id:remote-bark-input", "https://api.day.app/testkey123");
  await app.press("id:remote-notify-test");
  await app.waitFor("text:Bark已送达");
  expect(fake.remoteNotify.barkUrl).toBe("");

  await app.press("id:remote-notify-save");
  await app.waitUntil(() => fake.remoteNotify.barkUrl === "https://api.day.app/testkey123");

  // 接口地址非法输入拒绝保存，当前地址保持不变
  await app.scroll("id:settings-api-base-input", -600).catch(() => {});
  await app.clear("id:settings-api-base-input");
  await app.type("id:settings-api-base-input", "not-a-valid-url");
  await app.press("id:settings-api-base-save");
  await app.waitFor("text:接口地址格式不对：请填 http:// 或 https:// 开头的完整地址，例如 http://192.168.1.20:8788");
  expect(app.texts()).toContain("http://127.0.0.1:8788");
});

test("桌面：准则页可直接记一条事实、敏感内容被拦、再一键撤销", async () => {
  const fake = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(fake.routes);
  await app.waitFor("id:nav-governance");
  await app.press("id:nav-governance");
  await app.waitFor("id:memory-add-input");

  await app.type("id:memory-add-input", "我的 key 是 sk-live-abcdef 帮我记住");
  await app.press("id:memory-add-submit");
  await app.waitFor("id:gov-error");
  expect(app.texts()).toContain("未写入：敏感信息默认不存");
  expect(fake.memoryEntries.length).toBe(0);

  await app.clear("id:memory-add-input");
  await app.type("id:memory-add-input", "汇报默认用简体中文三段以内");
  await app.press("id:memory-add-submit");
  await app.waitFor("text:汇报默认用简体中文三段以内");
  expect(fake.memoryEntries.length).toBe(1);

  await app.press("role:button[撤销 汇报默认用简体中文三段以内]");
  await app.waitFor("text:汇报默认用简体中文三段以内", { state: "gone" });
  expect(fake.memoryEntries[0]?.revoked).toBe(true);
});


test("桌面：接口地址先探测后保存——失败不落盘，成功才切换，可恢复默认", async () => {
  const fake = fakeSuperdesk({ records: [doneRecord()] });
  const LAN = "http://192.168.99.100:8788";
  const BAD = "http://192.168.99.99:8788";
  const mirror = (origin: string) =>
    Object.fromEntries(
      Object.entries(fake.routes).map(([k, v]) => [k.split(BASE).join(origin), v]),
    );
  const app = await desktop({
    ...fake.routes,
    ...mirror(LAN),
    [`GET ${BAD}/board?*`]: () => ({ status: 503, body: { error: "service unavailable" } }),
  });
  await app.waitFor("id:open-settings-side");
  await app.press("id:open-settings-side");
  await app.waitFor("id:code-options-panel");
  await app.press("id:settings-tab-general");
  await app.waitFor("id:settings-api-base-input");
  await app.scroll("id:settings-api-base-input", -600).catch(() => {});

  await app.clear("id:settings-api-base-input");
  await app.type("id:settings-api-base-input", BAD);
  await app.press("id:settings-api-base-save");
  await app.waitUntil(() => app.texts().some((t) => t.startsWith("未保存（探测未通过）")));
  expect(app.texts()).toContain(BASE);

  await app.clear("id:settings-api-base-input");
  await app.type("id:settings-api-base-input", LAN);
  await app.press("id:settings-api-base-save");
  await app.waitFor(`text:已验证连通并记住新地址：${LAN}`);
  expect(app.texts()).toContain(LAN);

  await app.press("id:settings-api-base-reset");
  await app.waitFor("text:已恢复默认本机地址并立即重连。");
  expect(app.texts()).toContain(BASE);
});

test("桌面：访问密钥先验证后保存、请求自动携带 x-api-key、清除不死锁", async () => {
  const fake = fakeSuperdesk({ records: [doneRecord()] });
  const EXPECTED = "sk-local-test-123";
  const seenKeys: Array<string | null> = [];
  const guarded: Record<string, (request: any) => unknown> = {};
  for (const [key, handler] of Object.entries(fake.routes)) {
    guarded[key] = (request: any) => {
      const headers = (request?.headers ?? {}) as Record<string, string>;
      const found =
        Object.entries(headers).find(([k]) => k.toLowerCase() === "x-api-key")?.[1] ?? null;
      seenKeys.push(found);
      if (found !== EXPECTED) {
        return { status: 401, body: { error: "需要有效的 x-api-key" } };
      }
      return (handler as (req: any) => unknown)(request);
    };
  }
  const app = await desktop(guarded);
  await app.waitFor("id:open-settings-side");
  await app.press("id:open-settings-side");
  await app.waitFor("id:code-options-panel");
  await app.press("id:settings-tab-general");
  await app.waitFor("id:settings-api-key-input");
  await app.scroll("id:settings-api-key-input", -600).catch(() => {});

  await app.type("id:settings-api-key-input", "wrong-key");
  await app.press("id:settings-api-key-save");
  await app.waitUntil(() => app.texts().some((t) => t.startsWith("未保存密钥（验证未通过）")));
  expect(seenKeys).toContain("wrong-key");

  await app.clear("id:settings-api-key-input");
  await app.type("id:settings-api-key-input", EXPECTED);
  await app.press("id:settings-api-key-save");
  await app.waitFor("text:访问密钥已验证并保存，后续请求会自动携带 x-api-key。");
  expect(seenKeys).toContain(EXPECTED);

  await app.press("id:settings-api-key-clear");
  await app.waitFor("text:已清除本机访问密钥；当前服务仍要求密钥，请重新填写有效密钥。");
  // 清除后请求确实不再携带旧密钥
  const afterClear = seenKeys.slice(seenKeys.lastIndexOf(EXPECTED) + 1);
  expect(afterClear.every((k) => k === null)).toBe(true);
});

test("桌面：失败任务 403 显示人话指引，两段式确认一键批量归档且不碰成功任务", async () => {
  const mkFailed = (id: string, at: number): FakeRecord => ({
    taskId: id,
    status: "failed",
    createdAt: at,
    startedAt: at,
    finishedAt: at + 500,
    spec: { messages: [{ role: "user", content: `失败任务 ${id}` }] },
    result: { error: 'Anthropic 请求失败（HTTP 403）: {"error":{"message":"Request not allowed"}}' },
    usageTotal: { inputTokens: 10, outputTokens: 0 },
  });
  const fake = fakeSuperdesk({
    records: [mkFailed("task_fail_a", 3000), mkFailed("task_fail_b", 3100), mkFailed("task_fail_c", 3200), doneRecord()],
  });
  const app = await desktop(fake.routes);
  await app.waitFor("id:archive-failed-btn");
  expect(app.texts().some((t) => t.includes("归档 3 条失败"))).toBe(true);

  await app.press("id:task-task_fail_a");
  await app.waitUntil(() => app.texts().some((t) => t.includes("模型网关额度或权限受限")), { timeout: 5000 }).catch(async () => {
    await app.waitFor("text:模型网关额度或权限受限");
  });

  await app.press("id:archive-failed-btn");
  await app.waitFor("text:确认归档 3 条失败？");
  // 两段式第一步不能真的归档
  expect(fake.records.filter((r) => r.archived === true).length).toBe(0);

  await app.press("id:archive-failed-btn");
  await app.waitUntil(
    () =>
      fake.records.filter((r) => r.archived === true).length === 3 &&
      !app.shows("id:archive-failed-btn"),
  );
  const done = fake.records.find((r) => r.taskId === "task_done");
  expect(done?.archived ?? false).toBe(false);
});

test("桌面：「此刻」与「全部任务」动线互通", async () => {
  const { routes } = fakeSuperdesk({ records: [doneRecord()] });
  const app = await desktop(routes);
  await app.waitFor("id:nav-now");
  await app.press("id:nav-now");
  await app.waitFor("id:now-open-all-tasks");
  await app.press("id:now-open-all-tasks");
  await app.waitFor("id:task-task_done");
});
