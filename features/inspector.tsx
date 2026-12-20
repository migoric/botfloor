import { Scroll, Text, View } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { StatusBadge } from "../ui/badge";
import { Kbd } from "../ui/kbd";
import { Icon, type IconName } from "../ui/icon";
import {
  approve,
  botById,
  botMood,
  elapsed,
  formatTokens,
  progressOf,
  reject,
  selectedTask,
  type StepState,
  type Task,
} from "./store";

/**
 * 详情：一条阅读栏，靠字号、留白和抬起的卡片分层。
 * 顺序：谁在干 → 任务名（21pt）→ 三格统计条（用时 / Tokens / 费用）+ 进度 → 步骤时间线
 * → 需要你批准（琥珀面，唯一的强决定）→ 结果 / 失败原因（白卡片）。
 * 所有内容来自 superdesk 真实的 record，不演。
 */

type RailStep = { id: string; label: string; state: StepState; last: boolean };

const STEP_LABEL: Record<StepState, string> = {
  pending: "待执行",
  running: "执行中",
  done: "完成",
  blocked: "等你批准",
  skipped: "已跳过",
  failed: "失败",
};

const STEP_ICON: Record<StepState, IconName> = {
  pending: "circle",
  running: "activity",
  done: "check-circle",
  blocked: "alert",
  skipped: "minus-circle",
  failed: "circle-x",
};

const STEP_TINT: Record<StepState, string> = {
  pending: "tint-faint",
  running: "tint-running",
  done: "tint-faint",
  blocked: "tint-approval",
  skipped: "tint-faint",
  failed: "tint-failed",
};

const STEP_TEXT: Record<StepState, string> = {
  pending: "text-faint",
  running: "text-running",
  done: "text-faint",
  blocked: "text-approval",
  skipped: "text-faint",
  failed: "text-failed",
};

const EYEBROW = "text-[11px] font-semibold tracking-[0.08em]";

function TimelineRow(props: { step: () => RailStep }) {
  const step = () => props.step();
  const state = () => step().state;
  const dim = () => state() === "pending" || state() === "skipped";
  const strong = () => state() === "running" || state() === "blocked" || state() === "failed";
  return (
    <View class="flex-row gap-2.5">
      <View class="w-4 shrink-0 flex-col items-center">
        <Icon
          name={STEP_ICON[state()]}
          class={`size-4 ${STEP_TINT[state()]} ${state() === "running" ? "animate-pulse" : ""}`}
        />
        <If when={!step().last}>
          <View class="my-1 w-px flex-1 bg-border" />
        </If>
      </View>
      <View class={`min-w-0 flex-1 flex-row items-start justify-between gap-2 ${step().last ? "pb-0.5" : "pb-4"}`}>
        <Text
          class={`min-w-0 flex-1 text-[13px] leading-5 ${
            dim() ? "text-muted-foreground" : strong() ? "font-medium text-foreground" : "text-foreground"
          }`}
        >
          {step().label}
        </Text>
        <Text class={`shrink-0 text-[11px] leading-5 ${STEP_TEXT[state()]}`}>{STEP_LABEL[state()]}</Text>
      </View>
    </View>
  );
}

function Stat(props: { label: string; value: string }) {
  return (
    <View class="flex-1 gap-1 p-3">
      <Text class="text-[10px] font-medium leading-none text-muted-foreground">{props.label}</Text>
      <Text class="text-[14px] font-semibold leading-none tabular-nums text-foreground">{props.value}</Text>
    </View>
  );
}

function Divider() {
  return <View class="w-px shrink-0 bg-border" />;
}

