import { createMotion, Scroll, Text, View } from "nsh";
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
  pending: "border border-border",
  running: "bg-running animate-pulse",
  done: "bg-done",
  blocked: "bg-approval",
  skipped: "bg-idle",
};

function StepMark(props: { state: StepState }) {
  return <View class={`size-2 rounded-full ${STEP_MARK[props.state]}`} />;
}

function TaskDetail(props: { task: () => Task }) {
  const card = createMotion({ enter: "fadeInUp", duration: 240 });
  const bot = () => botById(props.task().botId);
  const running = () => props.task().state === "running";

  return (
    <Scroll class="flex-1" fadingEdgeLength={12}>
      <View class="gap-4 p-4">
        <View class="flex-row items-center gap-3">
          <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(props.task().botId)} size="lg" />
          <View class="flex-1 gap-0.5">
            <Text class="text-sm font-medium text-foreground">{bot()?.name}</Text>
            <Text class="text-xs text-muted-foreground">{bot()?.role}</Text>
          </View>
          <StatusBadge state={props.task().state} pulse={running()} />
        </View>

        <Text class="text-base font-medium text-foreground">{props.task().title}</Text>

        <View class="flex-row gap-4">
          <View class="flex-1 gap-0.5">
            <Text class="text-xs text-muted-foreground">用时</Text>
            <Text class="text-sm tabular-nums text-foreground">{elapsed(props.task())}</Text>
          </View>
          <View class="flex-1 gap-0.5">
            <Text class="text-xs text-muted-foreground">tokens</Text>
            <Text class="text-sm tabular-nums text-foreground">{props.task().tokens}</Text>
          </View>
          <View class="flex-1 gap-0.5">
            <Text class="text-xs text-muted-foreground">进度</Text>
            <Text class="text-sm tabular-nums text-foreground">{progressOf(props.task())}%</Text>
          </View>
        </View>

        <View class="gap-2">
          <Text class="text-xs text-muted-foreground">步骤</Text>
          <Each of={props.task().steps} key={(s) => s.id}>
            {(step) => (
              <View class="flex-row items-center gap-2">
                <View class="w-2 items-center">
                  <StepMark state={step().state} />
                </View>
                <Text class={`flex-1 text-sm ${step().state === "pending" ? "text-muted-foreground" : "text-foreground"}`}>
                  {step().label}
                </Text>
                <Text class="text-xs text-muted-foreground">{STEP_LABEL[step().state]}</Text>
              </View>
            )}
          </Each>
        </View>

        <If when={props.task().state === "needs_approval"}>
          <View class="gap-2 rounded-lg border border-border bg-muted p-3" style={card.style}>
            <Text class="text-xs text-approval">需要你批准</Text>
            <Text class="text-sm text-foreground">{props.task().approval?.action}</Text>
            <Text class="text-xs text-muted-foreground">{props.task().approval?.detail}</Text>
            <View class="flex-row gap-2 pt-1">
              <Button label="批准" onPress={() => approve(props.task().id)} />
              <Button label="拒绝" variant="danger" onPress={() => reject(props.task().id)} />
            </View>
          </View>
        </If>

        <If when={props.task().state === "failed"}>
          <View class="gap-2 rounded-lg border border-border bg-muted p-3">
            <Text class="text-xs text-failed">失败原因</Text>
            <Text class="text-sm text-foreground">{props.task().error}</Text>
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
    <View class="flex-1 items-center justify-center gap-1 p-6">
      <Text class="text-sm text-foreground">没有选中的任务</Text>
      <Text class="text-xs text-muted-foreground">在左边选一条，看它的步骤和结果</Text>
    </View>
  );
}

export function Inspector() {
  return (
    <View class="w-80 border-s border-border bg-background">
      <If when={selectedTask()} else={<EmptyInspector />}>
        {(task) => <TaskDetail task={task} />}
      </If>
    </View>
  );
}
