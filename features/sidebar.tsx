import { createAnimatedValue, effect, Scroll, Text, View } from "nsh";
import { Button as BaseButton, TitleBar } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { IconButton } from "../ui/button";
import { Icon, type IconName } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { BrandMark } from "../ui/brand";
import { MONO } from "../ui/type";
import { sidebarSheen } from "../ui/atmosphere";
import { API_BASE } from "./api";
import {
  automations,
  botFilter,
  botMood,
  bots,
  coderHint,
  connection,
  counts,
  filter,
  focusSearch,
  openAutomations,
  openBotForm,
  openGovernance,
  openHive,
  openMarket,
  openPalette,
  setFilter,
  view,
  type Bot,
  type FilterId,
} from "./store";

/**
 * 侧栏（v19「墨与信号」）：骨白偏灰的列表列，选中项是一枚墨色药丸——
 * 任务四视图共用一枚绝对定位的墨签，切换时用弹簧（stiffness 380 / damping 30）滑到新行；
 * 选了某个 bot 时墨签淡出，那张墨药丸换到助手行上；蜂巢 / 自动化选中时同样是墨块，图标亮成信号橙。
 * 未选中的行只有骨白面上的微弱白晕 hover，没有任何蓝色。
 * 小码没登录时，第二行直接换成橙色的「Claude Code 未登录」，不另起一行。
 */

const NAV: { id: FilterId; label: string; icon: IconName }[] = [
  { id: "all", label: "全部任务", icon: "inbox" },
  { id: "approval", label: "待批准", icon: "alert" },
  { id: "running", label: "进行中", icon: "activity" },
  { id: "done", label: "已结束", icon: "check-circle" },
];

/** 导航行高 32 + 间距 2：墨签每次滑 34pt */
const NAV_PITCH = 34;

const ROW = "w-full flex-row items-center transition-[background-color,color,transform,box-shadow] duration-200 ease-out";

const SECTION_LABEL = "text-[10.5px] font-semibold tracking-[0.02em] text-sidebar-muted-foreground";

/** 墨药丸的落影：贴地一层 + 顶部一线内高光（浅色侧栏上的「压下去」的重量） */
const INK_PILL_SHADOW = "0 2px 5px rgba(14,14,16,0.24), 0 1px 1px rgba(14,14,16,0.16), inset 0 1px 0 rgba(255,255,255,0.10)";

function navIndex(): number {
  if (view() !== "tasks" || botFilter() !== null) return -1;
  const i = NAV.findIndex((n) => n.id === filter());
  return i < 0 ? 0 : i;
}

/** 侧栏顶部的「蜂巢」入口：不只是一个视图切换，它带着此刻蜂巢里的动静（在飞 / 待批） */
function HiveEntry() {
  const selected = () => view() === "hive";
  const busy = () => counts().running;
  const waiting = () => counts().approval;
  return (
    <BaseButton
      testID="nav-hive"
      onPress={openHive}
      class={`h-[46px] flex-row items-center gap-2.5 rounded-[12px] px-2.5 active:scale-[0.985] motion-reduce:active:scale-100 ${ROW} ${
        selected()
          ? "bg-sidebar-active shadow-md"
          : "hover:bg-card/70 hover:shadow-sm active:bg-card"
      }`}
      style={selected() ? { boxShadow: INK_PILL_SHADOW } : undefined}
    >
      <View
        class={`size-8 shrink-0 items-center justify-center rounded-[8px] transition-colors duration-200 ${
          selected() ? "bg-sidebar-active-foreground/10" : "bg-foreground/[0.055]"
        }`}
      >
        <Icon
          name="hexagon"
          class={`size-[18px] ${selected() ? "tint-signal" : "tint-sidebar-muted-foreground"}`}
        />
      </View>
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text
          class={`text-[12px] leading-none tracking-[-0.01em] ${
            selected() ? "font-semibold text-sidebar-active-foreground" : "font-medium text-sidebar-foreground"
          }`}
        >
          蜂巢
        </Text>
        <Text
          class={`truncate text-[10.5px] leading-none ${
            selected() ? "text-sidebar-active-foreground/60" : "text-sidebar-muted-foreground"
          }`}
        >
          {busy() > 0 || waiting() > 0
            ? `${busy() > 0 ? `${busy()} 在飞` : ""}${busy() > 0 && waiting() > 0 ? " · " : ""}${waiting() > 0 ? `${waiting()} 待批` : ""}`
            : "专员蜂窝 · 点名派活"}
        </Text>
      </View>
      <If when={waiting() > 0}>
        <View
          class={`h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 ${
            selected() ? "bg-sidebar-active-foreground/15" : "bg-signal"
          }`}
        >
          <Text
            class={`text-[10.5px] font-semibold tabular-nums ${
              selected() ? "text-sidebar-active-foreground" : "text-signal-foreground"
            }`}
          >
            {waiting()}
          </Text>
        </View>
      </If>
    </BaseButton>
  );
}

