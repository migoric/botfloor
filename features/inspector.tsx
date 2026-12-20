import { Clipboard, createMotion, effect, Scroll, signal, Text, View } from "nsh";
import type { ScrollRef } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { StatusBadge } from "../ui/badge";
import { Kbd } from "../ui/kbd";
import { Icon } from "../ui/icon";
import { MONO, SERIF } from "../ui/type";
import { ProgressLine } from "../ui/progress";
import { detailSpec, enterSpec, riseIn, waveDelay } from "../ui/motion";
import {
  approve,
  botById,
  botMood,
  elapsed,
  formatClock,
  formatTokens,
  progressOf,
  redispatch,
  reject,
  selectedTask,
  sending,
  taskCode,
  type StepState,
  type Task,
} from "./store";

/**
 * 详情：一页阅读版式的文档，不是仪表盘。
 * 顶部文档条（BF-1CC4 短号 + 创建时间）对齐列表列头 → 谁在干 → 衬线大标题
 * → 四格规格带（格间压细线）+ 压底的 2px 进度线（进行中时线里有一道柔光来回扫）
 * → 带时间与等宽小注的活动时间线（执行中的点有呼吸圈）→ 带命令行预览的审批卡
 * → 结果白纸卡（可复制 + 落款）或失败原因（/login 指引 + 再派一次）。
 * 换任务时整页上浮换字、滚动回顶部；审批卡 / 结果卡 / 失败区各自挂载时入场。所有内容来自真实 record。
 */

type RailStep = { id: string; label: string; state: StepState; at: number | null; note: string | null; last: boolean };

const copied = signal(false);
/** 详情滚动容器：换任务时回到顶部 */
const detailScroll = signal<ScrollRef>();

function copyText(text: string) {
  void Clipboard.writeText(text)
    .then((res) => {
      if (res === "failed") return;
      copied.set(true);
      setTimeout(() => copied.set(false), 1800);
    })
    .catch(() => {});
}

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
  done: "bg-foreground/25",
  blocked: "bg-approval",
  skipped: "bg-faint",
  failed: "bg-failed",
};

const STEP_TEXT: Record<StepState, string> = {
  pending: "text-faint",
  running: "text-running",
  done: "text-faint",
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
            <Text class="min-w-0 truncate text-[11px] leading-4 text-faint" style={{ fontFamily: MONO }}>
              {step().note ?? ""}
            </Text>
          </If>
        </View>
        <View class="shrink-0 flex-row items-center gap-2.5 pt-px">
          <If when={step().at !== null}>
            <Text class="text-[10.5px] leading-5 tabular-nums text-faint" style={{ fontFamily: MONO }}>
              {formatClock(step().at ?? 0)}
            </Text>
          </If>
          <Text class={`min-w-[46px] text-end text-[11.5px] leading-5 ${STEP_TEXT[state()]}`}>
            {STEP_LABEL[state()]}
          </Text>
        </View>
      </View>
    </View>
  );
}

function Spec(props: { label: string; value: string; first?: boolean }) {
  return (
    <View class={`min-w-0 flex-1 gap-1 ${props.first ? "pe-3" : "border-s border-border/80 ps-4 pe-3"}`}>
      <Text class="text-[10.5px] font-semibold tracking-[0.06em] text-faint">{props.label}</Text>
      <Text class="truncate text-[14px] font-medium leading-5 tabular-nums text-foreground">{props.value}</Text>
    </View>
  );
}

