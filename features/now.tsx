import { createMotion, Scroll, signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import type { ScrollRef } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { MONO } from "../ui/type";
import { ProgressLine } from "../ui/progress";
import { SETTLE } from "../ui/atmosphere";
import { enterSpec, waveDelay } from "../ui/motion";
import {
  approve,
  botById,
  connection,
  draft,
  elapsed,
  progressOf,
  reject,
  sending,
  selectTask,
  summaryOf,
  taskCode,
  tasks,
  targetBotId,
  type Task,
  type TaskState,
} from "./store";
import { dispatch } from "./store";

/**
 * 此刻（v23）——BotFloor 的主舞台。
 *
 * 产品核心从「管理任务」换成「与 agent 协作」：打开应用先看到团队正在发生什么，
 * 而不是一张待办清单。屏幕只有三件事：
 * 1. 一颗活着的心跳——当前在飞 / 待批的任务，按状态聚成一条时间线；
 * 2. 需要你拍板的事，从时间线那一步里内联浮现（不是弹窗、不是红色警报）；
 * 3. 一条常驻输入——说一句话就派活，像发消息一样，说完就走。
 *
 * 视觉：Apple Liquid Glass 只用在导航层（侧栏 / 顶栏 / 常驻输入），内容层保持安静。
 * 动效：materialize（缩放 + 位移 + 淡入，模拟光线弯折渐强）代替纯淡入；
 *      高频操作（轮询刷新、选择）零动画；可中断的弹簧给审批卡的原地展开。
 */

const nowScroll = signal<ScrollRef>();

/**
 * materialize：元素像玻璃从光里凝出来——轻微放大 + 上浮 + 淡入，比纯 fade 更有"出现"的重量。
 * 用可中断的弹簧（stiffness 480 / damping 32，Linear 那套近临界阻尼）代替固定贝塞尔：
 * 中途被打断时保留当前动量接着走，轮询刷新不会把动画重新播一遍。
 */
const ENTER_SPRING = { stiffness: 480, damping: 32 };
const APPROVAL_SPRING = { stiffness: 380, damping: 30 };

function materializeSpec(delay = 0, distance = 6, duration = 360) {
  return {
    delay,
    duration,
    easing: SETTLE,
    spring: ENTER_SPRING,
    keyframes: [
      { opacity: 0, translateY: distance, scale: 0.985 },
      { opacity: 1, translateY: 0, scale: 1 },
    ],
  };
}

const STATE_LABEL: Record<TaskState, string> = {
  queued: "排队中",
  running: "正在跑",
  needs_approval: "等你拍板",
  done: "已完成",
  failed: "失败",
};

const STATE_TINT: Record<TaskState, string> = {
  queued: "text-faint",
  running: "text-running",
  needs_approval: "text-approval",
  done: "text-done",
  failed: "text-failed",
};

const STATE_DOT: Record<TaskState, string> = {
  queued: "bg-idle",
  running: "bg-running",
  needs_approval: "bg-approval",
  done: "bg-done",
  failed: "bg-failed",
};

/** 活跃任务：此刻真正的主角——待批最急，其次在跑 / 排队 */
function activeTasks(): Task[] {
  const order: Record<TaskState, number> = { needs_approval: 0, running: 1, queued: 2, failed: 3, done: 4 };
  return tasks()
    .filter((t) => t.state !== "done")
    .sort((a, b) => order[a.state] - order[b.state] || b.createdAt - a.createdAt);
}

/** 刚刚完成：收进安静的窄条，不跟活跃任务抢注意力 */
function recentDone(): Task[] {
  return tasks()
    .filter((t) => t.state === "done")
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 3);
}

/** 一颗"活着"的点：进行中慢呼吸，待批快一点；静态状态不动画 */
function PulseDot(props: { state: () => TaskState }) {
  const running = () => props.state() === "running";
  const waiting = () => props.state() === "needs_approval";
  return (
    <View
      class={`relative size-2.5 shrink-0 items-center justify-center rounded-full ${STATE_DOT[props.state()]}`}
      style={
        running()
          ? { boxShadow: "0 0 0 4px rgba(232,86,42,0.14)" }
          : waiting()
            ? { boxShadow: "0 0 0 4px rgba(163,74,8,0.14)" }
            : undefined
      }
    >
      <If when={running() || waiting()}>
        <View class="absolute size-2.5 rounded-full bg-current opacity-25 animate-ping" />
      </If>
    </View>
  );
}

