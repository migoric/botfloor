import { Scroll, Text, View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { botFilter, botMood, bots, counts, filter, hire, hireable, MOOD_LABEL, type Bot, type FilterId } from "./store";

const NAV: { id: FilterId; label: string }[] = [
  { id: "all", label: "全部任务" },
  { id: "approval", label: "待批准" },
  { id: "running", label: "进行中" },
  { id: "done", label: "已结束" },
];

/** 一行 36pt，行距 4pt，滑块按索引走位 */
const ROW = 36;
const GAP = 4;

function NavItem(props: { id: FilterId; label: string }) {
  const selected = () => filter() === props.id && botFilter() === null;
  const attention = () => props.id === "approval" && counts().approval > 0;
  return (
    <BaseButton
      testID={`nav-${props.id}`}
      selected={selected()}
      onPress={() => {
        filter.set(props.id);
        botFilter.set(null);
      }}
      class="h-9 w-full flex-row items-center gap-2 rounded-lg px-2.5 transition-colors hover:bg-sidebar-accent/50 active:bg-sidebar-accent/70"
    >
      <Text class={`flex-1 text-sm ${selected() ? "font-medium text-sidebar-foreground" : "text-muted-foreground"}`}>
        {props.label}
      </Text>
      <Text
        class={`rounded-full px-1.5 py-px text-[11px] tabular-nums ${
          attention() ? "bg-approval/10 font-medium text-approval" : "text-muted-foreground"
        }`}
      >
        {counts()[props.id]}
      </Text>
    </BaseButton>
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
      class="h-10 w-full flex-row items-center gap-2.5 rounded-lg px-2.5 transition-all duration-150 hover:bg-sidebar-accent/50 active:scale-[0.98] selected:bg-sidebar-accent motion-reduce:active:scale-100"
    >
      <BotAvatar hue={props.bot().hue} mood={mood()} size="sm" />
      <Text class={`text-sm ${selected() ? "font-medium" : ""} text-sidebar-foreground`}>{props.bot().name}</Text>
      <Text class="flex-1 truncate text-xs text-muted-foreground">{props.bot().role}</Text>
      <Text class={`text-[11px] ${mood() === "waiting" ? "text-approval" : mood() === "failed" ? "text-failed" : "text-muted-foreground"}`}>
        {MOOD_LABEL[mood()]}
      </Text>
    </BaseButton>
  );
}

export function Sidebar() {
  const navIndex = () => Math.max(0, NAV.findIndex((n) => n.id === filter()));
  return (
    <View class="flex-1">
      <Scroll class="flex-1" fadingEdgeLength={12}>
        <View class="gap-1 px-2 pb-2 pt-3">
          <Text class="px-2.5 pb-1.5 text-[11px] tracking-widest text-muted-foreground">任务</Text>
          <View class="relative">
            {/* 只有一块选中底，跟着当前项滑动，而不是每行各自亮一下 */}
            <View
              class="absolute inset-x-0 top-0 h-9 rounded-lg bg-sidebar-accent transition-all duration-200 ease-out"
              style={{ translate: [0, navIndex() * (ROW + GAP)], opacity: botFilter() === null ? 1 : 0 }}
            />
            <View class="gap-1">
              <Each of={NAV} key={(n) => n.id}>
                {(nav) => <NavItem id={nav().id} label={nav().label} />}
              </Each>
            </View>
          </View>
        </View>

        <View class="gap-1 px-2 pb-3 pt-2">
          <View class="flex-row items-center px-2.5 pb-1.5">
            <Text class="flex-1 text-[11px] tracking-widest text-muted-foreground">BOT</Text>
            <Text class="text-[11px] tabular-nums text-muted-foreground">{bots().length}</Text>
          </View>
          <Each of={bots()} key={(b) => b.id}>
            {(bot) => <BotRow bot={bot} />}
          </Each>
        </View>
      </Scroll>

      <View class="border-t border-sidebar-border p-2">
        <Button
          label="＋ 招募一个 bot"
          variant="ghost"
          size="sm"
          onPress={hire}
          disabled={hireable().length === 0}
          accessibilityLabel="招募一个 bot"
          class="w-full justify-start"
        />
      </View>
    </View>
  );
}
