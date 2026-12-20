import { Scroll, Text, View } from "nsh";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { StatusBadge } from "../ui/badge";
import { Icon, type IconName } from "../ui/icon";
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
 * 详情：一列文字，靠字号、留白和两条 hairline 分层。
 * 从上到下：谁在干 → 任务名 → 用时/tokens/进度 → 执行步骤 → 需要你批准 → 结果 / 失败原因。
 * 审批是这里最重的决定，所以只有它带一块描边面：写清动作和原因，再给「批准 / 拒绝」。
 * 所有内容来自 superdesk 真实的 record，不演。
 */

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

function StepRow(props: { step: () => { id: string; label: string; state: StepState } }) {
  const state = () => props.step().state;
  const dim = () => state() === "pending" || state() === "skipped";
  const strong = () => state() === "running" || state() === "blocked" || state() === "failed";
  return (
    <View class="h-8 flex-row items-center gap-2.5">
      <Icon
        name={STEP_ICON[state()]}
        class={`size-4 ${STEP_TINT[state()]} ${state() === "running" ? "animate-pulse" : ""}`}
      />
      <Text class={`min-w-0 flex-1 truncate text-[13px] ${dim() ? "text-muted-foreground" : strong() ? "font-medium text-foreground" : "text-foreground"}`}>
        {props.step().label}
      </Text>
      <Text
        class={`shrink-0 text-[11px] ${
          state() === "blocked" ? "text-approval" : state() === "failed" ? "text-failed" : "text-faint"
        }`}
      >
        {STEP_LABEL[state()]}
      </Text>
    </View>
  );
}

function Rule() {
  return <View class="h-px shrink-0 bg-border" />;
}

function metaLine(task: Task): string {
  const parts = [elapsed(task), `${task.tokens.toLocaleString("en-US")} tokens`];
  if (task.cost > 0) parts.push(`$${task.cost.toFixed(5)}`);
  return parts.join(" · ");
}

function SectionLabel(props: { label: string; tone?: "faint" | "danger" }) {
  return (
    <Text class={`text-[11px] font-medium ${props.tone === "danger" ? "text-destructive" : "text-faint"}`}>
      {props.label}
    </Text>
  );
}

export function TaskDetail(props: { task: () => Task }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const running = () => task().state === "running";
  const percent = () => progressOf(task());

  return (
    <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
      <View class="gap-5 p-5 pb-8">
        <View class="flex-row items-center gap-2.5">
          <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} size="md" />
          <View class="min-w-0 flex-1 flex-row items-baseline gap-1.5">
            <Text class="shrink-0 text-[13px] font-medium text-foreground">{bot()?.name}</Text>
            <Text class="min-w-0 truncate text-xs text-muted-foreground">{bot()?.role}</Text>
          </View>
          <StatusBadge state={task().state} pulse={running()} />
        </View>

        <Text class="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-foreground" style={{ numberOfLines: 3 }}>
          {task().title}
        </Text>

        <View class="gap-2">
          <View class="flex-row items-center justify-between">
            <Text class="text-xs tabular-nums text-muted-foreground">{metaLine(task())}</Text>
            <Text class="text-xs tabular-nums text-faint">{`${percent()}%`}</Text>
          </View>
          <View class="h-0.5 overflow-hidden rounded-full bg-muted">
            <View
              class="h-full w-full origin-left rounded-full bg-foreground/75 transition-transform duration-300 ease-out"
              style={{ scale: [percent() / 100, 1] }}
            />
          </View>
        </View>

        <If when={task().steps.length > 0}>
          <Rule />
          <View class="gap-0.5">
            <SectionLabel label="步骤" />
            <Each of={task().steps} key={(s) => s.id}>
              {(step) => <StepRow step={step} />}
            </Each>
          </View>
        </If>

        <If when={task().state === "needs_approval"}>
          <View class="gap-3">
            <Rule />
            <View class="gap-3 rounded-lg border border-border bg-card p-3">
              <View class="flex-row items-center gap-1.5">
                <Icon name="alert" class="size-3.5 tint-approval" />
                <Text class="text-xs font-medium text-foreground">需要你批准</Text>
              </View>
              <Each of={task().pending} key={(a) => a.id}>
                {(approval) => (
                  <View class="gap-1">
                    <Text class="text-[13px] font-medium leading-snug text-foreground">{approval().action}</Text>
                    <If when={approval().detail.length > 0}>
                      <Text class="text-xs leading-relaxed text-muted-foreground">{approval().detail}</Text>
                    </If>
                  </View>
                )}
              </Each>
              <View class="flex-row gap-2 pt-0.5">
                <Button label="批准" onPress={() => approve(task().id)} class="flex-1" />
                <Button label="拒绝" variant="secondary" onPress={() => reject(task().id)} class="flex-1" />
              </View>
              <Text class="text-[11px] leading-relaxed text-faint">批准后 superdesk 会继续执行挂起的那一步</Text>
            </View>
          </View>
        </If>

        <If when={task().resultText !== null && task().resultText !== ""}>
          <Rule />
          <View class="gap-1.5">
            <SectionLabel label="结果" />
            <Text class="text-[13px] leading-relaxed text-foreground">{task().resultText ?? ""}</Text>
          </View>
        </If>

        <If when={task().state === "failed"}>
          <Rule />
          <View class="gap-1.5">
            <SectionLabel label="失败原因" tone="danger" />
            <Text class="text-[13px] leading-relaxed text-foreground">{task().error}</Text>
          </View>
        </If>
      </View>
    </Scroll>
  );
}

function EmptyInspector() {
  return (
    <View class="flex-1 items-center justify-center gap-1.5 p-6">
      <View class="mb-1 size-10 items-center justify-center rounded-full bg-secondary">
        <Icon name="sparkles" class="size-5 tint-faint" />
      </View>
      <Text class="text-[13px] font-medium text-foreground">没有选中的任务</Text>
      <Text class="text-center text-xs leading-relaxed text-muted-foreground">在左边选一条，看它的步骤和结果</Text>
    </View>
  );
}

export function Inspector() {
  return (
    <View class="w-[320px] shrink-0 border-s border-border bg-background">
      <If when={selectedTask()} else={<EmptyInspector />}>
        {(task) => <TaskDetail task={task} />}
      </If>
    </View>
  );
}
