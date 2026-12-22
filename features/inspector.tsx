import { createMotion, effect, Scroll, signal, Text, View } from "nsh";
import type { ScrollRef } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { StatusBadge } from "../ui/badge";
import { Kbd } from "../ui/kbd";
import { MONO } from "../ui/type";
import { ProgressLine } from "../ui/progress";
import { detailSpec, springRise, waveDelay } from "../ui/motion";
import { TaskSession, FailureBlock, ModeSwitch, copied, copyText } from "./session";
import {
  approve,
  botById,
  botMood,
  detailMode,
  detailOpen,
  elapsed,
  formatClock,
  formatTokens,
  progressOf,
  reject,
  selectedTask,
  taskCode,
  type StepState,
  type Task,
} from "./store";

/**
 * 详情画布（v32「清风」）：白瓷浮板上的阅读与决策页。
 * 动线：任务归属与标题 → 四枚软色指标胶囊 + 青碧进度条 → 待你拍板（审批前置，最先看见）→ 步骤时间线 → 结果。
 */

type RailStep = { id: string; label: string; state: StepState; at: number | null; note: string | null; last: boolean };

const detailScroll = signal<ScrollRef>();

const STEP_LABEL: Record<StepState, string> = {
  pending: "待执行",
  running: "执行中",
  done: "完成",
  blocked: "等你批准",
  skipped: "已跳过",
  failed: "失败",
};

const STEP_TEXT: Record<StepState, string> = {
  pending: "text-faint",
  running: "text-signal-ink font-medium",
  done: "text-muted-foreground",
  blocked: "text-approval font-medium",
  skipped: "text-faint",
  failed: "text-failed",
};

function StepNode(props: { state: StepState }) {
  const s = props.state;
  return (
    <View class="w-7 shrink-0 items-center">
      <If
        when={s === "done"}
        else={
          <If
            when={s === "running"}
            else={
              <If
                when={s === "blocked"}
                else={
                  <If
                    when={s === "failed"}
                    else={<View class="mt-1.5 size-3.5 rounded-full border-[1.5px] border-border bg-card" />}
                  >
                    <View class="mt-[5px] size-4 items-center justify-center rounded-full bg-destructive/15">
                      <View class="size-2 rounded-full bg-destructive" />
                    </View>
                  </If>
                }
              >
                <View class="mt-[5px] size-4 items-center justify-center rounded-full bg-approval/20">
                  <View class="size-2 rounded-full bg-approval" />
                </View>
              </If>
            }
          >
            <View class="mt-[5px] size-4 items-center justify-center rounded-full bg-signal/20">
              <View class="size-2 rounded-full bg-signal animate-pulse" />
            </View>
          </If>
        }
      >
        <View class="mt-1 size-5 items-center justify-center rounded-full bg-signal/15">
          <Icon name="breeze-check" class="size-3 tint-signal-ink" />
        </View>
      </If>
    </View>
  );
}

function TimelineRow(props: { step: () => RailStep; index: number }) {
  const step = () => props.step();
  const state = () => step().state;
  const dim = () => state() === "pending" || state() === "skipped";
  const enter = springRise({ delay: waveDelay(props.index, 24), distance: 8 });
  return (
    <View class="flex-row items-start gap-2.5 py-2.5" style={enter.style}>
      <StepNode state={state()} />
      <View class="min-w-0 flex-1 gap-1 pt-0.5">
        <Text class={`text-body leading-5 ${dim() ? "text-muted-foreground" : "font-medium text-foreground"}`}>
          {step().label}
        </Text>
        <If when={step().note !== null}>
          <Text class="text-caption leading-4 text-muted-foreground" style={{ fontFamily: MONO }}>
            {step().note ?? ""}
          </Text>
        </If>
      </View>
      <View class="shrink-0 flex-row items-center gap-2.5 pt-1">
        <If when={step().at !== null}>
          <Text class="text-caption leading-4 tabular-nums text-faint" style={{ fontFamily: MONO }}>
            {formatClock(step().at ?? 0)}
          </Text>
        </If>
        <Text class={`w-12 text-end text-caption leading-4 ${STEP_TEXT[state()]}`}>{STEP_LABEL[state()]}</Text>
      </View>
    </View>
  );
}

function Spec(props: { label: string; value: string }) {
  return (
    <View class="min-w-0 flex-1 gap-1.5 rounded-2xl bg-secondary/50 px-3.5 py-3">
      <Text class="text-caption text-muted-foreground">{props.label}</Text>
      <Text class="truncate text-[18px] font-semibold leading-6 tracking-[-0.02em] tabular-nums text-foreground">
        {props.value}
      </Text>
    </View>
  );
}

