import { createMotion, Scroll, Text, View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { StatusBadge } from "../ui/badge";
import { botById, botMood, elapsed, progressOf, selectedId, selectedTask, visibleTasks, type Task } from "./store";

/**
 * 任务列表：三条泳道（待批准 / 进行中 / 已结束），每行五列固定栏位 + 末尾一个 chevron。
 * 选中行有一条主色刻线；进行中的行底下有一条随步骤推进的细进度线。
 * 进场是波浪：每行延迟 40ms，最多算到第 8 行。
 */

const SECTIONS: { id: string; title: string; match: (t: Task) => boolean }[] = [
  { id: "approval", title: "待批准", match: (t) => t.state === "needs_approval" },
  { id: "running", title: "进行中", match: (t) => t.state === "running" || t.state === "queued" },
  { id: "ended", title: "已结束", match: (t) => t.state === "done" || t.state === "failed" },
];

function TaskRow(props: { task: () => Task; index: number }) {
  const enter = createMotion({ enter: "fadeInUp", duration: 240, delay: Math.min(props.index, 8) * 40 });
  const task = () => props.task();
  const selected = () => selectedTask()?.id === task().id;
  const bot = () => botById(task().botId);
  return (
    <BaseButton
      testID={`task-${task().id}`}
      selected={selected()}
      onPress={() => selectedId.set(task().id)}
      class="group relative h-11 w-full flex-row items-center gap-3 overflow-hidden rounded-lg px-3 transition-colors hover:bg-accent/50 active:bg-accent/70 selected:bg-accent"
      style={enter.style}
    >
      <View
        class="absolute bottom-2.5 start-0 top-2.5 w-0.5 rounded-full bg-primary transition-opacity duration-150"
        style={{ opacity: selected() ? 1 : 0 }}
      />
      <View class="w-[76px]">
        <StatusBadge state={task().state} pulse={task().state === "running"} />
      </View>
      <Text class={`flex-1 truncate text-sm ${selected() ? "font-medium" : ""} text-foreground`}>{task().title}</Text>
      <View class="w-24 flex-row items-center gap-1.5">
        <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} size="sm" />
        <Text class="truncate text-xs text-muted-foreground">{bot()?.name}</Text>
      </View>
      <Text class="w-14 text-end text-xs tabular-nums text-muted-foreground">{task().tokens.toLocaleString("en-US")}</Text>
      <Text class="w-14 text-end text-xs tabular-nums text-muted-foreground">{elapsed(task())}</Text>
      <Text
        class={`w-3 text-end text-sm text-muted-foreground transition-all duration-150 group-hover:translate-x-0.5 ${
          selected() ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
      >
        ›
      </Text>
      <If when={task().state === "running"}>
        <View class="absolute bottom-0 end-3 start-3 h-px">
          <View
            class="h-full w-full origin-left bg-running/50 transition-transform duration-500 ease-out"
            style={{ scale: [progressOf(task()) / 100, 1] }}
          />
        </View>
      </If>
    </BaseButton>
  );
}

function Section(props: { id: string; title: string; match: (t: Task) => boolean }) {
  const rows = () => visibleTasks().filter(props.match);
  return (
    <If when={rows().length > 0}>
      <View class="gap-1">
        <View class="flex-row items-center gap-2 px-3 pb-0.5 pt-4">
          <Text class="text-[11px] font-medium tracking-widest text-muted-foreground">{props.title}</Text>
          <Text class="rounded-full bg-muted px-1.5 py-px text-[10px] tabular-nums text-muted-foreground">
            {rows().length}
          </Text>
          <View class="h-px flex-1 bg-border/70" />
        </View>
        <Each of={rows()} key={(t) => t.id}>
          {(task, index) => <TaskRow task={task} index={index()} />}
        </Each>
      </View>
    </If>
  );
}

export function TaskList() {
  return (
    <View class="min-w-0 flex-1">
      <View class="h-9 flex-row items-center gap-3 border-b border-border/70 px-5">
        <Text class="w-[76px] text-[11px] text-muted-foreground">状态</Text>
        <Text class="flex-1 text-[11px] text-muted-foreground">任务</Text>
        <Text class="w-24 text-[11px] text-muted-foreground">Bot</Text>
        <Text class="w-14 text-end text-[11px] text-muted-foreground">tokens</Text>
        <Text class="w-14 text-end text-[11px] text-muted-foreground">用时</Text>
        <View class="w-3" />
      </View>

      <Scroll class="flex-1" fadingEdgeLength={12}>
        <View class="gap-1 px-2 pb-4">
          <Each of={SECTIONS} key={(s) => s.id}>
            {(section) => <Section id={section().id} title={section().title} match={section().match} />}
          </Each>

          <If when={visibleTasks().length === 0}>
            <View class="items-center gap-2 px-4 pt-20">
              <View class="size-10 items-center justify-center rounded-xl border border-border bg-card">
                <View class="size-2.5 rotate-45 rounded-[3px] bg-muted-foreground/60" />
              </View>
              <Text class="text-sm font-medium text-foreground">这里还没有任务</Text>
              <Text class="text-xs text-muted-foreground">在上方派一个活，或者换一个筛选</Text>
            </View>
          </If>
        </View>
      </Scroll>
    </View>
  );
}
