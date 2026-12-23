import { createMotion, Text, View } from "nsh";
import { Button as BaseButton, Input, Tab, Tabs } from "nsh/base";
import { Icon } from "../ui/icon";
import { CSS_SPRING } from "../ui/motion";
import { animateLayoutNext, hapticSelection } from "../ui/native";
import { botById, botFilter, filter, query, refresh, searchRef, setFilter, visibleTasks, type FilterId } from "./store";

/**
 * 筛选与搜索（v32「清风」）：原生 Tabs 弹簧滑动的白瓷分段胶囊 + 柔雾圆角搜索框。
 */

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "approval", label: "待批" },
  { id: "running", label: "进行" },
  { id: "done", label: "结束" },
];

export function Toolbar() {
  const count = () => {
    const n = visibleTasks().length;
    return query().trim() ? `${n} 个结果` : `${n} 个任务`;
  };
  const spin = createMotion({});

  return (
    <View class="shrink-0 px-4 pb-2.5">
      <View class="flex-row items-center gap-2">
        <Tabs
          orientation="horizontal"
          accessibilityLabel="任务筛选"
          class="h-8 min-w-0 flex-1 flex-row items-center rounded-lg bg-secondary p-0.5"
          indicatorClass="inset-y-0.5 rounded-md bg-card"
          indicatorStyle={{ boxShadow: "0 1px 2px rgba(22, 28, 25, 0.08)" }}
        >
          <Each of={FILTERS} key={(f) => f.id}>
            {(f) => {
              const on = () => filter() === f().id && botFilter() === null;
              return (
                <Tab
                  testID={`filter-${f().id}`}
                  selected={on()}
                  onPress={() => {
                    hapticSelection();
                    animateLayoutNext();
                    botFilter.set(null);
                    setFilter(f().id);
                  }}
                  class="h-7 flex-1 flex-row items-center justify-center rounded-md"
                  style={{ transitionTimingFunction: CSS_SPRING.press }}
                >
                  <Text class={`text-small leading-4 ${on() ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                    {f().label}
                  </Text>
                </Tab>
              );
            }}
          </Each>
        </Tabs>

        <BaseButton
          testID="refresh"
          accessibilityLabel="刷新看板"
          onPress={() => {
            void spin.play({ duration: 420, keyframes: { rotate: [0, 360] } });
            void refresh();
          }}
          class="size-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-secondary"
        >
          <View style={spin.style}>
            <Icon name="breeze-refresh" class="size-4 tint-muted-foreground" />
          </View>
        </BaseButton>
      </View>

      <View class="mt-2 flex-row items-center justify-between px-0.5">
        <Text class="text-caption tabular-nums text-faint">{count()}</Text>
        <If when={filter() !== "all" || botFilter() !== null}>
          <Text class="text-caption text-muted-foreground">筛选中</Text>
        </If>
      </View>

      <View class="mt-1.5 h-8 w-full flex-row items-center gap-2 rounded-lg border border-border/60 bg-transparent px-2.5 transition-colors duration-150 focus-within:border-signal/40 focus-within:bg-background/50">
        <Icon name="breeze-search" class="size-3.5 shrink-0 tint-muted-foreground" />
        <Input
          ref={searchRef}
          testID="search"
          value={query()}
          onChange={({ value }) => query.set(value)}
          placeholder="搜索"
          class="h-8 min-w-0 flex-1 bg-transparent px-0 text-small text-foreground placeholder:text-faint"
        />
        <If when={query().length > 0}>
          <BaseButton
            testID="search-clear"
            accessibilityLabel="清空搜索"
            onPress={() => query.set("")}
            class="size-5 shrink-0 items-center justify-center rounded-full hover:bg-foreground/10"
          >
            <Icon name="breeze-x" class="size-3 tint-muted-foreground" />
          </BaseButton>
        </If>
      </View>

      <If when={botFilter() !== null}>
        <View class="flex-row items-center gap-2 pt-2">
          <Text class="text-caption text-muted-foreground">只看专员</Text>
          <Text class="text-caption font-semibold text-signal-ink">{botById(botFilter() ?? "")?.name ?? ""}</Text>
          <BaseButton
            testID="clear-bot-filter"
            accessibilityLabel="清除助手筛选"
            onPress={() => botFilter.set(null)}
            class="size-5 items-center justify-center rounded-full hover:bg-foreground/10"
          >
            <Icon name="breeze-x" class="size-3 tint-muted-foreground" />
          </BaseButton>
        </View>
      </If>
    </View>
  );
}
