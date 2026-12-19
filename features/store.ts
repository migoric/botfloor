import { computed, signal, type InputRef } from "nsh";

/**
 * BotFloor 的领域模型：一个入口派活，一群 bot 各自执行。
 *
 * 状态只有三处：bot 名单、任务表、当前筛选与选中项。任务自己往前走（定时器），
 * 需要人拍板的地方停在 needs_approval，批准或拒绝都只改这一条任务。
 */

export type TaskState = "queued" | "running" | "needs_approval" | "done" | "failed";
export type StepState = "pending" | "running" | "done" | "blocked" | "skipped";

export interface Step {
  id: string;
  label: string;
  state: StepState;
}

export interface Approval {
  action: string;
  detail: string;
}

export interface Task {
  id: string;
  title: string;
  botId: string;
  state: TaskState;
  steps: Step[];
  tokens: number;
  startedTick: number;
  endedTick: number | null;
  /** 这条任务最后一步会不会动到 bot 之外的世界（发邮件、点窗口） */
  acts: boolean;
  approved: boolean;
  approval: Approval | null;
  error: string | null;
}

export interface Bot {
  id: string;
  name: string;
  role: string;
  /** 身份色，1–5 对应主题的 chart-1…chart-5 */
  hue: number;
  playbook: string[];
  /** 它的工作会不会动到外部世界，需要人批准 */
  acts: boolean;
}

export type FilterId = "all" | "approval" | "running" | "done";
export type BotMood = "idle" | "working" | "waiting" | "failed";

const STEP_MS = 900;
const TOKENS_PER_STEP = 180;

export const STATE_META: Record<TaskState, { label: string; dot: string }> = {
  queued: { label: "排队中", dot: "bg-idle" },
  running: { label: "进行中", dot: "bg-running" },
  needs_approval: { label: "待批准", dot: "bg-approval" },
  done: { label: "已完成", dot: "bg-done" },
  failed: { label: "失败", dot: "bg-failed" },
};

const INITIAL_BOTS: Bot[] = [
  { id: "research", name: "小研", role: "调研分析", hue: 2, acts: false, playbook: ["收集资料", "交叉比对", "汇总结论"] },
  { id: "writer", name: "小墨", role: "写稿整理", hue: 1, acts: false, playbook: ["拟定提纲", "撰写初稿", "校对"] },
  { id: "review", name: "小审", role: "代码审查", hue: 4, acts: false, playbook: ["拉取变更", "逐文件审查", "汇总结论"] },
  { id: "ops", name: "小操", role: "本机操作", hue: 3, acts: true, playbook: ["定位目标窗口", "执行操作", "校验结果"] },
  { id: "assistant", name: "小助", role: "日常助理", hue: 5, acts: true, playbook: ["解析请求", "准备动作", "发送"] },
];

const HIREABLE: Bot[] = [
  { id: "translate", name: "小译", role: "翻译", hue: 1, acts: false, playbook: ["解析原文", "翻译", "校对术语"] },
  { id: "data", name: "小数", role: "数据分析", hue: 3, acts: false, playbook: ["读取数据源", "计算指标", "给出结论"] },
  { id: "design", name: "小设", role: "设计", hue: 5, acts: false, playbook: ["理解需求", "出方案", "整理交付"] },
];

function stepsOf(bot: Bot, prefix: string): Step[] {
  return bot.playbook.map((label, i) => ({ id: `${prefix}-${i}`, label, state: "pending" as StepState }));
}

function seedTask(
  id: string,
  botId: string,
  title: string,
  state: TaskState,
  stepStates: StepState[],
  extra: Partial<Task> = {},
): Task {
  const bot = INITIAL_BOTS.find((b) => b.id === botId)!;
  const steps = stepsOf(bot, id).map((s, i) => ({ ...s, state: stepStates[i] ?? "pending" }));
  return {
    id,
    title,
    botId,
    state,
    steps,
    tokens: 0,
    startedTick: 0,
    endedTick: null,
    acts: bot.acts,
    approved: false,
    approval: null,
    error: null,
    ...extra,
  };
}

