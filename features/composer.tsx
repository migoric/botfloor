import { createMotion, effect, signal, Text, View } from "nsh";
import { Button as BaseButton, Input } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { MONO } from "../ui/type";
import { SETTLE } from "../ui/atmosphere";
import { riseIn } from "../ui/motion";
import {
  botById,
  bots,
  composerRef,
  dispatch,
  draft,
  previewRouteSoon,
  routePlan,
  routePlanActive,
  routePreview,
  sending,
  setTargetBot,
  targetBotId,
  type Bot,
} from "./store";
import type { RouteStepDto } from "./api";

/**
 * 派活卡（v19）：列表列里唯一长期抬起的白卡，像一张压在骨白画布上的指令纸。
 * 平时只有一行：信号橙的等宽 `›` 提示符 + 输入 + ⏎ 键帽；聚焦时描边转信号橙、投影加深一档；
 * 有草稿时键帽换成主色「派活」，卡片底部滑出一条细分隔线：
 * - 一句话被预判交给一位专员：「大概交给 X · 需批准 · 角色」；
 * - 一句话会拆给多位（顺次 / 并行）：摊开 /route 的分工「预计分工 小研 → 小墨 · 顺次 · 需 0 次批准」；
 * - 以「以后……」开头：收成一行「记成 小翻 的长期规矩 · 以后每次开工都带上」；
 * - 以「每天 / 每周X + 时间……」开头：收成一行「定时自动化 · 每天 09:00 · 到点自己开工」；
 * - 和正在跑的任务很像：多一行琥珀色的「可能重复开工」；
 * - 右侧「点名」可以绕开预判，直接把活交给某位专员（也可以随时取消，回到让小助自己分）；文本里 @ 某位专员也算点名。
 */

const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

function hueOf(botId: string): number {
  return botById(botId)?.hue ?? 1;
}

/** 特殊句子（规矩 / 自动化）收成一行：和「预计分工」共用同一条位置，不另起一套布局 */
function SpecialLine() {
  const plan = () => routePlan();
  const isRule = () => plan()?.intent === "rule";
  return (
    <View testID="composer-special" class="min-w-0 flex-1 flex-row flex-wrap items-center gap-1.5">
      <Icon name={isRule() ? "hexagon" : "clock"} class="size-3.5 tint-signal-ink" />
      <Text class="text-[12px] font-medium text-foreground">
        {isRule() ? `记成 ${plan()?.rule?.name ?? ""} 的长期规矩` : `定时自动化 · ${plan()?.automation?.human ?? ""}`}
      </Text>
      <Text class="min-w-0 flex-1 truncate text-[10.5px] text-faint">
        {isRule() ? "以后每次开工都带上" : `${plan()?.automation?.task ?? ""} · 到点自己开工`}
      </Text>
    </View>
  );
}

function StepChip(props: { step: () => RouteStepDto; arrow: () => boolean }) {
  return (
    <View class="flex-row items-center gap-1">
      <View class="h-5 flex-row items-center gap-1 rounded-full bg-foreground/[0.05] px-1.5">
        <View class={`size-1.5 shrink-0 rounded-full ${HUE_DOT[hueOf(props.step().botId)] ?? HUE_DOT[1]}`} />
        <Text class="text-[12px] text-foreground">{props.step().name}</Text>
        <If when={props.step().needsApproval}>
          <View class="size-1 rounded-full bg-approval" />
        </If>
      </View>
      <If when={props.arrow()}>
        <Icon name="chevron-right" class="size-3 tint-faint" />
      </If>
    </View>
  );
}