export function TaskDetail(props: { task: () => Task }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const running = () => task().state === "running";
  const percent = () => progressOf(task());
  const steps = (): RailStep[] => {
    const list = task().steps;
    return list.map((s, i) => ({ id: s.id, label: s.label, state: s.state, last: i === list.length - 1 }));
  };
  const cost = () => (task().cost > 0 ? `$${task().cost.toFixed(5)}` : "—");

  return (
    <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
      <View class="gap-5 p-6 pb-10">
        <View class="flex-row items-center gap-2.5">
          <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} size="md" />
          <View class="min-w-0 flex-1 flex-col gap-1">
            <Text class="truncate text-[13px] font-semibold leading-none text-foreground">{bot()?.name}</Text>
            <Text class="truncate text-[11px] leading-none text-muted-foreground">{bot()?.role}</Text>
          </View>
          <StatusBadge state={task().state} pulse={running()} />
        </View>

        <Text class="text-[21px] font-semibold leading-[1.35] tracking-[-0.015em] text-foreground" style={{ numberOfLines: 3 }}>
          {task().title}
        </Text>

        <View class="gap-2.5">
          <View class="flex-row overflow-hidden rounded-xl border border-border bg-card">
            <Stat label="用时" value={elapsed(task())} />
            <Divider />
            <Stat label="Tokens" value={formatTokens(task().tokens)} />
            <Divider />
            <Stat label="费用" value={cost()} />
          </View>
          <If when={task().steps.length > 0}>
            <View class="flex-row items-center gap-3">
              <View class="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                <View
                  class="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out"
                  style={{ scale: [percent() / 100, 1] }}
                />
              </View>
              <Text class="shrink-0 text-[11px] tabular-nums text-muted-foreground">{`${percent()}%`}</Text>
            </View>
          </If>
        </View>

        <If when={task().steps.length > 0}>
          <View class="gap-2">
            <Text class={`${EYEBROW} text-faint`}>执行步骤</Text>
            <View class="pt-1">
              <Each of={steps()} key={(s) => s.id}>
                {(step) => <TimelineRow step={step} />}
              </Each>
            </View>
          </View>
        </If>

        <If when={task().state === "needs_approval"}>
          <View class="gap-3 rounded-xl border border-approval/40 bg-approval/10 p-4">
            <View class="flex-row items-center gap-1.5">
              <Icon name="alert" class="size-3.5 tint-approval" />
              <Text class="text-[12px] font-semibold text-foreground">需要你批准</Text>
            </View>
            <Each of={task().pending} key={(a) => a.id}>
              {(approval) => (
                <View class="gap-1">
                  <Text class="text-[14px] font-medium leading-snug text-foreground">{approval().action}</Text>
                  <If when={approval().detail.length > 0}>
                    <Text class="text-[12px] leading-relaxed text-muted-foreground">{approval().detail}</Text>
                  </If>
                </View>
              )}
            </Each>
            <View class="flex-row gap-2 pt-0.5">
              <Button label="批准" size="lg" onPress={() => approve(task().id)} class="flex-1" />
              <Button label="拒绝" variant="secondary" size="lg" onPress={() => reject(task().id)} class="flex-1" />
            </View>
            <View class="flex-row items-center gap-3">
              <Text class="min-w-0 flex-1 text-[11px] leading-relaxed text-muted-foreground">
                批准后 superdesk 会继续执行挂起的那一步
              </Text>
              <Kbd label="⌘⏎" />
            </View>
          </View>
        </If>

        <If when={task().resultText !== null && task().resultText !== ""}>
          <View class="gap-2">
            <Text class={`${EYEBROW} text-faint`}>结果</Text>
            <View class="rounded-xl border border-border bg-card p-4">
              <Text class="text-[13px] leading-[1.75] text-foreground">{task().resultText ?? ""}</Text>
            </View>
          </View>
        </If>

        <If when={task().state === "failed"}>
          <View class="gap-2">
            <Text class={`${EYEBROW} text-destructive`}>失败原因</Text>
            <View class="flex-row items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
              <Icon name="circle-x" class="mt-0.5 size-4 shrink-0 tint-failed" />
              <Text class="min-w-0 flex-1 text-[13px] leading-[1.7] text-foreground">{task().error}</Text>
            </View>
          </View>
        </If>
      </View>
    </Scroll>
  );
}

function KeyHint(props: { keys: string; label: string }) {
  return (
    <View class="flex-row items-center gap-1.5">
      <Kbd label={props.keys} />
      <Text class="text-[11px] text-muted-foreground">{props.label}</Text>
    </View>
  );
}

function EmptyInspector() {
  return (
    <View class="flex-1 items-center justify-center gap-5 p-8">
      <View class="size-12 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
        <Icon name="sparkles" class="size-5 tint-primary" />
      </View>
      <View class="items-center gap-1.5">
        <Text class="text-[14px] font-semibold text-foreground">还没有选中任务</Text>
        <Text class="text-center text-[12px] leading-relaxed text-muted-foreground">
          从左边挑一条看步骤和结果，或者直接派一个新活
        </Text>
      </View>
      <View class="flex-row items-center gap-4">
        <KeyHint keys="⌘K" label="派活" />
        <KeyHint keys="⌘F" label="搜索" />
        <KeyHint keys="⌘⏎" label="批准" />
      </View>
    </View>
  );
}

export function Inspector() {
  return (
    <View class="min-w-0 flex-1">
      <If when={selectedTask()} else={<EmptyInspector />}>
        {(task) => <TaskDetail task={task} />}
      </If>
    </View>
  );
}
