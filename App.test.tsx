import { expect, open, test } from "nsh/test";

test("工位图渲染所有 bot 与状态", async () => {
  const app = await open("./App.tsx");
  const texts = app.texts();
  expect(texts).toContain("BotFloor");
  expect(texts).toContain("小操");
  expect(texts).toContain("小研");
  expect(texts).toContain("小墨");
  expect(texts).toContain("小审");
  expect(texts).toContain("小助");
  expect(texts).toContain("思考中");
  expect(texts).toContain("等你批准");
  expect(texts).toContain("休眠");
  expect(texts).toContain("＋ 招募一个新 bot");
});

test("点卡片切换 bot 状态", async () => {
  const app = await open("./App.tsx");
  await app.press("小操");
  expect(app.texts()).toContain("小操：空闲 → 思考中");
});

test("派活入口存在且空输入不误派", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("派活");
  expect(app.texts()).toContain("给一个任务，派给最合适的人 · 点卡片切换状态");
  await app.press("派活");
  expect(app.texts()).toContain("给一个任务，派给最合适的人 · 点卡片切换状态");
});
