import { cleanup, effect, mount, platform, Text, View } from "nsh";
import { Window } from "nsh/desktop";
import { API_BASE } from "./features/api";
import { BotForm } from "./features/bot-form";
import { installCommands } from "./features/commands";
import { Composer } from "./features/composer";
import { Inspector } from "./features/inspector";
import { Palette } from "./features/palette";
import { PhoneApp } from "./features/phone";
import { Sidebar } from "./features/sidebar";
import { TaskList } from "./features/task-list";
import { Toolbar } from "./features/toolbar";
import { Button } from "./ui/button";
import { Icon } from "./ui/icon";
import { paperAtmosphere } from "./ui/atmosphere";
import { dropIn } from "./ui/motion";
import { botFormOpen, connection, paletteOpen, refresh, tick } from "./features/store";

/**
 * BotFloor —— 一个入口派活，superdesk 在背后分派给一群 bot。
 *
 * 桌面：两块材质——左侧常驻墨色侧栏（油光、象牙印、滑动的象牙签、助手名册、连接），
 * 右侧米纸工作区（斜落的窗光 + 极淡的纸纹）：列表列（衬线列头 + 派活白纸卡 + 带波浪入场的任务行）｜
 * 详情页（衬线标题、规格带、带呼吸点的时间线、审批卡、结果纸卡）。
 * 手机：一列（标题 + 文字标签 + 任务行 + 底部派活栏），详情是整页。
 * 两端共用同一个 store：每 1.5 秒拉一次 superdesk 的 GET /board，派活与批准都打真实端点。
 */

function OfflineBanner() {
  const drop = dropIn({ distance: 10, duration: 320 });
  return (
    <View
      testID="offline-banner"
      class="h-9 shrink-0 flex-row items-center gap-2 border-b border-destructive/20 bg-destructive/10 ps-5 pe-3"
      style={drop.style}
    >
      <Icon name="wifi-off" class="size-4 tint-failed" />
      <Text class="min-w-0 flex-1 truncate text-xs text-destructive">{`未连接 superdesk（${API_BASE}）`}</Text>
      <Button label="重试" variant="ghost" size="sm" onPress={() => void refresh()} />
    </View>
  );
}

function DesktopApp() {
  installCommands();
  return (
    <View class="relative flex-1 flex-row bg-background">
      <View class="w-[232px] shrink-0 flex-col bg-sidebar">
        <Sidebar />
      </View>

      <View class="relative min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {/* 米纸的环境光与纤维纹：铺在最底下一层，不接指针 */}
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            pointerEvents: "none",
            backgroundImage: paperAtmosphere(),
          }}
        />

        <If when={connection() === "offline"}>
          <OfflineBanner />
        </If>

        <View class="min-h-0 flex-1 flex-row">
          <View class="w-[388px] shrink-0 flex-col">
            <Toolbar />
            <Composer />
            <TaskList />
          </View>
          <Inspector />
        </View>
      </View>

      <If when={botFormOpen()}>
        <BotForm />
      </If>

      <If when={paletteOpen()}>
        <Palette />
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
