import { createMotion, effect, Text, View } from "nsh";
import { Button as BaseButton, Input } from "nsh/base";
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { SETTLE } from "../ui/atmosphere";
import {
  botById,
  botFilter,
  connection,
  filter,
  query,
  refresh,
  searchRef,
  visibleTasks,
  type FilterId,
} from "./store";

/**
 * 列表列的列头（v19）：22pt 紧排标题 + 一枚等宽计数，右边是安静的搜索和刷新。
 * 切视图 / 换助手时标题会轻轻上浮换字（280ms，只动 transform/opacity）；
 * 搜索框平时是骨白面上的灰胶囊，聚焦后浮成白卡 + 信号橙描边；空着时挂 ⌘F 键帽，有字时换清空。
 * 刷新按钮按下时图标自己转一圈（480ms），转完再刷新——动作有回应。
 */

const TITLE: Record<FilterId, string> = {
  all: "全部任务",
  approval: "待批准",
  running: "进行中",
  done: "已结束",
};

const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

export function Toolbar() {
  const title = () => {
    const b = botFilter();
    return b ? `只看 ${botById(b)?.name ?? "Bot"}` : TITLE[filter()];
  };
  const count = () => {
    const n = visibleTasks().length;
    return query().trim() ? `${n} 个结果` : `${n} 个任务`;
  };

  // 刷新按钮：按一下转一圈
  const spin = createMotion({});

  // 标题只在文字真的变了的时候重播一次入场；轮询刷新（bots 名单回来）不会让它反复动
  const titleM = createMotion({});
  let lastTitle = "";
  effect(() => {
    const t = title();
    if (t === lastTitle) return;
    const mounted = lastTitle !== "";
    lastTitle = t;
    if (!mounted) return;
    void titleM.play({
      duration: 280,
      easing: SETTLE,
      keyframes: [
        { opacity: 0, translateY: 5 },
        { opacity: 1, translateY: 0 },
      ],
    });
  });

  return (
    <View class="shrink-0 gap-2 px-5 pb-2 pt-4">
      <View class="h-8 flex-row items-center gap-2">
        <View class="min-w-0 shrink-0 flex-row items-baseline gap-2" style={titleM.style}>
          <Text class="shrink-0 text-[22px] font-semibold leading-none tracking-[-0.03em] text-foreground">
            {title()}
          </Text>
          <Text class="shrink-0 text-[11px] font-medium tabular-nums text-faint">{count()}</Text>
        </View>

        <If when={botFilter() !== null}>
          <BaseButton
            testID="clear-bot-filter"
            accessibilityLabel="清除助手筛选"
            onPress={() => botFilter.set(null)}
            class="ms-1 h-6 shrink-0 flex-row items-center gap-1.5 rounded-full border border-border bg-card ps-2 pe-1.5 shadow-sm transition-[background-color,transform] duration-150 ease-out hover:bg-accent active:scale-[0.96] active:bg-selected motion-reduce:active:scale-100"
          >
            <View class={`size-1.5 rounded-full ${HUE_DOT[botById(botFilter() ?? "")?.hue ?? 1] ?? HUE_DOT[1]}`} />
            <Text class="text-[11px] text-foreground">{botById(botFilter() ?? "")?.name ?? ""}</Text>
            <Icon name="x" class="size-3 tint-muted-foreground" />
          </BaseButton>
        </If>

        <View class="flex-1" />

        <View class="h-7 w-[168px] shrink-0 flex-row items-center gap-1.5 rounded-[8px] border border-transparent bg-secondary px-2 transition-[border-color,background-color,box-shadow] duration-200 ease-out hover:bg-foreground/[0.07] focus-within:bg-card focus-within:shadow-sm">
          <Icon name="search" class="size-3.5 tint-faint" />
          <Input
            ref={searchRef}
            testID="search"
            value={query()}
            onChange={({ value }) => query.set(value)}
            placeholder="搜索任务"
            class="h-7 min-w-0 flex-1 bg-transparent px-0 text-[12.5px] text-foreground placeholder:text-faint"
          />
          <If when={query().length > 0} else={<Kbd label="⌘F" />}>
            <BaseButton
              testID="search-clear"
              accessibilityLabel="清空搜索"
              onPress={() => query.set("")}
              class="size-4 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/10 active:bg-selected"
            >
              <Icon name="x" class="size-3 tint-muted-foreground" />
            </BaseButton>
          </If>
        </View>

        <View style={spin.style}>
          <IconButton
            testID="refresh"
            icon="refresh"
            label="刷新看板"
            iconClass={connection() === "offline" ? "tint-failed" : "tint-muted-foreground"}
            onPress={() => {
              void spin.play({ duration: 480, easing: SETTLE, keyframes: { rotate: [0, 360] } });
              void refresh();
            }}
          />
        </View>
      </View>
    </View>
  );
}