/** 侧栏的「治理」入口：工具网关 / 记忆 / 行为记录——六图策略层的可观测面 */
function GovernanceEntry() {
  const selected = () => view() === "governance";
  return (
    <BaseButton
      testID="nav-governance"
      onPress={openGovernance}
      class={`h-[40px] flex-row items-center gap-2.5 rounded-[12px] px-2.5 active:scale-[0.985] motion-reduce:active:scale-100 ${ROW} ${
        selected() ? "bg-sidebar-active shadow-md" : "hover:bg-card/70 hover:shadow-sm active:bg-card"
      }`}
      style={selected() ? { boxShadow: INK_PILL_SHADOW } : undefined}
    >
      <View
        class={`size-7 shrink-0 items-center justify-center rounded-[8px] transition-colors duration-200 ${
          selected() ? "bg-sidebar-active-foreground/10" : "bg-foreground/[0.055]"
        }`}
      >
        <Icon name="activity" class={`size-4 ${selected() ? "tint-signal" : "tint-sidebar-muted-foreground"}`} />
      </View>
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text
          class={`text-[12px] leading-none tracking-[-0.01em] ${
            selected() ? "font-semibold text-sidebar-active-foreground" : "font-medium text-sidebar-foreground"
          }`}
        >
          治理
        </Text>
        <Text
          class={`truncate text-[10.5px] leading-none ${
            selected() ? "text-sidebar-active-foreground/60" : "text-sidebar-muted-foreground"
          }`}
        >
          工具分级 · 记忆 · 行为记录
        </Text>
      </View>
    </BaseButton>
  );
}

/** 侧栏的「自动化」入口（对照 Mira 的「自动化」）：说一句「每天早上 9 点……」，到点自己开工 */
function AutomationEntry() {
  const selected = () => view() === "automations";
  const count = () => automations().length;
  return (
    <BaseButton
      testID="nav-automations"
      onPress={openAutomations}
      class={`h-[40px] flex-row items-center gap-2.5 rounded-[12px] px-2.5 active:scale-[0.985] motion-reduce:active:scale-100 ${ROW} ${
        selected() ? "bg-sidebar-active shadow-md" : "hover:bg-card/70 hover:shadow-sm active:bg-card"
      }`}
      style={selected() ? { boxShadow: INK_PILL_SHADOW } : undefined}
    >
      <View
        class={`size-7 shrink-0 items-center justify-center rounded-[8px] transition-colors duration-200 ${
          selected() ? "bg-sidebar-active-foreground/10" : "bg-foreground/[0.055]"
        }`}
      >
        <Icon name="clock" class={`size-4 ${selected() ? "tint-signal" : "tint-sidebar-muted-foreground"}`} />
      </View>
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text
          class={`text-[12px] leading-none tracking-[-0.01em] ${
            selected() ? "font-semibold text-sidebar-active-foreground" : "font-medium text-sidebar-foreground"
          }`}
        >
          自动化
        </Text>
        <Text
          class={`truncate text-[10.5px] leading-none ${
            selected() ? "text-sidebar-active-foreground/60" : "text-sidebar-muted-foreground"
          }`}
        >
          {count() > 0 ? `${count()} 条定时 · 到点自己开工` : "说一句「每天早上 9 点…」"}
        </Text>
      </View>
      <If when={count() > 0}>
        <Text
          class={`min-w-5 text-end text-[12px] tabular-nums ${
            selected() ? "text-sidebar-active-foreground/60" : "text-sidebar-muted-foreground"
          }`}
        >
          {count()}
        </Text>
      </If>
    </BaseButton>
  );
}

function NavItem(props: { id: FilterId; label: string; icon: IconName }) {
  const selected = () => filter() === props.id && botFilter() === null;
  const attention = () => props.id === "approval" && counts().approval > 0;
  return (
    <BaseButton
      testID={`nav-${props.id}`}
      selected={selected()}
      onPress={() => setFilter(props.id)}
      class={`h-8 gap-2.5 rounded-[8px] px-2.5 active:scale-[0.98] motion-reduce:active:scale-100 ${ROW} ${
        selected() ? "" : "hover:bg-card/60 active:bg-card"
      }`}
    >
      <Icon
        name={props.icon}
        class={`size-4 transition-colors duration-200 ${
          selected()
            ? "tint-signal"
            : attention()
              ? "tint-sidebar-warn"
              : "tint-sidebar-muted-foreground"
        }`}
      />
      <Text
        class={`flex-1 text-[12px] transition-colors duration-200 ${
          selected() ? "font-medium text-sidebar-active-foreground" : "text-sidebar-foreground/85"
        }`}
      >
        {props.label}
      </Text>
      <Text
        class={`min-w-5 text-end text-[12px] tabular-nums transition-colors duration-200 ${
          selected()
            ? "text-sidebar-active-foreground/55"
            : attention()
              ? "font-semibold text-sidebar-warn"
              : "text-sidebar-muted-foreground"
        }`}
      >
        {counts()[props.id]}
      </Text>
    </BaseButton>
  );
}