export const bots = signal<Bot[]>(INITIAL_BOTS);
export const hireable = signal<Bot[]>(HIREABLE);
export const tasks = signal<Task[]>([
  seedTask("t-101", "assistant", "给李伟回复报价邮件", "needs_approval", ["done", "done", "blocked"], {
    tokens: 412,
    startedTick: 0,
    approval: { action: "发送邮件", detail: "收件人 li.wei@example.com · 附件 报价单.pdf" },
  }),
  seedTask("t-102", "research", "整理 NSH 文档要点", "running", ["done", "running", "pending"], {
    tokens: 1260,
    startedTick: 0,
  }),
  seedTask("t-103", "ops", "打开后台并截图", "failed", ["done", "skipped", "pending"], {
    tokens: 205,
    startedTick: 0,
    endedTick: 38,
    error: "找不到目标窗口「后台」，任务已停下",
  }),
  seedTask("t-104", "review", "审查 PR #128 的变更", "done", ["done", "done", "done"], {
    tokens: 2380,
    startedTick: 0,
    endedTick: 96,
  }),
]);

export const filter = signal<FilterId>("all");
export const botFilter = signal<string | null>(null);
export const selectedId = signal<string | null>("t-101");
export const draft = signal("");
/** 每秒加一，用来算任务跑了多久 */
export const tick = signal(0);
/** 派活输入框的 ref：⌘K 和菜单的「派活…」都聚焦到这里 */
export const composerRef = signal<InputRef>();

export function focusComposer() {
  composerRef()?.focus();
}

/** 切视图：同时清掉按 bot 的筛选 */
export function setFilter(id: FilterId) {
  filter.set(id);
  botFilter.set(null);
}

/** 对当前选中的任务执行命令；不适用时静默，菜单的 disabled 负责提示不可用 */
export function approveSelected() {
  const t = selectedTask();
  if (t?.state === "needs_approval") approve(t.id);
}

export function rejectSelected() {
  const t = selectedTask();
  if (t?.state === "needs_approval") reject(t.id);
}

export function retrySelected() {
  const t = selectedTask();
  if (t?.state === "failed") retry(t.id);
}

export const counts = computed(() => {
  const list = tasks();
  return {
    all: list.length,
    approval: list.filter((t) => t.state === "needs_approval").length,
    running: list.filter((t) => t.state === "running" || t.state === "queued").length,
    done: list.filter((t) => t.state === "done" || t.state === "failed").length,
  };
});

export function botById(id: string): Bot | undefined {
  return bots().find((b) => b.id === id);
}

export function botMood(botId: string): BotMood {
  const mine = tasks().filter((t) => t.botId === botId);
  if (mine.some((t) => t.state === "needs_approval")) return "waiting";
  if (mine.some((t) => t.state === "running" || t.state === "queued")) return "working";
  if (mine.some((t) => t.state === "failed")) return "failed";
  return "idle";
}

export const MOOD_LABEL: Record<BotMood, string> = {
  idle: "空闲",
  working: "在忙",
  waiting: "等你批准",
  failed: "有失败",
};

export function visibleTasks(): Task[] {
  return tasks().filter(matchesFilters);
}

function matchesFilters(t: Task): boolean {
  const b = botFilter();
  if (b && t.botId !== b) return false;
  const f = filter();
  if (f === "approval") return t.state === "needs_approval";
  if (f === "running") return t.state === "running" || t.state === "queued";
  if (f === "done") return t.state === "done" || t.state === "failed";
  return true;
}

/** 选中的任务；它被筛掉时退回到列表里的第一条，详情永远说的是屏幕上看得见的任务。 */
export function selectedTask(): Task | undefined {
  const list = visibleTasks();
  const id = selectedId();
  return list.find((t) => t.id === id) ?? list[0];
}

