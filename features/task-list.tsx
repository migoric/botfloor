import { Scroll, Text, View } from "nsh";
import { Button as BaseButton, ContextMenu, MenuItem, MenuSeparator } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { springRise, waveDelay } from "../ui/motion";
import {
  approve,
  botById,
  botMood,
  connection,
  elapsed,
  query,
  redispatch,
  reject,
  selectedId,
  selectedTask,
  summaryOf,
  tasks,
  view,
  visibleTasks,
  type Task,
} from "./store";

/**
 * 任务流水（v32「清风」）：软圆角白瓷行 + 莫兰迪角色图标头像。
 * 选中行是一整块淡青薄雾色（无边框黑线），右侧用状态圆点或「待批」琥珀胶囊提示。
 */

const SECTIONS: { id: string; title: string; match: (t: Task) => boolean }[] = [
  { id: "approval", title: "待你拍板", match: (t) => t.state === "needs_approval" },
  { id: "running", title: "正在执行", match: (t) => t.state === "running" || t.state === "queued" },
  { id: "ended", title: "已结束", match: (t) => t.state === "done" || t.state === "failed" },
];

const MENU_POPUP =
  "min-w-[168px] origin-top-left rounded-2xl border border-border/70 bg-popover p-1.5 shadow-xl transition-[opacity,transform] duration-150 ease-out";
const MENU_START = "opacity-0 -translate-y-1 scale-[0.98]";
const MENU_END = "opacity-0 scale-[0.98]";
const MENU_ITEM =
  "h-8 flex-row items-center rounded-xl px-2.5 text-small text-foreground transition-colors duration-100 hover:bg-accent focus:bg-accent active:bg-selected";

function TaskRow(props: { task: () => Task; index: number }) {
  const task = () => props.task();
  const selected = () => view() === "tasks" && selectedTask()?.id === task().id;
  const waiting = () => task().state === "needs_approval";
  const bot = () => botById(task().botId);
  const enter = springRise({ delay: waveDelay(props.index, 24), distance: 8 });

  const row = (
    <View class="px-2.5 pb-1" style={enter.style}>
      <BaseButton
        testID={`task-${task().id}`}
        onPress={() => selectedId.set(task().id)}
        class={`w-full flex-row items-center gap-2.5 rounded-2xl px-2.5 py-2.5 text-left transition-all duration-200 ${
          selected() ? "bg-selected" : "hover:bg-secondary/55 active:bg-accent/60"
        }`}
      >
        <BotAvatar
          hue={bot()?.hue ?? 1}
          mood={botMood(task().botId)}
          name={bot()?.name}
          size="sm"
        />
        <View class="min-w-0 flex-1 gap-1">
          <Text
            class={`truncate text-body leading-5 ${selected() ? "font-semibold" : "font-medium"} text-foreground`}
            style={{ numberOfLines: 1 }}
          >
            {task().title}
          </Text>
          <View class="flex-row items-center gap-1.5">
            <Text class="shrink-0 text-caption leading-4 text-muted-foreground">{bot()?.name ?? "小助"}</Text>
            <Text class="shrink-0 text-caption leading-4 text-faint">·</Text>
            <Text
              class={`min-w-0 flex-1 truncate text-caption leading-4 ${task().state === "failed" ? "text-failed" : "text-faint"}`}
              style={{ numberOfLines: 1 }}
            >
              {summaryOf(task())}
            </Text>
          </View>
        </View>

        <View class="shrink-0 flex-row items-center gap-1.5">
          <If
            when={waiting()}
            else={
              <View class="flex-row items-center gap-1.5">
                <If when={task().state === "running"}>
                  <View class="size-1.5 rounded-full bg-signal animate-pulse" />
                </If>
                <If when={task().state === "failed"}>
                  <View class="size-1.5 rounded-full bg-failed" />
                </If>
                <Text class="text-caption tabular-nums leading-4 text-faint">{elapsed(task())}</Text>
              </View>
            }
          >
            <View class="rounded-full bg-approval/10 px-2 py-0.5">
              <Text class="text-[10px] font-semibold leading-4 text-approval">待批</Text>
            </View>
          </If>
        </View>
      </BaseButton>
    </View>
  );

  return (
    <ContextMenu
      popupClass={MENU_POPUP}
      popupStartingClass={MENU_START}
      popupEndingClass={MENU_END}
      backdropClass="bg-black/20"
      trigger={row}
    >
      <If when={task().state === "needs_approval"}>
        <MenuItem class={MENU_ITEM} onSelect={() => approve(task().id)}>
          <Text>批准</Text>
        </MenuItem>
        <MenuItem class={MENU_ITEM} onSelect={() => reject(task().id)}>
          <Text>拒绝</Text>
        </MenuItem>
        <MenuSeparator class="mx-2 my-1 h-px bg-border/70" />
      </If>
      <If when={task().state === "failed"}>
        <MenuItem class={MENU_ITEM} onSelect={() => void redispatch(task().id)}>
          <Text>再派一次</Text>
        </MenuItem>
        <MenuSeparator class="mx-2 my-1 h-px bg-border/70" />
      </If>
      <MenuItem class={MENU_ITEM} onSelect={() => selectedId.set(task().id)}>
        <Text>查看详情</Text>
      </MenuItem>
    </ContextMenu>
  );
}

