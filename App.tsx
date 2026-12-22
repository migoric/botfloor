import { cleanup, createMotion, effect, mount, platform, Text, View } from "nsh";
import { Application, GlobalShortcut, Tray, Window } from "nsh/desktop";
import hexagonIcon from "./assets/icons/hexagon.svg";
import { API_BASE } from "./features/api";
import { AutomationsView } from "./features/automations";
import { BotForm } from "./features/bot-form";
import { installCommands } from "./features/commands";
import { Composer } from "./features/composer";
import { GovernancePanel } from "./features/governance";
import { HiveView } from "./features/hive";
import { Inspector } from "./features/inspector";
import { MarketPanel } from "./features/market";
import { NowView } from "./features/now";
import { Palette } from "./features/palette";
import { PhoneApp } from "./features/phone";
import { QuickPanel } from "./features/quick";
import { Sidebar } from "./features/sidebar";
import { TaskList } from "./features/task-list";
import { Toolbar } from "./features/toolbar";
import { Button } from "./ui/button";
import { Icon } from "./ui/icon";
import { SETTLE, glassAtmosphere } from "./ui/atmosphere";
import { dropIn } from "./ui/motion";
import {
  botFormOpen,
  connection,
  counts,
  marketOpen,
  openBotForm,
  openQuick,
  paletteOpen,
  quickOpen,
  refresh,
  tick,
  view,
} from "./features/store";

/**
 * BotFloor —— 一个入口派活，superdesk 在背后分派给一群 bot。
 *
 * 桌面：左侧通透浅灰侧栏（任务视图 + 蜂巢入口 + 助手名册 + 连接），右侧近白工作区。
 * 工作区三种视图：
 * - 任务：列表列（派活卡 + 任务行）｜详情页（时间线 / 会话 / 审批 / 结果）；
 * - 蜂巢（Hive）：一群专员的六边形蜂窝 + 此刻的蜂巢 / 专员档案侧栏；
 * - 自动化：定时任务（说一句「每天早上 9 点……」就建，到点自己开工）。
 * 桌面壳体：菜单栏托盘（待批数直接写在托盘标题上）+ 全局快捷键 ⇧⌘Space 唤起快捷派活；
 * 关掉窗口不退出，藏在菜单栏里，随时一键回来。
 * 手机：一列（标题 + 标签 + 任务行 + 底部派活栏），头部有快捷派活入口，详情是整页。
 * 两端共用同一个 store：每 1.5 秒拉一次 superdesk 的接口，派活与批准都打真实端点。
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

function showMain() {
  const w = Window.get("main");
  if (!w) return;
  w.show();
  w.focus();
}

/**
 * 任务工作区（v23）：产品核心是「与 agent 协作」，不是「管理任务」。
 * 左栏是任务流（保持全部派活/筛选能力），右侧主舞台默认是「此刻」时间线——
 * 团队正在发生什么、需要你拍板的事就地浮现、一句话常驻输入。
 * 点某条任务才钻进详情（Inspector），点「此刻」返回。详情是二级视图，不再是首页。
 */
function TasksWorkspace() {
  return (
    <View class="min-h-0 flex-1 flex-row">
      <View class="w-[368px] shrink-0 flex-col">
        <Toolbar />
        <Composer />
        <TaskList />
      </View>
      <Inspector />
    </View>
  );
}

/**
 * 视图舞台（v23）：视图切换用 materialize——从 10pt 下方、0.99 缩放处"凝"出来，
 * 配可中断弹簧（stiffness 480 / damping 32），中途切换保留动量接着走，不重播。
 * 高频操作（轮询刷新、选行、命令面板高亮）零动画：只在 view() 真的变了才 play。
 */
function ViewStage() {
  const enter = createMotion({
    initial: { opacity: 0, translateY: 10, scale: 0.99 },
    spring: { stiffness: 480, damping: 32 },
  });
  let last = "";
  effect(() => {
    const cur = view();
    if (cur === last) return;
    const mounted = last !== "";
    last = cur;
    if (!mounted) {
      void enter.play({ duration: 240, easing: SETTLE, keyframes: [{ opacity: 1, translateY: 0, scale: 1 }] });
      return;
    }
    void enter.play({
      duration: 360,
      easing: SETTLE,
      keyframes: [
        { opacity: 0, translateY: 12, scale: 0.994 },
        { opacity: 1, translateY: 0, scale: 1 },
      ],
    });
  });
  return (
    <View class="min-h-0 flex-1 flex-col" style={enter.style}>
      <If when={view() === "hive"}>
        <HiveView />
      </If>
      <If when={view() === "automations"}>
        <AutomationsView />
      </If>
      <If when={view() === "governance"}>
        <GovernancePanel />
      </If>
      <If when={view() === "now"}>
        <NowView />
      </If>
      <If when={view() === "tasks"}>
        <TasksWorkspace />
      </If>
    </View>
  );
}

function DesktopApp() {
  installCommands();

  // 桌面壳体：关窗不退出（藏进菜单栏，可从托盘或 ⇧⌘Space 回来）
  effect(() => {
    Application.setQuitMode("explicit");
    void GlobalShortcut.register("shift+mod+space", () => {
      showMain();
      openQuick();
    });
    cleanup(() => {
      GlobalShortcut.unregisterAll();
      Application.setQuitMode("platform");
    });
  });

  // 菜单栏托盘：蜂巢图标 + 此刻的待批 / 在飞数量 + 一只手就能点的菜单
  effect(() => {
    const c = counts();
    Tray.set({
      icon: hexagonIcon,
      tooltip: c.approval > 0 ? `BotFloor · ${c.approval} 个任务等你拍板` : "BotFloor · 蜂巢调度台",
      title: c.approval > 0 ? [{ text: `待批 ${c.approval}` }] : c.running > 0 ? [{ text: `在飞 ${c.running}` }] : [],
      onClick: showMain,
      menu: [
        {
          label: "快捷派活…",
          onSelect: () => {
            showMain();
            openQuick();
          },
        },
        { label: "打开 BotFloor", onSelect: showMain },
        {
          label: "新建专员…",
          onSelect: () => {
            showMain();
            openBotForm();
          },
        },
        { type: "separator" },
        { label: "退出 BotFloor", role: "quit" },
      ],
    });
    cleanup(() => Tray.set(null));
  });

  return (
    <View class="relative flex-1 flex-row bg-background">
      <View class="w-[232px] shrink-0 flex-col">
        <Sidebar />
      </View>

      <View class="relative min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {/* 内容面的环境光：极淡冷暖光晕 + 中性顶光，铺在最底下一层，给玻璃提供可折射的色相，不接指针 */}
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            pointerEvents: "none",
            backgroundImage: glassAtmosphere(),
          }}
        />

        <If when={connection() === "offline"}>
          <OfflineBanner />
        </If>

        <ViewStage />
      </View>

      <If when={quickOpen()}>
        <QuickPanel />
      </If>

      <If when={marketOpen()}>
        <MarketPanel />
      </If>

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