function MoodDot(props: { mood: ReturnType<typeof botMood> }) {
  const color = () =>
    props.mood === "waiting"
      ? "bg-sidebar-warn"
      : props.mood === "working"
        ? "bg-sidebar-running"
        : props.mood === "failed"
          ? "bg-sidebar-danger"
          : "";
  return (
    <If when={props.mood !== "idle"}>
      <View class={`size-1.5 shrink-0 rounded-full ${color()} ${props.mood === "working" ? "animate-pulse" : ""}`} />
    </If>
  );
}

function BotRow(props: { bot: () => Bot }) {
  const bot = () => props.bot();
  const mood = () => botMood(bot().id);
  const selected = () => botFilter() === bot().id;
  const hint = () => (bot().id === "coder" ? coderHint() : null);
  return (
    <BaseButton
      testID={`bot-${bot().id}`}
      onPress={() => {
        // 从蜂巢点助手名册：回到任务工作区只看这位
        view.set("tasks");
        botFilter.set(selected() ? null : bot().id);
      }}
      class={`h-11 gap-2.5 rounded-[8px] px-2 active:scale-[0.98] motion-reduce:active:scale-100 ${ROW} ${
        selected()
          ? "bg-sidebar-active text-sidebar-active-foreground shadow-md"
          : "hover:bg-card/70 active:bg-card"
      }`}
      style={selected() ? { boxShadow: INK_PILL_SHADOW } : undefined}
    >
      <BotAvatar hue={bot().hue} mood={mood()} size="md" surface="ink" />
      <View class="min-w-0 flex-1 flex-col gap-1">
        <Text
          class={`truncate text-[12px] leading-none transition-colors duration-200 ${
            selected() ? "font-medium text-sidebar-active-foreground" : "text-sidebar-foreground"
          }`}
        >
          {bot().name}
        </Text>
        <If
          when={hint() !== null}
          else={
            <Text
              class={`truncate text-[12px] leading-none transition-colors duration-200 ${
                selected() ? "text-sidebar-active-foreground/55" : "text-sidebar-muted-foreground"
              }`}
            >
              {bot().role}
            </Text>
          }
        >
          <Text
            testID="coder-hint"
            class={`truncate text-[12px] leading-none ${
              selected() ? "text-sidebar-active-foreground/75" : "text-sidebar-warn"
            }`}
          >
            {hint() ?? ""}
          </Text>
        </If>
      </View>
      <MoodDot mood={mood()} />
    </BaseButton>
  );
}

