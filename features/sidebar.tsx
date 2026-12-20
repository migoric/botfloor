import { Scroll, Text, View } from "nsh";
import { Button as BaseButton, TitleBar } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { IconButton } from "../ui/button";
import { Icon, type IconName } from "../ui/icon";
import { BrandMark } from "../ui/brand";
import {
  botFilter,
  botMood,
  bots,
  coderHint,
  connection,
  counts,
  filter,
  openBotForm,
  setFilter,
  type Bot,
  type FilterId,
} from "./store";

/**
 * 侧栏（macOS 上直接坐在窗口的 sidebar 材质上）：品牌 + 四个视图 + 助手名册 + 底部连接状态。
 * 视图行沿用系统源列表的语法：选中是一块抬起的浅色胶囊（带细描边和一点投影），不是色块。
 * 助手行是双行：头像｜名字 + 角色｜状态点；身份色只出现在头像和状态点上。
 * 「新建 bot」是「助手」分区头右侧的加号，和名单分开，不伪装成第五个助手。
 */

const NAV: { id: FilterId; label: string; icon: IconName }[] = [
  { id: "all", label: "全部任务", icon: "inbox" },
  { id: "approval", label: "待批准", icon: "alert" },
  { id: "running", label: "进行中", icon: "activity" },
  { id: "done", label: "已结束", icon: "check-circle" },
];

const ROW_BASE =
  "w-full flex-row items-center rounded-lg border transition-colors duration-100 active:bg-selected";
const ROW_ON = "border-border/70 bg-card/90 shadow-sm";
const ROW_OFF = "border-transparent hover:bg-accent";

function NavItem(props: { id: FilterId; label: string; icon: IconName }) {
  const selected = () => filter() === props.id && botFilter() === null;
  const attention = () => props.id === "approval" && counts().approval > 0;
  return (
    <BaseButton
      testID={`nav-${props.id}`}
      selected={selected()}
      onPress={() => setFilter(props.id)}
      class={`h-8 gap-2.5 px-2 ${ROW_BASE} ${selected() ? ROW_ON : ROW_OFF}`}
    >
      <Icon name={props.icon} class={`size-4 ${selected() ? "tint-foreground" : "tint-muted-foreground"}`} />
      <Text class={`flex-1 text-[13px] text-sidebar-foreground ${selected() ? "font-medium" : ""}`}>
        {props.label}
      </Text>
      <Text
        class={`min-w-5 text-end text-[11px] tabular-nums ${
          attention() ? "font-semibold text-approval" : "text-faint"
        }`}
      >
        {counts()[props.id]}
      </Text>
    </BaseButton>
  );
}

function MoodDot(props: { mood: ReturnType<typeof botMood> }) {
  const color = () =>
    props.mood === "waiting" ? "bg-approval" : props.mood === "working" ? "bg-running" : props.mood === "failed" ? "bg-failed" : "";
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
  const showHint = () => bot().id === "coder" && coderHint() !== null;
  return (
    <View class="gap-0.5">
      <BaseButton
        testID={`bot-${bot().id}`}
        selected={selected()}
        onPress={() => botFilter.set(selected() ? null : bot().id)}
        class={`h-11 gap-2.5 px-2 ${ROW_BASE} ${selected() ? ROW_ON : ROW_OFF}`}
      >
        <BotAvatar hue={bot().hue} mood={mood()} size="md" />
        <View class="min-w-0 flex-1 flex-col gap-0.5">
          <Text class={`truncate text-[13px] leading-none text-sidebar-foreground ${selected() ? "font-medium" : ""}`}>
            {bot().name}
          </Text>
          <Text class="truncate text-[11px] leading-none text-muted-foreground">{bot().role}</Text>
        </View>
        <MoodDot mood={mood()} />
      </BaseButton>
      <If when={showHint()}>
        <View class="flex-row items-start gap-1.5 ps-[46px] pe-2 pb-1.5 pt-0.5">
          <Icon name="alert" class="mt-0.5 size-3 tint-approval" />
          <Text testID="coder-hint" class="min-w-0 flex-1 text-[11px] leading-relaxed text-muted-foreground">
            {coderHint() ?? ""}
          </Text>
        </View>
      </If>
    </View>
  );
}

export function Sidebar() {
  const conn = () => connection();
  const dot = () =>
    conn() === "offline" ? "bg-failed" : conn() === "connecting" ? "animate-pulse bg-idle" : "bg-done";
  const label = () =>
    conn() === "offline" ? "未连接 superdesk" : conn() === "connecting" ? "正在连接 superdesk…" : "已连接 superdesk";
  return (
    <View class="flex-1">
      <TitleBar class="h-[52px] shrink-0">
        <View class="flex-1 flex-row items-center gap-2.5 px-5">
          <BrandMark />
          <Text class="text-[14px] font-semibold tracking-[-0.01em] text-sidebar-foreground">BotFloor</Text>
        </View>
      </TitleBar>

      <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="gap-0.5 px-3 pt-1">
          <Each of={NAV} key={(n) => n.id}>
            {(nav) => <NavItem id={nav().id} label={nav().label} icon={nav().icon} />}
          </Each>
        </View>

        <View class="px-3 pb-4 pt-6">
          <View class="h-7 flex-row items-center justify-between ps-2 pe-0">
            <Text class="text-[11px] font-semibold tracking-[0.08em] text-faint">助手</Text>
            <IconButton testID="bot-new" icon="plus" label="新建 bot" size="sm" onPress={openBotForm} />
          </View>
          <View class="gap-0.5">
            <Each of={bots()} key={(b) => b.id}>
              {(bot) => <BotRow bot={bot} />}
            </Each>
          </View>
        </View>
      </Scroll>

      <View class="h-10 shrink-0 flex-row items-center gap-2 border-t border-sidebar-border/70 px-5">
        <View class={`size-1.5 shrink-0 rounded-full ${dot()}`} />
        <Text
          class={`min-w-0 flex-1 truncate text-[11px] ${
            conn() === "offline" ? "text-destructive" : "text-muted-foreground"
          }`}
        >
          {label()}
        </Text>
      </View>
    </View>
  );
}
