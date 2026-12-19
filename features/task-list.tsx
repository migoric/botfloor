import { createMotion, Scroll, Text, View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { StatusBadge } from "../ui/badge";
import { botById, elapsed, selectedId, selectedTask, visibleTasks, type Task } from "./store";

/**
 * 任务列表：三条泳道（待批准 / 进行中 / 已结束），每行五列固定栏位，
 * 表头和行共用同一套列宽，数字靠右对齐。
 */

const SECTIONS: { id: string; title: string; match: (t: Task) => boolean }[] = [
  { id: "approval", title: "待批准", match: (t) => t.state === "needs_approval" },
  { id: "running", title: "进行中", match: (t) => t.state === "running" || t.state === "queued" },
  { id: "ended", title: "已结束", match: (t) => t.state === "done" || t.state === "failed" },
];

function TaskRow(props: { task: () => Task }) {
  const enter = createMotion({ enter: "fadeInUp", duration: 220 });
  const selected = () => selectedTask()?.id === props.task().id;
  return (
    <BaseButton
      testID={`task-${props.task().id}`}
      selected={selected()}
      onPress={() => selectedId.set(props.task().id)}
      class="h-10 w-full flex-row items-center gap-3 rounded-md px-2 hover:bg-accent/60 active:bg-accent selected:bg-accent"
      style={enter.style}
    >
      <View class="w-16">
        <StatusBadge state={props.task().state} pulse={props.task().state === "running"} />
      </View>
      <Text class={`flex-1 truncate text-sm ${selected() ? "font-medium" : ""} text-foreground`}>
        {props.task().title}
      </Text>
      <Text class="w-16 truncate text-xs text-muted-foreground">{botById(props.task().botId)?.name}</Text>
      <Text class="w-16 text-end text-xs tabular-nums text-muted-foreground">{props.task().tokens}</Text>
      <Text class="w-14 text-end text-xs tabular-nums text-muted-foreground">{elapsed(props.task())}</Text>
    </BaseButton>
  );
}

function Section(props: { id: string; title: string; match: (t: Task) => boolean }) {
  const rows = () => visibleTasks().filter(props.match);
  return (
    <If when={rows().length > 0}>
      <View class="gap-1">
        <View class="flex-row items-center gap-2 px-2 pt-3">
          <Text class="text-xs text-muted-foreground">{props.title}</Text>
          <Text class="text-xs tabular-nums text-muted-foreground">{rows().length}</Text>
        </View>
        <Each of={rows()} key={(t) => t.id}>
          {(task) => <TaskRow task={task} />}
        </Each>
      </View>
    </If>
  );
}

export function TaskList() {
  return (
    <View class="min-w-0 flex-1">
      <View class="h-9 flex-row items-center gap-3 border-b border-border px-4">
        <Text class="w-16 text-xs text-muted-foreground">状态</Text>
        <Text class="flex-1 text-xs text-muted-foreground">任务</Text>
        <Text class="w-16 text-xs text-muted-foreground">Bot</Text>
        <Text class="w-16 text-end text-xs text-muted-foreground">tokens</Text>
        <Text class="w-14 text-end text-xs text-muted-foreground">用时</Text>
      </View>

      <Scroll class="flex-1" fadingEdgeLength={12}>
        <View class="gap-1 px-2 pb-3">
          <Each of={SECTIONS} key={(s) => s.id}>
            {(section) => <Section id={section().id} title={section().title} match={section().match} />}
          </Each>

          <If when={visibleTasks().length === 0}>
            <View class="items-center gap-1 px-4 pt-16">
              <Text class="text-sm text-foreground">这里还没有任务</Text>
              <Text class="text-xs text-muted-foreground">在上方派一个活，或者换一个筛选</Text>
            </View>
          </If>
        </View>
      </Scroll>
    </View>
  );
}