/** 一条内联审批：从时间线那一步里长出来，materialize 浮现，就地决定，不弹窗 */
function InlineApproval(props: { task: () => Task }) {
  const task = () => props.task();
  const first = () => task().pending[0];
  const enter = createMotion({ enter: { ...materializeSpec(0, 4, 320), spring: APPROVAL_SPRING } });
  return (
    <If when={task().state === "needs_approval" && first() !== undefined}>
      <View
        testID={`now-approval-${task().id}`}
        class="mt-3 overflow-hidden rounded-[10px] border border-approval/30 bg-approval/[0.06]"
        style={enter.style}
      >
        <View class="flex-row items-center gap-2 px-3.5 pt-3">
          <Icon name="alert" class="size-3.5 tint-approval" />
          <Text class="text-[12px] font-medium text-approval">需要你批准</Text>
          <Text class="ms-auto text-[11px] tabular-nums text-faint" style={{ fontFamily: MONO }}>
            {taskCode(task().id)}
          </Text>
        </View>
        <View class="px-3.5 pb-3 pt-1.5">
          <Text class="text-[13px] leading-5 text-foreground">{first()?.action ?? ""}</Text>
          <If when={first()?.command !== undefined}>
            <Text class="mt-1 truncate text-[11px] leading-4 text-faint" style={{ fontFamily: MONO }}>
              {first()?.command ?? ""}
            </Text>
          </If>
          <View class="mt-3 flex-row gap-2">
            <Button label="拒绝" variant="secondary" size="sm" onPress={() => reject(task().id)} />
            <Button label="批准" variant="primary" size="sm" onPress={() => approve(task().id)} />
          </View>
        </View>
      </View>
    </If>
  );
}

/** 一条任务心跳：谁在干、走到哪一步、摘要、内联审批 */
function Heartbeat(props: { task: () => Task; index: number }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const enter = createMotion({ enter: materializeSpec(waveDelay(props.index, 30, 6), 6, 360) });
  const progress = () => progressOf(task());
  const active = () => task().state === "running" || task().state === "queued";

  return (
    <View class="px-6" style={enter.style}>
      <View
        testID={`now-task-${task().id}`}
        onPress={() => selectTask(task().id)}
        class="-mx-2 flex-row items-start gap-3 rounded-[10px] px-2 py-3 active:bg-foreground/[0.03]"
      >
        <View class="pt-0.5">
          <PulseDot state={() => task().state} />
        </View>
        <View class="min-w-0 flex-1 gap-1.5">
          <View class="flex-row items-center gap-2">
            <Text class="min-w-0 flex-1 truncate text-[14px] font-medium leading-5 text-foreground">
              {task().title}
            </Text>
            <Text class={`shrink-0 text-[11px] font-medium ${STATE_TINT[task().state]}`}>
              {STATE_LABEL[task().state]}
            </Text>
          </View>
          <View class="flex-row items-center gap-2">
            <If when={bot() !== undefined}>
              <BotAvatar hue={bot()?.hue ?? 1} mood={task().state === "running" ? "working" : "idle"} name={bot()?.name} size="sm" />
            </If>
            <Text class="text-[12px] text-muted-foreground">{bot()?.name ?? "小助"}</Text>
            <Text class="text-faint">·</Text>
            <Text class="min-w-0 flex-1 truncate text-[12px] text-faint">{summaryOf(task())}</Text>
            <Text class="shrink-0 text-[11px] tabular-nums text-faint">{elapsed(task())}</Text>
          </View>
          <If when={active()}>
            <View class="pt-1">
              <ProgressLine percent={() => progress()} live={() => task().state === "running"} />
            </View>
          </If>
        </View>
      </View>
      <InlineApproval task={task} />
      <View class="ms-5 h-px bg-border/70" />
    </View>
  );
}

