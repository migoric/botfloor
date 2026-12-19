import { Scroll, Text, View } from "nsh";
import { Button as BaseButton, ContextMenu, MenuItem, MenuSeparator } from "nsh/base";
import { StatusBadge } from "../ui/badge";
import {
  approve,
  botById,
  elapsed,
  reject,
  retry,
  selectedId,
  selectedTask,
  visibleTasks,
  type Task,
} from "./store";

/**
 * 任务列表：三条泳道，没有表头、没有列线、没有进度条装饰。
 * 每行是：状态点｜标题｜交给谁｜用时。当前行是一块洗色底。
 * 右键一行能直接批准 / 拒绝 / 重试——和菜单栏、快捷键走同一批动作。
 */

const SECTIONS: { id: string; title: string; match: (t: Task) => boolean }[] = [
  { id: "approval", title: "待批准", match: (t) => t.state === "needs_approval" },
  { id: "running", title: "进行中", match: (t) => t.state === "running" || t.state === "queued" },
  { id: "ended", title: "已结束", match: (t) => t.state === "done" || t.state === "failed" },
];

const MENU_POPUP = "min-w-[168px] rounded-lg border border-border bg-popover p-1 shadow-lg";
const MENU_ITEM =
  "h-7 flex-row items-center rounded-[4px] px-2 text-[13px] text-foreground hover:bg-accent focus:bg-accent active:bg-selected";

function TaskRow(props: { task: () => Task }) {
  const task = () => props.task();
  const selected = () => selectedTask()?.id === task().id;
  const quiet = () => task().state === "done" || task().state === "failed";
  const row = (
    <BaseButton
      testID={`task-${task().id}`}
      selected={selected()}
      onPress={() => selectedId.set(task().id)}
      class="h-9 w-full flex-row items-center gap-2.5 rounded-md px-2 transition-colors duration-100 hover:bg-accent active:bg-selected selected:bg-selected"
    >
      <StatusDot state={task().state} />
      <Text class={`flex-1 truncate text-[13px] ${selected() ? "font-medium" : ""} ${quiet() ? "text-muted-foreground" : "text-foreground"}`}>
        {task().title}
      </Text>
      <Text class="w-12 truncate text-xs text-muted-foreground">{botById(task().botId)?.name}</Text>
      <Text class="w-10 text-end text-xs tabular-nums text-faint">{elapsed(task())}</Text>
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
      <If when={task().state === "failed"}>
        <MenuItem class={MENU_ITEM} onSelect={() => retry(task().id)}>
          <Text>重试</Text>
        </MenuItem>
        <MenuSeparator class="mx-1 my-1 h-px bg-border" />
      </If>
      <MenuItem class={MENU_ITEM} onSelect={() => selectedId.set(task().id)}>
        <Text>查看详情</Text>
      </MenuItem>
    </ContextMenu>
  );
}

function StatusDot(props: { state: Task["state"] }) {
  const dot = () => {
    if (props.state === "needs_approval") return "bg-approval";
    if (props.state === "running" || props.state === "queued") return "bg-running";
    if (props.state === "done") return "bg-done";
    if (props.state === "failed") return "bg-failed";
    return "bg-idle";
  };
  return <View class={`size-1.5 shrink-0 rounded-full ${dot()} ${props.state === "running" ? "animate-pulse" : ""}`} />;
}

function Section(props: { id: string; title: string; match: (t: Task) => boolean }) {
  const rows = () => visibleTasks().filter(props.match);
  return (
    <If when={rows().length > 0}>
      <View class="gap-px pt-4">
        <View class="flex-row items-center gap-1.5 px-3.5 pb-1">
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

export function TaskList() {
  return (
    <View class="min-w-0 flex-1">
      <Scroll class="flex-1" fadingEdgeLength={12}>
        <View class="px-2 pb-4">
          <Each of={SECTIONS} key={(s) => s.id}>
            {(section) => <Section id={section().id} title={section().title} match={section().match} />}
          </Each>

          <If when={visibleTasks().length === 0}>
            <View class="items-center gap-1 px-4 pt-24">
              <Text class="text-[13px] font-medium text-foreground">这里还没有任务</Text>
              <Text class="text-xs text-muted-foreground">在上面派一个活，或者换一个视图</Text>
            </View>
          </If>
        </View>
      </Scroll>
    </View>
  );
}
