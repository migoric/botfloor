import { cleanup, createMotion, effect, Text, View } from "nsh";
import { Button as BaseButton, Dialog, Input } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { SETTLE } from "../ui/atmosphere";
import { riseIn } from "../ui/motion";
import {
  botById,
  closeQuick,
  previewQuickSoon,
  quickDraft,
  quickError,
  quickFallbackBot,
  quickOpen,
  quickPlan,
  quickRef,
  quickSending,
  quickTarget,
  recentAsks,
  submitQuick,
  templates,
  type Bot,
} from "./store";

/**
 * 快捷派活（⇧⌘Space）：不管在干嘛，按一下就把一句话丢进蜂巢。
 *
 * 一块落下来的面板：大输入框 + 实时分工（/route 预判：小研 → 小墨 · 2 段专员会话）+
 * 起手式模板 + 最近派过的活。⏎ 直接派活（POST /dispatch，source=botfloor-quick），
 * 成功就关窗、选中新任务，回到任务工作区看它展开。
 */

const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

function PlanLine() {
  const plan = () => quickPlan();
  const local = () => quickFallbackBot();
  const steps = () => plan()?.steps ?? [];
  const hasPlan = () => steps().length > 0;
  const approvals = () => plan()?.approvals ?? 0;
  const intent = () => plan()?.intent ?? "";
  const localHue = () => HUE_DOT[local()?.hue ?? 1] ?? HUE_DOT[1];
  const localName = () => local()?.name ?? "";
  const localRole = () => local()?.role ?? "";
  const ruleName = () => plan()?.rule?.name ?? "";
  const ruleText = () => plan()?.rule?.text ?? "";
  const autoHuman = () => plan()?.automation?.human ?? "";
  const autoTask = () => plan()?.automation?.task ?? "";
  const dupTitle = () => plan()?.duplicateOf?.title ?? "";
  // 还没写任何东西：分工条只当一行说明文字，不要套上边框看起来像第二个输入框
  const bare = () => intent() === "" && local() === null;
  return (
    <View
      testID="quick-plan"
      class={
        bare()
          ? "px-3 py-1"
          : "gap-1.5 rounded-[10px] border border-border/70 bg-background/60 px-3 py-2"
      }
    >
      <View class="min-h-[18px] flex-row flex-wrap items-center gap-1.5">
        <If
          when={intent() === "rule"}
          else={
            <If
              when={intent() === "automate"}
              else={
                <If
                  when={hasPlan()}
                  else={
                    <If
                      when={local() !== null}
                      else={
                        <Text class="text-[11.5px] text-faint">说一句话，小助会分给最合适的专员；或者点下面的起手式</Text>
                      }
                    >
                      <View class={`size-2 shrink-0 rounded-full ${localHue()}`} />
                      <Text class="text-[12px] text-muted-foreground">{`大概交给 ${localName()}`}</Text>
                      <If when={local()?.acts === true}>
                        <Text class="text-[11px] font-medium text-approval">需批准</Text>
                      </If>
                      <View class="flex-1" />
                      <Text class="truncate text-[10.5px] text-faint">{localRole()}</Text>
                    </If>
                  }
                >
                  <Text class="shrink-0 text-[11px] font-semibold text-muted-foreground">预计分工</Text>
                  <View class="min-w-0 flex-1 flex-row flex-wrap items-center gap-1">
                    <Each of={steps()} key={(s) => s.botId + s.action}>
                      {(step, i) => (
                        <View class="flex-row items-center gap-1">
                          <If when={i() > 0}>
                            <Icon name="chevron-right" class="size-3 tint-faint" />
                          </If>
                          <View class={`size-2 rounded-full ${HUE_DOT[botById(step().botId)?.hue ?? 1] ?? HUE_DOT[1]}`} />
                          <Text class="text-[12px] font-medium text-foreground">{step().name}</Text>
                          <Text class="text-[10.5px] text-faint">{step().role}</Text>
                        </View>
                      )}
                    </Each>
                  </View>
                  <If
                    when={approvals() > 0}
                    else={<Text class="shrink-0 text-[11px] font-medium text-done">无需批准</Text>}
                  >
                    <Text class="shrink-0 text-[11px] font-medium text-approval">{`需 ${approvals()} 次批准`}</Text>
                  </If>
                </If>
              }
            >
              {/* 「每天 / 每周X + 时间……」：会建一条定时自动化 */}
              <View testID="quick-plan-automate" class="min-w-0 flex-1 flex-row flex-wrap items-center gap-1.5">
                <Icon name="clock" class="size-3.5 tint-primary" />
                <Text class="text-[11px] font-semibold text-muted-foreground">定时自动化</Text>
                <Text class="text-[12px] font-medium text-foreground">{`${autoHuman()} 自动开工`}</Text>
                <Text class="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{autoTask()}</Text>
              </View>
            </If>
          }
        >
          {/* 「以后……」：记成某位专员的长期规矩 */}
          <View testID="quick-plan-rule" class="min-w-0 flex-1 flex-row flex-wrap items-center gap-1.5">
            <Icon name="hexagon" class="size-3.5 tint-primary" />
            <Text class="text-[11px] font-semibold text-muted-foreground">长期规矩</Text>
            <Text class="text-[12px] font-medium text-foreground">{`记成 ${ruleName()} 的规矩`}</Text>
            <Text class="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{`以后每次开工都带上 · ${ruleText()}`}</Text>
          </View>
        </If>
      </View>
      <If when={plan()?.duplicateOf !== undefined}>
        <View testID="quick-dup" class="flex-row items-center gap-1.5">
          <Icon name="alert" class="size-3 tint-approval" />
          <Text class="min-w-0 flex-1 truncate text-[11px] text-approval">{`和正在跑的「${dupTitle()}」很像 · 可能重复开工`}</Text>
        </View>
      </If>
    </View>
  );
}