export function Sidebar() {
  const conn = () => connection();
  const dot = () =>
    conn() === "offline" ? "bg-sidebar-danger" : conn() === "connecting" ? "animate-pulse bg-idle" : "bg-done";
  const halo = () =>
    conn() === "offline" ? "bg-sidebar-danger/15" : conn() === "connecting" ? "bg-idle/20" : "bg-done/15";
  const label = () =>
    conn() === "offline" ? "未连接 superdesk" : conn() === "connecting" ? "正在连接 superdesk…" : "已连接 superdesk";
  const host = API_BASE.replace(/^https?:\/\//, "");

  // 墨色选中签：一枚绝对定位的底片，切换视图时用弹簧滑到新的行位；选了 bot 就淡出
  const first = navIndex();
  const tagY = createAnimatedValue((first >= 0 ? first : 0) * NAV_PITCH);
  const tagOpacity = createAnimatedValue(0);
  effect(() => {
    const idx = navIndex();
    if (idx >= 0) {
      void tagY.spring(idx * NAV_PITCH, { stiffness: 380, damping: 30, mass: 0.9 });
      void tagOpacity.timing(1, { duration: 180 });
    } else {
      void tagOpacity.timing(0, { duration: 140 });
    }
  });

  return (
    <View class="relative flex-1 border-r border-sidebar-border" style={{ backgroundImage: sidebarSheen() }}>
      <TitleBar class="h-[52px] shrink-0">
        <View class="flex-1 flex-row items-center gap-2.5 px-5">
          <BrandMark />
          <Text class="text-[14px] font-semibold tracking-[-0.02em] text-sidebar-foreground">BotFloor</Text>
        </View>
      </TitleBar>

      {/* 侧栏搜索入口：白色细边输入框的样子常驻在侧栏顶部，点了聚焦列头搜索框 */}
      <View class="shrink-0 px-3 pt-2">
        <BaseButton
          testID="sidebar-search"
          accessibilityLabel="搜索任务"
          onPress={focusSearch}
          class={`h-8 gap-2.5 rounded-[8px] border border-sidebar-border/80 bg-card/60 px-2.5 hover:bg-card hover:shadow-sm active:scale-[0.99] active:bg-card motion-reduce:active:scale-100 ${ROW}`}
        >
          <Icon name="search" class="size-4 tint-sidebar-muted-foreground" />
          <Text class="flex-1 text-[12px] text-sidebar-muted-foreground">搜索任务</Text>
          <Kbd label="⌘F" tone="ink" />
        </BaseButton>
      </View>

      <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="gap-1.5 px-3 pt-3">
          <HiveEntry />
          <AutomationEntry />
          <GovernanceEntry />
        </View>

        <View class="px-3 pt-4">
          <View class="h-7 flex-row items-center gap-1.5 px-2.5">
            <View class="size-[5px] shrink-0 rounded-[1px] bg-sidebar-foreground/30" />
            <Text class={SECTION_LABEL}>任务</Text>
          </View>
          <View class="relative">
            {/* 滑动的墨签：压在四项下面，不接指针 */}
            <View
              class="absolute left-0 right-0 top-0 h-8 rounded-[8px] bg-sidebar-active"
              style={{
                pointerEvents: "none",
                translate: [0, tagY],
                opacity: tagOpacity,
                boxShadow: INK_PILL_SHADOW,
              }}
            />
            <View class="gap-0.5">
              <Each of={NAV} key={(n) => n.id}>
                {(nav) => <NavItem id={nav().id} label={nav().label} icon={nav().icon} />}
              </Each>
            </View>
          </View>
        </View>

        <View class="px-3 pb-4 pt-4">
          <View class="mb-2 h-px bg-sidebar-border" />
          <View class="h-7 flex-row items-center justify-between ps-2.5 pe-0.5">
            <View class="flex-row items-center gap-1.5">
              <View class="size-[5px] shrink-0 rounded-[1px] bg-sidebar-foreground/30" />
              <Text class={SECTION_LABEL}>助手</Text>
            </View>
            <View class="flex-row items-center gap-0.5">
              <IconButton
                testID="market-open"
                icon="store"
                label="助手市场"
                size="sm"
                iconClass="tint-sidebar-muted-foreground"
                class="hover:bg-sidebar-foreground/10 active:bg-sidebar-foreground/15"
                onPress={openMarket}
              />
              <IconButton
                testID="bot-new"
                icon="plus"
                label="新建 bot"
                size="sm"
                iconClass="tint-sidebar-muted-foreground"
                class="hover:bg-sidebar-foreground/10 active:bg-sidebar-foreground/15"
                onPress={() => openBotForm()}
              />
            </View>
          </View>
          <View class="gap-0.5">
            <Each of={bots()} key={(b) => b.id}>
              {(bot) => <BotRow bot={bot} />}
            </Each>
          </View>
        </View>
      </Scroll>

      {/* 连接页脚：状态点 + 两行文字，右端一枚 ⌘K 键帽也是命令面板入口 */}
      <View class="relative h-[54px] shrink-0 flex-row items-center gap-2.5 border-t border-sidebar-border ps-5 pe-3">
        <View class={`size-3.5 shrink-0 items-center justify-center rounded-full ${halo()}`}>
          <View class={`size-1.5 shrink-0 rounded-full ${dot()}`} />
        </View>
        <View class="min-w-0 flex-1 gap-1">
          <Text
            class={`truncate text-[12px] leading-none ${
              conn() === "offline" ? "text-sidebar-danger" : "text-sidebar-foreground"
            }`}
          >
            {label()}
          </Text>
          <Text
            class="truncate text-[10.5px] leading-none tabular-nums text-sidebar-muted-foreground"
            style={{ fontFamily: MONO }}
          >
            {host}
          </Text>
        </View>
        <BaseButton
          testID="open-palette-side"
          accessibilityLabel="命令面板"
          onPress={openPalette}
          class="h-7 shrink-0 flex-row items-center rounded-[8px] px-1.5 transition-[background-color,transform] duration-150 hover:bg-sidebar-foreground/10 active:scale-[0.94] active:bg-sidebar-foreground/15 motion-reduce:active:scale-100"
        >
          <Kbd label="⌘K" tone="ink" />
        </BaseButton>
      </View>
    </View>
  );
}
