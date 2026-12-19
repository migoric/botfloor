import { cleanup, effect, mount, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { installCommands } from "./features/commands";
import { Composer } from "./features/composer";
import { Inspector } from "./features/inspector";
import { Sidebar } from "./features/sidebar";
import { TaskList } from "./features/task-list";
import { botById, botFilter, bots, counts, filter, setFilter, tick, tasks, type FilterId } from "./features/store";

/**
 * BotFloor —— 一个入口派活，一群 bot 各自执行。
 *
 * 版式是一张安静的三栏工作台：侧栏（视图 + bot 名单）｜派活行 + 任务列表｜详情。
 * 平、无渐变、无阴影、无装饰性动效；层级来自字号、留白和两档灰。
 * 快捷交互：⌘K 聚焦派活、⌘1–4 切视图、⌘⏎ 批准、右键任务看动作、菜单栏里都有。
 */

const FILTER_TITLE: Record<FilterId, string> = {
  all: "全部任务",
  approval: "待批准",
  running: "进行中",
  done: "已结束",
};

function BrandMark() {
  return (
    <View class="gap-[2px]">
      <View class="flex-row gap-[2px]">
        <View class="size-[4px] rounded-[1px] bg-foreground" />
        <View class="size-[4px] rounded-[1px] bg-foreground" />
      </View>
      <View class="flex-row gap-[2px]">
        <View class="size-[4px] rounded-[1px] bg-foreground" />
        <View class="size-[4px] rounded-[1px] bg-foreground/30" />
      </View>
    </View>
  );
}

function App() {
  installCommands();

  effect(() => {
    const timer = setInterval(() => tick.update((n) => n + 1), 1000);
    cleanup(() => clearInterval(timer));
  });

  const title = () => {
    const b = botFilter();
    return b ? `只看 ${botById(b)?.name ?? "Bot"}` : FILTER_TITLE[filter()];
  };

  return (
    <View class="flex-1 flex-row bg-background">
      <View class="w-[216px] border-e border-sidebar-border bg-sidebar">
        <TitleBar class="h-12 border-b border-sidebar-border bg-sidebar">
          <View class="flex-1 flex-row items-center gap-2 px-4">
            <BrandMark />
            <Text class="text-[13px] font-semibold tracking-tight text-sidebar-foreground">BotFloor</Text>
          </View>
        </TitleBar>
        <Sidebar />
      </View>

      <View class="min-w-0 flex-1 bg-background">
        <TitleBar class="h-12 border-b border-border">
          <View class="flex-1 flex-row items-center gap-2 px-4">
            <Text class="text-[13px] font-medium text-foreground">{title()}</Text>
            <View class="flex-1" />
            <If when={botFilter() !== null}>
              <View
                testID="clear-bot-filter"
                onPress={() => botFilter.set(null)}
                class="rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors duration-100 hover:bg-accent hover:text-foreground active:bg-selected"
              >
                <Text>清除筛选</Text>
              </View>
            </If>
          </View>
        </TitleBar>

        <Composer />

        <View class="min-h-0 flex-1 flex-row">
          <TaskList />
          <Inspector />
        </View>

        <View class="h-7 flex-row items-center gap-4 border-t border-border px-4">
          <Text class="text-[11px] text-faint">⌘K 派活</Text>
          <Text class="text-[11px] text-faint">⌘1–4 视图</Text>
          <Text class="text-[11px] text-faint">⌘⏎ 批准</Text>
          <View class="flex-1" />
          <Text class="text-[11px] tabular-nums text-faint">
            {`${bots().length} 个 bot · ${tasks().length} 个任务 · ${counts().approval} 待批准`}
          </Text>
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
