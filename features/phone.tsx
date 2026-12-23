import { colorScheme, createMotion, effect, keyboardFrame, safeArea, Scroll, Text, View } from "nsh";
import { ContextMenu, Input, MenuButton, MenuItem, MenuSeparator } from "nsh/base";
import type { MenuButtonItem } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { StatusBadge } from "../ui/badge";
import { BrandMark } from "../ui/brand";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { detailSpec, riseIn, waveDelay } from "../ui/motion";
import { animateLayoutNext, glassStyle, hapticSelection } from "../ui/native";
import { ProgressLine } from "../ui/progress";
import {
  approve,
  botById,
  cleanErrorText,
  botMood,
  composerRef,
  connection,
  counts,
  detailMode,
  detailOpen,
  draft,
  dispatch,
  elapsed,
  filter,
  openQuick,
  previewRouteSoon,
  progressOf,
  quickOpen,
  redispatch,
  reject,
  routePlan,
  routePlanActive,
  routePreview,
  selectedTask,
  selectTask,
  sending,
  setFilter,
  targetBotId,
  tasks,
  visibleTasks,
  type FilterId,
  type StepState,
  type Task,
} from "./store";
import { ModeSwitch, TaskSession } from "./session";
import { QuickPanel } from "./quick";

/**
 * 手机端（iOS / Android）：和桌面同一套 store、同一个 superdesk。
 *
 * 手机上的首要问题是「现在有什么在等我拍板」，不是浏览数据库：
 * 顶部是标题和连接状态，下面四个文字标签（当下划线），
 * 列表里待批准的任务把「批准 / 拒绝」直接放在卡片里，不用点进去找；
 * 点卡片进详情看步骤和结果。底部一条派活栏。
 */

const TABS: { id: FilterId; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "approval", label: "待批准" },
  { id: "running", label: "进行中" },
  { id: "done", label: "已结束" },
];

const STEP_LABEL: Record<StepState, string> = {
  pending: "待执行",
  running: "执行中",
  done: "完成",
  blocked: "等你批准",
  skipped: "已跳过",
  failed: "失败",
};

const STEP_DOT: Record<StepState, string> = {
  pending: "border border-input bg-transparent",
  running: "bg-running",
  done: "bg-done",
  blocked: "bg-approval",
  skipped: "bg-faint",
  failed: "bg-failed",
};

const RANK: Record<Task["state"], number> = {
  needs_approval: 0,
  running: 1,
  queued: 1,
  failed: 2,
  done: 3,
};

/** 手机列表的顺序：等你拍板的排最前，其次是进行中，最后是已经结束的；组内新的在上。 */
function phoneList(): Task[] {
  return [...visibleTasks()].sort((a, b) => RANK[a.state] - RANK[b.state] || b.createdAt - a.createdAt);
}

function metaLine(task: Task): string {
  const parts = [elapsed(task), `${task.tokens.toLocaleString("en-US")} tokens`];
  if (task.cost > 0) parts.push(`$${task.cost.toFixed(5)}`);
  return parts.join(" · ");
}

function PhoneTab(props: { id: FilterId; label: string }) {
  const selected = () => filter() === props.id;
  const count = () => {
    const c = counts();
    if (props.id === "all") return c.all;
    if (props.id === "approval") return c.approval;
    if (props.id === "running") return c.running;
    return c.done;
  };
  return (
    <View
      testID={`phone-tab-${props.id}`}
      onPress={() => {
        if (!selected()) hapticSelection();
        animateLayoutNext();
        setFilter(props.id);
      }}
      class="h-10 flex-col justify-end"
    >
      <View class="flex-row items-center gap-1">
        <Text class={`text-body transition-colors duration-200 ${selected() ? "font-medium text-foreground" : "text-muted-foreground"}`}>
          {props.label}
        </Text>
        <If when={count() > 0}>
          <Text class={`text-small tabular-nums ${props.id === "approval" ? "text-approval" : "text-faint"}`}>
            {count()}
          </Text>
        </If>
      </View>
      <View
        class={`mt-1 h-[2px] w-full origin-left rounded-full bg-signal transition-transform ${
          selected() ? "scale-x-100" : "scale-x-0"
        }`}
        style={{ transitionTimingFunction: "spring(420, 30)", transitionDuration: 260 }}
      />
    </View>
  );
}