function Section(props: { id: string; title: string; match: (t: Task) => boolean }) {
  const rows = () => visibleTasks().filter(props.match);
  const amber = () => props.id === "approval";
  return (
    <If when={rows().length > 0}>
      <View class="pt-3">
        <View class="h-6 flex-row items-center gap-2 px-5 pb-1">
          <If when={amber()}>
            <View class="size-1.5 rounded-full bg-approval" />
          </If>
          <Text class={`shrink-0 text-caption font-semibold ${amber() ? "text-approval" : "text-muted-foreground"}`}>
            {props.title}
          </Text>
          <Text class={`shrink-0 text-caption tabular-nums ${amber() ? "text-approval" : "text-faint"}`}>
            {rows().length}
          </Text>
        </View>
        <View>
          <Each of={rows()} key={(t) => t.id}>
            {(task, index) => <TaskRow task={task} index={index()} />}
          </Each>
        </View>
      </View>
    </If>
  );
}

function Skeleton() {
  return (
    <If when={connection() === "connecting" && tasks().length === 0}>
      <View class="gap-2.5 px-5 pt-5">
        <Each of={[0, 1, 2]} key={(n) => String(n)}>
          {(n) => (
            <View class="flex-row items-center gap-3 rounded-2xl bg-secondary/35 p-3">
              <View class="size-[26px] shrink-0 rounded-[9px] bg-secondary animate-pulse" />
              <View class="min-w-0 flex-1 flex-col gap-2">
                <View class={`h-3 rounded-full bg-secondary animate-pulse ${n() === 0 ? "w-40" : n() === 1 ? "w-32" : "w-44"}`} />
                <View class="h-2.5 w-24 rounded-full bg-secondary animate-pulse" />
              </View>
            </View>
          )}
        </Each>
      </View>
    </If>
  );
}

function Empty() {
  const searching = () => query().trim().length > 0;
  const enter = springRise({ distance: 6 });
  return (
    <If when={visibleTasks().length === 0 && connection() !== "connecting"}>
      <View class="items-center px-6 py-14" style={enter.style}>
        <View class="size-11 items-center justify-center rounded-2xl bg-secondary/70">
          <Text class="text-subhead text-muted-foreground">∅</Text>
        </View>
        <Text class="mt-3 text-body font-semibold text-foreground">{searching() ? "没有匹配的任务" : "这里还没有任务"}</Text>
        <Text class="mt-1 text-center text-small leading-relaxed text-muted-foreground">
          {searching() ? "换个关键词，或者清空搜索" : "在上面的输入框派一个活，它会出现在这里"}
        </Text>
      </View>
    </If>
  );
}

export function TaskList() {
  return (
    <Scroll class="min-h-0 flex-1" fadingEdgeLength={10}>
      <View class="pb-5">
        <Skeleton />
        <Each of={SECTIONS} key={(s) => s.id}>
          {(section) => <Section id={section().id} title={section().title} match={section().match} />}
        </Each>
        <Empty />
      </View>
    </Scroll>
  );
}