function RouteBar() {
  const enter = riseIn({ distance: 4, duration: 260 });
  const pick = signal(false);
  const target = () => {
    const id = targetBotId();
    return id ? botById(id) : undefined;
  };
  const raw = () => routePlan();
  const special = () => raw()?.intent === "rule" || raw()?.intent === "automate";
  const dupTitle = () => raw()?.duplicateOf?.title ?? "";
  const plan = () => routePlanActive();
  const steps = () => plan()?.steps ?? [];
  const multi = () => steps().length > 1;
  const parallel = () => plan()?.intent === "swarm";
  const approvals = () => plan()?.approvals ?? 0;
  const fallback = (): Bot | null => routePreview();
  const rows = () => {
    const list = steps();
    return list.map((s, i) => ({ step: s, i, arrow: i < list.length - 1 }));
  };

  return (
    <View class="gap-2 border-t border-border/70 px-3 py-2" style={enter.style}>
      <View class="flex-row flex-wrap items-center gap-x-2 gap-y-1.5">
        <If when={target() !== undefined}>
          <View
            testID="composer-target-chip"
            class="h-5 shrink-0 flex-row items-center gap-1 rounded-full bg-signal/10 ps-1.5 pe-1"
          >
            <View class={`size-1.5 shrink-0 rounded-full ${HUE_DOT[target()?.hue ?? 1] ?? HUE_DOT[1]}`} />
            <Text class="text-[12px] font-medium text-foreground">{`点名交给 ${target()?.name ?? ""}`}</Text>
            <BaseButton
              testID="composer-target-clear"
              accessibilityLabel="取消点名"
              onPress={() => setTargetBot(null)}
              class="size-3.5 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-signal/20 active:bg-signal/25"
            >
              <Icon name="x" class="size-2.5 tint-signal-ink" />
            </BaseButton>
          </View>
        </If>

        <If
          when={special()}
          else={
            <If when={multi()} else={<SingleLine fallback={fallback} hasTarget={() => target() !== undefined} />}>
              <View testID="composer-plan" class="flex-row flex-wrap items-center gap-1">
                <Text class="me-0.5 shrink-0 text-[12px] text-muted-foreground">预计分工</Text>
                <Each of={rows()} key={(r) => String(r.i)}>
                  {(row) => <StepChip step={() => row().step} arrow={() => row().arrow} />}
                </Each>
                <Text class="ms-1 shrink-0 text-[10.5px] text-faint">{parallel() ? "并行" : "顺次"}</Text>
                <If
                  when={approvals() > 0}
                  else={<Text class="shrink-0 text-[10.5px] font-medium text-done">无需批准</Text>}
                >
                  <Text class="shrink-0 text-[10.5px] font-medium text-approval">{`需 ${approvals()} 次批准`}</Text>
                </If>
              </View>
            </If>
          }
        >
          <SpecialLine />
        </If>

        <View class="flex-1" />

        <BaseButton
          testID="composer-target"
          accessibilityLabel="点名交给某位专员"
          onPress={() => pick.update((v) => !v)}
          class={`h-5 shrink-0 flex-row items-center gap-1 rounded-full px-1.5 transition-colors duration-150 active:scale-[0.96] motion-reduce:active:scale-100 ${
            pick() ? "bg-foreground/10" : "hover:bg-foreground/5 active:bg-foreground/10"
          }`}
        >
          <Icon name="hexagon" class="size-3 tint-muted-foreground" />
          <Text class="text-[10.5px] text-muted-foreground">{target() !== undefined ? "换人" : "点名"}</Text>
        </BaseButton>
      </View>

      <If when={raw()?.duplicateOf !== undefined}>
        <View testID="composer-dup" class="flex-row items-center gap-1.5">
          <Icon name="alert" class="size-3 shrink-0 tint-approval" />
          <Text class="min-w-0 flex-1 text-[12px] leading-snug text-approval">{`和正在跑的「${dupTitle()}」很像 · 可能重复开工`}</Text>
        </View>
      </If>

      <If when={pick()}>
        <View testID="composer-picker" class="flex-row flex-wrap gap-1.5">
          <Each of={bots()} key={(b) => b.id}>
            {(b) => (
              <BaseButton
                testID={`composer-pick-${b().id}`}
                onPress={() => {
                  setTargetBot(b().id);
                  pick.set(false);
                }}
                class={`h-6 flex-row items-center gap-1.5 rounded-full border px-2 transition-colors duration-150 active:scale-[0.97] motion-reduce:active:scale-100 ${
                  targetBotId() === b().id
                    ? "border-signal/60 bg-signal/10"
                    : "border-border bg-card hover:bg-accent active:bg-selected"
                }`}
              >
                <View class={`size-2 shrink-0 rounded-full ${HUE_DOT[b().hue] ?? HUE_DOT[1]}`} />
                <Text class="text-[12px] text-foreground">{b().name}</Text>
                <Text class="text-[10.5px] text-faint">{b().role}</Text>
              </BaseButton>
            )}
          </Each>
          <BaseButton
            testID="composer-pick-auto"
            onPress={() => {
              setTargetBot(null);
              pick.set(false);
            }}
            class="h-6 flex-row items-center rounded-full px-2 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
          >
            <Text class="text-[12px] text-muted-foreground">让小助自己分</Text>
          </BaseButton>
        </View>
      </If>
    </View>
  );
}

