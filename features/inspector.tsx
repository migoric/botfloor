import { createMotion, effect, Scroll, signal, Text, View } from "nsh";
import type { ScrollRef } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { StatusBadge } from "../ui/badge";
import { Kbd } from "../ui/kbd";
import { Icon } from "../ui/icon";
import { MONO } from "../ui/type";
import { ProgressLine } from "../ui/progress";
import { detailSpec, enterSpec, riseIn, waveDelay } from "../ui/motion";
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
 * 详情（v19）：一页阅读版式的文档，不是仪表盘（也可以切到「会话」读多 agent 的对话流）。
 * 顶部文档条（BF-1CC4 短号 + 创建时间 + 文档/会话滑块）对齐列表列头 → 谁在干 → 26pt 紧排大标题
 * → 白卡的规格带（四格数字，格间压细线；底边一条信号橙进度线，进行中时线里有一道柔光来回扫）
 * → 带时间与等宽小注的活动时间线（执行中的点有呼吸圈）→ 带命令行预览的审批卡（金色左轨呼吸）
 * → 结果白卡（可复制 + 落款）或失败原因（/login 指引 + 再派一次）。
 * 换任务时整页上浮换字、滚动回顶部；审批卡 / 结果卡 / 失败区各自挂载时入场。所有内容来自真实 record。
 */

type RailStep = { id: string; label: string; state: StepState; at: number | null; note: string | null; last: boolean };

/** 详情滚动容器：换任务时回到顶部 */
const detailScroll = signal<ScrollRef>();

const STEP_LABEL: Record<StepState, string> = {
  pending: "待执行",
  running: "执行中",
  done: "完成",
  blocked: "等你批准",
  skipped: "已跳过",
  failed: "失败",
};

const STEP_DOT: Record<StepState, string> = {
  pending: "border border-faint bg-transparent",
  running: "bg-running",
  done: "bg-done",
  blocked: "bg-approval",
  skipped: "bg-faint",
  failed: "bg-failed",
};

const STEP_TEXT: Record<StepState, string> = {
  pending: "text-faint",
  running: "text-running",
  done: "text-muted-foreground",
  blocked: "text-approval font-medium",
  skipped: "text-faint",
  failed: "text-failed",
};

function TimelineRow(props: { step: () => RailStep; index: number }) {
  const step = () => props.step();
  const state = () => step().state;
  const dim = () => state() === "pending" || state() === "skipped";
  const strong = () => state() === "running" || state() === "blocked" || state() === "failed";
  const enter = createMotion({ enter: enterSpec(waveDelay(props.index, 28), 5, 340) });
  return (
    <View class="flex-row gap-3" style={enter.style}>
      <View class="w-2 shrink-0 flex-col items-center">
        {/* 10pt 的圆点位：普通状态是 6pt 色点居中；执行中带一圈 animate-ping；等你批准是琥珀双层环 */}
        <View class="relative mt-[5px] size-2.5 shrink-0 items-center justify-center">
          <If when={state() === "running"}>
            <View class="absolute size-2.5 rounded-full bg-running/45 animate-ping" />
          </If>
          <If
            when={state() === "blocked"}
            else={<View class={`size-1.5 shrink-0 rounded-full ${STEP_DOT[state()]}`} />}
          >
            <View class="size-2.5 items-center justify-center rounded-full bg-approval/25">
              <View class="size-1.5 rounded-full bg-approval" />
            </View>
          </If>
        </View>
        <If when={!step().last}>
          <View class="my-1.5 w-px flex-1 bg-border" />
        </If>
      </View>
      <View class={`min-w-0 flex-1 flex-row items-start justify-between gap-3 ${step().last ? "pb-0.5" : "pb-4"}`}>
        <View class="min-w-0 flex-1 gap-1">
          <Text
            class={`min-w-0 text-[13px] leading-5 ${
              dim() ? "text-muted-foreground" : strong() ? "font-medium text-foreground" : "text-foreground"
            }`}
          >
            {step().label}
          </Text>
          <If when={step().note !== null}>
            <Text class="min-w-0 truncate text-[11.5px] leading-4 text-faint" style={{ fontFamily: MONO }}>
              {step().note ?? ""}
            </Text>
          </If>
        </View>
        <View class="shrink-0 flex-row items-center gap-2.5 pt-px">
          <If when={step().at !== null}>
            <Text class="text-[11px] leading-5 tabular-nums text-faint" style={{ fontFamily: MONO }}>
              {formatClock(step().at ?? 0)}
            </Text>
          </If>
          <Text class={`min-w-[52px] text-end text-[12.5px] leading-5 ${STEP_TEXT[state()]}`}>
            {STEP_LABEL[state()]}
          </Text>
        </View>
      </View>
    </View>
  );
}