export function elapsed(task: Task): string {
  const end = task.endedTick ?? tick();
  const s = Math.max(0, end - task.startedTick);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

export function progressOf(task: Task): number {
  const done = task.steps.filter((s) => s.state === "done").length;
  return Math.round((done / task.steps.length) * 100);
}

function patch(id: string, change: (t: Task) => Task) {
  tasks.update((list) => list.map((t) => (t.id === id ? change(t) : t)));
}

function schedule(id: string) {
  setTimeout(() => advance(id), STEP_MS);
}

/** 任务往前走一步；走到最后一步时，需要人拍板的停下来等批准。 */
function advance(id: string) {
  const task = tasks().find((t) => t.id === id);
  if (!task || task.state !== "running") return;

  const index = task.steps.findIndex((s) => s.state === "running");
  const next = task.steps[index + 1];

  if (!next) {
    patch(id, (t) => ({
      ...t,
      state: "done",
      endedTick: tick(),
      steps: t.steps.map((s) => (s.state === "running" ? { ...s, state: "done" } : s)),
      tokens: t.tokens + TOKENS_PER_STEP,
    }));
    return;
  }

  if (next.state === "pending" && task.acts && !task.approved && index + 1 === task.steps.length - 1) {
    const bot = botById(task.botId);
    patch(id, (t) => ({
      ...t,
      state: "needs_approval",
      steps: t.steps.map((s, i) =>
        i === index ? { ...s, state: "done" } : i === index + 1 ? { ...s, state: "blocked" } : s,
      ),
      tokens: t.tokens + TOKENS_PER_STEP,
      approval: { action: "执行这一步", detail: `${bot?.name ?? "bot"} 将替你完成：${t.title}` },
    }));
    return;
  }

  patch(id, (t) => ({
    ...t,
    steps: t.steps.map((s, i) => (i === index ? { ...s, state: "done" } : i === index + 1 ? { ...s, state: "running" } : s)),
    tokens: t.tokens + TOKENS_PER_STEP,
  }));
  schedule(id);
}

function pickBot(text: string): Bot {
  const list = bots();
  const want = (id: string) => list.find((b) => b.id === id) ?? list[0];
  if (/审查|代码|PR|review/i.test(text)) return want("review");
  if (/打开|点击|截图|安装|操作|窗口/.test(text)) return want("ops");
  if (/邮件|日程|提醒|预订|发送/.test(text)) return want("assistant");
  if (/写|润色|起草|提纲|稿/.test(text)) return want("writer");
  if (/翻译|译/.test(text) && list.some((b) => b.id === "translate")) return want("translate");
  if (/数据|指标|报表/.test(text) && list.some((b) => b.id === "data")) return want("data");
  return want("research");
}

/** 输入时实时预判：这句话会派给谁。空输入不预判。 */
export function routePreview(): Bot | null {
  const text = draft().trim();
  return text ? pickBot(text) : null;
}

export function dispatch() {
  const text = draft().trim();
  if (!text) return;
  const bot = pickBot(text);
  const id = `t-${Date.now().toString(36)}`;
  const task: Task = {
    id,
    title: text,
    botId: bot.id,
    state: "running",
    steps: stepsOf(bot, id).map((s, i) => (i === 0 ? { ...s, state: "running" } : s)),
    tokens: 0,
    startedTick: tick(),
    endedTick: null,
    acts: bot.acts,
    approved: false,
    approval: null,
    error: null,
  };
  tasks.update((list) => [task, ...list]);
  if (!matchesFilters(task)) {
    filter.set("all");
    botFilter.set(null);
  }
  selectedId.set(id);
  draft.set("");
  schedule(id);
}

export function approve(id: string) {
  patch(id, (t) => ({
    ...t,
    state: "running",
    approved: true,
    steps: t.steps.map((s) => (s.state === "blocked" ? { ...s, state: "running" } : s)),
  }));
  schedule(id);
}

export function reject(id: string) {
  patch(id, (t) => ({
    ...t,
    state: "failed",
    endedTick: tick(),
    error: `你拒绝了这一步：${t.approval?.action ?? "执行"}`,
    steps: t.steps.map((s) => (s.state === "blocked" ? { ...s, state: "skipped" } : s)),
  }));
}

export function retry(id: string) {
  patch(id, (t) => ({
    ...t,
    state: "running",
    error: null,
    approval: null,
    approved: false,
    endedTick: null,
    startedTick: tick(),
    steps: t.steps.map((s, i) => ({ ...s, state: i === 0 ? "running" : "pending" })),
  }));
  schedule(id);
}

export function hire() {
  const next = hireable()[0];
  if (!next) return;
  bots.update((list) => [...list, next]);
  hireable.update((list) => list.slice(1));
}