function SingleLine(props: { fallback: () => Bot | null; hasTarget: () => boolean }) {
  const bot = () => props.fallback();
  const enter = riseIn({ distance: 4, duration: 260 });
  // 预判的 bot 变了（“写周报”→“修 bug”）：这一行轻轻换一次字
  let lastId = "";
  effect(() => {
    const b = bot();
    const id = b?.id ?? "";
    if (id === lastId) return;
    lastId = id;
    if (!id) return;
    void enter.play({
      duration: 240,
      easing: SETTLE,
      keyframes: [
        { opacity: 0, translateY: 3 },
        { opacity: 1, translateY: 0 },
      ],
    });
  });
  return (
    <View class="flex-row items-center gap-1.5" style={enter.style}>
      <View class={`size-2 shrink-0 rounded-full ${HUE_DOT[bot()?.hue ?? 1] ?? HUE_DOT[1]}`} />
      <Text class="text-[12px] text-muted-foreground">
        {props.hasTarget() ? `按点名的来：${bot()?.name ?? ""}` : `大概交给 ${bot()?.name ?? ""}`}
      </Text>
      <If when={bot()?.acts === true}>
        <Text class="ms-1 text-[12px] font-medium text-approval">需批准</Text>
      </If>
      <Text class="truncate text-[10.5px] text-faint">{bot()?.role ?? ""}</Text>
    </View>
  );
}

/** 第一笔落下时，⏎ 键帽换成主色「派活」按钮：从 92% 弹到 100%（220ms，不弹跳） */
function SendButton(props: { sending: () => boolean; label: () => string; onPress: () => void }) {
  const pop = createMotion({
    enter: {
      duration: 220,
      keyframes: [
        { opacity: 0, scale: 0.92, translateY: 2, easing: SETTLE },
        { opacity: 1, scale: 1, translateY: 0 },
      ],
    },
  });
  return (
    <View style={pop.style}>
      <Button
        label={props.label()}
        onPress={props.onPress}
        disabled={props.sending()}
        size="sm"
      />
    </View>
  );
}

export function Composer() {
  const target = () => targetBotId();
  const hasDraft = () => draft().trim().length > 0;
  const sendLabel = () =>
    sending() ? "派活中…" : routePlan()?.intent === "rule" ? "记下" : routePlan()?.intent === "automate" ? "建自动化" : "派活";
  // 草稿或点名变了就重新向 /route 要一次分工预判（store 里 180ms 防抖 + 防旧结果回写）
  effect(() => {
    previewRouteSoon(draft(), target());
  });
  return (
    <View class="shrink-0 px-5 pb-3 pt-1">
      <View class="overflow-hidden rounded-[12px] border border-border bg-card shadow-sm transition-[border-color,box-shadow] duration-200 ease-out hover:border-foreground/15 focus-within:shadow-md">
        <View class="h-11 flex-row items-center gap-2.5 ps-3.5 pe-2">
          <Text
            class="shrink-0 text-[18px] font-semibold leading-none text-signal-ink"
            style={{ fontFamily: MONO }}
          >
            ›
          </Text>

          <Input
            ref={composerRef}
            testID="dispatch"
            value={draft()}
            onChange={({ value }) => draft.set(value)}
            onSubmit={() => {
              void dispatch();
            }}
            submitBehavior="submit"
            returnKeyType="send"
            placeholder="派一个活…"
            class="h-10 min-w-0 flex-1 bg-transparent px-0 text-[12px] text-foreground placeholder:text-faint"
          />

          <If when={hasDraft()} else={<Kbd label="⏎" class="me-1" />}>
            <SendButton sending={sending} label={sendLabel} onPress={() => void dispatch()} />
          </If>
        </View>

        <If when={hasDraft() || target() !== null}>
          <RouteBar />
        </If>
      </View>
    </View>
  );
}