function TargetPill() {
  const bot = () => {
    const id = quickTarget();
    return id ? botById(id) : undefined;
  };
  return (
    <If when={bot() !== undefined}>
      <View class="flex-row items-center gap-1.5 self-start rounded-full border border-primary/30 bg-primary/10 py-1 pe-1 ps-2.5">
        <View class={`size-2 rounded-full ${HUE_DOT[bot()?.hue ?? 1] ?? HUE_DOT[1]}`} />
        <Text class="text-[11.5px] font-medium text-foreground">{`指定交给 ${bot()?.name ?? ""}`}</Text>
        <BaseButton
          testID="quick-target-clear"
          accessibilityLabel="不指定，交回小助判断"
          onPress={() => quickTarget.set(null)}
          class="size-4 items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/10"
        >
          <Icon name="x" class="size-3 tint-muted-foreground" />
        </BaseButton>
      </View>
    </If>
  );
}

function TemplateChips() {
  const enter = riseIn({ distance: 4, duration: 260 });
  return (
    <View class="gap-1.5" style={enter.style}>
      <Text class="text-[11px] font-semibold text-muted-foreground">起手式</Text>
      <View class="flex-row flex-wrap gap-1.5">
        <Each of={templates()} key={(t) => t.id}>
          {(tpl) => (
            <BaseButton
              testID={`quick-tpl-${tpl().id}`}
              onPress={() => {
                quickDraft.set(tpl().prompt);
                quickRef()?.focus();
              }}
              class="h-7 flex-row items-center gap-1.5 rounded-full border border-border bg-card px-2.5 shadow-sm transition-[background-color,transform,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-accent active:scale-[0.97] motion-reduce:active:scale-100"
            >
              <Text class="text-[11.5px] font-medium text-foreground">{tpl().label}</Text>
              <Text class="text-[10.5px] text-faint">{tpl().prompt.slice(0, 12)}…</Text>
            </BaseButton>
          )}
        </Each>
      </View>
    </View>
  );
}

function RecentRow() {
  const list = () => recentAsks().slice(0, 3);
  return (
    <If when={list().length > 0}>
      <View class="gap-0.5">
        <Text class="pb-1 text-[11px] font-semibold text-muted-foreground">最近派过</Text>
        <Each of={list()} key={(r) => r.taskId}>
          {(r, i) => (
            <BaseButton
              testID={`quick-recent-${i()}`}
              onPress={() => {
                quickDraft.set(r().title);
                quickRef()?.focus();
              }}
              class="h-8 w-full flex-row items-center gap-2 rounded-[7px] px-2 transition-colors duration-100 hover:bg-foreground/5 active:bg-selected"
            >
              <Icon name="clock" class="size-3.5 tint-faint" />
              <Text class="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">{r().title}</Text>
              <Text class="shrink-0 text-[10.5px] text-faint">再派一次</Text>
            </BaseButton>
          )}
        </Each>
      </View>
    </If>
  );
}