function ApprovalCard(props: { task: () => Task }) {
  const task = () => props.task();
  const enter = springRise({ distance: 10 });
  return (
    <View
      class="gap-4 rounded-[20px] border border-approval/25 bg-approval/[0.07] p-5"
      style={enter.style}
    >
      <View class="flex-row items-center gap-2">
        <View class="size-7 items-center justify-center rounded-lg bg-approval/15">
          <Icon name="breeze-alert" class="size-4 tint-approval" />
        </View>
        <Text class="text-body font-semibold text-approval">需要你批准</Text>
        <View class="flex-1" />
        <Kbd label="⌘⏎" />
      </View>

      <Each of={task().pending} key={(a) => a.id}>
        {(approval) => (
          <View class="gap-2.5">
            <Text class="text-subhead font-semibold leading-snug text-foreground">{approval().action}</Text>
            <If when={approval().command === undefined && approval().detail.length > 0}>
              <Text class="text-small leading-relaxed text-muted-foreground">{approval().detail}</Text>
            </If>
            <If when={approval().command !== undefined}>
              <View class="gap-1.5 rounded-2xl bg-card/90 px-3.5 py-3 border border-border/50">
                <View class="flex-row items-start gap-2">
                  <Text class="shrink-0 text-small leading-5 text-signal-ink" style={{ fontFamily: MONO }}>
                    $
                  </Text>
                  <Text
                    class="min-w-0 flex-1 text-small leading-5 text-foreground"
                    style={{ fontFamily: MONO, numberOfLines: 3 }}
                  >
                    {approval().command ?? ""}
                  </Text>
                </View>
                <If when={(approval().cwd ?? "").length > 0}>
                  <View class="flex-row items-center gap-2">
                    <Text class="shrink-0 text-caption text-faint">cwd</Text>
                    <Text class="min-w-0 flex-1 truncate text-caption text-muted-foreground" style={{ fontFamily: MONO, numberOfLines: 1 }}>
                      {approval().cwd ?? ""}
                    </Text>
                  </View>
                </If>
              </View>
            </If>
          </View>
        )}
      </Each>

      <View class="flex-row items-center gap-2 pt-0.5">
        <Text class="min-w-0 flex-1 truncate text-caption text-muted-foreground">批准后继续执行挂起的那一步</Text>
        <Button label="拒绝" variant="secondary" size="sm" onPress={() => reject(task().id)} />
        <Button label="批准" size="sm" onPress={() => approve(task().id)} />
      </View>
    </View>
  );
}

function ResultSection(props: { task: () => Task; copied: () => boolean; onCopy: () => void }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const enter = springRise({ distance: 10 });
  return (
    <View
      class="gap-3 rounded-[20px] border border-signal/15 bg-accent/40 p-5"
      style={enter.style}
    >
      <View class="flex-row items-center">
        <View class="size-6 items-center justify-center rounded-lg bg-signal/10">
          <Icon name="breeze-check-circle" class="size-3.5 tint-signal-ink" />
        </View>
        <Text class="ms-2 flex-1 text-body font-semibold text-foreground">结果</Text>
        <Button
          testID="copy-result"
          label={props.copied() ? "已复制" : "复制"}
          variant="ghost"
          size="xs"
          onPress={props.onCopy}
        />
      </View>
      <Text class="text-[14px] leading-[1.85] text-foreground">{task().resultText ?? ""}</Text>
      <View class="flex-row items-center gap-2 border-t border-signal/10 pt-3">
        <Text class="min-w-0 flex-1 truncate text-caption text-muted-foreground">
          {`由 ${bot()?.name ?? "助手"} 生成 · ${formatClock(task().finishedAt ?? task().createdAt)}`}
        </Text>
        <Text class="shrink-0 text-caption tabular-nums text-faint">{`${formatTokens(task().tokens)} tokens`}</Text>
      </View>
    </View>
  );
}

