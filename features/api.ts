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

/** superdesk 的 bot 定义：内置 research / writer / ops / coder + 用户新建的纯文本专员 */
export interface BotDto {
  id: string;
  name: string;
  role: string;
  brief?: string;
  hue: number;
  /** text=纯文本专员 ops=本机操作 code=写代码（调本机 Claude Code） */
  kind: "text" | "ops" | "code";
  builtin?: boolean;
  createdAt?: number;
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

export async function postDispatch(task: string): Promise<{ taskId: string }> {
  const res = await fetch(`${API_BASE}/dispatch`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ task, source: "botfloor" }),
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
