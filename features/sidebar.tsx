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

function NavItem(props: { id: FilterId; label: string }) {
  const selected = () => filter() === props.id && botFilter() === null;
  return (
    <BaseButton
      testID={`nav-${props.id}`}
      selected={selected()}
      onPress={() => {
        filter.set(props.id);
        botFilter.set(null);
      }}
      class="h-8 w-full flex-row items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent/60 active:bg-sidebar-accent selected:bg-sidebar-accent"
    >
      <Text class={`flex-1 text-sm ${selected() ? "font-medium text-sidebar-foreground" : "text-muted-foreground"}`}>
        {props.label}
      </Text>
      <Text class="text-xs tabular-nums text-muted-foreground">{counts()[props.id]}</Text>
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
      class="h-9 w-full flex-row items-center gap-2 rounded-md px-2 hover:bg-sidebar-accent/60 active:bg-sidebar-accent selected:bg-sidebar-accent"
    >
      <BotAvatar hue={props.bot().hue} mood={mood()} size="sm" />
      <Text class="text-sm text-sidebar-foreground">{props.bot().name}</Text>
      <Text class="flex-1 truncate text-xs text-muted-foreground">{props.bot().role}</Text>
      <Text class="text-xs text-muted-foreground">{MOOD_LABEL[mood()]}</Text>
    </BaseButton>
  );
}

export function Sidebar() {
  return (
    <View class="flex-1">
      <Scroll class="flex-1" fadingEdgeLength={12}>
        <View class="gap-1 px-2 pt-3 pb-2">
          <Text class="px-2 pb-1 text-xs text-muted-foreground">任务</Text>
          <Each of={NAV} key={(n) => n.id}>
            {(nav) => <NavItem id={nav().id} label={nav().label} />}
          </Each>
        </View>

        <View class="gap-1 px-2 pt-2 pb-3">
          <Text class="px-2 pb-1 text-xs text-muted-foreground">Bot</Text>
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
