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
  summaryOf,
  tasks,
  visibleTasks,
  type Task,
  type TaskState,
} from "./store";

/**
 * 任务列表：固定 372pt 的浏览列，右侧留给详情。
 * 每条是双行：状态图标｜标题 / 助手（身份色点 + 名字 · 摘要），末尾是用时。
 * 摘要说清这条任务在干什么——待批准写要批的动作，进行中写当前步骤，已结束写结果或失败原因。
 * 选中是一条抬起的白色卡片（细描边 + 一点投影）；右键任何一行都能批准 / 拒绝 / 查看详情。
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
      class={`mt-0.5 size-4 ${STATE_TINT[props.state]} ${props.state === "running" ? "animate-pulse" : ""}`}
    />
  );
}

function TaskRow(props: { task: () => Task }) {
  const task = () => props.task();
  const selected = () => selectedTask()?.id === task().id;
  const bot = () => botById(task().botId);
  const titleTone = () =>
    selected() || task().state === "needs_approval"
      ? "font-medium text-foreground"
      : task().state === "done"
        ? "text-muted-foreground"
        : "text-foreground";
  const row = (
    <BaseButton
      testID={`task-${task().id}`}
      selected={selected()}
      onPress={() => selectedId.set(task().id)}
      class={`w-full flex-row items-start gap-3 rounded-xl border px-2.5 py-2.5 transition-colors duration-100 ${
        selected()
          ? "border-border bg-card shadow-sm"
          : "border-transparent hover:bg-accent active:bg-selected"
      }`}
    >
      <StateIcon state={task().state} />
      <View class="min-w-0 flex-1 flex-col gap-1">
        <Text class={`truncate text-[13px] leading-5 ${titleTone()}`}>{task().title}</Text>
        <View class="flex-row items-center gap-1.5">
          <View class={`size-1.5 shrink-0 rounded-full ${HUE_DOT[bot()?.hue ?? 1] ?? HUE_DOT[1]}`} />
          <Text class="shrink-0 text-[11px] leading-4 text-muted-foreground">{bot()?.name ?? "小助"}</Text>
          <Text class="shrink-0 text-[11px] leading-4 text-faint">·</Text>
          <Text class="min-w-0 flex-1 truncate text-[11px] leading-4 text-muted-foreground">{summaryOf(task())}</Text>
        </View>
      </View>
      <Text class="shrink-0 pt-0.5 text-[11px] leading-5 tabular-nums text-faint">{elapsed(task())}</Text>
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
  const amber = () => props.id === "approval";
  return (
    <If when={rows().length > 0}>
      <View class="gap-0.5 pt-4">
        <View class="h-7 flex-row items-center gap-1.5 px-2">
          <Text class="text-[11px] font-semibold tracking-[0.08em] text-faint">{props.title}</Text>
          <Text class={`tabular-nums text-[11px] ${amber() ? "font-semibold text-approval" : "text-faint"}`}>
            {rows().length}
          </Text>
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
      <View class="gap-1 px-2.5 pt-10">
        <Each of={[0, 1, 2]} key={(n) => String(n)}>
          {(n) => (
            <View class="flex-row items-start gap-3 py-2.5">
              <View class="mt-0.5 size-4 shrink-0 animate-pulse rounded-full bg-muted" />
              <View class="min-w-0 flex-1 flex-col gap-2">
                <View
                  class={`h-3 animate-pulse rounded bg-muted ${
                    n() === 0 ? "w-48" : n() === 1 ? "w-36" : "w-56"
                  }`}
                />
                <View class="h-2.5 w-28 animate-pulse rounded bg-muted" />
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
  return (
    <If when={visibleTasks().length === 0 && connection() !== "connecting"}>
      <View class="items-center gap-1.5 px-6 pt-24">
        <View class="mb-1 size-11 items-center justify-center rounded-xl border border-border bg-card shadow-sm">
          <Icon name="inbox" class="size-5 tint-faint" />
        </View>
        <Text class="mt-2 text-[13px] font-semibold text-foreground">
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
    <View class="w-[372px] shrink-0 border-e border-border">
      <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="px-3 pb-8 pt-2">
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
