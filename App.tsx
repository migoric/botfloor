import { cleanup, effect, mount, platform, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { API_BASE, } from "./features/api";
import { BotForm } from "./features/bot-form";
import { installCommands } from "./features/commands";
import { Composer } from "./features/composer";
import { Inspector } from "./features/inspector";
import { PhoneApp } from "./features/phone";
import { Sidebar } from "./features/sidebar";
import { TaskList } from "./features/task-list";
import { BrandMark } from "./ui/brand";
import {
  botById,
  botFilter,
  botFormOpen,
  bots,
  connection,
  counts,
  filter,
  refresh,
  tasks,
  tick,
  type FilterId,
} from "./features/store";

/**
 * BotFloor —— 一个入口派活，superdesk 在背后分派给一群 bot。
 *
 * 桌面：三栏工作台（侧栏｜派活行 + 任务列表｜详情），原生菜单栏 + 快捷键。
 * 手机：一列（标题 + 文字标签 + 任务卡片 + 底部派活栏），详情是整页。
 * 两端共用同一个 store：每 1.5 秒拉一次 superdesk 的 GET /board，派活与批准都打真实端点。
 */

const FILTER_TITLE: Record<FilterId, string> = {
  all: "全部任务",
  approval: "待批准",
  running: "进行中",
  done: "已结束",
};

function DesktopApp() {
  installCommands();

  const title = () => {
    const b = botFilter();
    return b ? `只看 ${botById(b)?.name ?? "Bot"}` : FILTER_TITLE[filter()];
  };

  const status = () => {
    if (connection() === "offline") return `未连接 superdesk（${API_BASE}）`;
    if (connection() === "connecting") return "正在连接 superdesk…";
    return `${bots().length} 个 bot · ${tasks().length} 个任务 · ${counts().approval} 待批准`;
  };

  const dot = () => {
    if (connection() === "offline") return "bg-failed";
    if (connection() === "connecting") return "animate-pulse bg-idle";
    return "bg-done";
  };

  return (
    <View class="relative flex-1 flex-row bg-background">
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
          <View class={`size-1.5 rounded-full ${dot()}`} />
          <Text class={`text-[11px] tabular-nums ${connection() === "offline" ? "text-failed" : "text-faint"}`}>
            {status()}
          </Text>
        </View>
      </View>

      <If when={botFormOpen()}>
        <BotForm />
      </If>
    </View>
  );
}

const IS_PHONE = platform.os === "ios" || platform.os === "android";

export function Root() {
  effect(() => {
    void refresh();
    const poll = setInterval(() => {
      void refresh();
    }, 1500);
    const clock = setInterval(() => tick.update((n) => n + 1), 1000);
    cleanup(() => {
      clearInterval(poll);
      clearInterval(clock);
    });
  });

  return IS_PHONE ? <PhoneApp /> : <DesktopApp />;
}

mount(() => (
  <Window id="main">
    <Root />
  </Window>
));
