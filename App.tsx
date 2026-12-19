import { cleanup, effect, mount, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { Composer } from "./features/composer";
import { Inspector } from "./features/inspector";
import { Sidebar } from "./features/sidebar";
import { TaskList } from "./features/task-list";
import { AMBIENT } from "./ui/surface";
import { botById, botFilter, counts, filter, selectedTask, tick, type FilterId } from "./features/store";

/**
 * BotFloor —— 一个入口派活，一群 bot 各自执行。
 *
 * 壳层：侧栏（筛选 + bot 名单）｜派活台 + 任务列表｜详情。窗口标题栏由应用自己画。
 * 主区顶部有一团环境光，颜色跟着选中任务的 bot 走。
 */

const FILTER_TITLE: Record<FilterId, string> = {
  all: "全部任务",
  approval: "待批准",
  running: "进行中",
  done: "已结束",
};

function App() {
  effect(() => {
    const timer = setInterval(() => tick.update((n) => n + 1), 1000);
    cleanup(() => clearInterval(timer));
  });

  const title = () => {
    const b = botFilter();
    return b ? (botById(b)?.name ?? "Bot") : FILTER_TITLE[filter()];
  };
  const hue = () => {
    const t = selectedTask();
    return (t ? botById(t.botId)?.hue : undefined) ?? 1;
  };
  const summary = () => {
    const c = counts();
    return `${c.running} 个在忙 · ${c.approval} 条待批准`;
  };

  return (
    <View class="flex-1 flex-row bg-background">
      <View class="w-60 border-e border-sidebar-border bg-sidebar">
        <TitleBar class="h-14 border-b border-sidebar-border bg-sidebar">
          <View class="flex-1 flex-row items-center gap-2.5 px-4">
            <View class="size-6 items-center justify-center rounded-lg bg-linear-to-br from-primary to-chart-2">
              <View class="size-1.5 rotate-45 rounded-[2px] bg-primary-foreground" />
            </View>
            <View class="gap-px">
              <Text class="text-sm font-semibold tracking-tight text-sidebar-foreground">BotFloor</Text>
              <Text class="text-[10px] text-muted-foreground">多 bot 派活台</Text>
            </View>
          </View>
        </TitleBar>
        <Sidebar />
      </View>

      <View class="min-w-0 flex-1 overflow-hidden bg-background">
        {/* 环境光：一团选中 bot 身份色的光，位置靠布局，渐变用 bg-radial */}
        <View
          class={`pointer-events-none absolute -top-24 -end-24 size-[420px] rounded-full bg-radial ${AMBIENT[hue()] ?? AMBIENT[1]}`}
        />
        <TitleBar class="h-14 border-b border-border/70">
          <View class="flex-1 flex-row items-center gap-3 px-5">
            <Text class="text-base font-semibold tracking-tight text-foreground">{title()}</Text>
            <View class="flex-1" />
            <If when={counts().running > 0}>
              <View class="size-1.5 animate-pulse rounded-full bg-running" />
            </If>
            <Text class="text-xs tabular-nums text-muted-foreground">{summary()}</Text>
          </View>
        </TitleBar>

        <Composer />

        <View class="min-h-0 flex-1 flex-row pt-2">
          <TaskList />
          <Inspector />
        </View>
      </View>
    </View>
  );
}

mount(() => (
  <Window id="main">
    <App />
  </Window>
));
