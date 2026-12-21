import { Scroll, Text, View } from "nsh";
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
  openNow,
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
 * 侧栏（v22「白纸与秩序」）：中性浅灰的导航列，选中项是一枚白底卡片 + 左侧墨色细轨——
 * 不再有骨白暖光、墨药丸堆叠阴影和滑动弹簧签。选中靠：白底、1px 细边、左侧 2px 墨轨、
 * 文字转墨。全部视图共用一套朴素的行样式，切换零位移，只有颜色过渡。
 * 身份色收敛到头像右下角一点和极少数状态点，不再铺满整行。
 */

const NAV: { id: FilterId; label: string; icon: IconName }[] = [
  { id: "all", label: "全部任务", icon: "inbox" },
  { id: "approval", label: "待批准", icon: "alert" },
  { id: "running", label: "进行中", icon: "activity" },
  { id: "done", label: "已结束", icon: "check-circle" },
];

const ROW = "w-full flex-row items-center transition-[background-color,color] duration-200 ease-out";

const SECTION_LABEL = "text-[11px] font-semibold tracking-[0.02em] text-sidebar-muted-foreground";

/** 选中行的左侧墨轨：2px 竖线，从上下各内缩 8pt，安静地标出「你在这里」 */
const SELECT_RAIL = "absolute start-0 top-2 bottom-2 w-[2px] rounded-full bg-foreground";

/**
 * 「此刻」入口（v23 产品核心）：排在最前，它是打开应用该先看到的——团队正在发生什么，
 * 而不是一张任务清单。在飞 / 待批的数量直接写在副标题里，不用点进去才知道忙不忙。
 */
