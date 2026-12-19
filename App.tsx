import { cleanup, effect, mount, Text, View } from "nsh";
import { Input, TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { Button } from "./ui/button";
import { Inspector } from "./features/inspector";
import { Sidebar } from "./features/sidebar";
import { TaskList } from "./features/task-list";
import { botById, botFilter, dispatch, draft, filter, tick, type FilterId } from "./features/store";

/**
 * BotFloor —— 一个入口派活，一群 bot 各自执行。
 *
 * 壳层：侧栏（筛选 + bot 名单）｜任务列表｜详情。窗口标题栏由应用自己画。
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

  return (
    <View class="flex-1 flex-row bg-background">
      <View class="w-64 border-e border-sidebar-border bg-sidebar">
        <TitleBar class="h-11 border-b border-sidebar-border bg-sidebar">
          <View class="flex-1 flex-row items-center gap-2 px-3">
            <View class="size-2 rounded-full bg-primary" />
            <Text class="text-sm font-semibold text-sidebar-foreground">BotFloor</Text>
          </View>
        </TitleBar>
        <Sidebar />
      </View>

      <View class="min-w-0 flex-1 bg-background">
        <TitleBar class="h-11 border-b border-border bg-background">
          <View class="flex-1 flex-row items-center gap-2 px-4">
            <Text class="text-sm font-medium text-foreground">{title()}</Text>
            <View class="flex-1" />
            <Input
              testID="dispatch"
              value={draft()}
              onChange={({ value }) => draft.set(value)}
              onSubmit={() => dispatch()}
              submitBehavior="submit"
              returnKeyType="send"
              placeholder="派个活，比如：帮我写封邮件"
              class="h-8 w-72 rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring"
            />
            <Button label="派活" onPress={dispatch} disabled={draft().trim().length === 0} />
          </View>
        </TitleBar>

        <View class="min-h-0 flex-1 flex-row">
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