function PhoneCard(props: { task: () => Task; index: number }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const firstPending = () => task().pending[0];
  const quiet = () => task().state === "done" || task().state === "failed";
  const enter = riseIn({ delay: waveDelay(props.index, 30), distance: 6, duration: 380 });

  const menuItems = (): MenuButtonItem[] => [
    ...(task().state === "needs_approval"
      ? [
          { id: "approve", label: "批准", icon: "checkmark.circle" },
          { id: "reject", label: "拒绝", icon: "xmark.circle", destructive: true },
        ]
      : []),
    ...(task().state === "failed" ? [{ id: "redispatch", label: "再派一次", icon: "arrow.clockwise" }] : []),
    { id: "detail", label: "查看详情", icon: "doc.text.magnifyingglass" },
  ];

  const onMenuSelect = ({ id }: { id: string }) => {
    if (id === "approve") approve(task().id);
    else if (id === "reject") reject(task().id);
    else if (id === "redispatch") void redispatch(task().id);
    else if (id === "detail") selectTask(task().id);
  };

  const card = (
    <View class="bg-background" style={enter.style}>
      <View
        testID={`phone-task-${task().id}`}
        onPress={() => selectTask(task().id)}
        class="gap-1.5 px-4 pb-2.5 pt-3 transition-colors duration-150 active:bg-selected"
      >
        <View class="flex-row items-center gap-2">
          <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} name={bot()?.name} size="sm" />
          <Text class="text-small font-medium text-foreground">{bot()?.name}</Text>
          <Text class="text-xs text-faint">{bot()?.role}</Text>
          <View class="flex-1" />
          <StatusBadge state={task().state} pulse={task().state === "running"} />
        </View>
        <Text
          class={`text-body font-medium leading-snug tracking-[-0.01em] ${quiet() ? "text-muted-foreground" : "text-foreground"}`}
          style={{ numberOfLines: 2 }}
        >
          {task().title}
        </Text>
        <Text class="text-small tabular-nums text-faint">{metaLine(task())}</Text>
      </View>

      <If when={task().state === "needs_approval" && firstPending() !== undefined}>
        <View class="gap-2 px-4 pb-3">
          <Text class="text-xs leading-relaxed text-muted-foreground">
            {`${firstPending()?.action ?? ""}${firstPending()?.detail ? ` · ${firstPending()?.detail}` : ""}`}
          </Text>
          <View class="flex-row gap-2">
            <Button label="批准" size="lg" class="flex-1" onPress={() => approve(task().id)} />
            <Button label="拒绝" size="lg" variant="secondary" class="flex-1" onPress={() => reject(task().id)} />
          </View>
        </View>
      </If>
    </View>
  );

  // iOS：UIContextMenuInteraction 长按抬起卡片预览 + 原生触感 + SF Symbol 菜单
  return (
    <ContextMenu
      items={menuItems()}
      title={task().title}
      onSelect={onMenuSelect}
      presentation="sheet"
      trigger={card}
    >
      <If when={task().state === "needs_approval"}>
        <MenuItem class="h-11 flex-row items-center px-4 text-body text-foreground" onSelect={() => approve(task().id)}>
          <Text>批准</Text>
        </MenuItem>
        <MenuItem class="h-11 flex-row items-center px-4 text-body text-destructive" onSelect={() => reject(task().id)}>
          <Text>拒绝</Text>
        </MenuItem>
        <MenuSeparator class="mx-3 my-1 h-px bg-border/70" />
      </If>
      <MenuItem class="h-11 flex-row items-center px-4 text-body text-foreground" onSelect={() => selectTask(task().id)}>
        <Text>查看详情</Text>
      </MenuItem>
    </ContextMenu>
  );
}

