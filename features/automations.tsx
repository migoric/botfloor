import { effect, Scroll, Text, View } from "nsh";
import { Button as BaseButton, Input } from "nsh/base";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { MONO } from "../ui/type";
import { riseIn } from "../ui/motion";
import {
  automationDraft,
  automationError,
  automationPreview,
  automationSaving,
  automations,
  botById,
  createAutomation,
  previewAutomationSoon,
  removeAutomation,
  runAutomationNow,
  toggleAutomation,
} from "./store";
import type { AutomationDto } from "./api";

/**
 * 自动化（定时任务，对照 Mira 的「自动化」）—— 说一句「每天早上 9 点，把昨天的工作区改动汇总成几句话发给我」，
 * 就建一条自动化：到点 superdesk 自己派活（走和 /dispatch 同一条链路），结果照常落进任务列表。
 *
 * 这一页：顶部一句话建自动化（POST /automations，听不出时间会把服务端说明红字显示）；
 * 列表里每条能看到排期、交给谁（小助自动分工 / 点名某位专员）、上次跑的结果；
 * 可以立即跑一次、暂停 / 启用、删除。服务端每 30 秒看一次谁到点了。
 */

function formatWhen(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function targetLabel(a: AutomationDto): string {
  if (!a.botId) return "小助自动分工";
  return `点名交给 ${botById(a.botId)?.name ?? a.botId}`;
}

function AutoCard(props: { item: () => AutomationDto; index: number }) {
  const a = () => props.item();
  const enter = riseIn({ delay: props.index * 40, distance: 6, duration: 320 });
  return (
    <View
      testID={`automation-${a().id}`}
      class="gap-2 rounded-[12px] border border-border bg-card p-3 shadow-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-px hover:border-foreground/15 hover:shadow-md"
      style={enter.style}
    >
      <View class="flex-row items-start gap-2.5">
        <View
          class={`size-8 shrink-0 items-center justify-center rounded-[8px] ${a().enabled ? "bg-primary" : "bg-foreground/5"}`}
          style={a().enabled ? { boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12)" } : undefined}
        >
          <Icon name="clock" class={`size-4 ${a().enabled ? "tint-signal-ink" : "tint-faint"}`} />
        </View>
        <View class="min-w-0 flex-1 gap-0.5">
          <Text class="text-[12px] font-medium leading-snug text-foreground">{a().title}</Text>
          <View class="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
            <Text
              class={`text-[12px] font-semibold tabular-nums ${a().enabled ? "text-foreground" : "text-faint"}`}
              style={{ fontFamily: MONO }}
            >
              {a().human}
            </Text>
            <Text class="text-[10.5px] text-faint">·</Text>
            <Text class="text-[12px] text-muted-foreground">{targetLabel(a())}</Text>
            <Text class="text-[10.5px] text-faint">·</Text>
            <Text class="text-[12px] text-muted-foreground">
              {a().enabled ? `下次 ${formatWhen(a().nextRunAt)}` : "已暂停"}
            </Text>
          </View>
          <If when={a().lastRunAt !== null}>
            <Text class="text-[10.5px] text-faint">{`上次 ${formatWhen(a().lastRunAt ?? 0)} 跑过`}</Text>
          </If>
        </View>
      </View>

      <View class="flex-row items-center gap-1.5 border-t border-border/70 pt-2">
        <BaseButton
          testID={`automation-run-${a().id}`}
          onPress={() => void runAutomationNow(a().id)}
          class="h-7 flex-row items-center gap-1.5 rounded-[8px] bg-primary px-2.5 transition-[background-color,transform,box-shadow] duration-150 ease-out hover:-translate-y-px hover:shadow-sm active:translate-y-0 active:scale-[0.97] motion-reduce:active:scale-100"
        >
          <Icon name="zap" class="size-3 tint-signal" />
          <Text class="text-[12px] font-medium text-primary-foreground">立即跑一次</Text>
        </BaseButton>
        <View class="flex-1" />
        <BaseButton
          testID={`automation-toggle-${a().id}`}
          onPress={() => void toggleAutomation(a().id, !a().enabled)}
          class="h-7 flex-row items-center rounded-[8px] px-2 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
        >
          <Text class="text-[12px] text-muted-foreground">{a().enabled ? "暂停" : "启用"}</Text>
        </BaseButton>
        <BaseButton
          testID={`automation-delete-${a().id}`}
          onPress={() => void removeAutomation(a().id)}
          class="h-7 flex-row items-center rounded-[8px] px-2 transition-colors duration-150 hover:bg-destructive/10 active:bg-destructive/15"
        >
          <Text class="text-[12px] text-destructive">删除</Text>
        </BaseButton>
      </View>
    </View>
  );
}

export function AutomationsView() {
  const list = () => automations();
  // 草稿变了就向 /route 要一次自动化预判（store 里 200ms 防抖 + 防旧结果回写），听出时间就在输入框下面自动填好
  effect(() => {
    previewAutomationSoon(automationDraft());
  });
  return (
    <View class="min-h-0 flex-1 flex-col">
      <View class="shrink-0 gap-4 px-8 pb-4 pt-7">
        <View class="gap-1.5">
          <View class="flex-row items-center gap-1.5">
            <View class="size-[6px] shrink-0 rounded-[1.5px] bg-foreground/25" />
            <Text class="text-[10.5px] font-semibold tracking-[0.02em] text-faint">AUTOMATIONS · 定时任务</Text>
          </View>
          <Text class="text-[26px] font-semibold leading-8 tracking-[-0.03em] text-foreground">
            自动化
          </Text>
          <Text class="max-w-[560px] text-[12px] leading-relaxed text-muted-foreground">
            说一句「每天早上 9 点，……」，到点小助自己开工——结果照常落进任务列表。不用记 cron，像派活一样说就行。
          </Text>
        </View>

        <View class="max-w-[640px] gap-1.5">
          <View class="flex-row items-center gap-2 overflow-hidden rounded-[12px] border border-border bg-card ps-3.5 pe-2 shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-foreground/15 focus-within:shadow-md">
            <Text class="shrink-0 text-[18px] font-semibold leading-none text-signal-ink" style={{ fontFamily: MONO }}>
              ›
            </Text>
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
              class="h-11 min-w-0 flex-1 bg-transparent px-0 text-[12px] text-foreground placeholder:text-faint"
            />
            <Button
              testID="automation-create"
              label={automationSaving() ? "创建中…" : "建自动化"}
              size="sm"
              disabled={automationDraft().trim().length === 0 || automationSaving()}
              onPress={() => void createAutomation()}
            />
          </View>
          <If when={automationError() !== null}>
            <Text testID="automation-error" class="px-1 text-[12px] text-destructive">{automationError() ?? ""}</Text>
          </If>
          {/* 建前预览（对照 Mira：一句话说清楚 → 名称 / 运行时间 / 交给谁 自动填好，核对再建） */}
          <If when={automationPreview() !== null}>
            <View
              testID="automation-preview"
              class="flex-row flex-wrap items-center gap-x-4 gap-y-1 rounded-[12px] border border-border/70 bg-card/70 px-3 py-2"
            >
              <View class="min-w-0 flex-row items-center gap-1.5">
                <Text class="shrink-0 text-[10.5px] text-faint">做什么</Text>
                <Text class="max-w-[260px] truncate text-[12px] font-medium text-foreground">
                  {automationPreview()?.task ?? ""}
                </Text>
              </View>
              <View class="flex-row items-center gap-1.5">
                <Text class="text-[10.5px] text-faint">运行时间</Text>
                <Text class="text-[12px] font-semibold tabular-nums text-foreground">{automationPreview()?.human ?? ""}</Text>
              </View>
              <View class="flex-row items-center gap-1.5">
                <Text class="text-[10.5px] text-faint">交给谁</Text>
                <Text class="text-[12px] text-muted-foreground">小助自动分工</Text>
              </View>
            </View>
          </If>
        </View>
      </View>

      <Scroll class="min-h-0 flex-1 px-8 pb-8" fadingEdgeLength={16}>
        <View class="max-w-[640px] gap-2">
          <If
            when={list().length > 0}
            else={
              <View testID="automation-empty" class="items-center gap-2 rounded-[12px] border border-dashed border-border bg-card/60 px-6 py-10">
                <View
                  class="mb-1 size-11 items-center justify-center rounded-[12px] bg-primary"
                  style={{ boxShadow: "0 10px 24px -12px rgba(14,14,16,0.45), inset 0 1px 0 rgba(255,255,255,0.12)" }}
                >
                  <Icon name="clock" class="size-[18px] tint-signal-ink" />
                </View>
                <Text class="text-[12px] font-medium text-foreground">还没有自动化</Text>
                <Text class="max-w-[360px] text-center text-[12px] leading-relaxed text-muted-foreground">
                  在上面说一句「每天早上 9 点，把昨天的工作区改动汇总成几句话发给我」，或者在快捷派活里直接说——听出时间就会建一条。
                </Text>
              </View>
            }
          >
            <Each of={list()} key={(a) => a.id}>
              {(item, i) => <AutoCard item={item} index={i()} />}
            </Each>
          </If>
        </View>
      </Scroll>
    </View>
  );
}
