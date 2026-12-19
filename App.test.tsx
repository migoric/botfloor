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
  result?: { finalText?: string; trace?: unknown };
  usageTotal?: Record<string, number>;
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

/** 一个会随请求变化的假 superdesk：批准/拒绝让挂起任务变成完成，派活新增一条挂起任务。 */
function fakeSuperdesk() {
  const records: FakeRecord[] = [doneRecord(), waitingRecord()];

  const board = () => {
    const recent = [...records].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
    return {
      summary: {
        total: records.length,
        inFlight: 0,
        needsAction: records.filter((r) => r.status === "suspended").length,
      },
      needsAction: records.filter((r) => r.status === "suspended"),
      recent,
    };
  };

  const routes = {
    [`GET ${BASE}/board`]: () => ({ body: board() }),
    [`POST ${BASE}/dispatch`]: (request: { body?: string }) => {
      const body = JSON.parse(request.body ?? "{}") as { task?: string };
      const rec = waitingRecord(`task_new_${records.length}`, body.task ?? "");
      rec.createdAt = 30000 + records.length;
      rec.startedAt = rec.createdAt;
      records.push(rec);
      return { status: 202, body: { taskId: rec.taskId, status: "queued", accepted: true } };
    },
    [`POST ${BASE}/tasks/*/approve`]: (request: { url?: string; body?: string }) => {
      const id = String(request.url ?? "").split("/tasks/")[1]?.split("/")[0] ?? "";
      const rec = records.find((r) => r.taskId === id);
      if (rec) {
        rec.status = "succeeded";
        rec.finishedAt = 25000;
        delete rec.pendingApprovals;
        rec.result = { ...(rec.result ?? {}), finalText: "已在 Mac 上完成操作。" };
      }
      return { body: { taskId: id, status: "succeeded" } };
    },
  };

  return { routes, records };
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
  await app.waitFor("text:未连接 superdesk（http://127.0.0.1:8788）");
  expect(app.texts()).toContain("这里还没有任务");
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
  expect(app.shows("text:‹ 返回")).toBe(false);
  await app.press("id:phone-task-task_wait");
  await app.waitFor("text:‹ 返回");
  await app.waitFor("text:需要你批准");
  expect(app.texts()).toContain("读取当前界面");
  await app.press("id:phone-back");
  await app.waitFor("text:‹ 返回", { state: "gone" });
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
  await app.waitFor("text:未连接 superdesk（127.0.0.1:8788）");
  expect(app.texts()).toContain("连不上 superdesk");
});