function Spec(props: { label: string; value: string; first?: boolean }) {
  return (
    <View class={`min-w-0 flex-1 gap-1 ${props.first ? "pe-3" : "border-s border-border ps-4 pe-3"}`}>
      <Text class="text-[11px] font-medium tracking-[0.01em] text-muted-foreground">{props.label}</Text>
      <Text class="truncate text-[16px] font-semibold leading-6 tracking-[-0.02em] tabular-nums text-foreground">
        {props.value}
      </Text>
    </View>
  );
}

function ApprovalCard(props: { task: () => Task }) {
  const task = () => props.task();
  const enter = riseIn({ distance: 10, duration: 380 });
  // 铃铛只在新审批落到不同任务时摇一次；同一任务的轮询更新不再重播
  const bell = createMotion({});
  let lastWiggled: string | undefined;
  effect(() => {
    const id = task().id;
    if (lastWiggled === id) return;
    lastWiggled = id;
    void bell.play("wiggle", { duration: 520 });
  });
  return (
    <View
      class="overflow-hidden rounded-[8px] border border-approval/40 bg-approval/[0.04]"
      style={enter.style}
    >
      <View class="flex-row">
        <View class="w-[2px] shrink-0 bg-approval" />
        <View class="min-w-0 flex-1 gap-3.5 p-4">
          <View class="gap-2.5">
            <View class="flex-row items-center gap-1.5">
              <View style={bell.style}>
                <Icon name="alert" class="size-3.5 tint-approval" />
              </View>
              <Text class="text-[13px] font-semibold tracking-[0.01em] text-approval">需要你批准</Text>
            </View>
            <Each of={task().pending} key={(a) => a.id}>
              {(approval) => (
                <View class="gap-2">
                  <View class="gap-1">
                    <Text class="text-[15px] font-semibold leading-snug text-foreground">{approval().action}</Text>
                    {/* 会跑命令的审批由下面的命令块说清任务与目录，不再重复一段 detail */}
                    <If when={approval().command === undefined && approval().detail.length > 0}>
                      <Text class="text-[12px] leading-relaxed text-muted-foreground">{approval().detail}</Text>
                    </If>
                  </View>
                  {/* 会跑本机命令的审批：把命令和目录原样摊开（Claude Code 的权限提示） */}
                  <If when={approval().command !== undefined}>
                    <View class="gap-1 rounded-[8px] border border-border/80 bg-background px-3 py-2.5">
                      <View class="flex-row items-start gap-2">
                        <Text class="shrink-0 text-[12px] leading-[18px] text-approval" style={{ fontFamily: MONO }}>
                          $
                        </Text>
                        <Text
                          class="min-w-0 flex-1 text-[12px] leading-[18px] text-foreground"
                          style={{ fontFamily: MONO, numberOfLines: 2 }}
                        >
                          {approval().command ?? ""}
                        </Text>
                      </View>
                      <View class="flex-row items-center gap-2">
                        <Text class="shrink-0 text-[11px] leading-[16px] text-faint" style={{ fontFamily: MONO }}>
                          cwd
                        </Text>
                        <Text
                          class="min-w-0 flex-1 truncate text-[11px] leading-[16px] text-muted-foreground"
                          style={{ fontFamily: MONO }}
                        >
                          {approval().cwd ?? ""}
                        </Text>
                      </View>
                    </View>
                  </If>
                </View>
              )}
            </Each>
          </View>

          <View class="h-px bg-border" />

          <View class="flex-row items-center gap-2">
            <Text class="min-w-0 flex-1 truncate text-[12px] text-faint">
              批准后 superdesk 会继续执行挂起的那一步
            </Text>
            <Button label="拒绝" variant="ghost" size="sm" onPress={() => reject(task().id)} />
            <Button label="批准" size="sm" onPress={() => approve(task().id)} />
            <Kbd label="⌘⏎" />
          </View>
        </View>
      </View>
    </View>
  );
}

