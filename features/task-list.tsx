import { Scroll, Text, View } from "nsh";
import { Button as BaseButton, ContextMenu, MenuItem, MenuSeparator } from "nsh/base";
import { Icon, type IconName } from "../ui/icon";
import {
  approve,
  botById,
  connection,
  elapsed,
  query,
  reject,
  selectedId,
  selectedTask,
  tasks,
  visibleTasks,
  type Task,
  type TaskState,
} from "./store";

/**
 * 任务列表：按状态分三段（待批准 / 进行中 / 已结束），每行是「状态图标｜标题｜助手｜用时」四列。
 * 列宽固定、数字右对齐用等宽数字，扫一列就能比较；选中的行是一块洗色底，没有左侧色条。
 * 右键任何一行都能批准 / 拒绝——和菜单栏、快捷键走同一批动作。
 * 首次连接时给三行骨架，不留一块无解释的空白。
 */

const SECTIONS: { id: string; title: string; match: (t: Task) => boolean }[] = [
  { id: "approval", title: "待批准", match: (t) => t.state === "needs_approval" },
  { id: "running", title: "进行中", match: (t) => t.state === "running" || t.state === "queued" },
  { id: "ended", title: "已结束", match: (t) => t.state === "done" || t.state === "failed" },
];

const STATE_ICON: Record<TaskState, IconName> = {
  queued: "clock",
  running: "activity",
  needs_approval: "alert",
  done: "check-circle",
  failed: "circle-x",
};

const STATE_TINT: Record<TaskState, string> = {
  queued: "tint-faint",
  running: "tint-running",
  needs_approval: "tint-approval",
  done: "tint-faint",
  failed: "tint-failed",
};

/** 助手身份色的 6px 小圆点，和头像同一套 5 色 */
const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

const MENU_POPUP = "min-w-[168px] rounded-lg border border-border bg-popover p-1 shadow-lg";
const MENU_ITEM =
  "h-7 flex-row items-center rounded-[4px] px-2 text-[13px] text-foreground hover:bg-accent focus:bg-accent active:bg-selected";

function StateIcon(props: { state: TaskState }) {
  return (
    <Icon
      name={STATE_ICON[props.state]}
      class={`size-4 ${STATE_TINT[props.state]} ${props.state === "running" ? "animate-pulse" : ""}`}
    />
  );
}

function TaskRow(props: { task: () => Task }) {
  const task = () => props.task();
  const selected = () => selectedTask()?.id === task().id;
  const quiet = () => task().state === "done" || task().state === "failed";
  const bot = () => botById(task().botId);
  const row = (
    <BaseButton
      testID={`task-${task().id}`}
      selected={selected()}
      onPress={() => selectedId.set(task().id)}
      class="h-[42px] w-full flex-row items-center gap-2.5 rounded-lg px-2 transition-colors duration-100 hover:bg-accent active:bg-selected selected:bg-selected"
    >
      <StateIcon state={task().state} />
      <Text
        class={`min-w-0 flex-1 truncate text-[13px] ${
          selected() || task().state === "needs_approval" ? "font-medium" : ""
        } ${quiet() ? "text-muted-foreground" : "text-foreground"}`}
      >
        {task().title}
      </Text>
      <View class="w-[64px] shrink-0 flex-row items-center gap-1.5">
        <View class={`size-1.5 shrink-0 rounded-full ${HUE_DOT[bot()?.hue ?? 1] ?? HUE_DOT[1]}`} />
        <Text class="truncate text-xs text-muted-foreground">{bot()?.name ?? "小助"}</Text>
      </View>
      <Text class="w-12 shrink-0 text-end text-[11px] tabular-nums text-faint">{elapsed(task())}</Text>
    </BaseButton>
  );

  return (
    <ContextMenu popupClass={MENU_POPUP} backdropClass="bg-black/20" trigger={row}>
      <If when={task().state === "needs_approval"}>
        <MenuItem class={MENU_ITEM} onSelect={() => approve(task().id)}>
          <Text>批准</Text>
        </MenuItem>
        <MenuItem class={MENU_ITEM} onSelect={() => reject(task().id)}>
          <Text>拒绝</Text>
        </MenuItem>
        <MenuSeparator class="mx-1 my-1 h-px bg-border" />
      </If>
      <MenuItem class={MENU_ITEM} onSelect={() => selectedId.set(task().id)}>
        <Text>查看详情</Text>
      </MenuItem>
    </ContextMenu>
  );
}

function Section(props: { id: string; title: string; match: (t: Task) => boolean }) {
  const rows = () => visibleTasks().filter(props.match);
  return (
    <If when={rows().length > 0}>
      <View class="gap-px pt-3">
        <View class="h-7 flex-row items-center gap-1.5 px-2">
          <Text class="text-xs font-medium text-muted-foreground">{props.title}</Text>
          <Text class="text-[11px] tabular-nums text-faint">{rows().length}</Text>
        </View>
        <Each of={rows()} key={(t) => t.id}>
          {(task) => <TaskRow task={task} />}
        </Each>
      </View>
    </If>
  );
}

function Skeleton() {
  return (
    <If when={connection() === "connecting" && tasks().length === 0}>
      <View class="gap-2 px-2 pt-8">
        <Each of={[0, 1, 2]} key={(n) => String(n)}>
          {(n) => (
            <View class="h-[42px] flex-row items-center gap-2.5 px-2">
              <View class="size-4 shrink-0 animate-pulse rounded-full bg-muted" />
              <View
                class={`h-3 animate-pulse rounded bg-muted ${
                  n() === 0 ? "w-48" : n() === 1 ? "w-36" : "w-56"
                }`}
              />
            </View>
          )}
        </Each>
      </View>
    </If>
  );
}

function Empty() {
  const searching = () => query().trim().length > 0;
  return (
    <If when={visibleTasks().length === 0 && connection() !== "connecting"}>
      <View class="items-center gap-1.5 px-6 pt-24">
        <View class="size-10 items-center justify-center rounded-full bg-secondary">
          <Icon name="inbox" class="size-5 tint-faint" />
        </View>
        <Text class="mt-2 text-[13px] font-medium text-foreground">
          {searching() ? "没有匹配的任务" : "这里还没有任务"}
        </Text>
        <Text class="text-center text-xs leading-relaxed text-muted-foreground">
          {searching() ? "换个关键词，或者清空搜索" : "在上面的输入框派一个活，它会出现在这里"}
        </Text>
      </View>
    </If>
  );
}

export function TaskList() {
  return (
    <View class="min-w-0 flex-1">
      <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="px-2 pb-6 pt-1">
          <Skeleton />
          <Each of={SECTIONS} key={(s) => s.id}>
            {(section) => <Section id={section().id} title={section().title} match={section().match} />}
          </Each>
          <Empty />
        </View>
      </Scroll>
    </View>
  );
}
