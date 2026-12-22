import { cleanup, createMotion, effect, mount, platform, Text, View } from "nsh";
import { Application, GlobalShortcut, Tray, Window } from "nsh/desktop";
import { Button as BaseButton, TitleBar } from "nsh/base";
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
import { Rail } from "./features/rail";
import { TaskList } from "./features/task-list";
import { Toolbar } from "./features/toolbar";
import { Button } from "./ui/button";
import { Icon, type IconName } from "./ui/icon";
import { surfaceAtmosphere, SHADOW_CARD } from "./ui/atmosphere";
import { CSS_SPRING, SPRING } from "./ui/motion";
import {
  botFilter,
  botFormOpen,
  bots,
  coderHint,
  connection,
  counts,
  marketOpen,
  openBotForm,
  openMarket,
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
 * 桌面（v32「清风」）：薄雾青白底 + 晨雾环境光晕，左侧 84px 磨砂 Rail（弹簧白瓷导航胶囊），
 * 右侧上方是轻量上下文栏，主体任务工作台是两张浮起的白瓷板（左派活与任务流，右详情画布）。
 * 专员页是莫兰迪角色卡画廊，定时是时刻表卡，此刻是指挥台；全站以可中断弹簧物理做动效。
 */

function OfflineBanner() {
  return (
    <View
      testID="offline-banner"
      class="mx-5 mb-2 h-9 shrink-0 flex-row items-center gap-2.5 rounded-xl border border-destructive/20 bg-destructive/[0.07] ps-3.5 pe-2"
    >
      <View class="size-2 rounded-full bg-failed" />
      <Text class="min-w-0 flex-1 truncate text-small text-destructive">{`未连接 superdesk（${API_BASE}）`}</Text>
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

const SECTION_NAME: Record<string, string> = {
  tasks: "任务工作台",
  now: "此刻",
  hive: "专员团队",
  automations: "定时任务",
  governance: "准则",
};

function ContextAction(props: {
  testID: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <BaseButton
      testID={props.testID}
      onPress={props.onPress}
      class={`h-9 flex-row items-center gap-1.5 rounded-full px-3.5 transition-all ${
        props.primary
          ? "bg-primary/10 hover:bg-primary/15"
          : "border border-border/60 bg-card/80 hover:bg-card"
      }`}
      style={{
        transitionTimingFunction: CSS_SPRING.press,
        boxShadow: props.primary ? undefined : "0 1px 2px rgba(13,52,43,0.04)",
      }}
    >
      <Icon name={props.icon} class={`size-4 ${props.primary ? "tint-signal-ink" : "tint-muted-foreground"}`} />
      <Text class={`text-small font-medium ${props.primary ? "text-signal-ink" : "text-foreground"}`}>
        {props.label}
      </Text>
    </BaseButton>
  );
}

function ContextBar() {
  const section = () => SECTION_NAME[view()] ?? "任务工作台";
  return (
    <TitleBar class="h-14 shrink-0 flex-row items-center gap-3 px-5" style={{ backgroundColor: "transparent" }}>
      <View class="min-w-0 flex-1 flex-row items-baseline gap-2">
        <Text class="text-subhead font-semibold tracking-[-0.01em] text-foreground">{section()}</Text>
        <Text class="text-caption text-faint">·</Text>
        <Text class="truncate text-small text-muted-foreground">
          {view() === "tasks"
            ? "一句话交给小助，自动分给合适的专员"
            : view() === "hive"
              ? "每位专员独立上下文，各司其职"
              : view() === "automations"
                ? "到点自己开工，结果落回任务列表"
                : view() === "now"
                  ? "团队正在推进的事与等你拍板的决定"
                  : "工具分级、记忆分层、行为可追溯"}
        </Text>
      </View>

      <ContextAction testID="market-open" label="助手市场" icon="breeze-store" onPress={() => openMarket()} />
      <ContextAction testID="bot-new" label="新专员" icon="breeze-plus" onPress={() => openBotForm()} />
      <ContextAction
        testID="quick-open-top"
        label="快捷派活"
        icon="breeze-send"
        primary
        onPress={() => openQuick()}
      />
    </TitleBar>
  );
}

/** 任务工作区：左浮板（派活 + 筛选 + 软任务流 + 专员筛选脚），右浮板（详情画布） */
function TasksWorkspace() {
  const roster = () => bots().filter((b) => b.kind !== "router").slice(0, 6);
  return (
    <View class="min-h-0 flex-1 flex-row gap-4 px-5 pb-5 pt-1">
      <View
        class="w-[352px] shrink-0 flex-col overflow-hidden rounded-[22px] border border-border/50 bg-card"
        style={{ boxShadow: SHADOW_CARD }}
      >
        <Composer />
        <Toolbar />
        <TaskList />
        <View class="shrink-0 gap-2 rounded-b-[22px] bg-secondary/35 px-4 py-2.5">
          <View class="flex-row flex-wrap items-center gap-1.5">
            <Each of={roster()} key={(b) => b.id}>
              {(b) => {
                const active = () => botFilter() === b().id;
                return (
                  <BaseButton
                    testID={`roster-filter-${b().id}`}
                    onPress={() => botFilter.set(active() ? null : b().id)}
                    class={`h-6 flex-row items-center rounded-full px-2.5 transition-all ${
                      active()
                        ? "bg-primary"
                        : "bg-card/80 border border-border/60 hover:bg-accent/60"
                    }`}
                    style={{ transitionTimingFunction: CSS_SPRING.press }}
                  >
                    <Text class={`text-caption leading-4 ${active() ? "font-medium text-primary-foreground" : "text-muted-foreground"}`}>
                      {b().name}
                    </Text>
                  </BaseButton>
                );
              }}
            </Each>
          </View>
          <If when={coderHint() !== null}>
            <Text testID="coder-hint" class="text-caption leading-4 text-approval">{coderHint() ?? ""}</Text>
          </If>
        </View>
      </View>

      <View
        class="min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-border/50 bg-card"
        style={{ boxShadow: SHADOW_CARD }}
      >
        <Inspector />
      </View>
    </View>
  );
}

/** 视图舞台：切换时用可中断弹簧从下方轻轻浮起，轮询刷新不重播 */
function ViewStage() {
  const enter = createMotion({
    initial: { opacity: 0, translateY: 12 },
    spring: SPRING.breeze,
  });
  let last = "";
  effect(() => {
    const cur = view();
    if (cur === last) return;
    const mounted = last !== "";
    last = cur;
    void enter.play({
      spring: SPRING.breeze,
      keyframes: [
        { opacity: mounted ? 0 : 0.6, translateY: mounted ? 12 : 6 },
        { opacity: 1, translateY: 0 },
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
      {/* 环境晨雾光晕：铺在最底层，让白瓷卡有空气感 */}
      <View
        class="absolute inset-0"
        style={{ backgroundImage: surfaceAtmosphere(), pointerEvents: "none" }}
      />
      <Rail />
      <View class="relative min-w-0 flex-1 flex-col">
        <ContextBar />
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