function ResultCard(props: { task: () => Task; copied: () => boolean; onCopy: () => void }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const enter = riseIn({ distance: 10, duration: 400 });
  // 「已复制」那一下：按钮轻弹 6%（280ms），只在 false → true 时播
  const copyPop = createMotion({});
  let wasCopied = false;
  effect(() => {
    const c = props.copied();
    if (c && !wasCopied) {
      void copyPop.play({ duration: 280, keyframes: { scale: [1, 1.07, 1] } });
    }
    wasCopied = c;
  });
  return (
    <View class="overflow-hidden rounded-[8px] border border-border bg-card" style={enter.style}>
      <View class="flex-row items-center gap-2 px-5 pb-1 pt-3">
        <View class="size-[5px] shrink-0 rounded-[1px] bg-foreground/30" />
        <Text class="min-w-0 flex-1 text-[11.5px] font-semibold tracking-[0.01em] text-muted-foreground">结果</Text>
        <View style={copyPop.style}>
          <Button
            testID="copy-result"
            label={props.copied() ? "已复制" : "复制"}
            variant="ghost"
            size="xs"
            onPress={props.onCopy}
          />
        </View>
      </View>
      <View class="px-5 pb-4 pt-1">
        <Text class="text-[14.5px] leading-[1.85] text-foreground">
          {task().resultText ?? ""}
        </Text>
      </View>
      <View class="h-px bg-border/70" />
      <View class="flex-row items-center gap-2 px-5 py-2.5">
        <View
          class={`size-1.5 shrink-0 rounded-full ${botMood(task().botId) === "waiting" ? "bg-approval" : "bg-done"}`}
        />
        <Text class="min-w-0 flex-1 truncate text-[12px] text-faint">
          {`由 ${bot()?.name ?? "助手"} 生成 · ${formatClock(task().finishedAt ?? task().createdAt)}`}
        </Text>
        <Text class="shrink-0 text-[12px] tabular-nums text-faint">
          {`${formatTokens(task().tokens)} tokens`}
        </Text>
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

  // 换任务（或第一次选中）：整页淡入上浮 + 滚动回顶部；同一任务的轮询更新不重播
  const body = createMotion({ initial: { opacity: 0, translateY: 12 } });
  let lastId = "";
  effect(() => {
    const id = task().id;
    if (id === lastId) return;
    lastId = id;
    detailScroll()?.scrollTo({ y: 0, animated: false });
    void body.play(detailSpec());
  });

  return (
    <View class="min-h-0 flex-1">
      {/* 文档条：和列表列头同一 60pt 高，左边是任务短号 + 创建时间，右边切「文档 / 会话」 */}
      <View class="h-[60px] shrink-0 flex-row items-center gap-2 px-9 pb-1 pt-4">
        <View
          testID="back-to-now"
          onPress={() => detailOpen.set(false)}
          class="-ms-2 flex-row items-center gap-1 rounded-md px-2 py-1 active:bg-foreground/[0.04]"
        >
          <Icon name="chevron-left" class="size-3.5 tint-faint" />
          <Text class="text-[12px] text-muted-foreground">此刻</Text>
        </View>
        <Text class="shrink-0 text-[12px] font-medium text-faint" style={{ fontFamily: MONO }}>
          {taskCode(task().id)}
        </Text>
        <View class="size-[3px] shrink-0 rounded-full bg-faint/70" />
        <Text class="min-w-0 flex-1 truncate text-[12px] tabular-nums text-faint">
          {`${formatClock(task().createdAt)} 创建`}
        </Text>
        <ModeSwitch />
      </View>

      <Scroll testID="detail-scroll" ref={detailScroll} class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="px-9 pb-16 pt-4" style={body.style}>
          <If when={detailMode() === "doc"}>
            <View class="gap-6">
              <View class="gap-4">
                <View class="flex-row items-center gap-2.5">
                  <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} name={bot()?.name} size="md" />
                  <View class="min-w-0 flex-1 flex-row items-baseline gap-2">
                    <Text class="shrink-0 text-[12px] font-semibold leading-none text-foreground">{bot()?.name}</Text>
                    <Text class="truncate text-[12px] leading-none text-muted-foreground">{bot()?.role}</Text>
                  </View>
                  <StatusBadge state={task().state} pulse={running()} />
                </View>

                <Text
                  class="text-[30px] font-semibold leading-[1.24] tracking-[-0.035em] text-foreground"
                  style={{ numberOfLines: 3 }}
                >
                  {task().title}
                </Text>

                {/* 规格带：四格数字（格间压细线）+ 压底 2px 信号进度线，无阴影卡片 */}
                <View class="overflow-hidden rounded-[8px] border border-border">
                  <View class="flex-row items-start px-4 py-3">
                    <Spec label="用时" value={elapsed(task())} first />
                    <Spec label="进度" value={task().steps.length > 0 ? `${percent()}%` : "—"} />
                    <Spec label="Tokens" value={formatTokens(task().tokens)} />
                    <Spec label="费用" value={task().cost > 0 ? `$${task().cost.toFixed(5)}` : "—"} />
                    <View class="w-1" />
                  </View>
                  <If when={task().steps.length > 0}>
                    <ProgressLine percent={percent} live={() => running() || queued()} />
                  </If>
                </View>
              </View>

              <If when={task().steps.length > 0}>
                <View class="gap-3">
                  <View class="flex-row items-center gap-1.5">
                    <View class="size-[5px] shrink-0 rounded-[1px] bg-foreground/30" />
                    <Text class="text-[11.5px] font-semibold tracking-[0.01em] text-muted-foreground">步骤</Text>
                  </View>
                  <View>
                    <Each of={steps()} key={(s) => s.id}>
                      {(step, index) => <TimelineRow step={step} index={index()} />}
                    </Each>
                  </View>
                </View>
              </If>

              <If when={task().state === "needs_approval"}>
                <ApprovalCard task={task} />
              </If>

              <If when={hasResult()}>
                <ResultCard task={task} copied={copied} onCopy={() => copyText(task().resultText ?? "")} />
              </If>

              <If when={task().state === "failed"}>
                <FailureBlock task={task} />
              </If>
            </View>
          </If>

          <If when={detailMode() === "session"}>
            <TaskSession task={task} />
          </If>
        </View>
      </Scroll>
    </View>
  );
}

