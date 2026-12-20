import { Text, View } from "nsh";
import { Button as BaseButton, Input, TitleBar } from "nsh/base";
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/button";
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
 * 内容区顶栏：视图标题 + 结果数，右侧是搜索和刷新。
 * 高度和侧栏的品牌条对齐（48），两边各有一条 hairline 收在同一水平线上。
 */

const TITLE: Record<FilterId, string> = {
  all: "全部任务",
  approval: "待批准",
  running: "进行中",
  done: "已结束",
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
    <TitleBar class="h-12 shrink-0 border-b border-border bg-background">
      <View class="min-w-0 flex-1 flex-row items-center gap-2 ps-4 pe-3">
        <Text class="truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground">{title()}</Text>
        <Text class="shrink-0 text-xs tabular-nums text-faint">{count()}</Text>

        <If when={botFilter() !== null}>
          <BaseButton
            testID="clear-bot-filter"
            accessibilityLabel="清除助手筛选"
            onPress={() => botFilter.set(null)}
            class="ms-1 h-6 flex-row items-center gap-1 rounded-full bg-secondary ps-2.5 pe-1.5 transition-colors duration-100 hover:bg-accent active:bg-selected"
          >
            <Text class="text-xs text-foreground">{`只看 ${botById(botFilter() ?? "")?.name ?? ""}`}</Text>
            <Icon name="x" class="size-3 tint-muted-foreground" />
          </BaseButton>
        </If>

        <View class="flex-1" />

        <View class="h-7 w-[200px] shrink-0 flex-row items-center gap-1.5 rounded-md border border-transparent bg-secondary px-2 transition-colors duration-100 focus-within:border-ring focus-within:bg-background">
          <Icon name="search" class="size-3.5 tint-faint" />
          <Input
            ref={searchRef}
            testID="search"
            value={query()}
            onChange={({ value }) => query.set(value)}
            placeholder="搜索任务"
            class="h-7 min-w-0 flex-1 bg-transparent px-0 text-[13px] text-foreground placeholder:text-faint"
          />
          <If when={query().length > 0}>
            <BaseButton
              testID="search-clear"
              accessibilityLabel="清空搜索"
              onPress={() => query.set("")}
              class="size-4 shrink-0 items-center justify-center rounded-full hover:bg-accent active:bg-selected"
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
    </TitleBar>
  );
}
