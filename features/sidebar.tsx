import { Scroll, Text, View } from "nsh";
import { Button as BaseButton, TitleBar } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { IconButton } from "../ui/button";
import { Icon, type IconName } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { BrandMark } from "../ui/brand";
import { MONO } from "../ui/type";
import { API_BASE } from "./api";
import {
  botFilter,
  botMood,
  bots,
  coderHint,
  connection,
  counts,
  filter,
  focusSearch,
  openBotForm,
  openPalette,
  setFilter,
  type Bot,
  type FilterId,
} from "./store";

/**
 * 侧栏：一块常驻的墨色面板——品牌印章、四个视图、助手名册、底部连接状态。
 * 选中项是压在墨上的一张象牙签（不是浅色胶囊）；未选中的字和图标收在暖灰里。
 * 小码没登录时，第二行直接换成琥珀色的「Claude Code 未登录」，不另起一行。
 */

const NAV: { id: FilterId; label: string; icon: IconName }[] = [
  { id: "all", label: "全部任务", icon: "inbox" },
  { id: "approval", label: "待批准", icon: "alert" },
  { id: "running", label: "进行中", icon: "activity" },
  { id: "done", label: "已结束", icon: "check-circle" },
];

const ROW =
  "w-full flex-row items-center transition-colors duration-100";
const ROW_ON = "bg-sidebar-active text-sidebar-active-foreground";
const ROW_OFF =
  "text-sidebar-muted-foreground hover:bg-sidebar-foreground/5 hover:text-sidebar-foreground active:bg-sidebar-foreground/10";

const SECTION_LABEL = "text-[10.5px] font-semibold tracking-[0.06em] text-sidebar-muted-foreground";

function NavItem(props: { id: FilterId; label: string; icon: IconName }) {
  const selected = () => filter() === props.id && botFilter() === null;
  const attention = () => props.id === "approval" && counts().approval > 0;
  return (
    <BaseButton
      testID={`nav-${props.id}`}
      selected={selected()}
      onPress={() => setFilter(props.id)}
      class={`h-8 gap-2.5 rounded-[8px] px-2.5 ${ROW} ${selected() ? ROW_ON : ROW_OFF}`}
    >
      <Icon
        name={props.icon}
        class={`size-4 ${selected() ? "tint-sidebar-active-foreground" : "tint-sidebar-muted-foreground"}`}
      />
      <Text
        class={`flex-1 text-[13px] ${
          selected() ? "font-medium text-sidebar-active-foreground" : "text-sidebar-foreground/85"
        }`}
      >
        {props.label}
      </Text>
      <Text
        class={`min-w-5 text-end text-[11px] tabular-nums ${
          selected()
            ? "text-sidebar-active-foreground/60"
            : attention()
              ? "font-semibold text-approval"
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
      ? "bg-approval"
      : props.mood === "working"
        ? "bg-running"
        : props.mood === "failed"
          ? "bg-failed"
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
      selected={selected()}
      onPress={() => botFilter.set(selected() ? null : bot().id)}
      class={`h-11 gap-2.5 rounded-[8px] px-2 ${ROW} ${
        selected()
          ? "bg-sidebar-active text-sidebar-active-foreground"
          : "hover:bg-sidebar-foreground/5 active:bg-sidebar-foreground/10"
      }`}
    >
      <BotAvatar hue={bot().hue} mood={mood()} size="md" surface="ink" />
      <View class="min-w-0 flex-1 flex-col gap-1">
        <Text
          class={`truncate text-[13px] leading-none ${
            selected() ? "font-medium text-sidebar-active-foreground" : "text-sidebar-foreground"
          }`}
        >
          {bot().name}
        </Text>
        <If
          when={hint() !== null}
          else={
            <Text
              class={`truncate text-[11px] leading-none ${
                selected() ? "text-sidebar-active-foreground/60" : "text-sidebar-muted-foreground"
              }`}
            >
              {bot().role}
            </Text>
          }
        >
          <Text
            testID="coder-hint"
            class={`truncate text-[11px] leading-none ${
              selected() ? "text-sidebar-active-foreground/70" : "text-approval"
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
    conn() === "offline" ? "bg-failed" : conn() === "connecting" ? "animate-pulse bg-idle" : "bg-done";
  const label = () =>
    conn() === "offline" ? "未连接 superdesk" : conn() === "connecting" ? "正在连接 superdesk…" : "已连接 superdesk";
  const host = API_BASE.replace(/^https?:\/\//, "");
  return (
    <View class="flex-1">
      <TitleBar class="h-[52px] shrink-0">
        <View class="flex-1 flex-row items-center gap-2.5 px-5">
          <BrandMark />
          <Text class="text-[14px] font-semibold tracking-[-0.01em] text-sidebar-foreground">BotFloor</Text>
        </View>
      </TitleBar>

      {/* 侧栏搜索入口：和 Linear 一样把搜索常驻在工作区顶部，点了聚焦列头搜索框 */}
      <View class="shrink-0 px-3 pt-3">
        <BaseButton
          testID="sidebar-search"
          accessibilityLabel="搜索任务"
          onPress={focusSearch}
          class={`h-8 gap-2.5 rounded-[8px] px-2.5 ${ROW} ${ROW_OFF}`}
        >
          <Icon name="search" class="size-4 tint-sidebar-muted-foreground" />
          <Text class="flex-1 text-[13px] text-sidebar-foreground/85">搜索任务</Text>
          <Kbd label="⌘F" tone="ink" />
        </BaseButton>
      </View>

      <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="px-3 pt-3">
          <View class="h-7 flex-row items-center px-2.5">
            <Text class={SECTION_LABEL}>任务</Text>
          </View>
          <View class="gap-0.5">
            <Each of={NAV} key={(n) => n.id}>
              {(nav) => <NavItem id={nav().id} label={nav().label} icon={nav().icon} />}
            </Each>
          </View>
        </View>

        <View class="px-3 pb-4 pt-6">
          <View class="h-7 flex-row items-center justify-between ps-2.5 pe-0.5">
            <Text class={SECTION_LABEL}>助手</Text>
            <IconButton testID="bot-new" icon="plus" label="新建 bot" size="sm" onPress={openBotForm} />
          </View>
          <View class="gap-0.5">
            <Each of={bots()} key={(b) => b.id}>
              {(bot) => <BotRow bot={bot} />}
            </Each>
          </View>
        </View>
      </Scroll>

      {/* 连接页脚：状态 + 服务地址两行，右端一个 ⌘K 入口（命令面板） */}
      <View class="h-[54px] shrink-0 flex-row items-center gap-2.5 border-t border-sidebar-border ps-5 pe-3">
        <View class={`size-1.5 shrink-0 rounded-full ${dot()}`} />
        <View class="min-w-0 flex-1 gap-1">
          <Text
            class={`truncate text-[11.5px] leading-none ${
              conn() === "offline" ? "text-failed" : "text-sidebar-foreground/85"
            }`}
          >
            {label()}
          </Text>
          <Text
            class="truncate text-[10px] leading-none tabular-nums text-sidebar-muted-foreground"
            style={{ fontFamily: MONO }}
          >
            {host}
          </Text>
        </View>
        <BaseButton
          testID="open-palette-side"
          accessibilityLabel="命令面板"
          onPress={openPalette}
          class="h-7 shrink-0 flex-row items-center rounded-[7px] px-1.5 transition-colors duration-100 hover:bg-sidebar-foreground/10 active:bg-sidebar-foreground/15"
        >
          <Kbd label="⌘K" tone="ink" />
        </BaseButton>
      </View>
    </View>
  );
}