export function QuickPanel() {
  const hasDraft = () => quickDraft().trim().length > 0;
  const sendLabel = () =>
    quickSending() ? "派活中…" : quickPlan()?.intent === "rule" ? "记下" : quickPlan()?.intent === "automate" ? "建自动化" : "派活";
  const pop = createMotion({
    enter: {
      duration: 280,
      keyframes: [
        { opacity: 0, translateY: -8, scale: 0.97, easing: SETTLE },
        { opacity: 1, translateY: 0, scale: 1 },
      ],
    },
  });

  // 打开时把焦点交给大输入框（Dialog 挂载后 ref 才就位）
  effect(() => {
    if (!quickOpen()) return;
    const t = setTimeout(() => quickRef()?.focus(), 80);
    cleanup(() => clearTimeout(t));
  });

  // 草稿 / 点名变了就重新预判分工（防抖 160ms）
  effect(() => {
    const text = quickDraft();
    const target = quickTarget();
    previewQuickSoon(text, target);
  });

  return (
    <Dialog
      open={quickOpen()}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closeQuick();
      }}
      backdropClass="bg-black/35 backdrop-blur-[4px]"
      accessibilityLabel="快捷派活"
      class="relative mx-auto mt-[64px] w-[92%] max-w-[640px] overflow-hidden rounded-[16px] border border-border bg-popover shadow-lg md:mt-[84px]"
    >
      <View class="w-full flex-col" style={pop.style}>
        <View class="h-[2px] w-full bg-primary/60" />
        <View class="flex-row items-center gap-2.5 px-5 pb-1 pt-4">
          <View class="size-7 items-center justify-center rounded-[8px] bg-primary/10">
            <Icon name="zap" class="size-4 tint-primary" />
          </View>
          <View class="min-w-0 flex-1 flex-col gap-0.5">
            <Text class="text-[12.5px] font-semibold tracking-[0.02em] text-foreground">快捷派活</Text>
            <Text class="text-[10.5px] text-faint">一句话就好，不用挑人——小助替你分给专员，要批准的地方会停下来等你</Text>
          </View>
          <Kbd label="⇧⌘Space" />
          <BaseButton
            testID="quick-close"
            accessibilityLabel="关闭快捷派活"
            onPress={closeQuick}
            class="size-7 items-center justify-center rounded-[8px] transition-colors duration-150 hover:bg-foreground/5 active:scale-[0.94] active:bg-selected motion-reduce:active:scale-100"
          >
            <Icon name="x" class="size-4 tint-muted-foreground" />
          </BaseButton>
        </View>

        <View class="px-5 pb-1 pt-2">
          <View class="overflow-hidden rounded-[12px] border border-border bg-card shadow-sm transition-[border-color,box-shadow] duration-200 focus-within:border-primary/50 focus-within:shadow-md">
            <View class="min-h-[54px] flex-row items-center gap-2.5 px-4">
              <Input
                ref={quickRef}
                testID="quick-input"
                value={quickDraft()}
                onChange={({ value }) => quickDraft.set(value)}
                onSubmit={() => {
                  void submitQuick();
                }}
                submitBehavior="submit"
                returnKeyType="send"
                placeholder="说一句话，比如：帮我调研 NSH 的动效写法，再整理成一份周报"
                class="min-h-[52px] min-w-0 flex-1 bg-transparent px-0 text-[16.5px] leading-[1.5] text-foreground placeholder:text-faint"
              />
              <Button
                testID="quick-send"
                label={sendLabel()}
                size="md"
                disabled={!hasDraft() || quickSending()}
                onPress={() => {
                  void submitQuick();
                }}
              />
            </View>
          </View>
        </View>

        <View class="gap-3 px-5 pb-4 pt-2">
          <TargetPill />
          <PlanLine />
          <If when={!hasDraft()}>
            <View class="gap-3">
              <TemplateChips />
              <RecentRow />
            </View>
          </If>
          <If when={quickError() !== null}>
            <Text class="text-[11.5px] text-destructive">{`派活失败：${quickError() ?? ""}`}</Text>
          </If>
        </View>

        <View class="h-9 flex-row items-center gap-3 border-t border-border px-5">
          <Text class="min-w-0 flex-1 truncate text-[10.5px] text-faint">
            ⏎ 派活 · 「以后……」记成规矩 · 「每天早上 9 点……」建自动化 · esc 关闭
          </Text>
          <Text class="shrink-0 text-[10.5px] text-faint">source · botfloor-quick</Text>
        </View>
      </View>
    </Dialog>
  );
}
