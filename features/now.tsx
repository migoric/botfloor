import { Scroll, Text, View } from "nsh";
import { Button as BaseButton, Input } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { MONO } from "../ui/type";
import { CSS_SPRING, springRise } from "../ui/motion";
import { SHADOW_CARD } from "../ui/atmosphere";
import {
  approve,
  botById,
  botMood,
  connection,
  dispatch,
  draft,
  elapsed,
  reject,
  selectTask,
  sending,
  summaryOf,
  taskCode,
  tasks,
  targetBotId,
  type Task,
} from "./store";

/**
 * 此刻（v32「清风」）：团队指挥台 —— 正在推进的事摊成白瓷卡，
 * 需要拍板的事就地展开奶油杏审批区；空的时候给三张起手式卡；底部常驻柔雾输入条。
 */

function activeTasks(): Task[] {
  const order: Record<Task["state"], number> = { needs_approval: 0, running: 1, queued: 2, failed: 3, done: 4 };
  return tasks()
    .filter((t) => t.state === "needs_approval" || t.state === "running" || t.state === "queued")
    .sort((a, b) => order[a.state] - order[b.state] || b.createdAt - a.createdAt);
}

function recentDone(): Task[] {
  return tasks()
    .filter((t) => t.state === "done" || t.state === "failed")
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 4);
}

const STATE_TEXT: Record<Task["state"], string> = {
  queued: "排队中",
  running: "正在执行",
  needs_approval: "等你拍板",
  done: "已完成",
  failed: "失败",
};

const STATE_COLOR: Record<Task["state"], string> = {
  queued: "text-muted-foreground",
  running: "text-signal-ink",
  needs_approval: "text-approval font-medium",
  done: "text-muted-foreground",
  failed: "text-failed font-medium",
};

function InlineApproval(props: { task: () => Task }) {
  const task = () => props.task();
  const first = () => task().pending[0];
  return (
    <If when={task().state === "needs_approval" && first() !== undefined}>
      <View
        testID={`now-approval-${task().id}`}
        class="mt-3 gap-2.5 rounded-2xl border border-approval/25 bg-approval/[0.07] p-4"
      >
        <View class="flex-row items-center gap-2">
          <Icon name="breeze-alert" class="size-4 tint-approval" />
          <Text class="text-small font-semibold text-approval">需要你批准</Text>
          <View class="flex-1" />
          <Text class="text-caption text-faint" style={{ fontFamily: MONO }}>{taskCode(task().id)}</Text>
        </View>
        <Text class="text-body font-medium leading-5 text-foreground">{first()?.action ?? ""}</Text>
        <If when={first()?.detail !== undefined && (first()?.detail ?? "").length > 0}>
          <Text class="text-small leading-relaxed text-muted-foreground">{first()?.detail ?? ""}</Text>
        </If>
        <If when={first()?.command !== undefined}>
          <View class="rounded-xl border border-border/50 bg-card/90 px-3 py-2">
            <Text class="truncate text-small leading-5 text-foreground" style={{ fontFamily: MONO, numberOfLines: 1 }}>
              {`$ ${first()?.command ?? ""}`}
            </Text>
          </View>
        </If>
        <View class="flex-row items-center justify-end gap-2 pt-0.5">
          <Button label="拒绝" variant="secondary" size="sm" onPress={() => reject(task().id)} />
          <Button label="批准" variant="primary" size="sm" onPress={() => approve(task().id)} />
        </View>
      </View>
    </If>
  );
}

function ActiveCard(props: { task: () => Task; index: number }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const enter = springRise({ delay: Math.min(props.index, 6) * 36, distance: 12 });
  return (
    <View
      class="rounded-[20px] border border-border/50 bg-card p-4"
      style={{ ...enter.style, boxShadow: SHADOW_CARD }}
    >
      <View class="flex-row items-center gap-3">
        <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} name={bot()?.name} size="md" />
        <View class="min-w-0 flex-1 gap-1">
          <View
            testID={`now-task-${task().id}`}
            onPress={() => selectTask(task().id)}
            class="flex-row items-center gap-3"
          >
            <Text class="min-w-0 flex-1 truncate text-subhead font-semibold tracking-[-0.01em] text-foreground" style={{ numberOfLines: 1 }}>
              {task().title}
            </Text>
          </View>
          <View class="flex-row items-center gap-2">
            <Text class={`text-caption font-medium ${STATE_COLOR[task().state]}`}>{STATE_TEXT[task().state]}</Text>
            <Text class="text-caption text-faint">·</Text>
            <Text class="shrink-0 text-caption text-muted-foreground">{bot()?.name ?? "小助"}</Text>
            <Text class="min-w-0 flex-1 truncate text-caption text-faint">{summaryOf(task())}</Text>
            <Text class="shrink-0 text-caption tabular-nums text-faint">{elapsed(task())}</Text>
          </View>
        </View>
        <Icon name="breeze-chevron-right" class="size-4 tint-faint" />
      </View>
      <InlineApproval task={task} />
    </View>
  );
}

const STARTERS: { text: string; icon: "breeze-spark" | "breeze-check-circle" | "role-translator" }[] = [
  { text: "帮我调研 NSH 的动效写法，整理成周报", icon: "breeze-spark" },
  { text: "把昨天的进展汇总成几句话发给我", icon: "breeze-check-circle" },
  { text: "翻译一段英文并润色", icon: "role-translator" },
];

