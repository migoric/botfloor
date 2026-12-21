import { createMotion, Scroll, Text, View } from "nsh";
import { Button as BaseButton, Dialog } from "nsh/base";
import { Button, IconButton } from "../ui/button";
import { Icon } from "../ui/icon";
import { SERIF } from "../ui/type";
import { SETTLE } from "../ui/atmosphere";
import {
  closeMarket,
  installMarketItem,
  marketBusy,
  marketData,
  marketError,
  marketOpen,
} from "./store";

/**
 * 助手市场（对照 Mira 的「助手市场」）—— 一类工作配好的几个助手（助手团，由小助带队分活），
 * 或者单个助手；点一下添加，就走 POST /market/install 长进蜂巢。
 *
 * 市场里的助手都是数据：添加后和手动新建的专员一样，可以改设置、记长期规矩、点名派活。
 * 助手团第一位是组长，它的「可以调用」指向团里其他成员（专员档案里能看到）。
 */

function SkillChip(props: { text: () => string }) {
  return (
    <Text class="rounded-full border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
      {props.text()}
    </Text>
  );
}

export function MarketPanel() {
  const data = () => marketData();
  const busy = () => marketBusy();
  const pop = createMotion({
    enter: {
      duration: 280,
      keyframes: [
        { opacity: 0, translateY: 6, scale: 0.97, easing: SETTLE },
        { opacity: 1, translateY: 0, scale: 1 },
      ],
    },
  });

  return (
    <Dialog
      open={marketOpen()}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closeMarket();
      }}
      backdropClass="bg-black/25 backdrop-blur-[3px]"
      accessibilityLabel="助手市场"
      class="relative m-auto w-[560px] max-w-[92%]"
    >
      <View class="w-full gap-4 rounded-[14px] border border-border bg-popover p-5 shadow-lg" style={pop.style}>
        <View class="flex-row items-start gap-3">
          <View class="min-w-0 flex-1 gap-1">
            <Text class="text-[10.5px] font-semibold tracking-[0.07em] text-faint">MARKET · 助手市场</Text>
            <Text class="text-[19px] font-semibold tracking-[-0.01em] text-popover-foreground" style={{ fontFamily: SERIF }}>
              助手市场
            </Text>
            <Text class="text-xs leading-relaxed text-muted-foreground">
              一类工作配好的几个助手（助手团，小助带队分活），或者单个助手。点一下添加，直接长进蜂巢——之后可以改设置、记规矩、点名派活。
            </Text>
          </View>
          <IconButton testID="market-close" icon="x" label="关闭" size="sm" onPress={closeMarket} />
        </View>

        <Scroll class="max-h-[460px]" fadingEdgeLength={12}>
          <View class="gap-4">
            <If when={data() !== null} else={<Text class="py-6 text-center text-xs text-faint">正在看看市场里有什么…</Text>}>
              <View class="gap-2">
                <Text class="text-[10.5px] font-semibold tracking-[0.06em] text-faint">助手团</Text>
                <Each of={data()?.teams ?? []} key={(t) => t.id}>
                  {(team) => (
                    <View
                      testID={`market-team-${team().id}`}
                      class="gap-2 rounded-[11px] border border-border bg-card p-3 shadow-sm"
                    >
                      <View class="flex-row items-center gap-2">
                        <Text class="min-w-0 flex-1 truncate text-[14px] font-semibold text-foreground" style={{ fontFamily: SERIF }}>
                          {team().name}
                        </Text>
                        <If when={team().installed}>
                          <Text class="shrink-0 text-[11px] font-medium text-done">已在蜂巢</Text>
                        </If>
                        <If when={!team().installed}>
                          <Button
                            testID={`market-install-${team().id}`}
                            label={busy() === `team:${team().id}` ? "添加中…" : "添加助手团"}
                            size="sm"
                            disabled={busy() !== null}
                            onPress={() => void installMarketItem("team", team().id)}
                          />
                        </If>
                      </View>
                      <Text class="text-[11.5px] leading-relaxed text-muted-foreground">{team().tagline}</Text>
                      <View class="flex-row flex-wrap gap-1.5">
                        <Each of={team().bots} key={(b) => b.name}>
                          {(b, i) => (
                            <View class="flex-row items-center gap-1.5 rounded-full border border-border bg-background px-2 py-1">
                              <Text class="text-[11px] font-medium text-foreground">{b().name}</Text>
                              <Text class="text-[10.5px] text-muted-foreground">{b().role}</Text>
                              <If when={i() === 0}>
                                <Text class="rounded-full bg-primary/10 px-1.5 text-[9.5px] font-medium text-primary">组长</Text>
                              </If>
                            </View>
                          )}
                        </Each>
                      </View>
                    </View>
                  )}
                </Each>
              </View>

              <View class="gap-2 pt-2">
                <Text class="text-[10.5px] font-semibold tracking-[0.06em] text-faint">单个助手</Text>
                <Each of={data()?.singles ?? []} key={(s) => s.id}>
                  {(single) => (
                    <View
                      testID={`market-single-${single().id}`}
                      class="flex-row items-center gap-3 rounded-[11px] border border-border bg-card px-3 py-2.5 shadow-sm"
                    >
                      <View class="min-w-0 flex-1 gap-0.5">
                        <View class="flex-row items-center gap-1.5">
                          <Text class="text-[13px] font-medium text-foreground">{single().name}</Text>
                          <Text class="text-[10.5px] text-muted-foreground">{single().role}</Text>
                        </View>
                        <Text class="truncate text-[11px] text-muted-foreground">{single().tagline}</Text>
                      </View>
                      <If when={single().installed}>
                        <Text class="shrink-0 text-[11px] font-medium text-done">已添加</Text>
                      </If>
                      <If when={!single().installed}>
                        <BaseButton
                          testID={`market-install-${single().id}`}
                          onPress={() => void installMarketItem("single", single().id)}
                          class="h-7 shrink-0 flex-row items-center rounded-[7px] border border-border bg-background px-2.5 transition-[background-color,transform] duration-150 ease-out hover:border-primary/40 hover:bg-accent active:scale-[0.97] motion-reduce:active:scale-100"
                        >
                          <Text class="text-[11.5px] font-medium text-foreground">
                            {busy() === `single:${single().id}` ? "添加中…" : "添加"}
                          </Text>
                        </BaseButton>
                      </If>
                    </View>
                  )}
                </Each>
              </View>
            </If>
          </View>
        </Scroll>

        <If when={marketError() !== null}>
          <Text testID="market-error" class="text-xs text-destructive">{marketError() ?? ""}</Text>
        </If>

        <View class="flex-row items-center gap-2 border-t border-border pt-3">
          <Icon name="hexagon" class="size-3.5 tint-faint" />
          <Text class="min-w-0 flex-1 text-[11px] leading-relaxed text-faint">
            添加后就是普通专员：蜂巢里多一格，档案里能改设置、记长期规矩、直接点名派活
          </Text>
        </View>
      </View>
    </Dialog>
  );
}
