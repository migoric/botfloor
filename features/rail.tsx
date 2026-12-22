import { Text, View } from "nsh";
import { Button as BaseButton, Tab, Tabs } from "nsh/base";
import { BrandMark } from "../ui/brand";
import { Icon, type IconName } from "../ui/icon";
import { SHADOW_CARD } from "../ui/atmosphere";
import { CSS_SPRING } from "../ui/motion";
import {
  connection,
  openAutomations,
  openGovernance,
  openHive,
  openNow,
  openPalette,
  openQuick,
  openTaskView,
  view,
  type ViewId,
} from "./store";

/**
 * 左侧磨砂 Rail（v32「清风」）：
 * 顶部留给系统红黄绿灯（整段可拖窗），品牌星芒在其下；
 * 中间五个视图用原生 Tabs 的弹簧白瓷指示器（spring_move）滑动；
 * 底部是快捷派活主按钮、命令面板入口和连接呼吸点。
 */
const ITEMS: { id: ViewId; label: string; icon: IconName; testID: string; go: () => void }[] = [
  { id: "tasks", label: "任务", icon: "breeze-grid", testID: "nav-tasks-top", go: openTaskView },
  { id: "now", label: "此刻", icon: "breeze-spark", testID: "nav-now", go: openNow },
  { id: "hive", label: "专员", icon: "breeze-orbit", testID: "nav-hive", go: openHive },
  { id: "automations", label: "定时", icon: "breeze-clock", testID: "nav-automations", go: openAutomations },
  { id: "governance", label: "准则", icon: "breeze-shield", testID: "nav-governance", go: openGovernance },
];

export function Rail() {
  const dotClass = () =>
    connection() === "online" ? "bg-done" : connection() === "offline" ? "bg-failed" : "bg-faint";

  return (
    <View class="z-10 w-[84px] shrink-0 flex-col items-center border-r border-border/45 bg-sidebar/60 backdrop-blur-2xl">
      {/* 红黄绿灯区域：可拖拽窗口 */}
      <View class="h-[52px] w-full shrink-0" desktop={{ windowDrag: true }} />

      <View class="pb-6 pt-1" desktop={{ windowDrag: true }}>
        <BrandMark size={38} />
      </View>

      <Tabs
        orientation="vertical"
        accessibilityLabel="主导航"
        class="w-[66px] flex-col items-stretch gap-1 rounded-[20px] bg-secondary/55 p-1"
        indicatorClass="inset-x-1 rounded-[15px] bg-card"
        indicatorStyle={{ boxShadow: SHADOW_CARD }}
      >
        <Each of={ITEMS} key={(item) => item.id}>
          {(item) => {
            const active = () => view() === item().id;
            return (
              <Tab
                testID={item().testID}
                selected={active()}
                onPress={() => item().go()}
                class="h-[56px] w-full flex-col items-center justify-center gap-1 rounded-[15px] transition-transform"
                style={{ transitionTimingFunction: CSS_SPRING.press }}
              >
                <Icon
                  name={item().icon}
                  class={`size-[19px] ${active() ? "tint-signal-ink" : "tint-muted-foreground"}`}
                />
                <Text
                  class={`text-[11px] leading-4 ${
                    active() ? "font-semibold text-signal-ink" : "font-medium text-muted-foreground"
                  }`}
                >
                  {item().label}
                </Text>
              </Tab>
            );
          }}
        </Each>
      </Tabs>

      <View class="mt-auto flex-col items-center gap-2.5 pb-5">
        <BaseButton
          testID="quick-open-rail"
          accessibilityLabel="快捷派活"
          onPress={() => openQuick()}
          class="size-11 items-center justify-center rounded-[15px] bg-primary transition-transform"
          style={{
            transitionTimingFunction: CSS_SPRING.press,
            boxShadow: "0 6px 16px -4px rgba(11, 127, 107, 0.36), inset 0 1px 0 rgba(255,255,255,0.2)",
          }}
        >
          <Icon name="breeze-send" class="size-[19px] tint-primary-foreground" />
        </BaseButton>

        <BaseButton
          testID="open-palette-side"
          accessibilityLabel="命令面板"
          onPress={() => openPalette()}
          class="size-10 items-center justify-center rounded-[14px] border border-border/60 bg-card/90 transition-transform hover:bg-card"
          style={{ transitionTimingFunction: CSS_SPRING.press, boxShadow: "0 1px 2px rgba(13,52,43,0.04)" }}
        >
          <Icon name="breeze-command" class="size-4 tint-muted-foreground" />
        </BaseButton>

        <View class="mt-1 flex-col items-center gap-1" accessibilityLabel="连接状态">
          <View class={`size-2 rounded-full ${dotClass()}`} />
          <Text class="text-[10px] leading-3 text-muted-foreground">
            {connection() === "online" ? "在线" : connection() === "offline" ? "离线" : "连接中"}
          </Text>
        </View>
      </View>
    </View>
  );
}