function EmptyNow() {
  return (
    <View class="py-6">
      <Text class="text-title font-semibold tracking-[-0.02em] text-foreground">现在很安静。</Text>
      <Text class="mt-1.5 text-body leading-relaxed text-muted-foreground">
        派一句话下去，团队开工后这里会实时展开；需要你拍板的地方会自己浮上来。
      </Text>
      <View class="mt-5 flex-row flex-wrap gap-3">
        <Each of={STARTERS} key={(s) => s.text}>
          {(s, i) => (
            <View style={springRise({ delay: i() * 50, distance: 10 }).style}>
              <BaseButton
                onPress={() => draft.set(s().text)}
                class="min-w-[220px] flex-1 flex-col items-start gap-3 rounded-[20px] border border-border/50 bg-card p-4 text-left transition-all"
                style={{ transitionTimingFunction: CSS_SPRING.hover, boxShadow: SHADOW_CARD }}
              >
                <View class="size-8 items-center justify-center rounded-xl bg-accent/70">
                  <Icon name={s().icon} class="size-4 tint-signal-ink" />
                </View>
                <Text class="text-small font-medium leading-relaxed text-foreground">{s().text}</Text>
              </BaseButton>
            </View>
          )}
        </Each>
      </View>
    </View>
  );
}

function DoneRow(props: { task: Task }) {
  const t = () => props.task;
  const failed = () => t().state === "failed";
  const botName = () => botById(t().botId)?.name ?? "小助";
  return (
    <View
      onPress={() => selectTask(t().id)}
      class="flex-row items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:bg-secondary/50"
    >
      <View class={`size-1.5 shrink-0 rounded-full ${failed() ? "bg-failed" : "bg-done"}`} />
      <Text class="min-w-0 flex-1 truncate text-small text-foreground" style={{ numberOfLines: 1 }}>{t().title}</Text>
      <Text class="shrink-0 text-caption text-faint">{failed() ? "失败 · " : ""}{botName()}</Text>
      <Text class="w-8 shrink-0 text-end text-caption tabular-nums text-faint">{elapsed(t())}</Text>
    </View>
  );
}

function ComposerBar() {
  const canSend = () => draft().trim().length > 0 && !sending();
  return (
    <View class="shrink-0 px-8 pb-5 pt-2">
      <View
        class="mx-auto w-full max-w-[860px] rounded-[22px] border border-border/50 bg-card p-3"
        style={{ boxShadow: SHADOW_CARD }}
      >
        <View class="flex-row items-center gap-3">
          <View class="size-9 items-center justify-center rounded-xl bg-accent/70">
            <Icon name="breeze-send" class="size-4 tint-signal-ink" />
          </View>
          <Input
            testID="now-dispatch"
            value={draft()}
            onChange={({ value }) => draft.set(value)}
            onSubmit={() => void dispatch()}
            submitBehavior="submit"
            returnKeyType="send"
            placeholder="说一句话，交给你的团队…"
            class="h-10 min-w-0 flex-1 bg-transparent text-subhead text-foreground placeholder:text-faint"
          />
          <If when={targetBotId() !== null}>
            <Text class="shrink-0 text-caption text-signal-ink">已点名</Text>
          </If>
          <Button label="派活" size="md" disabled={!canSend()} onPress={() => void dispatch()} />
        </View>
      </View>
      <Text class="mt-1.5 text-center text-caption text-faint">Shift+⌘+Space 随时唤起快捷派活 · 需要你拍板时会自动浮上来</Text>
    </View>
  );
}

export function NowView() {
  const active = () => activeTasks();
  const done = () => recentDone();
  const online = () => connection() === "online";
  return (
    <View class="min-h-0 flex-1 flex-col bg-transparent">
      <Scroll class="min-h-0 flex-1">
        <View class="mx-auto w-full max-w-[920px] px-8 pb-6 pt-4">
          <View class="flex-row items-center justify-between pb-2">
            <View class="gap-1.5">
              <Text class="text-caption font-medium tracking-[0.04em] text-signal-ink">DESK · 指挥台</Text>
              <Text class="text-[30px] font-semibold leading-9 tracking-[-0.03em] text-foreground">此刻</Text>
            </View>
            <View class="flex-row items-center gap-2 rounded-full border border-border/50 bg-card px-3.5 py-2">
              <View class={`size-2 rounded-full ${online() ? "bg-done" : "bg-failed"}`} />
              <Text class="text-small font-medium text-muted-foreground">
                {online() ? (active().length > 0 ? `${active().length} 件事在推进` : "团队待命") : "未连接"}
              </Text>
            </View>
          </View>

          <If when={active().length === 0}>
            <EmptyNow />
          </If>
          <If when={active().length > 0}>
            <View class="mt-3 gap-3">
              <Each of={active()} key={(t) => t.id}>
                {(t, i) => <ActiveCard task={t} index={i()} />}
              </Each>
            </View>
          </If>

          <If when={done().length > 0}>
            <View class="mt-6 rounded-[20px] border border-border/40 bg-card/65 p-3">
              <View class="flex-row items-baseline gap-2 px-2 pb-1.5 pt-1">
                <Text class="text-small font-semibold text-muted-foreground">最近结果</Text>
                <Text class="text-caption text-faint">点一条去详情看全文</Text>
              </View>
              <Each of={done()} key={(t) => t.id}>
                {(t) => <DoneRow task={t()} />}
              </Each>
            </View>
          </If>
        </View>
      </Scroll>

      <ComposerBar />
    </View>
  );
}
