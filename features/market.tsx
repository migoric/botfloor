import { createMotion, Scroll, Text, View } from "nsh";
import { Button as BaseButton, Dialog, Input } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button, IconButton } from "../ui/button";
import { Icon } from "../ui/icon";
import { SETTLE } from "../ui/atmosphere";
import { riseIn } from "../ui/motion";
import {
  closeMarket,
  installMarketItem,
  marketBusy,
  marketData,
  marketError,
  marketOpen,
  marketQuery,
  marketTab,
  openBotForm,
} from "./store";
import type { MarketSingleDto, MarketTeamDto } from "./api";

/**
 * 助手市场（对照 Mira 的「助手市场」界面）——
 * 顶部「助手团 / 单个助手」分段标签 + 搜索框，下面是双列卡片：
 * 助手团卡写着几位助手（成员逐行：头像 + 名字 + 一句话职责，第一位是组长），底部「小助带队分活」+ 添加；
 * 单个助手卡是头像 + 名字 + 一句话。点添加走 POST /market/install，直接长进蜂巢。
 * 右下角「没找到想要的？自己建一个」关掉市场、打开新建专员表单。
 * 添加后和手动新建的专员一样：可以改设置、记长期规矩、点名派活。
 */

const CARD_W = "w-[344px]";

function Tab(props: { id: "team" | "single"; label: string; count: number }) {
  const on = () => marketTab() === props.id;
  return (
    <BaseButton
      testID={`market-tab-${props.id}`}
      onPress={() => marketTab.set(props.id)}
      class={`h-7 flex-row items-center gap-1.5 rounded-[7px] px-3 transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.97] motion-reduce:active:scale-100 ${
        on() ? "bg-primary shadow-sm" : "hover:bg-foreground/5"
      }`}
    >
      <Text class={`text-[12px] ${on() ? "font-medium text-primary-foreground" : "text-muted-foreground"}`}>
        {props.label}
      </Text>
      <Text class={`text-[10.5px] tabular-nums ${on() ? "text-primary-foreground/60" : "text-faint"}`}>
        {String(props.count)}
      </Text>
    </BaseButton>
  );
}