/** 常驻输入：Liquid Glass 浮在时间线之上，说一句话就派活 */
function ComposerBar() {
  const canSend = () => draft().trim().length > 0 && !sending();
  return (
    <View class="px-6 pb-6 pt-3">
      <View
        class="glass backdrop-blur-xl flex-row items-center gap-3 rounded-[14px] border border-border/60 bg-card/70 px-4 py-3"
      >
        <Icon name="sparkles" class="size-4 tint-faint" />
        <Input
          testID="now-dispatch"
          value={draft()}
          onChange={({ value }) => draft.set(value)}
          onSubmit={() => void dispatch()}
          submitBehavior="submit"
          returnKeyType="send"
          placeholder="说一句话，交给你的团队…"
          class="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-foreground placeholder:text-faint"
        />
        <If when={targetBotId() !== null}>
          <Text class="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
            已点名
          </Text>
        </If>
        <Kbd label="↵" />
        <Button label="派活" size="sm" disabled={!canSend()} onPress={() => void dispatch()} />
      </View>
      <Text class="mt-2 px-1 text-[11px] text-faint">
        ⇧⌘Space 在任何地方唤起 · 需要你拍板时会自动浮上来
      </Text>
    </View>
  );
}

/** 空态：还没有派活时，告诉用户"此刻"是什么 */
function EmptyNow() {
  const enter = createMotion({ enter: materializeSpec(0, 8, 420) });
  return (
    <View class="flex-1 items-center justify-center px-8 pb-10" style={enter.style}>
      <View class="size-12 items-center justify-center rounded-[14px] bg-secondary">
        <Icon name="sparkles" class="size-6 tint-faint" />
      </View>
      <Text class="mt-4 text-[18px] font-semibold tracking-[-0.02em] text-foreground">此刻没有在跑的活</Text>
      <Text class="mt-2 max-w-[320px] text-center text-[13px] leading-6 text-muted-foreground">
        说一句话派个活，团队开工后这里会显示每一步进展——需要你拍板的地方会自己浮上来。
      </Text>
    </View>
  );
}

/** 刚刚完成的一行：极安静，单行，不抢主舞台 */
function DoneRow(props: { task: Task }) {
  const t = () => props.task;
  return (
    <View class="flex-row items-center gap-2.5 px-6 py-2">
      <Icon name="check-circle" class="size-3 shrink-0 tint-done" />
      <Text class="min-w-0 flex-1 truncate text-[12px] text-faint">{t().title}</Text>
      <Text class="shrink-0 text-[11px] text-faint">{elapsed(t())}</Text>
    </View>
  );
}

export function NowView() {
  const active = () => activeTasks();
  const done = () => recentDone();
  const online = () => connection() === "online";
  return (
    <View class="min-h-0 flex-1 flex-col">
      {/* 顶栏：玻璃导航层，只在栅格上浮着 */}
      <View class="glass backdrop-blur-xl flex-row items-center gap-3 border-b border-border/60 bg-card/55 px-6 py-3.5">
        <View>
          <Text class="text-[17px] font-semibold leading-5 tracking-[-0.02em] text-foreground">此刻</Text>
          <Text class="mt-0.5 text-[11px] text-muted-foreground">你的团队正在发生什么</Text>
        </View>
        <View class="ms-auto flex-row items-center gap-2">
          <View class={`size-1.5 rounded-full ${online() ? "bg-done" : "bg-failed"}`} />
          <Text class="text-[11px] text-muted-foreground">
            {online() ? `${active().length} 件在推进` : "未连接"}
          </Text>
        </View>
      </View>

      <Scroll ref={nowScroll} class="min-h-0 flex-1">
        <If when={active().length === 0}>
          <EmptyNow />
        </If>
        <If when={active().length > 0}>
          <View class="pb-2 pt-3">
            <Each of={active()} key={(t) => t.id}>
              {(t, i) => <Heartbeat task={t} index={i()} />}
            </Each>
          </View>
        </If>
        <If when={done().length > 0}>
          <View class="mx-6 mb-3 mt-4 overflow-hidden rounded-[10px] border border-border/70 bg-card/40">
            <View class="flex-row items-center gap-2 px-4 pb-1 pt-2.5">
              <Text class="text-[11px] font-semibold tracking-[0.01em] text-muted-foreground">刚刚完成</Text>
              <View class="h-px flex-1 bg-border/70" />
            </View>
            <Each of={done()} key={(t) => t.id}>
              {(t) => <DoneRow task={t()} />}
            </Each>
          </View>
        </If>
      </Scroll>

      <ComposerBar />
    </View>
  );
}