function ApprovalCard(props: { task: () => Task }) {
  const task = () => props.task();
  const enter = riseIn({ distance: 10, duration: 380 });
  return (
    <View
      class="overflow-hidden rounded-[12px] border border-approval/30 bg-card shadow-sm"
      style={enter.style}
    >
      <View class="flex-row">
        <View class="w-[3px] shrink-0 animate-pulse bg-approval" />
        <View class="min-w-0 flex-1 gap-3.5 p-4">
          <View class="gap-2.5">
            <View class="flex-row items-center gap-1.5">
              <Icon name="alert" class="size-3.5 tint-approval" />
              <Text class="text-[11.5px] font-semibold tracking-[0.04em] text-approval">需要你批准</Text>
            </View>
            <Each of={task().pending} key={(a) => a.id}>
              {(approval) => (
                <View class="gap-2">
                  <View class="gap-1">
                    <Text class="text-[15px] font-medium leading-snug text-foreground">{approval().action}</Text>
                    {/* 会跑命令的审批由下面的命令块说清任务与目录，不再重复一段 detail */}
                    <If when={approval().command === undefined && approval().detail.length > 0}>
                      <Text class="text-[12.5px] leading-relaxed text-muted-foreground">{approval().detail}</Text>
                    </If>
                  </View>
                  {/* 会跑本机命令的审批：把命令和目录原样摊开（Claude Code 的权限提示） */}
                  <If when={approval().command !== undefined}>
                    <View class="gap-1 rounded-[8px] border border-border/80 bg-background px-3 py-2.5">
                      <View class="flex-row items-start gap-2">
                        <Text class="shrink-0 text-[11.5px] leading-[18px] text-approval" style={{ fontFamily: MONO }}>
                          $
                        </Text>
                        <Text
                          class="min-w-0 flex-1 text-[11.5px] leading-[18px] text-foreground"
                          style={{ fontFamily: MONO, numberOfLines: 2 }}
                        >
                          {approval().command ?? ""}
                        </Text>
                      </View>
                      <View class="flex-row items-center gap-2">
                        <Text class="shrink-0 text-[10.5px] leading-[16px] text-faint" style={{ fontFamily: MONO }}>
                          cwd
                        </Text>
                        <Text
                          class="min-w-0 flex-1 truncate text-[10.5px] leading-[16px] text-muted-foreground"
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
            <Text class="min-w-0 flex-1 truncate text-[11.5px] text-faint">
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
    <View class="overflow-hidden rounded-[12px] border border-border bg-card shadow-sm" style={enter.style}>
      <View class="flex-row items-center gap-2 px-5 pb-1 pt-3">
        <Text class="min-w-0 flex-1 text-[11px] font-semibold tracking-[0.05em] text-faint">结果</Text>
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
        <Text class="text-[15px] leading-[1.9] text-foreground" style={{ fontFamily: SERIF }}>
          {task().resultText ?? ""}
        </Text>
      </View>
      <View class="h-px bg-border/70" />
      <View class="flex-row items-center gap-2 px-5 py-2.5">
        <View
          class={`size-1.5 shrink-0 rounded-full ${botMood(task().botId) === "waiting" ? "bg-approval" : "bg-done"}`}
        />
        <Text class="min-w-0 flex-1 truncate text-[11px] text-faint">
          {`由 ${bot()?.name ?? "助手"} 生成 · ${formatClock(task().finishedAt ?? task().createdAt)}`}
        </Text>
        <Text class="shrink-0 text-[11px] tabular-nums text-faint">
          {`${formatTokens(task().tokens)} tokens`}
        </Text>
      </View>
    </View>
  );
}

function FailureBlock(props: { task: () => Task }) {
  const task = () => props.task();
  const needsLogin = () => /登录|login/i.test(task().error ?? "");
  const enter = riseIn({ distance: 10, duration: 360 });
  return (
    <View class="gap-3" style={enter.style}>
      <View class="gap-2.5">
        <Text class="text-[11px] font-semibold tracking-[0.05em] text-destructive">失败原因</Text>
        <View class="flex-row items-stretch gap-3">
          <View class="w-[2px] shrink-0 rounded-full bg-destructive" />
          <Text class="min-w-0 flex-1 text-[13.5px] leading-[1.75] text-foreground">{task().error}</Text>
        </View>
      </View>

      <If when={needsLogin()}>
        <View class="ms-[14px] flex-row items-center gap-2 rounded-[8px] border border-border bg-card px-3 py-2.5 shadow-sm">
          <Icon name="terminal" class="size-3.5 tint-muted-foreground" />
          <Text class="min-w-0 flex-1 text-[11.5px] leading-relaxed text-muted-foreground">
            在终端运行 claude 并 /login 后，再派一次这个任务
          </Text>
        </View>
      </If>

      <View class="ms-[14px] flex-row items-center gap-2.5">
        <Button
          testID="retry-task"
          label={sending() ? "派活中…" : "再派一次"}
          variant="secondary"
          size="sm"
          disabled={sending()}
          onPress={() => void redispatch(task().id)}
        />
        <Text class="min-w-0 flex-1 truncate text-[11px] text-faint">作为新任务重新交给 Router</Text>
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
      {/* 文档条：和列表列头同一 60pt 高，左边是任务短号 + 创建时间，右边留给需要时的动作 */}
      <View class="h-[60px] shrink-0 flex-row items-center gap-2 px-8 pb-2 pt-5">
        <Text class="shrink-0 text-[11px] font-medium tracking-[0.04em] text-muted-foreground" style={{ fontFamily: MONO }}>
          {taskCode(task().id)}
        </Text>
        <View class="size-[3px] shrink-0 rounded-full bg-faint/70" />
        <Text class="min-w-0 flex-1 truncate text-[11.5px] tabular-nums text-faint">
          {`${formatClock(task().createdAt)} 创建`}
        </Text>
      </View>

      <Scroll ref={detailScroll} class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="gap-6 px-8 pb-16 pt-2" style={body.style}>
          <View class="gap-4">
            <View class="flex-row items-center gap-2.5">
              <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} size="md" />
              <View class="min-w-0 flex-1 flex-row items-baseline gap-2">
                <Text class="shrink-0 text-[13px] font-semibold leading-none text-foreground">{bot()?.name}</Text>
                <Text class="truncate text-[11.5px] leading-none text-muted-foreground">{bot()?.role}</Text>
              </View>
              <StatusBadge state={task().state} pulse={running()} />
            </View>

            <Text
              class="text-[26px] font-semibold leading-[1.32] tracking-[-0.01em] text-foreground"
              style={{ fontFamily: SERIF, numberOfLines: 3 }}
            >
              {task().title}
            </Text>

            {/* 规格带：上细线 + 四格数字（格间压线）+ 压底进度线（完成时是整条松绿，进行中是半条） */}
            <View class="gap-0">
              <View class="h-px bg-border" />
              <View class="flex-row items-start py-3">
                <Spec label="用时" value={elapsed(task())} first />
                <Spec label="进度" value={task().steps.length > 0 ? `${percent()}%` : "—"} />
                <Spec label="TOKENS" value={formatTokens(task().tokens)} />
                <Spec label="费用" value={task().cost > 0 ? `$${task().cost.toFixed(5)}` : "—"} />
                <View class="w-3" />
              </View>
              <If when={task().steps.length > 0} else={<View class="h-px bg-border" />}>
                <ProgressLine percent={percent} live={() => running() || queued()} />
              </If>
            </View>
          </View>

          <If when={task().steps.length > 0}>
            <View class="gap-3">
              <Text class="text-[11px] font-semibold tracking-[0.05em] text-faint">步骤</Text>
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
      </Scroll>
    </View>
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
  const enter = riseIn({ distance: 6, duration: 360 });
  return (
    <View class="flex-1 items-center justify-center gap-4 px-8" style={enter.style}>
      <View class="size-11 items-center justify-center rounded-[13px] border border-border bg-card shadow-sm">
        <Icon name="sparkles" class="size-[18px] tint-primary" />
      </View>
      <View class="items-center gap-1.5">
        <Text class="text-[18px] font-semibold text-foreground" style={{ fontFamily: SERIF }}>
          还没有选中任务
        </Text>
        <Text class="text-center text-[12.5px] leading-relaxed text-muted-foreground">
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