function NowEntry() {
  const selected = () => view() === "now";
  const busy = () => counts().running;
  const waiting = () => counts().approval;
  return (
    <BaseButton
      testID="nav-now"
      onPress={openNow}
      class={`relative h-[46px] flex-row items-center gap-2.5 rounded-[8px] px-2.5 ${ROW} ${
        selected() ? "border border-border bg-sidebar-active" : "hover:bg-foreground/[0.045] active:bg-foreground/[0.07]"
      }`}
    >
      <If when={selected()}>
        <View class={SELECT_RAIL} />
      </If>
      <View
        class={`size-8 shrink-0 items-center justify-center rounded-[7px] transition-colors duration-200 ${
          selected() ? "bg-foreground/[0.07]" : "bg-foreground/[0.04]"
        }`}
      >
        <Icon
          name="sparkles"
          class={`size-[18px] ${selected() ? "tint-foreground" : "tint-sidebar-muted-foreground"}`}
        />
      </View>
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text
          class={`text-[13px] leading-none tracking-[-0.01em] ${
            selected() ? "font-semibold text-sidebar-active-foreground" : "font-medium text-sidebar-foreground"
          }`}
        >
          此刻
        </Text>
        <Text class="truncate text-[11px] leading-none text-sidebar-muted-foreground">
          {waiting() > 0 ? `${waiting()} 件等你拍板` : busy() > 0 ? `${busy()} 件在飞` : "团队在岗"}
        </Text>
      </View>
    </BaseButton>
  );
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
      class={`relative h-[46px] flex-row items-center gap-2.5 rounded-[8px] px-2.5 ${ROW} ${
        selected() ? "border border-border bg-sidebar-active" : "hover:bg-foreground/[0.045] active:bg-foreground/[0.07]"
      }`}
    >
      <If when={selected()}>
        <View class={SELECT_RAIL} />
      </If>
      <View
        class={`size-8 shrink-0 items-center justify-center rounded-[7px] transition-colors duration-200 ${
          selected() ? "bg-foreground/[0.07]" : "bg-foreground/[0.04]"
        }`}
      >
        <Icon
          name="hexagon"
          class={`size-[18px] ${selected() ? "tint-foreground" : "tint-sidebar-muted-foreground"}`}
        />
      </View>
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text
          class={`text-[13px] leading-none tracking-[-0.01em] ${
            selected() ? "font-semibold text-sidebar-active-foreground" : "font-medium text-sidebar-foreground"
          }`}
        >
          蜂巢
        </Text>
        <Text
          class={`truncate text-[11px] leading-none ${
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
            class={`text-[11px] font-semibold tabular-nums ${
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
      class={`relative h-[40px] flex-row items-center gap-2.5 rounded-[8px] px-2.5 ${ROW} ${
        selected() ? "border border-border bg-sidebar-active" : "hover:bg-foreground/[0.045] active:bg-foreground/[0.07]"
      }`}
    >
      <If when={selected()}>
        <View class={SELECT_RAIL} />
      </If>
      <View
        class={`size-7 shrink-0 items-center justify-center rounded-[7px] transition-colors duration-200 ${
          selected() ? "bg-foreground/[0.07]" : "bg-foreground/[0.04]"
        }`}
      >
        <Icon name="activity" class={`size-4 ${selected() ? "tint-foreground" : "tint-sidebar-muted-foreground"}`} />
      </View>
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text
          class={`text-[13px] leading-none tracking-[-0.01em] ${
            selected() ? "font-semibold text-sidebar-active-foreground" : "font-medium text-sidebar-foreground"
          }`}
        >
          治理
        </Text>
        <Text
          class={`truncate text-[11px] leading-none ${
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
      class={`relative h-[40px] flex-row items-center gap-2.5 rounded-[8px] px-2.5 ${ROW} ${
        selected() ? "border border-border bg-sidebar-active" : "hover:bg-foreground/[0.045] active:bg-foreground/[0.07]"
      }`}
    >
      <If when={selected()}>
        <View class={SELECT_RAIL} />
      </If>
      <View
        class={`size-7 shrink-0 items-center justify-center rounded-[7px] transition-colors duration-200 ${
          selected() ? "bg-foreground/[0.07]" : "bg-foreground/[0.04]"
        }`}
      >
        <Icon name="clock" class={`size-4 ${selected() ? "tint-foreground" : "tint-sidebar-muted-foreground"}`} />
      </View>
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text
          class={`text-[13px] leading-none tracking-[-0.01em] ${
            selected() ? "font-semibold text-sidebar-active-foreground" : "font-medium text-sidebar-foreground"
          }`}
        >
          自动化
        </Text>
        <Text
          class={`truncate text-[11px] leading-none ${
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
      class={`relative h-8 gap-2.5 rounded-[8px] px-2.5 ${ROW} ${
        selected() ? "border border-border bg-sidebar-active" : "hover:bg-foreground/[0.045] active:bg-foreground/[0.07]"
      }`}
    >
      <If when={selected()}>
        <View class={SELECT_RAIL} />
      </If>
      <Icon
        name={props.icon}
        class={`size-4 transition-colors duration-200 ${
          selected()
            ? "tint-foreground"
            : attention()
              ? "tint-sidebar-warn"
              : "tint-sidebar-muted-foreground"
        }`}
      />
      <Text
        class={`flex-1 text-[13px] transition-colors duration-200 ${
          selected() ? "font-semibold text-sidebar-active-foreground" : "text-sidebar-foreground/90"
        }`}
      >
        {props.label}
      </Text>
      <Text
        class={`min-w-5 text-end text-[12px] tabular-nums transition-colors duration-200 ${
          selected()
            ? "text-sidebar-active-foreground/60"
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
      class={`relative h-11 gap-2.5 rounded-[8px] px-2 ${ROW} ${
        selected() ? "border border-border bg-sidebar-active" : "hover:bg-foreground/[0.045] active:bg-foreground/[0.07]"
      }`}
    >
      <If when={selected()}>
        <View class={SELECT_RAIL} />
      </If>
      <BotAvatar hue={bot().hue} mood={mood()} name={bot().name} size="md" surface="ink" />
      <View class="min-w-0 flex-1 flex-col gap-1">
        <Text
          class={`truncate text-[13px] leading-none transition-colors duration-200 ${
            selected() ? "font-medium text-sidebar-active-foreground" : "text-sidebar-foreground"
          }`}
        >
          {bot().name}
        </Text>
        <If
          when={hint() !== null}
          else={
            <Text
              class={`truncate text-[13px] leading-none transition-colors duration-200 ${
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

  return (
    <View
      class="glass backdrop-blur-xl relative flex-1 border-r border-sidebar-border/70"
      style={{ backgroundImage: sidebarSheen() }}
    >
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
          class={`h-8 gap-2.5 rounded-[8px] border border-sidebar-border/80 bg-card/60 px-2.5 hover:bg-card active:bg-card ${ROW}`}
        >
          <Icon name="search" class="size-4 tint-sidebar-muted-foreground" />
          <Text class="flex-1 text-[13px] text-sidebar-muted-foreground">搜索任务</Text>
          <Kbd label="⌘F" tone="ink" />
        </BaseButton>
      </View>

      <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="gap-1.5 px-3 pt-3">
          <NowEntry />
          <HiveEntry />
          <AutomationEntry />
          <GovernanceEntry />
        </View>

        <View class="px-3 pt-4">
          <View class="h-7 flex-row items-center gap-1.5 px-2.5">
            <View class="size-[5px] shrink-0 rounded-[1px] bg-sidebar-foreground/30" />
            <Text class={SECTION_LABEL}>任务</Text>
          </View>
          <View class="gap-0.5">
            <Each of={NAV} key={(n) => n.id}>
              {(nav) => <NavItem id={nav().id} label={nav().label} icon={nav().icon} />}
            </Each>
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
            class="truncate text-[11px] leading-none tabular-nums text-sidebar-muted-foreground"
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
