import { createMotion, effect, signal, Text, View } from "nsh";
import { Button as BaseButton, Collapsible, Input } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { SPRING } from "../ui/motion";
import {
  botById,
  bots,
  codeCwd,
  codeEngine,
  codeMode,
  codeOptionsOpen,
  codeSummaryLabel,
  composerRef,
  currentDeliberateSeatIds,
  dispatchError,
  deliberateBotIds,
  deliberateMode,
  dispatch,
  draft,
  previewRouteSoon,
  projectOptions,
  resetDeliberateSeats,
  toggleCodeOptions,
  toggleDeliberateSeat,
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
 * 派活盒（v32「清风」）：白瓷浮板顶部的柔雾输入槽，回车或点青碧按钮派出。
 * 有草稿或点名时，下方的 RouteBar 用原生 Collapsible reveal 弹簧展开：
 * 展示「大概交给 X / 预计分工 / 记成长期规矩 / 定时自动化」，以及点名胶囊与专员选择。
 */

function SpecialLine() {
  const plan = () => routePlan();
  const isRule = () => plan()?.intent === "rule";
  return (
    <View testID="composer-special" class="min-w-0 flex-1 gap-0.5 pr-2">
      <Text class="text-small font-medium leading-snug text-foreground">
        {isRule() ? `记成 ${plan()?.rule?.name ?? "专员"} 的长期规矩` : `定时自动化 · ${plan()?.automation?.human ?? ""}`}
      </Text>
      <Text class="text-caption leading-snug text-muted-foreground">
        {isRule() ? "以后每次开工都带上" : `${plan()?.automation?.task ?? ""} · 到点自己开工`}
      </Text>
    </View>
  );
}

function StepChip(props: { step: () => RouteStepDto; arrow: () => boolean }) {
  return (
    <View class="flex-row items-center gap-1.5">
      <View class="h-6 flex-row items-center gap-1 rounded-full border border-border/60 bg-card px-2">
        <Text class="text-small font-medium leading-4 text-foreground">{props.step().name}</Text>
        <If when={props.step().needsApproval}>
          <View class="size-1.5 rounded-full bg-approval" />
        </If>
      </View>
      <If when={props.arrow()}>
        <Text class="text-caption text-muted-foreground">→</Text>
      </If>
    </View>
  );
}

function SeatPicker() {
  const warn = signal("");
  let warnTimer: ReturnType<typeof setTimeout> | null = null;
  const textBots = () => bots().filter((b) => b.id !== "assistant" && b.kind !== "ops" && b.kind !== "code");
  const rows = () => {
    const cur = currentDeliberateSeatIds();
    return textBots().map((b, i) => ({ b, i, on: cur.includes(b.id) }));
  };
  const count = () => currentDeliberateSeatIds().length;
  return (
    <View testID="composer-deliberate-seats" class="gap-2 rounded-xl border border-border/70 bg-card/80 p-2.5">
      <View class="flex-row items-center gap-2">
        <Text class="min-w-0 flex-1 text-caption text-muted-foreground">{`勾选上桌专员（2–5 位 · 已选 ${count()} 位）`}</Text>
        <If when={deliberateBotIds() !== null}>
          <BaseButton
            testID="composer-deliberate-seats-reset"
            onPress={resetDeliberateSeats}
            class="h-5 rounded-md px-1.5 transition-colors hover:bg-secondary"
          >
            <Text class="text-caption font-medium text-signal-ink">默认三席</Text>
          </BaseButton>
        </If>
      </View>
      <View class="flex-row flex-wrap gap-1.5">
        <Each of={rows()} key={(r) => r.b.id}>
          {(r) => (
            <BaseButton
              testID={`composer-seat-${r().b.id}`}
              onPress={() => {
                const msg = toggleDeliberateSeat(r().b.id);
                warn.set(msg);
                if (warnTimer) clearTimeout(warnTimer);
                if (msg) warnTimer = setTimeout(() => warn.set(""), 2200);
              }}
              class={`h-7 flex-row items-center gap-1.5 rounded-full border px-2.5 transition-colors duration-150 ${
                r().on ? "border-primary/35 bg-accent" : "border-border/70 bg-background/60"
              }`}
            >
              <View class={`size-1.5 rounded-full ${r().on ? "bg-primary" : "bg-faint/40"}`} />
              <Text class={`text-small ${r().on ? "font-medium text-foreground" : "text-muted-foreground"}`}>{r().b.name}</Text>
            </BaseButton>
          )}
        </Each>
      </View>
      <If when={warn() !== ""}>
        <Text class="text-caption font-medium text-approval">{warn()}</Text>
      </If>
      <Text class="text-caption leading-snug text-faint">
        小操、小码要动本机或改代码、过审批闸，不上纯文本圆桌。自选席位在后续圆桌保持，可点「默认三席」复位。
      </Text>
    </View>
  );
}

function RouteBar() {
  const pick = signal(false);
  const seatsOpen = signal(false);
  const target = () => {
    const id = targetBotId();
    return id ? botById(id) : undefined;
  };
  const raw = () => routePlan();
  const special = () => raw()?.intent === "rule" || raw()?.intent === "automate";
  const isDelib = () => !special() && (deliberateMode() || raw()?.intent === "deliberate");
  const dupTitle = () => raw()?.duplicateOf?.title ?? "";
  const plan = () => routePlanActive();
  const steps = () => plan()?.steps ?? [];
  const multi = () => steps().length > 1;
  const parallel = () => plan()?.intent === "swarm";
  const approvals = () => plan()?.approvals ?? 0;
  const fallback = (): Bot | null => routePreview();
  const rows = () => {
    const list = steps();
    if (list.length === 0 && isDelib()) {
      return currentDeliberateSeatIds().map((id, i) => ({
        step: { botId: id, name: botById(id)?.name ?? id, role: "", action: "", needsApproval: false },
        i,
        arrow: false,
      }));
    }
    return list.map((s, i) => ({ step: s, i, arrow: i < list.length - 1 }));
  };

  return (
    <View class="mt-2.5 gap-2 border-t border-border/70 pt-2.5">
      <View class="flex-row flex-wrap items-center gap-x-2 gap-y-1.5">
        <If when={target() !== undefined}>
          <View
            testID="composer-target-chip"
            class="h-6 shrink-0 flex-row items-center gap-1 rounded-md bg-secondary ps-2.5 pe-1"
          >
            <Text class="text-small font-medium text-foreground">{`点名交给 ${target()?.name ?? ""}`}</Text>
            <BaseButton
              testID="composer-target-clear"
              accessibilityLabel="取消点名"
              onPress={() => setTargetBot(null)}
              class="size-4 shrink-0 items-center justify-center rounded-md hover:bg-foreground/10"
            >
              <Icon name="breeze-x" class="size-3 tint-muted-foreground" />
            </BaseButton>
          </View>
        </If>

        <If
          when={special()}
          else={
            <If
              when={multi() || isDelib()}
              else={<SingleLine fallback={fallback} hasTarget={() => target() !== undefined} />}
            >
              <View testID="composer-plan" class="flex-row flex-wrap items-center gap-1">
                <Text class="me-0.5 shrink-0 text-small text-muted-foreground">{isDelib() ? "圆桌" : "预计分工"}</Text>
                <Each of={rows()} key={(r) => String(r.i)}>
                  {(row) => (
                    <StepChip step={() => row().step} arrow={() => !isDelib() && row().arrow} />
                  )}
                </Each>
                <Text class="ms-1 shrink-0 text-caption text-muted-foreground">
                  {isDelib() ? "交锋后小助定稿" : parallel() ? "并行" : "顺次"}
                </Text>
                <If
                  when={approvals() > 0}
                  else={<Text class="ms-1 shrink-0 text-caption font-medium text-done">无需批准</Text>}
                >
                  <Text class="ms-1 shrink-0 text-caption font-medium text-approval">{`需 ${approvals()} 次批准`}</Text>
                </If>
              </View>
            </If>
          }
        >
          <SpecialLine />
        </If>

        <View class="flex-1" />

        <If when={isDelib()}>
          <BaseButton
            testID="composer-deliberate-seats-toggle"
            accessibilityLabel="选择圆桌席位"
            onPress={() => seatsOpen.update((v) => !v)}
            class={`h-6 shrink-0 flex-row items-center rounded-full px-2 transition-colors duration-150 ${
              seatsOpen() || deliberateBotIds() !== null ? "bg-accent" : "hover:bg-card/80"
            }`}
          >
            <Text class="text-caption font-medium text-muted-foreground">
              {deliberateBotIds() !== null ? `已选 ${currentDeliberateSeatIds().length} 席` : "选席位"}
            </Text>
          </BaseButton>
        </If>

        <BaseButton
          testID="composer-target"
          accessibilityLabel="点名交给某位专员"
          onPress={() => pick.update((v) => !v)}
          class={`h-6 shrink-0 flex-row items-center rounded-full px-2 transition-colors duration-150 ${
            pick() ? "bg-accent" : "hover:bg-card/80"
          }`}
        >
          <Text class="text-caption font-medium text-muted-foreground">{target() !== undefined ? "换人" : "点名"}</Text>
        </BaseButton>
      </View>

      <If when={raw()?.duplicateOf !== undefined}>
        <View testID="composer-dup" class="flex-row items-center gap-1.5 px-0.5">
          <View class="size-1.5 shrink-0 rounded-full bg-approval" />
          <Text class="min-w-0 flex-1 text-small leading-snug text-approval">{`和正在跑的「${dupTitle()}」很像 · 可能重复开工`}</Text>
        </View>
      </If>

      <If when={pick()}>
        <View testID="composer-picker" class="flex-row flex-wrap gap-1.5 pt-0.5">
          <Each of={bots()} key={(b) => b.id}>
            {(b) => (
              <BaseButton
                testID={`composer-pick-${b().id}`}
                onPress={() => {
                  setTargetBot(b().id);
                  pick.set(false);
                }}
                class={`h-7 flex-row items-center rounded-full px-2.5 transition-all ${
                  targetBotId() === b().id
                    ? "bg-primary"
                    : "border border-border/70 bg-card hover:bg-accent/50"
                }`}
              >
                <Text class={`text-small ${targetBotId() === b().id ? "font-medium text-primary-foreground" : "text-foreground"}`}>
                  {b().name}
                </Text>
              </BaseButton>
            )}
          </Each>
          <BaseButton
            testID="composer-pick-auto"
            onPress={() => {
              setTargetBot(null);
              pick.set(false);
            }}
            class="h-7 flex-row items-center rounded-full px-2 transition-colors duration-150 hover:bg-card/80"
          >
            <Text class="text-small text-muted-foreground">让小助自己分</Text>
          </BaseButton>
        </View>
      </If>

      <If when={seatsOpen() && isDelib()}>
        <SeatPicker />
      </If>
    </View>
  );
}


function SingleLine(props: { fallback: () => Bot | null; hasTarget: () => boolean }) {
  const bot = () => props.fallback();
  const enter = createMotion({});
  let lastId = "";
  effect(() => {
    const b = bot();
    const id = b?.id ?? "";
    if (id === lastId) return;
    lastId = id;
    if (!id) return;
    void enter.play({
      spring: SPRING.snappy,
      keyframes: [
        { opacity: 0.4, translateY: 3 },
        { opacity: 1, translateY: 0 },
      ],
    });
  });
  return (
    <View class="flex-row items-center gap-1.5" style={enter.style}>
      <Text class="text-small text-muted-foreground">
        {props.hasTarget() ? `按点名的来：${bot()?.name ?? ""}` : `大概交给 ${bot()?.name ?? ""}`}
      </Text>
      <If when={bot()?.acts === true}>
        <Text class="ms-1 text-small font-medium text-approval">需批准</Text>
      </If>
      <Text class="truncate text-caption text-faint">{bot()?.role ?? ""}</Text>
    </View>
  );
}

function SendButton(props: { sending: () => boolean; label: () => string; onPress: () => void }) {
  const pop = createMotion({
    enter: {
      spring: SPRING.snappy,
      keyframes: [
        { opacity: 0, scale: 0.86 },
        { opacity: 1, scale: 1 },
      ],
    },
  });
  return (
    <View style={pop.style}>
      <Button label={props.label()} onPress={props.onPress} disabled={props.sending()} size="sm" class="h-8 rounded-xl px-3" />
    </View>
  );
}

const ENGINES: { id: string; label: string }[] = [
  { id: "auto", label: "自动" },
  { id: "claude", label: "Claude" },
  { id: "codex", label: "Codex" },
  { id: "kimi", label: "Kimi" },
  { id: "deepseek", label: "DeepSeek" },
];

function CodeOptionsPanel() {
  return (
    <View testID="code-options-panel" class="mt-2 gap-2.5 rounded-xl border border-border/70 bg-card/90 p-3">
      <View class="flex-row flex-wrap items-center gap-1.5">
        <Text class="w-9 shrink-0 text-caption text-muted-foreground">引擎</Text>
        <Each of={ENGINES} key={(e) => e.id}>
          {(e) => (
            <BaseButton
              testID={`code-engine-${e().id}`}
              onPress={() => codeEngine.set(e().id)}
              class={`h-6 flex-row items-center rounded-full px-2.5 transition-colors ${
                codeEngine() === e().id ? "bg-primary" : "border border-border/60 bg-secondary/40 hover:bg-secondary"
              }`}
            >
              <Text class={`text-caption font-medium ${codeEngine() === e().id ? "text-primary-foreground" : "text-muted-foreground"}`}>{e().label}</Text>
            </BaseButton>
          )}
        </Each>
      </View>
      <View class="flex-row flex-wrap items-center gap-1.5">
        <Text class="w-9 shrink-0 text-caption text-muted-foreground">模式</Text>
        <Each of={[{ id: "edit", label: "直接改" }, { id: "plan", label: "只读方案" }]} key={(m) => m.id}>
          {(m) => (
            <BaseButton
              testID={`code-mode-${m().id}`}
              onPress={() => codeMode.set(m().id)}
              class={`h-6 flex-row items-center rounded-full px-2.5 transition-colors ${
                codeMode() === m().id ? "bg-primary" : "border border-border/60 bg-secondary/40 hover:bg-secondary"
              }`}
            >
              <Text class={`text-caption font-medium ${codeMode() === m().id ? "text-primary-foreground" : "text-muted-foreground"}`}>{m().label}</Text>
            </BaseButton>
          )}
        </Each>
      </View>
      <If when={projectOptions().length > 0}>
        <View class="flex-row flex-wrap items-center gap-1.5">
          <Text class="w-9 shrink-0 text-caption text-muted-foreground">目录</Text>
          <BaseButton
            testID="code-cwd-auto"
            onPress={() => codeCwd.set("")}
            class={`h-6 flex-row items-center rounded-full px-2.5 transition-colors ${
              codeCwd() === "" ? "bg-primary" : "border border-border/60 bg-secondary/40 hover:bg-secondary"
            }`}
          >
            <Text class={`text-caption font-medium ${codeCwd() === "" ? "text-primary-foreground" : "text-muted-foreground"}`}>自动选目录</Text>
          </BaseButton>
          <Each of={projectOptions().slice(0, 6)} key={(p) => p.path}>
            {(p, i) => (
              <BaseButton
                testID={`code-cwd-${i()}`}
                onPress={() => codeCwd.set(p().path)}
                class={`h-6 max-w-[160px] flex-row items-center rounded-full px-2.5 transition-colors ${
                  codeCwd() === p().path ? "bg-primary" : "border border-border/60 bg-secondary/40 hover:bg-secondary"
                }`}
              >
                <Text class={`truncate text-caption font-medium ${codeCwd() === p().path ? "text-primary-foreground" : "text-muted-foreground"}`}>{p().name}</Text>
              </BaseButton>
            )}
          </Each>
        </View>
      </If>
      <Text class="text-caption leading-snug text-faint">
        编程参数只对编程类任务生效；不选择时保持默认，由小助按项目与审批放权决定。
      </Text>
    </View>
  );
}

export function Composer() {
  const target = () => targetBotId();
  const hasDraft = () => draft().trim().length > 0;
  const open = () => hasDraft() || target() !== null || deliberateMode();
  // 规矩 / 定时优先于圆桌开关：后端 /dispatch 同样先判规矩与自动化，按钮文案必须与真实去向一致
  const sendLabel = () =>
    sending()
      ? "派活中…"
      : routePlan()?.intent === "rule"
        ? "记下"
        : routePlan()?.intent === "automate"
          ? "建自动化"
          : deliberateMode() || routePlan()?.intent === "deliberate"
            ? "开圆桌"
            : "派活";
  effect(() => {
    previewRouteSoon(draft(), target());
  });
  return (
    <View class="shrink-0 px-4 pb-3 pt-3.5">
      <If when={dispatchError() !== null}>
        <View class="mb-2 rounded-lg bg-destructive/10 px-3 py-2">
          <Text testID="dispatch-error" class="text-small leading-snug text-destructive">{dispatchError() ?? ""}</Text>
        </View>
      </If>
      <View class="flex-row items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-1.5 transition-colors duration-150 focus-within:border-signal/45 focus-within:bg-card">
        <Input
          ref={composerRef}
          testID="dispatch"
          value={draft()}
          onChange={({ value }) => {
            draft.set(value);
            if (dispatchError() !== null) dispatchError.set(null);
          }}
          onSubmit={() => {
            void dispatch();
          }}
          submitBehavior="submit"
          returnKeyType="send"
          placeholder={deliberateMode() ? "抛出想争论清楚的议题…" : "说一句话，交给你的团队…"}
          class="h-9 min-w-0 flex-1 bg-transparent px-0 text-body text-foreground placeholder:text-faint"
        />
        <BaseButton
          testID="composer-deliberate"
          accessibilityLabel="圆桌探讨开关"
          onPress={() => {
            const next = !deliberateMode();
            deliberateMode.set(next);
            previewRouteSoon(draft(), targetBotId());
          }}
          class={`h-7 shrink-0 flex-row items-center gap-1 rounded-full px-2.5 transition-colors duration-150 ${
            deliberateMode() ? "bg-primary" : "bg-secondary/60 hover:bg-secondary"
          }`}
        >
          <Icon name="sparkles" class={`size-3 ${deliberateMode() ? "tint-primary-foreground" : "tint-muted-foreground"}`} />
          <Text class={`text-caption font-medium ${deliberateMode() ? "text-primary-foreground" : "text-muted-foreground"}`}>
            圆桌
          </Text>
        </BaseButton>
        <BaseButton
          testID="code-options-toggle"
          accessibilityLabel="编程选项"
          onPress={toggleCodeOptions}
          class={`h-7 shrink-0 flex-row items-center gap-1 rounded-full px-2 transition-colors duration-150 ${
            codeOptionsOpen() || codeSummaryLabel() !== null ? "bg-accent" : "hover:bg-secondary/80"
          }`}
        >
          <Text class="text-caption font-medium text-muted-foreground">选项</Text>
          <If when={codeSummaryLabel() !== null}>
            <View class="size-1.5 rounded-full bg-signal" />
          </If>
        </BaseButton>
        <If when={hasDraft()} else={<Kbd label="↵" />}>
          <SendButton sending={sending} label={sendLabel} onPress={() => void dispatch()} />
        </If>
      </View>

      <Collapsible
        open={open()}
        reveal
        revealSpring={{ stiffness: 320, damping: 30 }}
        content={<RouteBar />}
      />
      <Collapsible
        open={codeOptionsOpen()}
        reveal
        revealSpring={{ stiffness: 320, damping: 30 }}
        content={<CodeOptionsPanel />}
      />
    </View>
  );
}
