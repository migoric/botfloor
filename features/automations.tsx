import { effect, Scroll, Text, View } from "nsh";
import { Input, Switch } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { MONO } from "../ui/type";
import { CSS_SPRING, springRise } from "../ui/motion";
import { SHADOW_CARD } from "../ui/atmosphere";
import { Button as BaseButton } from "nsh/base";
import {
  automationDraft,
  automationError,
  automationPreview,
  automationSaving,
  automations,
  botById,
  createAutomation,
  openTaskInDesktop,
  previewAutomationSoon,
  removeAutomation,
  runAutomationNow,
  toggleAutomation,
} from "./store";
import type { AutomationDto } from "./api";

/**
 * 定时时刻表（v32「清风」）：白瓷圆角时刻卡 + 浅青时间徽章 + 原生弹簧 Switch。
 */

function formatWhen(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function targetLabel(a: AutomationDto): string {
  if (!a.botId) return "小助自动分工";
  return `交给 ${botById(a.botId)?.name ?? a.botId}`;
}

function ScheduleRow(props: { item: () => AutomationDto; index: number }) {
  const a = () => props.item();
  const enter = springRise({ delay: Math.min(props.index, 6) * 32, distance: 10 });
  const on = () => a().enabled;
  const lastText = () => {
    switch (a().lastStatus) {
      case "succeeded": return "上次 · 已完成 ↗";
      case "failed":
      case "cancelled": return "上次 · 失败，点看原因";
      case "suspended": return "上次 · 等你批准";
      case "running":
      case "queued": return "上次 · 正在跑";
      default: return `上次 ${formatWhen(a().lastRunAt ?? 0)}`;
    }
  };
  const lastTone = () => {
    if (a().lastStatus === "failed" || a().lastStatus === "cancelled") return "text-failed font-medium";
    if (a().lastStatus === "suspended") return "text-approval font-medium";
    if (a().lastStatus === "succeeded") return "text-done";
    return "text-muted-foreground";
  };
  return (
    <View
      testID={`automation-${a().id}`}
      class="flex-row items-center gap-4 rounded-[20px] border border-border/50 bg-card px-4 py-3.5"
      style={{ ...enter.style, boxShadow: SHADOW_CARD }}
    >
      <View class="w-[108px] shrink-0">
        <Text class={`text-small font-semibold leading-5 ${on() ? "text-foreground" : "text-faint"}`} style={{ fontFamily: MONO }}>
          {a().human}
        </Text>
      </View>

      <View class="min-w-0 flex-1 gap-1.5">
        <Text class={`truncate text-body font-semibold leading-5 ${on() ? "text-foreground" : "text-muted-foreground"}`} style={{ numberOfLines: 1 }}>
          {a().title}
        </Text>
        <View class="flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <Text class="text-caption text-muted-foreground">{targetLabel(a())}</Text>
          <Text class="text-caption text-faint">·</Text>
          <Text class={`text-caption tabular-nums ${on() ? "text-muted-foreground" : "text-approval"}`}>
            {on() ? `下次 ${formatWhen(a().nextRunAt)}` : "已暂停"}
          </Text>
          <If when={a().lastRunAt !== null && a().lastTaskId !== null}>
            <BaseButton
              testID={`automation-last-${a().id}`}
              onPress={() => {
                const id = a().lastTaskId;
                if (id) openTaskInDesktop(id);
              }}
              class="rounded-md px-1.5 py-0.5 transition-colors hover:bg-secondary/60"
            >
              <Text class={`text-caption ${lastTone()}`}>{lastText()}</Text>
            </BaseButton>
          </If>
        </View>
      </View>

      <View class="shrink-0 flex-row items-center gap-3">
        <Button
          testID={`automation-run-${a().id}`}
          label="立即跑一次"
          variant="secondary"
          size="sm"
          onPress={() => void runAutomationNow(a().id)}
        />
        <Switch
          testID={`automation-toggle-${a().id}`}
          checked={on()}
          accessibilityLabel={on() ? "暂停" : "启用"}
          onChange={(e) => void toggleAutomation(a().id, e.checked)}
          class="shrink-0"
          trackClass="h-[26px] w-[46px] flex-row items-center rounded-full bg-border px-[3px] transition-colors duration-200 checked:bg-primary"
          thumbClass="size-[20px] rounded-full bg-white transition-transform duration-200 checked:translate-x-[20px]"
          thumbStyle={{ boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }}
        />
        <BaseButton
          testID={`automation-delete-${a().id}`}
          accessibilityLabel="删除"
          onPress={() => void removeAutomation(a().id)}
          class="size-8 items-center justify-center rounded-full transition-transform hover:bg-destructive/10"
          style={{ transitionTimingFunction: CSS_SPRING.press }}
        >
          <Icon name="breeze-x" class="size-3.5 tint-faint" />
        </BaseButton>
      </View>
    </View>
  );
}

export function AutomationsView() {
  const list = () => automations();
  effect(() => {
    previewAutomationSoon(automationDraft());
  });
  return (
    <View class="min-h-0 flex-1 flex-col bg-transparent">
      <Scroll class="min-h-0 flex-1" fadingEdgeLength={12}>
        <View class="mx-auto w-full max-w-[920px] px-8 pb-16 pt-5">
          <Text class="text-caption text-faint">AUTOMATIONS · 定时任务</Text>
          <Text class="mt-1.5 text-hero font-semibold tracking-[-0.03em] text-foreground">时刻表</Text>
          <Text class="mt-2 max-w-[620px] text-body leading-relaxed text-muted-foreground">
            说一句「每天早上 9 点，……」或「每周一到周五 8 点半，……」就能建；没说几点会先请你补时间，不会悄悄按 9 点建。
          </Text>

          <View
            class="mt-6 gap-3 rounded-[22px] border border-border/50 bg-card p-4"
            style={{ boxShadow: SHADOW_CARD }}
          >
            <View class="flex-row items-center gap-3">
              <Input
                testID="automation-input"
                value={automationDraft()}
                onChange={({ value }) => automationDraft.set(value)}
                onSubmit={() => {
                  void createAutomation();
                }}
                submitBehavior="submit"
                returnKeyType="send"
                placeholder="比如：每天早上 9 点，把昨天的工作区改动汇总成几句话发给我"
                class="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background/50 px-3 text-body text-foreground placeholder:text-faint"
              />
              <Button
                testID="automation-create"
                label={automationSaving() ? "创建中…" : "建自动化"}
                size="sm"
                disabled={automationDraft().trim().length === 0 || automationSaving()}
                onPress={() => void createAutomation()}
              />
            </View>

            <If when={automationPreview() !== null}>
              <View
                testID="automation-preview"
                class="flex-row flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-secondary/60 px-3.5 py-2.5"
              >
                <View class="min-w-0 flex-row items-center gap-2">
                  <Text class="text-caption text-muted-foreground">做什么</Text>
                  <Text class="max-w-[300px] truncate text-small font-medium text-foreground">{automationPreview()?.task ?? ""}</Text>
                </View>
                <View class="flex-row items-center gap-2">
                  <Text class="text-caption text-muted-foreground">运行时间</Text>
                  <Text class="text-small font-semibold tabular-nums text-signal-ink">{automationPreview()?.human ?? ""}</Text>
                </View>
                <View class="flex-row items-center gap-2">
                  <Text class="text-caption text-muted-foreground">交给谁</Text>
                  <Text class="text-small text-muted-foreground">小助自动分工</Text>
                </View>
              </View>
            </If>

            <If when={automationError() !== null}>
              <Text testID="automation-error" class="text-small text-destructive">{automationError() ?? ""}</Text>
            </If>
          </View>

          <If
            when={list().length > 0}
            else={
              <View testID="automation-empty" class="mt-6 items-center rounded-[22px] border border-border/60 bg-card px-8 py-14">
                <Text class="text-subhead font-semibold text-foreground">时刻表还是空的</Text>
                <Text class="mt-1.5 max-w-[420px] text-center text-small leading-relaxed text-muted-foreground">
                  在上面说一句「每天早上 9 点，把昨天的工作区改动汇总成几句话发给我」，听出时间就会建一条。
                </Text>
              </View>
            }
          >
            <View class="mt-6 flex-row items-center justify-between px-1 pb-3">
              <Text class="text-small font-semibold text-muted-foreground">定时班次</Text>
              <Text class="text-caption tabular-nums text-faint">{`${list().length} 条`}</Text>
            </View>
            <View class="gap-2.5">
              <Each of={list()} key={(a) => a.id}>
                {(item, i) => <ScheduleRow item={item} index={i()} />}
              </Each>
            </View>
          </If>
        </View>
      </Scroll>
    </View>
  );
}
