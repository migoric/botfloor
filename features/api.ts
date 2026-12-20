/**
 * superdesk 的 HTTP 客户端。BotFloor 不自己造任务：列表从 GET /board 来，
 * 派活 POST /dispatch，批准/拒绝 POST /tasks/:id/approve。
 *
 * 服务默认跑在本机 8788（superdesk 的 .env.example 里的 PORT）。
 * nsh.json 的 capabilities.network.hosts 已放行 127.0.0.1 / localhost。
 */

export const API_BASE = "http://127.0.0.1:8788";

export interface UsageTotal {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheCreationTokens?: number;
  costEstimate?: number;
}

export interface TraceEvent {
  time?: number;
  name: string;
  body?: unknown;
}

export interface TraceSpan {
  kind?: string;
  name?: string;
  status?: string;
  startedAt?: number;
  endedAt?: number;
  attributes?: Record<string, unknown>;
  events?: TraceEvent[];
}

export interface ContentBlock {
  type?: string;
  id?: string;
  name?: string;
  input?: unknown;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
  text?: string;
}

export interface ApprovalRecord {
  approved?: boolean;
  decidedBy?: string;
  decidedAt?: number;
  requestedAt?: number;
}

export interface TaskRecord {
  taskId: string;
  status: string;
  spec?: { messages?: Array<{ role?: string; content?: unknown }> };
  createdAt?: number;
  startedAt?: number;
  finishedAt?: number;
  suspendedSince?: number;
  result?: {
    finalText?: string;
    stopReason?: string;
    error?: unknown;
    trace?: { spans?: TraceSpan[] };
  };
  error?: unknown;
  pendingApprovals?: string[];
  approvals?: Record<string, ApprovalRecord>;
  usageTotal?: UsageTotal;
}

export interface Board {
  summary: { total: number; inFlight: number; needsAction: number };
  needsAction: TaskRecord[];
  recent: TaskRecord[];
}

/** superdesk 的 bot 定义：内置 research / writer / translator / ops / coder + 用户新建的纯文本专员 */
export interface BotDto {
  id: string;
  name: string;
  role: string;
  brief?: string;
  hue: number;
  /** text=纯文本专员 ops=本机操作 code=写代码（调本机 Claude Code） */
  kind: "text" | "ops" | "code";
  builtin?: boolean;
  /** 擅长的事（短标签） */
  skills?: string[];
  createdAt?: number;
}

/** GET /hive：一位专员此刻的蜂巢投影 */
export interface HiveBotDto {
  id: string;
  name: string;
  role: string;
  brief: string;
  hue: number;
  kind: "router" | "text" | "ops" | "code";
  builtin: boolean;
  skills: string[];
  tools: string[];
  trust: "approval" | "auto" | "router";
  status: "working" | "waiting" | "idle";
  currentTaskId: string | null;
  currentTitle: string | null;
  activeCount: number;
  stats: { total: number; done: number; failed: number; tokens: number; cost: number };
}

export interface HiveResponse {
  summary: {
    total: number;
    inFlight: number;
    needsAction: number;
    tokensTotal: number;
    costTotal: number;
    working: number;
    waiting: number;
    idle: number;
  };
  bots: HiveBotDto[];
}

/** POST /route：派活前的分工预判（不调模型） */
export interface RouteStepDto {
  botId: string;
  name: string;
  role: string;
  action: string;
  needsApproval: boolean;
}

export interface RoutePlanDto {
  task: string;
  intent: string;
  steps: RouteStepDto[];
  approvals: number;
  summary: string;
  heuristic: boolean;
}

export interface TemplateDto {
  id: string;
  label: string;
  prompt: string;
  botIds: string[];
}

export interface RecentDto {
  taskId: string;
  title: string;
  status: string;
}

export interface SuggestionsDto {
  templates: TemplateDto[];
  recent: RecentDto[];
}

/** GET /coders：本机 coding CLI 检测（Claude Code 装了没 / 登录了没） */
export interface CoderDto {
  id: string;
  label: string;
  bin: string;
  available: boolean;
  version: string | null;
  ready: boolean;
  note?: string;
}

async function errorText(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

export async function fetchBoard(): Promise<Board> {
  const res = await fetch(`${API_BASE}/board`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as Board;
}

export async function postDispatch(
  task: string,
  opts?: { botId?: string; source?: string },
): Promise<{ taskId: string }> {
  const res = await fetch(`${API_BASE}/dispatch`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      task,
      source: opts?.source ?? "botfloor",
      ...(opts?.botId ? { botId: opts.botId } : {}),
    }),
  });
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as { taskId: string };
}

/** decisions: { tool_use_id: true | false } —— 和 superdesk 的 /approve 契约一致 */
export async function postDecision(
  taskId: string,
  decisions: Record<string, boolean>,
  decidedBy: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/approve`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ decisions, decidedBy }),
  });
  if (!res.ok) throw new Error(await errorText(res));
}

export async function fetchBots(): Promise<BotDto[]> {
  const res = await fetch(`${API_BASE}/bots`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(await errorText(res));
  const body = (await res.json()) as { bots: BotDto[] };
  return body.bots;
}

/** 新建一位纯文本专员：superdesk 写盘、重建 Router 名单，返回落盘的定义 */
export async function postBot(input: {
  name: string;
  role: string;
  brief: string;
  hue: number;
  skills?: string[];
}): Promise<BotDto> {
  const res = await fetch(`${API_BASE}/bots`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await errorText(res));
  const body = (await res.json()) as { bot: BotDto };
  return body.bot;
}

export async function fetchCoders(): Promise<CoderDto[]> {
  const res = await fetch(`${API_BASE}/coders`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(await errorText(res));
  const body = (await res.json()) as { coders: CoderDto[] };
  return body.coders;
}

/** 蜂巢投影：专员状态 / 技能 / 工具 / 统计（老服务没有这个端点时由 store 本地兜底） */
export async function fetchHive(): Promise<HiveResponse> {
  const res = await fetch(`${API_BASE}/hive`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as HiveResponse;
}

/** 派活预判：这句话大概交给谁、要不要批准 */
export async function postRoute(task: string, botId?: string): Promise<RoutePlanDto> {
  const res = await fetch(`${API_BASE}/route`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ task, ...(botId ? { botId } : {}) }),
  });
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as RoutePlanDto;
}

/** 快捷派活的起手式 + 最近派过的活 */
export async function fetchSuggestions(): Promise<SuggestionsDto> {
  const res = await fetch(`${API_BASE}/suggestions`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as SuggestionsDto;
}