function KeyHint(props: { keys: string; label: string }) {
  return (
    <View class="flex-row items-center gap-1.5">
      <Kbd label={props.keys} />
      <Text class="text-[12px] text-muted-foreground">{props.label}</Text>
    </View>
  );
}

function EmptyInspector() {
  const enter = riseIn({ distance: 6, duration: 360 });
  return (
    <View class="flex-1 items-center justify-center gap-4 px-8" style={enter.style}>
      <View
        class="size-12 items-center justify-center rounded-[12px] bg-primary"
      >
        <Icon name="command" class="size-[19px] tint-signal" />
      </View>
      <View class="items-center gap-1.5">
        <Text class="text-[22px] font-semibold tracking-[-0.03em] text-foreground">
          还没有选中任务
        </Text>
        <Text class="text-center text-[13px] leading-relaxed text-muted-foreground">
          从左边挑一条看步骤和结果，或者直接派一个新活
        </Text>
      </View>
      <View class="flex-row items-center gap-4 pt-1">
        <KeyHint keys="⌘K" label="命令" />
        <KeyHint keys="⌘F" label="搜索" />
        <KeyHint keys="⌘⏎" label="批准" />
      </View>
    </View>
  );
}

export function Inspector() {
  return (
    <View class="min-w-0 flex-1 border-s border-border">
      <If when={selectedTask()} else={<EmptyInspector />}>
        {(task) => <TaskDetail task={task} />}
      </If>
    </View>
  );
}