function matchTeam(t: MarketTeamDto, q: string): boolean {
  if (!q) return true;
  return [t.name, t.tagline, ...t.bots.map((b) => `${b.name} ${b.role} ${b.brief ?? ""}`)]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

function matchSingle(s: MarketSingleDto, q: string): boolean {
  if (!q) return true;
  return [s.name, s.role, s.tagline, s.brief ?? ""].join(" ").toLowerCase().includes(q);
}

function TeamCard(props: { team: () => MarketTeamDto; index?: number }) {
  const t = () => props.team();
  const busy = () => marketBusy();
  const enter = riseIn({ delay: Math.min(props.index ?? 0, 6) * 36, distance: 8, duration: 360 });
  return (
    <View
      testID={`market-team-${t().id}`}
      class={`${CARD_W} gap-2.5 rounded-[12px] border border-border bg-card p-3.5 shadow-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-px hover:border-foreground/15 hover:shadow-md`}
      style={enter.style}
    >
      <View class="flex-row items-center gap-2">
        <Text class="min-w-0 flex-1 truncate text-[14px] font-semibold text-foreground">
          {t().name}
        </Text>
        <Text class="shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] text-muted-foreground">
          {`${t().bots.length} 个助手`}
        </Text>
      </View>
      <Text class="text-[11.5px] leading-relaxed text-muted-foreground">{t().tagline}</Text>

      <View class="gap-1.5">
        <Each of={t().bots} key={(b) => b.name}>
          {(b, i) => (
            <View class="flex-row items-center gap-2">
              <BotAvatar hue={b().hue ?? 4} mood="idle" size="sm" />
              <View class="w-[64px] shrink-0 flex-row items-center gap-1">
                <Text class="min-w-0 truncate text-[12px] font-medium text-foreground">{b().name}</Text>
                <If when={i() === 0}>
                  <Text class="shrink-0 rounded-full bg-signal/10 px-1 text-[9px] font-medium text-foreground">组长</Text>
                </If>
              </View>
              <Text class="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{b().brief || b().role}</Text>
            </View>
          )}
        </Each>
      </View>

      <View class="flex-row items-center gap-2 border-t border-border/70 pt-2.5">
        <Text class="min-w-0 flex-1 text-[11px] text-faint">小助带队分活</Text>
        <If when={t().installed}>
          <Text class="shrink-0 text-[11.5px] font-medium text-done">已在蜂巢</Text>
        </If>
        <If when={!t().installed}>
          <Button
            testID={`market-install-${t().id}`}
            label={busy() === `team:${t().id}` ? "添加中…" : "添加"}
            size="sm"
            disabled={busy() !== null}
            onPress={() => void installMarketItem("team", t().id)}
          />
        </If>
      </View>
    </View>
  );
}

function SingleCard(props: { single: () => MarketSingleDto; index?: number }) {
  const s = () => props.single();
  const busy = () => marketBusy();
  const enter = riseIn({ delay: Math.min(props.index ?? 0, 6) * 36, distance: 8, duration: 360 });
  return (
    <View
      testID={`market-single-${s().id}`}
      class={`${CARD_W} gap-2.5 rounded-[12px] border border-border bg-card p-3.5 shadow-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-px hover:border-foreground/15 hover:shadow-md`}
      style={enter.style}
    >
      <View class="flex-row items-center gap-2.5">
        <BotAvatar hue={s().hue ?? 4} mood="idle" size="md" />
        <View class="min-w-0 flex-1 gap-0.5">
          <View class="flex-row items-center gap-1.5">
            <Text class="truncate text-[13.5px] font-semibold text-foreground">{s().name}</Text>
            <Text class="shrink-0 text-[10.5px] text-muted-foreground">{s().role}</Text>
          </View>
          <Text class="truncate text-[11px] text-muted-foreground">{s().tagline}</Text>
        </View>
      </View>
      <View class="flex-row items-center gap-2 border-t border-border/70 pt-2.5">
        <Text class="min-w-0 flex-1 truncate text-[11px] text-faint">独立专员 · 点一下长进蜂巢</Text>
        <If when={s().installed}>
          <Text class="shrink-0 text-[11.5px] font-medium text-done">已在蜂巢</Text>
        </If>
        <If when={!s().installed}>
          <BaseButton
            testID={`market-install-${s().id}`}
            disabled={busy() !== null}
            onPress={() => void installMarketItem("single", s().id)}
            class="h-7 shrink-0 flex-row items-center rounded-[7px] border border-border bg-card px-2.5 transition-[background-color,transform] duration-150 ease-out hover:border-signal/60 hover:bg-accent active:scale-[0.97] motion-reduce:active:scale-100"
          >
            <Text class="text-[11.5px] font-medium text-foreground">
              {busy() === `single:${s().id}` ? "添加中…" : "添加"}
            </Text>
          </BaseButton>
        </If>
      </View>
    </View>
  );
}

export function MarketPanel() {
  const data = () => marketData();
  const pop = createMotion({
    enter: {
      duration: 280,
      keyframes: [
        { opacity: 0, translateY: 6, scale: 0.97, easing: SETTLE },
        { opacity: 1, translateY: 0, scale: 1 },
      ],
    },
  });
  const q = () => marketQuery().trim().toLowerCase();
  const teams = () => (data()?.teams ?? []).filter((t) => matchTeam(t, q()));
  const singles = () => (data()?.singles ?? []).filter((s) => matchSingle(s, q()));
  const total = () => (data()?.teams ?? []).length + (data()?.singles ?? []).length;

  return (
    <Dialog
      open={marketOpen()}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closeMarket();
      }}
      backdropClass="bg-black/25 backdrop-blur-[3px]"
      accessibilityLabel="助手市场"
      class="relative m-auto w-[760px] max-w-[94%]"
    >
      <View class="w-full gap-4 rounded-[16px] border border-border bg-popover p-5 shadow-lg" style={pop.style}>
        <View class="flex-row items-start gap-3">
          <View class="min-w-0 flex-1 gap-1">
            <Text class="text-[11px] font-semibold text-faint">MARKET · 助手市场</Text>
            <Text class="text-[18px] font-semibold tracking-[-0.02em] text-popover-foreground">
              助手市场
            </Text>
            <Text class="text-xs leading-relaxed text-muted-foreground">
              一类工作配好的几个助手（助手团，小助带队分活），或者单个助手。点一下添加，直接长进蜂巢——之后可以改设置、记规矩、点名派活。
            </Text>
          </View>
          <IconButton testID="market-close" icon="x" label="关闭" size="sm" onPress={closeMarket} />
        </View>

        <View class="flex-row items-center gap-2">
          <View class="flex-row items-center gap-0.5 rounded-[9px] bg-secondary p-0.5">
            <Tab id="team" label="助手团" count={(data()?.teams ?? []).length} />
            <Tab id="single" label="单个助手" count={(data()?.singles ?? []).length} />
          </View>
          <View class="flex-1" />
          <View class="h-8 w-[200px] flex-row items-center gap-1.5 rounded-[8px] border border-transparent bg-secondary px-2.5 transition-[border-color,background-color,box-shadow] duration-150 focus-within:bg-card focus-within:shadow-sm">
            <Icon name="search" class="size-3.5 shrink-0 tint-faint" />
            <Input
              testID="market-search"
              value={marketQuery()}
              onChange={({ value }) => marketQuery.set(value)}
              placeholder="搜索助手、团队"
              class="h-8 min-w-0 flex-1 bg-transparent px-0 text-[12px] text-foreground placeholder:text-faint"
            />
          </View>
        </View>

        <Scroll class="max-h-[430px]" fadingEdgeLength={12}>
          <If when={data() !== null} else={<Text class="py-6 text-center text-xs text-faint">正在看看市场里有什么…</Text>}>
            <View class="flex-row flex-wrap gap-3">
              <If when={marketTab() === "team"}>
                <Each of={teams()} key={(t) => t.id}>
                  {(team, i) => <TeamCard team={team} index={i()} />}
                </Each>
                <If when={teams().length === 0 && q().length > 0}>
                  <Text class="w-full py-8 text-center text-xs text-faint">
                    {`助手团里没找到「${marketQuery().trim()}」——换个词，或者自己建一个。`}
                  </Text>
                </If>
              </If>
              <If when={marketTab() === "single"}>
                <Each of={singles()} key={(s) => s.id}>
                  {(single, i) => <SingleCard single={single} index={i()} />}
                </Each>
                <If when={singles().length === 0 && q().length > 0}>
                  <Text class="w-full py-8 text-center text-xs text-faint">
                    {`单个助手里没找到「${marketQuery().trim()}」——换个词，或者自己建一个。`}
                  </Text>
                </If>
              </If>
            </View>
          </If>
        </Scroll>

        <If when={marketError() !== null}>
          <Text testID="market-error" class="text-xs text-destructive">{marketError() ?? ""}</Text>
        </If>

        <View class="flex-row items-center gap-2 border-t border-border pt-3">
          <Icon name="hexagon" class="size-3.5 shrink-0 tint-faint" />
          <Text class="min-w-0 flex-1 text-[11px] leading-relaxed text-faint">
            {total() > 0 ? "添加后就是普通专员：蜂巢里多一格，档案里能改设置、记长期规矩、直接点名派活" : "添加后就是普通专员：蜂巢里多一格"}
          </Text>
          <BaseButton
            testID="market-create-own"
            onPress={() => {
              closeMarket();
              openBotForm();
            }}
            class="h-7 shrink-0 flex-row items-center rounded-[7px] px-2 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
          >
            <Text class="text-[11.5px] font-medium text-foreground">没找到想要的？自己建一个</Text>
          </BaseButton>
        </View>
      </View>
    </Dialog>
  );
}
