import { Scroll, Text, View } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { StatusBadge } from "../ui/badge";
import {
  approve,
  botById,
  botMood,
  elapsed,
  progressOf,
  reject,
  selectedTask,
  type StepState,
  type Task,
} from "./store";

/**
 * 详情：一列纯文字，没有卡片、没有统计块、没有分隔线以外的装饰。
 * 层级靠字号和留白：bot → 任务名 → 一行元信息 → 进度 → 步骤 → 需要你做的事 → 结果。
 * 批准 / 拒绝 / 结果都来自 superdesk 真实的 record，不演。
 */

const STEP_LABEL: Record<StepState, string> = {
  pending: "待执行",
  running: "执行中",
  done: "完成",
  blocked: "等你批准",
  skipped: "已跳过",
  failed: "失败",
};

const STEP_DOT: Record<StepState, string> = {
  pending: "border border-input bg-transparent",
  running: "bg-running",
  done: "bg-foreground/25",
  blocked: "bg-approval",
  skipped: "bg-faint",
  failed: "bg-failed",
};

function StepRow(props: { step: () => { id: string; label: string; state: StepState } }) {
  const state = () => props.step().state;
  const dim = () => state() === "pending" || state() === "skipped";
  return (
    <View class="h-7 flex-row items-center gap-2.5">
      <View class={`size-[5px] rounded-full ${STEP_DOT[state()]} ${state() === "running" ? "animate-pulse" : ""}`} />
      <Text
        class={`flex-1 truncate text-[13px] ${
          dim()
            ? "text-muted-foreground"
            : state() === "running" || state() === "blocked" || state() === "failed"
              ? "font-medium text-foreground"
              : "text-foreground"
        }`}
      >
        {props.step().label}
      </Text>
      <Text class={`text-[11px] ${state() === "blocked" ? "text-approval" : state() === "failed" ? "text-failed" : "text-faint"}`}>
        {STEP_LABEL[state()]}
      </Text>
    </View>
  );
}

function Rule() {
  return <View class="h-px bg-border" />;
}

function metaLine(task: Task): string {
  const parts = [elapsed(task), `${task.tokens.toLocaleString("en-US")} tokens`];
  if (task.cost > 0) parts.push(`$${task.cost.toFixed(5)}`);
  return parts.join(" · ");
}

export function TaskDetail(props: { task: () => Task }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const running = () => task().state === "running";
  const percent = () => progressOf(task());

  return (
    <Scroll class="flex-1" fadingEdgeLength={12}>
      <View class="gap-4 p-5">
        <View class="flex-row items-center gap-2">
          <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} size="md" />
          <Text class="text-[13px] font-medium text-foreground">{bot()?.name}</Text>
          <Text class="flex-1 truncate text-xs text-muted-foreground">{bot()?.role}</Text>
          <StatusBadge state={task().state} pulse={running()} />
        </View>

        <Text class="text-base font-semibold leading-snug tracking-[-0.01em] text-foreground" style={{ numberOfLines: 3 }}>
          {task().title}
        </Text>

        <View class="gap-2">
          <View class="flex-row items-center justify-between">
            <Text class="text-xs tabular-nums text-muted-foreground">{metaLine(task())}</Text>
            <Text class="text-xs tabular-nums text-faint">{`${percent()}%`}</Text>
          </View>
          <View class="h-0.5 overflow-hidden rounded-full bg-muted">
            <View
              class="h-full w-full origin-left rounded-full bg-foreground/70 transition-transform duration-300 ease-out"
              style={{ scale: [percent() / 100, 1] }}
            />
          </View>
        </View>

        <If when={task().steps.length > 0}>
          <Rule />
          <View class="gap-0.5">
            <Text class="pb-1 text-[11px] font-medium text-faint">步骤</Text>
            <Each of={task().steps} key={(s) => s.id}>
              {(step) => <StepRow step={step} />}
            </Each>
          </View>
        </If>

        <If when={task().state === "needs_approval"}>
          <View class="gap-3">
            <Rule />
            <View class="gap-2.5">
              <View class="flex-row items-center gap-1.5">
                <View class="size-1.5 animate-pulse rounded-full bg-approval" />
                <Text class="text-xs font-medium text-foreground">需要你批准</Text>
              </View>
              <Each of={task().pending} key={(a) => a.id}>
                {(approval) => (
                  <View class="gap-0.5">
                    <Text class="text-sm font-medium text-foreground">{approval().action}</Text>
                    <If when={approval().detail.length > 0}>
                      <Text class="text-xs leading-relaxed text-muted-foreground">{approval().detail}</Text>
                    </If>
                  </View>
                )}
              </Each>
            </View>
            <View class="flex-row gap-2">
              <Button label="批准" onPress={() => approve(task().id)} class="flex-1" />
              <Button label="拒绝" variant="danger" onPress={() => reject(task().id)} class="flex-1" />
            </View>
            <Text class="text-[11px] text-faint">批准后 superdesk 会继续执行挂起的那一步</Text>
          </View>
        </If>

        <If when={task().resultText !== null && task().resultText !== ""}>
          <Rule />
          <View class="gap-1.5">
            <Text class="text-[11px] font-medium text-faint">结果</Text>
            <Text class="text-[13px] leading-relaxed text-foreground">
              {task().resultText ?? ""}
            </Text>
          </View>
        </If>

        <If when={task().state === "failed"}>
          <View class="gap-3">
            <Rule />
            <View class="gap-1.5">
              <Text class="text-xs font-medium text-destructive">失败原因</Text>
              <Text class="text-[13px] leading-relaxed text-foreground">{task().error}</Text>
            </View>
          </View>
        </If>
      </View>
    </Scroll>
  );
}

function EmptyInspector() {
  return (
    <View class="flex-1 items-center justify-center gap-1 p-6">
      <Text class="text-[13px] font-medium text-foreground">没有选中的任务</Text>
      <Text class="text-xs text-muted-foreground">在左边选一条，看它的步骤和结果</Text>
    </View>
  );
}

export function Inspector() {
  return (
    <View class="w-[300px] border-s border-border">
      <If when={selectedTask()} else={<EmptyInspector />}>
        {(task) => <TaskDetail task={task} />}
      </If>
    </View>
  );
}
