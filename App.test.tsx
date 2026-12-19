import { expect, open, test } from "nsh/test";

const desktop = () => open("./App.tsx", { platform: "macos", width: 1180, height: 760, colorScheme: "dark" });

test("侧栏、任务列表和详情都渲染出来", async () => {
  const app = await desktop();
  const texts = app.texts();
  expect(texts).toContain("BotFloor");
  expect(texts).toContain("全部任务");
  expect(texts).toContain("给李伟回复报价邮件");
  expect(texts).toContain("整理 NSH 文档要点");
  expect(texts).toContain("打开后台并截图");
  expect(texts).toContain("小研");
  expect(texts).toContain("发送邮件");
});

test("批准之后任务继续执行，批准卡消失", async () => {
  const app = await desktop();
  await app.press("role:button[批准]");
  await app.waitFor("text:需要你批准", { state: "gone" });
  expect(app.texts()).toContain("执行中");
});

test("拒绝之后任务变成失败，可以重试", async () => {
  const app = await desktop();
  await app.press("role:button[拒绝]");
  await app.waitFor("text:失败原因");
  await app.press("role:button[重试]");
  await app.waitFor("text:失败原因", { state: "gone" });
});

test("派活会新建一条任务并选中它", async () => {
  const app = await desktop();
  await app.type("id:dispatch", "帮我写一封感谢信");
  await app.press("role:button[派活]");
  await app.waitFor("text:帮我写一封感谢信");
  expect(app.texts()).toContain("拟定提纲");
});

test("按 bot 筛选只看它的任务", async () => {
  const app = await desktop();
  await app.press("id:bot-research");
  expect(app.shows("text:给李伟回复报价邮件")).toBe(false);
  expect(app.shows("text:整理 NSH 文档要点")).toBe(true);
  await app.press("id:nav-all");
  expect(app.shows("text:给李伟回复报价邮件")).toBe(true);
});

test("输入时实时预判会派给谁", async () => {
  const app = await desktop();
  await app.type("id:dispatch", "帮我写一封感谢信");
  await app.waitFor("text:交给 小墨");
});

test("⌘2 切到待批准视图", async () => {
  const app = await desktop();
  await app.keyboard.press("mod+2");
  expect(app.shows("text:给李伟回复报价邮件")).toBe(true);
  expect(app.shows("text:整理 NSH 文档要点")).toBe(false);
});

test("⌘⏎ 批准当前选中的待批准任务", async () => {
  const app = await desktop();
  await app.keyboard.press("mod+enter");
  await app.waitFor("text:需要你批准", { state: "gone" });
});

test("右键任务行可以直接批准", async () => {
  const app = await desktop();
  await app.rightClick("id:task-t-101");
  await app.press("role:menuitem[批准]");
  await app.waitFor("text:需要你批准", { state: "gone" });
});

test("招募一个 bot 会进名单", async () => {
  const app = await desktop();
  await app.press("role:button[招募一个 bot]");
  await app.waitFor("text:小译");
});
