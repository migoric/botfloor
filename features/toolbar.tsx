import { Text, View } from "nsh";
import { Button as BaseButton, Input } from "nsh/base";
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { SERIF } from "../ui/type";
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
 * 列表列的列头：衬线页标题 + 计数，右边是安静的搜索和刷新。
 * 搜索框平时没有边框（只剩图标和底纹），聚焦才浮成一张白纸；空着时挂 ⌘F 键帽，有字时换清空。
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
  return (
    <View class="shrink-0 gap-2 px-5 pb-2 pt-5">
      <View class="h-8 flex-row items-center gap-2">
        <Text
          class="shrink-0 text-[22px] font-semibold leading-none tracking-[-0.01em] text-foreground"
          style={{ fontFamily: SERIF }}
        >
          {title()}
        </Text>
        <Text class="shrink-0 text-[11.5px] tabular-nums text-faint">{count()}</Text>

        <If when={botFilter() !== null}>
          <BaseButton
            testID="clear-bot-filter"
            accessibilityLabel="清除助手筛选"
            onPress={() => botFilter.set(null)}
            class="ms-1 h-6 shrink-0 flex-row items-center gap-1.5 rounded-full border border-border bg-card ps-2 pe-1.5 shadow-sm transition-colors duration-100 hover:bg-accent active:bg-selected"
          >
            <View class={`size-1.5 rounded-full ${HUE_DOT[botById(botFilter() ?? "")?.hue ?? 1] ?? HUE_DOT[1]}`} />
            <Text class="text-[11px] text-foreground">{botById(botFilter() ?? "")?.name ?? ""}</Text>
            <Icon name="x" class="size-3 tint-muted-foreground" />
          </BaseButton>
        </If>

        <View class="flex-1" />

        <View class="h-7 w-[152px] shrink-0 flex-row items-center gap-1.5 rounded-[8px] border border-transparent px-2 transition-colors duration-150 hover:bg-foreground/5 focus-within:border-border focus-within:bg-card">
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
              class="size-4 shrink-0 items-center justify-center rounded-full hover:bg-foreground/10 active:bg-selected"
            >
              <Icon name="x" class="size-3 tint-muted-foreground" />
            </BaseButton>
          </If>
        </View>

        <IconButton
          testID="refresh"
          icon="refresh"
          label="刷新看板"
          iconClass={connection() === "offline" ? "tint-failed" : "tint-muted-foreground"}
          onPress={() => void refresh()}
        />
      </View>
    </View>
  );
}
