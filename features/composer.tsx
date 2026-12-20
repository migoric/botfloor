import { createMotion, effect, Text, View } from "nsh";
import { Input } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { SETTLE } from "../ui/atmosphere";
import { riseIn } from "../ui/motion";
import { composerRef, dispatch, draft, routePreview, sending, type Bot } from "./store";

/**
 * 派活卡：列表列里唯一长期抬起的白纸（负责「统一入口」）。
 * 平时只有一行：松绿 sparkles + 输入 + ⏎ 键帽；聚焦时描边转松绿、投影加深一档；
 * 有草稿时键帽换成松绿「派活」，卡片底部滑出一条细分隔线，安静地说出 Router 大概会交给谁、要不要批准；
 * 预判换人时那一行会再淡入一次，让人知道 Router 改变主意了。
 */

const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

function RouteHint(props: { bot: () => Bot }) {
  const enter = riseIn({ distance: 4, duration: 260 });
  const swap = enter;

  // 预判的 bot 变了（“写周报”→“修 bug”）：这一行轻轻换一次字
  let lastId = props.bot().id;
  effect(() => {
    const id = props.bot().id;
    if (id === lastId) return;
    lastId = id;
    void swap.play({
      duration: 240,
      easing: SETTLE,
      keyframes: [
        { opacity: 0, translateY: 3 },
        { opacity: 1, translateY: 0 },
      ],
    });
  });

  return (
    <View class="flex-row items-center gap-1.5 border-t border-border/70 px-3 py-2" style={enter.style}>
      <View class={`size-2 shrink-0 rounded-full ${HUE_DOT[props.bot().hue] ?? HUE_DOT[1]}`} />
      <Text class="text-[11.5px] text-muted-foreground">{`大概交给 ${props.bot().name}`}</Text>
      <If when={props.bot().acts === true}>
        <Text class="ms-1 text-[11px] font-medium text-approval">需批准</Text>
      </If>
      <View class="flex-1" />
      <Text class="truncate text-[10.5px] text-faint">{props.bot().role}</Text>
    </View>
  );
}

/** 第一笔落下时，⏎ 键帽换成松绿「派活」按钮：从 92% 弹到 100%（220ms，不弹跳） */
function SendButton(props: { sending: () => boolean; onPress: () => void }) {
  const pop = createMotion({
    enter: {
      duration: 220,
      keyframes: [
        { opacity: 0, scale: 0.92, translateY: 2, easing: SETTLE },
        { opacity: 1, scale: 1, translateY: 0 },
      ],
    },
  });
  return (
    <View style={pop.style}>
      <Button
        label={props.sending() ? "派活中…" : "派活"}
        onPress={props.onPress}
        disabled={props.sending()}
        size="sm"
      />
    </View>
  );
}

export function Composer() {
  const route = () => routePreview();
  const hasDraft = () => draft().trim().length > 0;
  return (
    <View class="shrink-0 px-5 pb-3 pt-1">
      <View class="overflow-hidden rounded-[12px] border border-border bg-card shadow-sm transition-[border-color,box-shadow] duration-200 ease-out focus-within:border-primary/50 focus-within:shadow-md">
        <View class="h-11 flex-row items-center gap-2.5 ps-3 pe-2">
          <Icon name="sparkles" class="size-4 tint-primary" />

          <Input
            ref={composerRef}
            testID="dispatch"
            value={draft()}
            onChange={({ value }) => draft.set(value)}
            onSubmit={() => {
              void dispatch();
            }}
            submitBehavior="submit"
            returnKeyType="send"
            placeholder="派一个活…"
            class="h-10 min-w-0 flex-1 bg-transparent px-0 text-[13.5px] text-foreground placeholder:text-faint"
          />

          <If when={hasDraft()} else={<Kbd label="⏎" class="me-1" />}>
            <SendButton sending={sending} onPress={() => void dispatch()} />
          </If>
        </View>

        <If when={route()}>{(bot) => <RouteHint bot={bot} />}</If>
      </View>
    </View>
  );
}