export function TaskDetail(props: { task: () => Task }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const running = () => task().state === "running";
  const queued = () => task().state === "queued";
  const percent = () => progressOf(task());
  const steps = (): RailStep[] => {
    const list = task().steps;
    return list.map((s, i) => ({ id: s.id, label: s.label, state: s.state, at: s.at, note: s.note, last: i === list.length - 1 }));
  };
  const hasResult = () => task().resultText !== null && task().resultText !== "";

  const body = createMotion({ initial: { opacity: 0, translateY: 8 } });
  let lastId = "";
  effect(() => {
    const id = task().id;
    if (id === lastId) return;
    lastId = id;
    detailScroll()?.scrollTo({ y: 0, animated: false });
    void body.play(detailSpec());
  });

  return (
    <View class="min-h-0 flex-1 bg-card">
      <View class="h-14 shrink-0 flex-row items-center gap-2.5 px-6">
        <View
          testID="back-to-now"
          onPress={() => detailOpen.set(false)}
          class="h-8 flex-row items-center gap-1 rounded-full bg-secondary/60 px-2.5 transition-colors hover:bg-secondary active:scale-[0.96]"
        >
          <Icon name="breeze-chevron-left" class="size-3.5 tint-muted-foreground" />
          <Text class="text-small font-medium text-muted-foreground">返回</Text>
        </View>
        <Text class="shrink-0 rounded-full bg-secondary/50 px-2.5 py-0.5 text-caption tabular-nums text-muted-foreground" style={{ fontFamily: MONO }}>
          {taskCode(task().id)}
        </Text>
        <Text class="min-w-0 flex-1 truncate text-caption tabular-nums text-faint">
          {`${formatClock(task().createdAt)} 创建`}
        </Text>
        <ModeSwitch />
      </View>

      <Scroll testID="detail-scroll" ref={detailScroll} class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="px-8 pb-16 pt-4" style={body.style}>
          <View class="max-w-[700px]">
            <If when={detailMode() === "doc"}>
              <View class="gap-6">
                <View>
                  <View class="flex-row items-center gap-2.5">
                    <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} name={bot()?.name} size="sm" />
                    <Text class="shrink-0 text-small font-semibold text-foreground">{bot()?.name}</Text>
                    <Text class="truncate text-small text-muted-foreground">{bot()?.role}</Text>
                    <View class="flex-1" />
                    <StatusBadge state={task().state} pulse={running()} />
                  </View>

                  <Text
                    class="mt-3 text-[25px] font-semibold leading-[1.3] tracking-[-0.02em] text-foreground"
                    style={{ numberOfLines: 3 }}
                  >
                    {task().title}
                  </Text>

                  <View class="mt-5 flex-row items-stretch gap-2.5">
                    <Spec label="用时" value={elapsed(task())} />
                    <Spec label="进度" value={task().steps.length > 0 ? `${percent()}%` : "—"} />
                    <Spec label="Tokens" value={formatTokens(task().tokens)} />
                    <Spec label="费用" value={task().cost > 0 ? `$${task().cost.toFixed(5)}` : "—"} />
                  </View>
                  <If when={task().steps.length > 0}>
                    <View class="mt-3 px-0.5">
                      <ProgressLine percent={percent} live={() => running() || queued()} />
                    </View>
                  </If>
                </View>

                {/* 审批前置：最需要用户拍板的事放在指标带正下方、步骤上方 */}
                <If when={task().state === "needs_approval"}>
                  <ApprovalCard task={task} />
                </If>

                <If when={task().state === "failed"}>
                  <FailureBlock task={task} />
                </If>

                <If when={task().steps.length > 0}>
                  <View>
                    <View class="mb-1.5 flex-row items-center gap-2">
                      <Text class="text-body font-semibold text-foreground">步骤</Text>
                      <Text class="rounded-full bg-secondary px-2 py-0.5 text-caption tabular-nums text-muted-foreground">{task().steps.length}</Text>
                    </View>
                    <Each of={steps()} key={(s) => s.id}>
                      {(step, index) => <TimelineRow step={step} index={index()} />}
                    </Each>
                  </View>
                </If>

                <If when={hasResult()}>
                  <ResultSection task={task} copied={copied} onCopy={() => copyText(task().resultText ?? "")} />
                </If>
              </View>
            </If>

            <If when={detailMode() === "session"}>
              <TaskSession task={task} />
            </If>
          </View>
        </View>
      </Scroll>
    </View>
  );
}

function KeyHint(props: { keys: string; label: string }) {
  return (
    <View class="flex-row items-center gap-1.5 rounded-full bg-secondary/60 px-2.5 py-1">
      <Kbd label={props.keys} />
      <Text class="text-small text-muted-foreground">{props.label}</Text>
    </View>
  );
}

function EmptyInspector() {
  const enter = springRise({ distance: 8 });
  return (
    <View class="flex-1 items-center justify-center px-10" style={enter.style}>
      <View class="w-full max-w-[380px] items-center rounded-[24px] bg-secondary/30 px-8 py-10">
        <View class="size-12 items-center justify-center rounded-2xl bg-accent">
          <Icon name="breeze-spark" class="size-6 tint-signal-ink" />
        </View>
        <Text class="mt-4 text-title font-semibold tracking-[-0.02em] text-foreground">挑一件事细看</Text>
        <Text class="mt-2 text-center text-small leading-relaxed text-muted-foreground">
          点左边任意一条任务，这里会摊开它的步骤、审批与最终结果。
        </Text>
        <View class="mt-6 flex-row items-center gap-2">
          <KeyHint keys="⌘K" label="命令" />
          <KeyHint keys="⌘F" label="搜索" />
          <KeyHint keys="⌘⏎" label="批准" />
        </View>
      </View>
    </View>
  );
}

export function Inspector() {
  return (
    <View class="min-w-0 flex-1 bg-card">
      <If when={selectedTask()} else={<EmptyInspector />}>
        {(task) => <TaskDetail task={task} />}
      </If>
    </View>
  );
}