function PhoneSteps(props: { task: () => Task }) {
  const steps = () => props.task().steps;
  return (
    <If when={steps().length > 0}>
      <View class="gap-0.5">
        <Text class="pb-1 text-xs font-medium text-faint">步骤</Text>
        <Each of={steps()} key={(s) => s.id}>
          {(step) => (
            <View class="h-8 flex-row items-center gap-2.5">
              <View class="relative size-2 items-center justify-center">
                <If when={step().state === "running"}>
                  <View class="absolute size-2 rounded-full bg-running/45 animate-ping" />
                </If>
                <View class={`size-[6px] rounded-full ${STEP_DOT[step().state]}`} />
              </View>
              <Text
                class={`flex-1 truncate text-body ${
                  step().state === "running" || step().state === "blocked" ? "font-medium text-foreground" : "text-foreground"
                }`}
              >
                {step().label}
              </Text>
              <Text class={`text-xs ${step().state === "blocked" ? "text-approval" : "text-faint"}`}>
                {STEP_LABEL[step().state]}
              </Text>
            </View>
          )}
        </Each>
      </View>
    </If>
  );
}

function PhoneDetail(props: { task: () => Task }) {
  const task = () => props.task();
  const bot = () => botById(task().botId);
  const percent = () => progressOf(task());
  const body = createMotion({ initial: { opacity: 0, translateY: 12 } });
  let lastId = "";
  effect(() => {
    const id = task().id;
    if (id === lastId) return;
    lastId = id;
    void body.play(detailSpec());
  });

  return (
    <View class="flex-1">
      <View class="h-11 flex-row items-center border-b border-border px-1.5">
        <View
          testID="phone-back"
          onPress={() => detailOpen.set(false)}
          class="h-10 flex-row items-center gap-0.5 rounded-md ps-1 pe-2.5 transition-colors duration-150 active:bg-selected"
        >
          <Icon name="chevron-left" class="size-5 tint-foreground" />
          <Text class="text-body text-foreground">返回</Text>
        </View>
        <View class="flex-1" />
        <ModeSwitch />
        <MenuButton
          testID="phone-task-more"
          accessibilityLabel="更多任务操作"
          items={[
            ...(task().state === "needs_approval"
              ? [
                  { id: "approve", label: "批准", icon: "checkmark.circle" },
                  { id: "reject", label: "拒绝", icon: "xmark.circle", destructive: true },
                ]
              : []),
            ...(task().state === "failed" ? [{ id: "redispatch", label: "再派一次", icon: "arrow.clockwise" }] : []),
          ]}
          onSelect={({ id }) => {
            if (id === "approve") approve(task().id);
            else if (id === "reject") reject(task().id);
            else if (id === "redispatch") void redispatch(task().id);
          }}
          class="h-8 w-8 flex-row items-center justify-center rounded-full"
        >
          <Icon name="breeze-more" class="size-5 tint-foreground" />
        </MenuButton>
        <StatusBadge state={task().state} pulse={task().state === "running"} />
        <View class="w-2" />
      </View>

      <Scroll testID="phone-detail-scroll" class="flex-1" fadingEdgeLength={14}>
        <If when={detailMode() === "doc"}>
          <View class="gap-4 p-4 pb-6" style={body.style}>
            <View class="flex-row items-center gap-2">
              <BotAvatar hue={bot()?.hue ?? 1} mood={botMood(task().botId)} name={bot()?.name} size="lg" />
              <View class="flex-1">
                <Text class="text-body font-medium text-foreground">{bot()?.name}</Text>
                <Text class="text-xs text-muted-foreground">{bot()?.role}</Text>
              </View>
            </View>

            <Text
              class="text-title font-semibold leading-[1.28] tracking-[-0.03em] text-foreground"
            >
              {task().title}
            </Text>

            <View class="gap-2">
              <View class="flex-row items-center justify-between">
                <Text class="text-small tabular-nums text-muted-foreground">{metaLine(task())}</Text>
                <Text class="text-small tabular-nums text-faint">{`${percent()}%`}</Text>
              </View>
              <ProgressLine percent={percent} live={() => task().state === "running" || task().state === "queued"} />
            </View>

            <View class="h-px bg-border" />

            <PhoneSteps task={task} />

            <If when={task().state === "needs_approval"}>
              <View class="gap-3">
                <View class="h-px bg-border" />
                <View class="gap-2.5">
                  <View class="flex-row items-center gap-1.5">
                    <View class="size-1.5 animate-pulse rounded-full bg-approval" />
                    <Text class="text-small font-medium text-foreground">需要你批准</Text>
                  </View>
                  <Each of={task().pending} key={(a) => a.id}>
                    {(approval) => (
                      <View class="gap-1">
                        <Text class="text-base font-medium text-foreground">{approval().action}</Text>
                        <If when={approval().detail.length > 0}>
                          <Text class="text-small leading-relaxed text-muted-foreground">{approval().detail}</Text>
                        </If>
                      </View>
                    )}
                  </Each>
                </View>
                <View class="flex-row gap-2">
                  <Button label="批准" size="lg" class="h-11 flex-1 text-subhead" onPress={() => approve(task().id)} />
                  <Button label="拒绝" size="lg" variant="secondary" class="h-11 flex-1 text-subhead" onPress={() => reject(task().id)} />
                </View>
                <Text class="text-xs text-faint">批准后 superdesk 会继续执行挂起的那一步</Text>
              </View>
            </If>

            <If when={task().resultText !== null && task().resultText !== ""}>
              <View class="gap-2">
                <View class="h-px bg-border" />
                <Text class="text-xs font-medium text-faint">结果</Text>
                <Text class="text-body leading-[1.85] text-foreground">{task().resultText ?? ""}</Text>
              </View>
            </If>

            <If when={task().state === "failed"}>
              <View class="gap-2">
                <View class="h-px bg-border" />
                <Text class="text-small font-medium text-destructive">失败原因</Text>
                <Text class="text-body leading-relaxed text-muted-foreground">{cleanErrorText(task().error) || "执行失败"}</Text>
              </View>
            </If>
          </View>
        </If>

        <If when={detailMode() === "session"}>
          <View class="p-4 pb-6" style={body.style}>
            <TaskSession task={task} />
          </View>
        </If>
      </Scroll>
    </View>
  );
}

