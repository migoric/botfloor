import { createMotion, Scroll, Text, View } from "nsh";
import { Button as BaseButton, ContextMenu, MenuItem, MenuSeparator } from "nsh/base";
import { Icon, type IconName } from "../ui/icon";
import { Spinner } from "../ui/progress";
import { enterSpec, riseIn, waveDelay } from "../ui/motion";
import {
  approve,
  botById,
  connection,
  elapsed,
  query,
  redispatch,
  reject,
  selectedId,
  selectedTask,
  summaryOf,
  taskCode,
  tasks,
  visibleTasks,
  type Task,
  type TaskState,
} from "./store";
import { MONO } from "../ui/type";

/**
 * 任务列表（v19）：坐在骨白坐标格上的一列行，默认透明、没有分隔线。
 * 每条双行：状态（进行中是转圈，其余是图标）｜标题 / 助手（身份色点 + 名字 · 摘要），末尾用时与编号。
 * 悬停时整行浮成一张白卡（细边 + 轻影）；选中是一条白卡 + 左侧 2px 信号橙竖条（从中间展开）。
 * 分组标题是「方块刻度 + 小标签 + 细线 + 计数」。
 * 列表像一波水纹进来：每行淡入上浮 6pt，相隔 34ms、最多等 8 行；之后轮询刷新不会重播。
 * 右键任何一行都能批准 / 拒绝 / 查看详情，菜单从左上角长出来（150ms）。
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

const MENU_POPUP =
  "min-w-[168px] origin-top-left rounded-[8px] border border-border bg-popover p-1 shadow-lg transition-[opacity,transform] duration-150 ease-out";
const MENU_START = "opacity-0 -translate-y-1 scale-[0.97]";
const MENU_END = "opacity-0 scale-[0.97]";
const MENU_ITEM =
  "h-7 flex-row items-center rounded-[5px] px-2 text-[13px] text-foreground transition-colors duration-100 hover:bg-accent focus:bg-accent active:bg-selected";

function StateIcon(props: { state: TaskState }) {
  if (props.state === "running") {
    return (
      <View class="mt-[3px] size-4 shrink-0 items-center justify-center">
        <Spinner size={13} />
      </View>
    );
  }
  return <Icon name={STATE_ICON[props.state]} class={`mt-[2px] size-4 ${STATE_TINT[props.state]}`} />;
}

function TaskRow(props: { task: () => Task; index: number }) {
  const task = () => props.task();
  const selected = () => selectedTask()?.id === task().id;
  const bot = () => botById(task().botId);
  const emphasize = () => selected() || task().state === "needs_approval";
  const enter = createMotion({ enter: enterSpec(waveDelay(props.index), 6, 380) });

  const row = (
    <BaseButton
      testID={`task-${task().id}`}
      selected={selected()}
      onPress={() => selectedId.set(task().id)}
      style={enter.style}
      class={`relative w-full flex-row items-start gap-3 overflow-hidden rounded-[10px] border px-3 py-2.5 transition-[background-color,border-color,box-shadow] duration-200 ease-out ${
        selected()
          ? "border-foreground/10 bg-card shadow-md"
          : "border-transparent hover:border-border hover:bg-card hover:shadow-sm active:bg-card"
      }`}
    >
      {/* 选中的信号条：从中间向两头展开（scaleY 过渡），只在选中行出现 */}
      <View
        class={`absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full bg-signal transition-transform duration-300 ease-out ${
          selected() ? "scale-y-100" : "scale-y-0"
        }`}
        style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      />
      <StateIcon state={task().state} />
      <View class="min-w-0 flex-1 flex-col gap-1">
        <Text class={`truncate text-[13px] leading-[1.45] text-foreground ${emphasize() ? "font-medium" : ""}`}>
          {task().title}
        </Text>
        <View class="flex-row items-center gap-1.5">
          <View class={`size-1.5 shrink-0 rounded-full ${HUE_DOT[bot()?.hue ?? 1] ?? HUE_DOT[1]}`} />
          <Text class="shrink-0 text-[11.5px] leading-4 text-muted-foreground">{bot()?.name ?? "小助"}</Text>
          <Text class="shrink-0 text-[11px] leading-4 text-faint">·</Text>
          <Text
            class={`min-w-0 flex-1 truncate text-[11.5px] leading-4 ${
              task().state === "failed" ? "text-destructive" : "text-muted-foreground"
            }`}
          >
            {summaryOf(task())}
          </Text>
        </View>
      </View>
      <View class="shrink-0 items-end gap-1 pt-px">
        <Text class="text-[11px] leading-[1.45] tabular-nums text-faint">{elapsed(task())}</Text>
        <Text class="text-[10px] leading-none text-faint" style={{ fontFamily: MONO }}>
          {taskCode(task().id)}
        </Text>
      </View>
    </BaseButton>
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
        <MenuSeparator class="mx-1 my-1 h-px bg-border" />
      </If>
      <If when={task().state === "failed"}>
        <MenuItem class={MENU_ITEM} onSelect={() => void redispatch(task().id)}>
          <Text>再派一次</Text>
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
        <View class="h-7 flex-row items-center gap-2 px-3">
          <View class={`size-[6px] shrink-0 rounded-[1.5px] ${amber() ? "bg-signal" : "bg-foreground/25"}`} />
          <Text class={`shrink-0 text-[10.5px] font-semibold tracking-[0.02em] ${amber() ? "text-approval" : "text-muted-foreground"}`}>
            {props.title}
          </Text>
          <View class={`h-px min-w-2 flex-1 ${amber() ? "bg-approval/25" : "bg-border"}`} />
          <Text class={`shrink-0 text-[10.5px] tabular-nums ${amber() ? "font-semibold text-approval" : "text-faint"}`}>
            {rows().length}
          </Text>
        </View>
        <Each of={rows()} key={(t) => t.id}>
          {(task, index) => <TaskRow task={task} index={index()} />}
        </Each>
      </View>
    </If>
  );
}

function Skeleton() {
  return (
    <If when={connection() === "connecting" && tasks().length === 0}>
      <View class="gap-1 px-2.5 pt-8">
        <Each of={[0, 1, 2]} key={(n) => String(n)}>
          {(n) => (
            <View class="flex-row items-start gap-2.5 py-2.5">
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
  const enter = riseIn({ distance: 6, duration: 340 });
  return (
    <If when={visibleTasks().length === 0 && connection() !== "connecting"}>
      <View class="items-center gap-1.5 px-6 pt-20" style={enter.style}>
        <View
          class="mb-2 size-11 items-center justify-center rounded-[12px] bg-primary"
          style={{ boxShadow: "0 8px 20px -10px rgba(14,14,16,0.45), inset 0 1px 0 rgba(255,255,255,0.12)" }}
        >
          <Icon name="inbox" class="size-[18px] tint-signal" />
        </View>
        <Text class="text-[13.5px] font-medium text-foreground">
          {searching() ? "没有匹配的任务" : "这里还没有任务"}
        </Text>
        <Text class="text-center text-[12px] leading-relaxed text-muted-foreground">
          {searching() ? "换个关键词，或者清空搜索" : "在上面的输入框派一个活，它会出现在这里"}
        </Text>
      </View>
    </If>
  );
}

export function TaskList() {
  return (
    <Scroll class="min-h-0 flex-1" fadingEdgeLength={14}>
      <View class="px-2.5 pb-10 pt-1">
        <Skeleton />
        <Each of={SECTIONS} key={(s) => s.id}>
          {(section) => <Section id={section().id} title={section().title} match={section().match} />}
        </Each>
        <Empty />
      </View>
    </Scroll>
  );
}
