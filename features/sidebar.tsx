import { Scroll, Text, View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { botFilter, botMood, bots, coderHint, counts, filter, openBotForm, setFilter, type Bot, type FilterId } from "./store";

const NAV: { id: FilterId; label: string }[] = [
  { id: "all", label: "全部任务" },
  { id: "approval", label: "待批准" },
  { id: "running", label: "进行中" },
  { id: "done", label: "已结束" },
];

function NavItem(props: { id: FilterId; label: string }) {
  const selected = () => filter() === props.id && botFilter() === null;
  const attention = () => props.id === "approval" && counts().approval > 0;
  return (
    <BaseButton
      testID={`nav-${props.id}`}
      selected={selected()}
      onPress={() => setFilter(props.id)}
      class="h-7 w-full flex-row items-center rounded-md px-2 transition-colors duration-100 hover:bg-accent active:bg-selected selected:bg-selected"
    >
      <Text
        class={`flex-1 text-[13px] ${selected() ? "font-medium text-foreground" : "text-muted-foreground"}`}
      >
        {props.label}
      </Text>
      <Text class={`text-[11px] tabular-nums ${attention() ? "text-foreground" : "text-faint"}`}>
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
  const mood = () => botMood(props.bot().id);
  const selected = () => botFilter() === props.bot().id;
  return (
    <BaseButton
      testID={`bot-${props.bot().id}`}
      selected={selected()}
      onPress={() => botFilter.set(selected() ? null : props.bot().id)}
      class="h-8 w-full flex-row items-center gap-2 rounded-md px-2 transition-colors duration-100 hover:bg-accent active:bg-selected selected:bg-selected"
    >
      <BotAvatar hue={props.bot().hue} mood={mood()} size="sm" />
      <Text class={`text-[13px] ${selected() ? "font-medium" : ""} text-foreground`}>{props.bot().name}</Text>
      <Text class="flex-1 truncate text-[11px] text-faint">{props.bot().role}</Text>
      <MoodDot mood={mood()} />
    </BaseButton>
  );
}

export function Sidebar() {
  return (
    <View class="flex-1">
      <Scroll class="flex-1" fadingEdgeLength={12}>
        <View class="gap-px px-2 pt-3">
          <Text class="px-2 pb-1 text-[11px] font-medium text-faint">任务</Text>
          <Each of={NAV} key={(n) => n.id}>
            {(nav) => <NavItem id={nav().id} label={nav().label} />}
          </Each>
        </View>

        <View class="gap-px px-2 pb-3 pt-5">
          <Text class="px-2 pb-1 text-[11px] font-medium text-faint">Bots</Text>
          <Each of={bots()} key={(b) => b.id}>
            {(bot) => <BotRow bot={bot} />}
          </Each>
          <If when={coderHint() !== null}>
            <Text testID="coder-hint" class="px-2 pb-1 pt-0.5 text-[11px] leading-relaxed text-approval">
              {coderHint() ?? ""}
            </Text>
          </If>
          <BaseButton
            testID="bot-new"
            onPress={openBotForm}
            class="mt-1 h-8 w-full flex-row items-center gap-2 rounded-md px-2 transition-colors duration-100 hover:bg-accent active:bg-selected"
          >
            <View class="size-[18px] items-center justify-center">
              <Text class="text-[15px] leading-none text-faint">＋</Text>
            </View>
            <Text class="text-[13px] text-muted-foreground">新建 bot</Text>
          </BaseButton>
        </View>
      </Scroll>
    </View>
  );
}