function PhoneComposer() {
  const route = () => routePreview();
  const raw = () => routePlan();
  const plan = () => routePlanActive();
  const planText = () => (plan()?.steps ?? []).map((s) => s.name).join(" → ");
  const specialText = () =>
    raw()?.intent === "rule"
      ? `记成 ${raw()?.rule?.name ?? ""} 的长期规矩 · 以后每次开工都带上`
      : raw()?.intent === "automate"
        ? `定时自动化 · ${raw()?.automation?.human ?? ""} 到点自己开工`
        : "";
  const offline = () => connection() === "offline";
  // 和桌面同一套 /route 预判（手机也可以一句话拆给多位专员）
  effect(() => {
    previewRouteSoon(draft(), targetBotId());
  });
  return (
    <View
      class="gap-1.5 border-t border-border/60 px-3 pb-2 pt-2"
      ios={{ backdropMaterial: "thin" }}
      style={{
        backdropFilter: "blur(22px)",
        backgroundColor: colorScheme() === "dark" ? "rgba(20, 24, 22, 0.78)" : "rgba(250, 251, 250, 0.78)",
      }}
    >
      <If when={offline()}>
        <Text class="px-1 text-xs text-destructive">未连接 superdesk（127.0.0.1:8788）</Text>
      </If>
      <If when={specialText().length > 0}>
        <Text testID="phone-special" class="px-1 text-small font-medium text-signal-ink">{specialText()}</Text>
      </If>
      <If when={plan() !== null} else={
        <If when={route()}>
          {(bot) => (
            <Text class="px-1 text-small text-muted-foreground">
              {`大概交给 ${bot().name}${bot().acts === true ? " · 需要你批准" : ""}`}
            </Text>
          )}
        </If>
      }>
        <Text class="px-1 text-small text-muted-foreground">
          {`预计分工 ${planText()} · ${plan()?.intent === "swarm" ? "并行" : "顺次"}${(plan()?.approvals ?? 0) > 0 ? ` · 需 ${plan()?.approvals ?? 0} 次批准` : ""}`}
        </Text>
      </If>
      <View class="flex-row items-center gap-2">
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
          class="h-10 min-w-0 flex-1 rounded-lg bg-muted px-3 text-body text-foreground placeholder:text-faint"
        />
        <Button
          label={sending() ? "派活中" : "派活"}
          size="lg"
          class="h-10 rounded-lg"
          disabled={draft().trim().length === 0 || sending()}
          onPress={() => {
            void dispatch();
          }}
        />
      </View>
    </View>
  );
}

