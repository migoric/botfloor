import { createMotion, Scroll, Text, View } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { StatusBadge } from "../ui/badge";
import { SHADOW, STATE_WASH } from "../ui/surface";
import {
  approve,
  botById,
  botMood,
  elapsed,
  progressOf,
  reject,
  retry,
  selectedTask,
  type StepState,
  type Task,
} from "./store";

const STEP_LABEL: Record<StepState, string> = {
  pending: "待执行",
  running: "执行中",
  done: "完成",
  blocked: "等你批准",
  skipped: "已跳过",
};

const STEP_MARK: Record<StepState, string> = {
  pending: "border border-border bg-background",
  running: "bg-running",
  done: "bg-done",
  blocked: "bg-approval",
  skipped: "bg-idle",
};

function StepRow(props: { step: () => { id: string; label: string; state: StepState } }) {
  const state = () => props.step().state;
  return (
    <View class="relative h-8 flex-row items-center gap-3">
      <View class="absolute -bottom-1 start-[3.5px] top-4 w-px bg-border last:hidden" />
      <View class="relative size-2 items-center justify-center">
        <If when={state() === "running" || state() === "blocked"}>
          <View class={`absolute size-2 animate-ping rounded-full opacity-50 ${STEP_MARK[state()]}`} />
        </If>
        <View class={`size-2 rounded-full ${STEP_MARK[state()]}`} />
      </View>
      <Text class={`flex-1 text-sm ${state() === "pending" ? "text-muted-foreground" : "text-foreground"}`}>
        {props.step().label}
      </Text>
      <Text class={`text-[11px] ${state() === "blocked" ? "text-approval" : "text-muted-foreground"}`}>
        {STEP_LABEL[state()]}
      </Text>
    </View>
  );
}

function Stat(props: { label: string; value: string }) {
  return (
    <View class="flex-1 gap-1 rounded-xl border border-border/70 bg-card/60 px-3 py-2.5">
      <Text class="text-[11px] text-muted-foreground">{props.label}</Text>
      <Text class="text-lg font-semibold tabular-nums tracking-tight text-foreground">{props.value}</Text>
    </View>
  );
}

function TaskDetail(props: { task: () => Task }) {
  const card = createMotion({ enter: "fadeInUp", duration: 220 });
  const bot = () => botById(props.task().botId);
  const running = () => props.task().state === "running";

  return (
    <Scroll class="flex-1" fadingEdgeLength={12}>
      <View class="gap-5 p-5">
        <View class="flex-row items-center gap-3">
          <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(props.task().botId)} size="lg" />
          <View class="flex-1 gap-0.5">
            <Text class="text-sm font-medium text-foreground">{bot()?.name}</Text>
            <Text class="text-xs text-muted-foreground">{bot()?.role}</Text>
          </View>
          <StatusBadge state={props.task().state} pulse={running()} />
        </View>

        <Text class="text-lg font-semibold leading-snug tracking-tight text-foreground" style={{ numberOfLines: 2 }}>
          {props.task().title}
        </Text>

        <View class="flex-row gap-2">
          <Stat label="用时" value={elapsed(props.task())} />
          <Stat label="tokens" value={props.task().tokens.toLocaleString("en-US")} />
          <Stat label="进度" value={`${progressOf(props.task())}%`} />
        </View>

        <View class="h-1 overflow-hidden rounded-full bg-muted">
          <View
            class="h-full w-full origin-left rounded-full bg-linear-to-r from-primary to-chart-2 transition-transform duration-500 ease-out"
            style={{ scale: [progressOf(props.task()) / 100, 1] }}
          />
        </View>

        <View class="gap-1">
          <Text class="pb-1 text-[11px] tracking-widest text-muted-foreground">步骤</Text>
          <Each of={props.task().steps} key={(s) => s.id}>
            {(step) => <StepRow step={step} />}
          </Each>
        </View>

        <If when={props.task().state === "needs_approval"}>
          <View
            class={`gap-2.5 rounded-xl border border-approval/25 p-4 ${STATE_WASH.approval} ${SHADOW.raised}`}
          >
            <View class="flex-row items-center gap-2">
              <View class="relative size-1.5 items-center justify-center">
                <View class="absolute size-1.5 animate-ping rounded-full bg-approval opacity-60" />
                <View class="size-1.5 rounded-full bg-approval" />
              </View>
              <Text class="text-xs font-medium tracking-wide text-approval">需要你批准</Text>
            </View>
            <Text class="text-base font-medium text-foreground">{props.task().approval?.action}</Text>
            <Text class="text-xs leading-relaxed text-muted-foreground">{props.task().approval?.detail}</Text>
            <View class="flex-row gap-2 pt-1">
              <Button label="批准" onPress={() => approve(props.task().id)} class="flex-1" />
              <Button label="拒绝" variant="danger" onPress={() => reject(props.task().id)} class="flex-1" />
            </View>
            <Text class="text-[11px] text-muted-foreground">批准后会自动继续剩下的步骤</Text>
          </View>
        </If>

        <If when={props.task().state === "failed"}>
          <View
            class={`gap-2.5 rounded-xl border border-destructive/25 p-4 ${STATE_WASH.destructive}`}
          >
            <Text class="text-xs font-medium tracking-wide text-failed">失败原因</Text>
            <Text class="text-sm leading-relaxed text-foreground">{props.task().error}</Text>
            <View class="flex-row pt-1">
              <Button label="重试" variant="secondary" onPress={() => retry(props.task().id)} />
            </View>
          </View>
        </If>
      </View>
    </Scroll>
  );
}

function EmptyInspector() {
  return (
    <View class="flex-1 items-center justify-center gap-2 p-6">
      <View class="size-10 items-center justify-center rounded-xl border border-border bg-card">
        <View class="size-2.5 rotate-45 rounded-[3px] bg-muted-foreground/60" />
      </View>
      <Text class="text-sm font-medium text-foreground">没有选中的任务</Text>
      <Text class="text-xs text-muted-foreground">在左边选一条，看它的步骤和结果</Text>
    </View>
  );
}

export function Inspector() {
  return (
    <View class="w-[336px] border-s border-border/70">
      <If when={selectedTask()} else={<EmptyInspector />}>
        {(task) => <TaskDetail task={task} />}
      </If>
    </View>
  );
}