function PhoneHeader() {
  const online = () => connection() === "online";
  const summary = () => {
    if (connection() === "connecting") return "连接中";
    if (!online()) return "未连接";
    const c = counts();
    return c.approval > 0 ? `${c.approval} 个待批准` : `${tasks().length} 个任务`;
  };
  return (
    <View class="h-12 flex-row items-center gap-2 px-4">
      <BrandMark tone="adaptive" size={30} />
      <Text class="text-subhead font-semibold tracking-tight text-foreground">BotFloor</Text>
      <View class="flex-1" />
      <View
        testID="phone-quick"
        accessibilityLabel="快捷派活"
        onPress={() => {
          hapticSelection();
          openQuick();
        }}
        class="h-8 flex-row items-center rounded-full border border-primary/15 px-3 transition-transform active:scale-95"
        style={glassStyle({
          kind: "regular",
          interactive: true,
          blur: 20,
          tint: "rgba(16, 148, 122, 0.82)",
          background: "rgba(16, 148, 122, 0.16)",
        })}
      >
        <Text class="text-small font-medium text-primary-foreground">快捷派活</Text>
      </View>
      <View
        class={`size-1.5 rounded-full ${
          connection() === "online" ? (counts().approval > 0 ? "bg-approval" : "bg-done") : connection() === "connecting" ? "animate-pulse bg-idle" : "bg-failed"
        }`}
      />
      <Text class={`text-xs ${online() ? "text-muted-foreground" : "text-failed"}`}>{summary()}</Text>
    </View>
  );
}

function PhoneList() {
  const list = () => phoneList();
  return (
    <View class="flex-1">
      <Scroll class="flex-1" fadingEdgeLength={16}>
        <Each of={list()} key={(t) => t.id}>
          {(task, index) => <PhoneCard task={task} index={index()} />}
        </Each>

        <If when={list().length === 0}>
          <View class="items-center gap-1.5 px-6 pt-20">
            <Text class="text-body font-medium text-foreground">
              {connection() === "offline" ? "连不上 superdesk" : "这里还没有任务"}
            </Text>
            <Text class="text-center text-small leading-relaxed text-muted-foreground">
              {connection() === "offline" ? "确认服务在跑：superdesk 默认监听 8788 端口" : "在下面派一个活，它会出现在这里"}
            </Text>
          </View>
        </If>
      </Scroll>
    </View>
  );
}

function PhoneBody() {
  const task = () => (detailOpen() ? selectedTask() : undefined);
  return (
    <If when={task()} else={<PhoneHeaderAndList />}>
      {(t) => <PhoneDetail task={t} />}
    </If>
  );
}

export function PhoneApp() {
  const inDetail = () => detailOpen() && selectedTask() !== undefined;
  // 底部让出 home indicator 和弹出的键盘（两个 env 不能相加，直接用读数）
  const bottom = () => safeArea().bottom + keyboardFrame().height;
  return (
    <View class="relative flex-1 bg-background pt-[env(safe-area-inset-top)]" style={{ paddingBottom: bottom() }}>
      <PhoneBody />
      <If when={!inDetail()}>
        <PhoneComposer />
      </If>
      <If when={quickOpen()}>
        <QuickPanel />
      </If>
    </View>
  );
}

function PhoneHeaderAndList() {
  return (
    <View class="flex-1">
      {/* iOS 原生 UIBlurEffect 系统材质顶栏（regular）+ 深浅色自适应半透明压色 */}
      <View
        ios={{ backdropMaterial: "regular" }}
        style={{
          backdropFilter: "blur(24px)",
          backgroundColor: colorScheme() === "dark" ? "rgba(20, 24, 22, 0.76)" : "rgba(250, 251, 250, 0.72)",
        }}
      >
        <PhoneHeader />
        <View class="flex-row items-center gap-7 border-b border-border/50 px-4">
          <Each of={TABS} key={(t) => t.id}>
            {(tab) => <PhoneTab id={tab().id} label={tab().label} />}
          </Each>
        </View>
      </View>
      <PhoneList />
    </View>
  );
}
