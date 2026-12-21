import { createMotion, Scroll, Text, View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import type { HiveBotDto } from "./api";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { riseIn, waveDelay } from "../ui/motion";
import { SETTLE } from "../ui/atmosphere";
import {
  botById,
  elapsed,
  formatTokens,
  hiveBotList,
  hiveFocus,
  focusHiveBot,
  hiveSummary,
  openBotForm,
  openMarket,
  openQuick,
  openTaskFromHive,
  removeBotRule,
  tasks,
  type BotMood,
  type Task,
} from "./store";

/**
 * 蜂巢（Hive）：一次派活的全部专员，摊成一张会呼吸的蜂窝。
 *
 * - 正中是小助（调度台）：它不亲自干活，只把活分出去、把结果汇总回来；
 * - 周围五格是内置专员——小研 / 小墨 / 小翻 / 小操 / 小码——外加一格「新建专员」，
 *   自建专员依次排在下方；每格带身份色、头像、此刻的状态（在忙 / 等你批准 / 空闲）与统计；
 * - 点任意一格：右侧换成那位专员的档案（擅长什么、带什么工具、动不动要批准、最近经手的活），
 *   可以直接「派活给 TA」；不点就显示「此刻的蜂巢」：在飞 / 待批的任务与最近完成。
 *
 * 六边形用 clip-path 裁出来（外层是 2px 的状态色描边，内层缩进 2px 是底色），
 * 行与行负边距咬合；在忙的格子描边是身份色、内里带一层身份色淡光，等批准的是琥珀色。
 */

const AGENT_LABEL: Record<string, string> = {
  agentia: "Agentia",
  "claude-code": "Claude Code",
  local: "本机工具",
  default: "跟随空间",
};
const EFFORT_LABEL: Record<string, string> = { low: "低", medium: "中", high: "高", xhigh: "极高" };
const QUOTA_LABEL: Record<string, string> = { auto: "自动", space: "空间额度" };

const CELL_W = 164;
const CELL_H = 190;
const ROW_OVERLAP = 48;
const TOTAL_W = CELL_W * 3;

/** 六边形不是 CSS clip-path（NSH 的 clipPath 只认 inset()）：用上下两个三角 + 中间矩形拼出来。
 * 外六边形 164×190（三角高 47 + 矩形 96 + 三角 47），内六边形往裡缩 2px（160×186：46 + 94 + 46），
 * 中间露出的 2px 就是状态描边；颜色全部走主题 token，浅色 / 深色跟着换。 */
type HexPaint = { top: string; mid: string; bottom: string };

const PAINT: Record<string, HexPaint> = {
  card: { top: "border-b-card", mid: "bg-card", bottom: "border-t-card" },
  border: { top: "border-b-border", mid: "bg-border", bottom: "border-t-border" },
  primary: { top: "border-b-primary", mid: "bg-primary", bottom: "border-t-primary" },
  signal: { top: "border-b-signal", mid: "bg-signal", bottom: "border-t-signal" },
  primarySoft: { top: "border-b-primary/5", mid: "bg-primary/5", bottom: "border-t-primary/5" },
  approval: { top: "border-b-approval", mid: "bg-approval", bottom: "border-t-approval" },
  approvalSoft: { top: "border-b-approval/10", mid: "bg-approval/10", bottom: "border-t-approval/10" },
  backgroundSoft: { top: "border-b-background/80", mid: "bg-background/80", bottom: "border-t-background/80" },
  clear: { top: "border-b-transparent", mid: "bg-transparent", bottom: "border-t-transparent" },
  chart1: { top: "border-b-chart-1", mid: "bg-chart-1", bottom: "border-t-chart-1" },
  chart2: { top: "border-b-chart-2", mid: "bg-chart-2", bottom: "border-t-chart-2" },
  chart3: { top: "border-b-chart-3", mid: "bg-chart-3", bottom: "border-t-chart-3" },
  chart4: { top: "border-b-chart-4", mid: "bg-chart-4", bottom: "border-t-chart-4" },
  chart5: { top: "border-b-chart-5", mid: "bg-chart-5", bottom: "border-t-chart-5" },
  chart1Soft: { top: "border-b-chart-1/10", mid: "bg-chart-1/10", bottom: "border-t-chart-1/10" },
  chart2Soft: { top: "border-b-chart-2/10", mid: "bg-chart-2/10", bottom: "border-t-chart-2/10" },
  chart3Soft: { top: "border-b-chart-3/10", mid: "bg-chart-3/10", bottom: "border-t-chart-3/10" },
  chart4Soft: { top: "border-b-chart-4/10", mid: "bg-chart-4/10", bottom: "border-t-chart-4/10" },
  chart5Soft: { top: "border-b-chart-5/10", mid: "bg-chart-5/10", bottom: "border-t-chart-5/10" },
};

const HUE_RING: Record<number, HexPaint> = {
  1: PAINT.chart1,
  2: PAINT.chart2,
  3: PAINT.chart3,
  4: PAINT.chart4,
  5: PAINT.chart5,
};
const HUE_SOFT: Record<number, HexPaint> = {
  1: PAINT.chart1Soft,
  2: PAINT.chart2Soft,
  3: PAINT.chart3Soft,
  4: PAINT.chart4Soft,
  5: PAINT.chart5Soft,
};
const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

function moodOf(b: HiveBotDto): BotMood {
  if (b.status === "waiting") return "waiting";
  if (b.status === "working") return "working";
  return "idle";
}

const STATUS_LABEL: Record<HiveBotDto["status"], string> = {
  working: "在忙",
  waiting: "等你批准",
  idle: "空闲",
};

const STATUS_DOT: Record<HiveBotDto["status"], string> = {
  working: "bg-running animate-pulse",
  waiting: "bg-approval animate-pulse",
  idle: "bg-faint/60",
};

const STATUS_TEXT: Record<HiveBotDto["status"], string> = {
  working: "text-running",
  waiting: "text-approval font-medium",
  idle: "text-faint",
};

type Slot = { key: string; bot?: HiveBotDto; router?: boolean; isNew?: boolean };

function slotOf(bot: HiveBotDto | undefined, router = false): Slot | null {
  if (!bot) return null;
  return { key: bot.id, bot, router };
}

/** 蜂窝的三行核心格 + 自建专员追加行（每行最多 3 格）；每行的水平偏移让六边形咬合 */
function combRows(list: HiveBotDto[]): Slot[][] {
  const byId = (id: string) => list.find((b) => b.id === id);
  const rows: Slot[][] = [];
  const push = (slots: Array<Slot | null>) => {
    const cells = slots.filter((s): s is Slot => s !== null);
    if (cells.length > 0) rows.push(cells);
  };
  push([slotOf(byId("research")), slotOf(byId("writer"))]);
  push([slotOf(byId("ops")), slotOf(byId("assistant"), true), slotOf(byId("coder"))]);
  push([slotOf(byId("translator")), { key: "new", isNew: true }]);
  const customs = list.filter((b) => !b.builtin && b.kind !== "router");
  for (let i = 0; i < customs.length; i += 3) {
    push(customs.slice(i, i + 3).map((b) => slotOf(b)));
  }
  return rows;
}

function HexOuter(props: { paint: () => HexPaint }) {
  const p = () => props.paint();
  return (
    <View class="absolute left-0 top-0" style={{ width: CELL_W, height: CELL_H, pointerEvents: "none" }}>
      <View class={`h-0 w-0 border-l-[82px] border-r-[82px] border-b-[47px] border-l-transparent border-r-transparent ${p().top}`} />
      <View class={`h-[96px] w-[164px] ${p().mid}`} />
      <View class={`h-0 w-0 border-l-[82px] border-r-[82px] border-t-[47px] border-l-transparent border-r-transparent ${p().bottom}`} />
    </View>
  );
}

function HexInner(props: { paint: () => HexPaint }) {
  const p = () => props.paint();
  return (
    <View class="absolute" style={{ left: 2, top: 2, width: CELL_W - 4, height: CELL_H - 4, pointerEvents: "none" }}>
      <View class={`h-0 w-0 border-l-[80px] border-r-[80px] border-b-[46px] border-l-transparent border-r-transparent ${p().top}`} />
      <View class={`h-[94px] w-[160px] ${p().mid}`} />
      <View class={`h-0 w-0 border-l-[80px] border-r-[80px] border-t-[46px] border-l-transparent border-r-transparent ${p().bottom}`} />
    </View>
  );
}

function HexFrame(props: { index: number; ring: () => HexPaint; children: any }) {
  // 每一格像从蜂窝里「长出来」：缩放 0.86 → 1 叠着 10pt 上浮，按格序错峰 42ms
  const enter = createMotion({
    enter: {
      delay: waveDelay(props.index, 42),
      duration: 420,
      keyframes: [
        { opacity: 0, scale: 0.86, translateY: 10, easing: SETTLE },
        { opacity: 1, scale: 1, translateY: 0 },
      ],
    },
  });
  return (
    <View class="relative" style={{ width: CELL_W, height: CELL_H }}>
      <View style={enter.style} class="absolute left-0 top-0">
        <HexOuter paint={props.ring} />
        {props.children}
      </View>
    </View>
  );
}

function HexNewCell(props: { index: number }) {
  return (
    <HexFrame index={props.index} ring={() => PAINT.border}>
      <HexInner paint={() => PAINT.card} />
      <HexInner paint={() => PAINT.backgroundSoft} />
      <BaseButton
        testID="hive-new-bot"
        accessibilityLabel="新建专员"
        onPress={() => openBotForm()}
        class="relative items-center justify-center bg-transparent transition-[transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100"
        style={{ width: CELL_W, height: CELL_H }}
      >
        <View
          class="size-8 items-center justify-center rounded-[8px] bg-primary"
          style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12), 0 6px 14px -8px rgba(14,14,16,0.5)" }}
        >
          <Icon name="plus" class="size-4 tint-signal" />
        </View>
        <Text class="pt-1 text-[12px] font-medium text-foreground">新建专员</Text>
        <Text class="text-[10.5px] text-faint">一句话职责 + 技能</Text>
      </BaseButton>
    </HexFrame>
  );
}

function HexBotCell(props: { bot: () => HiveBotDto; router: boolean; index: number }) {
  const bot = () => props.bot();
  const selected = () => hiveFocus() === bot().id;
  const ring = (): HexPaint => {
    if (selected()) return PAINT.signal;
    if (bot().status === "waiting") return PAINT.approval;
    if (bot().status === "working") return HUE_RING[bot().hue] ?? PAINT.chart1;
    if (props.router) return PAINT.primary;
    return PAINT.border;
  };
  // 内层先铺一张不透明的底（普通格是卡片底、小助是实心主色），再叠一层身份色淡光：
  // 淡光是半透明的，直接画在描边上会透出描边色、整格变成深色，所以必须先有底
  const innerBase = (): HexPaint => (props.router ? PAINT.primary : PAINT.card);
  const innerTint = (): HexPaint => {
    if (props.router) return PAINT.clear;
    if (bot().status === "waiting") return PAINT.approvalSoft;
    if (bot().status === "working") return HUE_SOFT[bot().hue] ?? PAINT.chart1Soft;
    return PAINT.clear;
  };
  const statusText = () => {
    if (props.router) {
      if (bot().status === "waiting") return "有人等你拍板";
      if (bot().status === "working") return "正在调度";
      return "待命 · 等你派活";
    }
    return STATUS_LABEL[bot().status];
  };
  const dotClass = () => {
    if (props.router) return bot().status === "idle" ? "bg-primary-foreground/50" : "bg-primary-foreground animate-pulse";
    return STATUS_DOT[bot().status];
  };
  return (
    <HexFrame index={props.index} ring={ring}>
      <HexInner paint={innerBase} />
      <HexInner paint={innerTint} />
      <BaseButton
        testID={`hive-cell-${bot().id}`}
        accessibilityLabel={`${bot().name} ${bot().role}`}
        onPress={() => focusHiveBot(selected() ? null : bot().id)}
        class="relative items-center justify-center bg-transparent transition-transform duration-200 ease-out hover:scale-[1.03] active:scale-[0.97] motion-reduce:hover:scale-100 motion-reduce:active:scale-100"
        style={{ width: CELL_W, height: CELL_H }}
      >
        <BotAvatar hue={bot().hue} mood={moodOf(bot())} size={props.router ? "lg" : "md"} />
        <Text
          class={`truncate text-[14px] font-semibold leading-5 tracking-[-0.01em] ${
            props.router ? "text-primary-foreground" : "text-foreground"
          }`}
        >
          {bot().name}
        </Text>
        <Text
          class={`truncate text-[10.5px] leading-4 ${props.router ? "text-primary-foreground/70" : "text-muted-foreground"}`}
        >
          {bot().role}
        </Text>
        <View class="flex-row items-center gap-1">
          <View class={`size-1.5 rounded-full ${dotClass()}`} />
          <Text
            class={`text-[10.5px] leading-4 ${
              props.router
                ? bot().status === "idle"
                  ? "text-primary-foreground/70"
                  : "text-primary-foreground"
                : STATUS_TEXT[bot().status]
            }`}
          >
            {statusText()}
          </Text>
        </View>
        <If when={bot().status !== "idle" && bot().currentTitle !== null}>
          <Text
            class={`max-w-[104px] truncate text-[10.5px] leading-4 ${
              props.router ? "text-primary-foreground/65" : "text-faint"
            }`}
          >
            {bot().currentTitle ?? ""}
          </Text>
        </If>
        <If when={!props.router}>
          <Text
            class="text-[10.5px] leading-4 tabular-nums text-faint"
            style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}
          >
            {`${bot().stats.total} 次 · ${formatTokens(bot().stats.tokens)} tok`}
          </Text>
        </If>
      </BaseButton>
    </HexFrame>
  );
}

function HexCell(props: { slot: Slot; index: number }) {
  return (
    <If
      when={props.slot.isNew === true}
      else={
        <HexBotCell
          bot={() => props.slot.bot as HiveBotDto}
          router={props.slot.router === true}
          index={props.index}
        />
      }
    >
      <HexNewCell index={props.index} />
    </If>
  );
}

function HiveHeader() {
  const s = () => hiveSummary();
  return (
    <View class="shrink-0 gap-2 px-7 pb-1 pt-5">
      <View class="flex-row items-center gap-3">
        <View class="min-w-0 flex-1 gap-1">
          <View class="flex-row items-center gap-1.5">
            <View class="size-[6px] shrink-0 rounded-[1.5px] bg-foreground/25" />
            <Text class="text-[10.5px] font-semibold tracking-[0.02em] text-faint">HIVE · 蜂巢调度台</Text>
          </View>
          <View class="flex-row items-baseline gap-2.5">
            <Text class="text-[26px] font-semibold leading-8 tracking-[-0.03em] text-foreground">
              蜂巢
            </Text>
            <Text class="min-w-0 flex-1 truncate text-[12px] text-muted-foreground" style={{ numberOfLines: 1 }}>
              一句话派进来，专员各自开一段独立会话，小助把结果汇总回去
            </Text>
          </View>
        </View>
        <BaseButton
          testID="hive-market"
          onPress={openMarket}
          class="h-9 shrink-0 flex-row items-center gap-1.5 rounded-[12px] px-2.5 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
        >
          <Icon name="hexagon" class="size-3.5 tint-muted-foreground" />
          <Text class="text-[12px] text-muted-foreground">助手市场</Text>
        </BaseButton>
        <BaseButton
          testID="quick-open-hive"
          onPress={() => openQuick()}
          class="h-9 shrink-0 flex-row items-center gap-2 rounded-[12px] bg-primary px-3 shadow-sm transition-[background-color,transform,box-shadow] duration-200 ease-out hover:-translate-y-px hover:bg-primary/90 hover:shadow-md active:translate-y-0 active:scale-[0.97] motion-reduce:active:scale-100"
        >
          <Icon name="zap" class="size-4 tint-signal" />
          <Text class="text-[12px] font-medium text-primary-foreground">快捷派活</Text>
          <Kbd label="⇧⌘Space" tone="solid" />
        </BaseButton>
      </View>
      <View class="flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <View class="flex-row items-center gap-1.5">
          <View class={`size-1.5 rounded-full ${s().working > 0 ? "bg-running animate-pulse" : "bg-faint/50"}`} />
          <Text class="text-[12px] tabular-nums text-muted-foreground">{`${s().inFlight} 在飞`}</Text>
        </View>
        <Text class="text-[10.5px] text-faint">·</Text>
        <View class="flex-row items-center gap-1.5">
          <View class={`size-1.5 rounded-full ${s().needsAction > 0 ? "bg-approval animate-pulse" : "bg-faint/50"}`} />
          <Text class={`text-[12px] tabular-nums ${s().needsAction > 0 ? "text-approval font-medium" : "text-muted-foreground"}`}>{`${s().needsAction} 待你拍板`}</Text>
        </View>
        <Text class="text-[10.5px] text-faint">·</Text>
        <Text class="text-[12px] tabular-nums text-muted-foreground">{`${s().working + s().waiting} 位专员在忙 · ${s().idle} 位空闲`}</Text>
        <Text class="text-[10.5px] text-faint">·</Text>
        <Text class="text-[12px] tabular-nums text-muted-foreground">{`累计 ${formatTokens(s().tokensTotal)} tokens · $${s().costTotal.toFixed(5)}`}</Text>
      </View>
    </View>
  );
}

function TaskLine(props: { task: () => Task; showBot?: boolean }) {
  const t = () => props.task();
  const bot = () => botById(t().botId);
  const waiting = () => t().state === "needs_approval";
  return (
    <BaseButton
      testID={`hive-task-${t().id}`}
      onPress={() => openTaskFromHive(t().id)}
      class="w-full flex-row items-start gap-2.5 rounded-[8px] px-2 py-2 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
    >
      <If when={props.showBot !== false} else={<View class="mt-[4px] size-2.5 shrink-0" />}>
        <View class="mt-[3px]">
          <BotAvatar hue={bot()?.hue ?? 1} mood={waiting() ? "waiting" : "idle"} size="sm" />
        </View>
      </If>
      <View class="min-w-0 flex-1 gap-1">
        <Text class="text-[12px] leading-[1.45] text-foreground" style={{ numberOfLines: 2 }}>
          {t().title}
        </Text>
        <View class="flex-row items-center gap-1.5">
          <View class={`size-1.5 rounded-full ${waiting() ? "bg-approval" : t().state === "failed" ? "bg-failed" : t().state === "done" ? "bg-done" : "bg-running"}`} />
          <Text class={`text-[10.5px] ${waiting() ? "text-approval font-medium" : "text-faint"}`}>
            {waiting() ? "等你批准" : t().state === "failed" ? "失败" : t().state === "done" ? "已完成" : "进行中"}
          </Text>
          <Text class="text-[10.5px] text-faint">·</Text>
          <Text class="text-[10.5px] tabular-nums text-faint">{`${bot()?.name ?? "小助"} · ${elapsed(t())}`}</Text>
        </View>
      </View>
    </BaseButton>
  );
}

function BotProfile(props: { bot: () => HiveBotDto }) {
  const bot = () => props.bot();
  const recent = () => tasks().filter((t) => t.botId === bot().id).slice(0, 4);
  const trustText = () => {
    if (bot().trust === "approval") return "动手前要你批准（写操作先挂起）";
    if (bot().trust === "router") return "只调度不亲自动手，不直接改任何东西";
    return "在独立上下文直接产出成品，不改本机";
  };
  const enter = riseIn({ distance: 6, duration: 280 });
  return (
    <View testID="hive-detail" class="gap-4" style={enter.style}>
      <View class="flex-row items-center gap-2">
        <Text class="flex-1 text-[12px] font-semibold text-muted-foreground">专员档案</Text>
        <If when={!bot().builtin && bot().kind !== "router"}>
          <BaseButton
            testID="bot-edit"
            onPress={() => {
              const b = botById(bot().id);
              if (b) openBotForm(b);
            }}
            class="h-6 flex-row items-center rounded-[8px] px-2 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
          >
            <Text class="text-[12px] text-muted-foreground">编辑设置</Text>
          </BaseButton>
        </If>
        <BaseButton
          testID="hive-detail-close"
          accessibilityLabel="返回此刻的蜂巢"
          onPress={() => focusHiveBot(null)}
          class="size-6 items-center justify-center rounded-[8px] transition-colors duration-150 hover:bg-foreground/5 active:scale-[0.94] active:bg-selected motion-reduce:active:scale-100"
        >
          <Icon name="x" class="size-3.5 tint-muted-foreground" />
        </BaseButton>
      </View>

      <View class="flex-row items-center gap-3">
        <BotAvatar hue={bot().hue} mood={moodOf(bot())} size="lg" />
        <View class="min-w-0 flex-1 gap-0.5">
          <Text class="truncate text-[22px] font-semibold leading-7 tracking-[-0.02em] text-foreground">
            {bot().name}
          </Text>
          <View class="flex-row items-center gap-1.5">
            <Text class="text-[12px] text-muted-foreground">{bot().role}</Text>
            <Text class="text-[10.5px] text-faint">·</Text>
            <View class={`size-1.5 rounded-full ${bot().kind === "router" ? "bg-signal" : STATUS_DOT[bot().status]}`} />
            <Text class={`text-[12px] ${bot().kind === "router" && bot().status === "idle" ? "text-signal-ink" : STATUS_TEXT[bot().status]}`}>
              {bot().kind === "router" && bot().status === "idle" ? "待命" : STATUS_LABEL[bot().status]}
            </Text>
          </View>
        </View>
      </View>

      <Text class="text-[12px] leading-[1.75] text-muted-foreground">{bot().brief}</Text>

      <View class="gap-1.5">
        <Text class="text-[12px] font-semibold text-muted-foreground">会的本事</Text>
        <View class="flex-row flex-wrap gap-1.5">
          <Each of={bot().skills.length > 0 ? bot().skills : ["通用文本"]} key={(s) => s}>
            {(skill) => (
              <Text class="rounded-full border border-border bg-card px-2 py-0.5 text-[12px] text-foreground shadow-sm">
                {skill()}
              </Text>
            )}
          </Each>
        </View>
      </View>

      <View class="gap-1.5">
        <Text class="text-[12px] font-semibold text-muted-foreground">带的工具</Text>
        <View class="flex-row flex-wrap gap-1">
          <Each of={bot().tools} key={(t) => t}>
            {(tool) => (
              <Text
                class="rounded-[6px] border border-border/80 bg-background px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
                style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}
              >
                {tool()}
              </Text>
            )}
          </Each>
        </View>
      </View>

      <View class="flex-row items-center gap-2 rounded-[8px] border border-border/70 bg-background/60 px-3 py-2">
        <Icon
          name={bot().trust === "approval" ? "alert" : "check-circle"}
          class={`size-3.5 shrink-0 ${bot().trust === "approval" ? "tint-approval" : bot().trust === "router" ? "tint-signal-ink" : "tint-done"}`}
        />
        <Text class="min-w-0 flex-1 text-[12px] leading-relaxed text-muted-foreground">{trustText()}</Text>
      </View>

      {/* 助手设置（对照 Mira）：智能体 / 推理强度、额度来源、工作区、可以调用 */}
      <View class="gap-1.5">
        <Text class="text-[12px] font-semibold text-muted-foreground">助手设置</Text>
        <View class="gap-1 rounded-[8px] border border-border/70 bg-background/60 px-3 py-2">
          <View class="flex-row items-start gap-2">
            <Text class="w-[52px] shrink-0 text-[10.5px] text-faint">职责</Text>
            <Text class="min-w-0 flex-1 text-[12px] leading-relaxed text-foreground">{bot().brief || bot().role}</Text>
          </View>
          <View class="flex-row items-center gap-2">
            <Text class="w-[52px] shrink-0 text-[10.5px] text-faint">智能体</Text>
            <Text class="min-w-0 flex-1 truncate text-[12px] text-foreground">{`${AGENT_LABEL[bot().agent] ?? bot().agent} · 推理${EFFORT_LABEL[bot().effort] ?? bot().effort}`}</Text>
          </View>
          <View class="flex-row items-center gap-2">
            <Text class="w-[52px] shrink-0 text-[10.5px] text-faint">额度</Text>
            <Text class="min-w-0 flex-1 truncate text-[12px] text-foreground">{QUOTA_LABEL[bot().quota] ?? bot().quota}</Text>
          </View>
          <View class="flex-row items-center gap-2">
            <Text class="w-[52px] shrink-0 text-[10.5px] text-faint">工作区</Text>
            <Text class="min-w-0 flex-1 truncate text-[12px] text-foreground" style={{ fontFamily: bot().workspace ? "ui-monospace, SFMono-Regular, Menlo, monospace" : undefined }}>
              {bot().workspace || "跟随任务"}
            </Text>
          </View>
          <If when={bot().canCall.length > 0}>
            <View class="flex-row items-center gap-2">
              <Text class="w-[52px] shrink-0 text-[10.5px] text-faint">可以调用</Text>
              <View class="min-w-0 flex-1 flex-row flex-wrap gap-1">
                <Each of={bot().canCall} key={(id) => id}>
                  {(id) => (
                    <BaseButton
                      testID={`can-call-${id()}`}
                      onPress={() => focusHiveBot(id())}
                      class="h-5 flex-row items-center rounded-full bg-signal/10 px-1.5 transition-colors duration-150 hover:bg-signal/20"
                    >
                      <Text class="text-[10.5px] font-medium text-foreground">{botById(id())?.name ?? id()}</Text>
                    </BaseButton>
                  )}
                </Each>
              </View>
            </View>
          </If>
        </View>
      </View>

      {/* 长期规矩（对照 Mira）：在派活 / 快捷派活里说「以后……」，就会记成它的规矩 */}
      <View class="gap-1.5">
        <View class="flex-row items-center gap-1.5">
          <Text class="text-[12px] font-semibold text-muted-foreground">长期规矩</Text>
          <Text class="text-[10.5px] text-faint">{`${bot().rules.length} 条`}</Text>
        </View>
        <If
          when={bot().rules.length > 0}
          else={
            <Text testID="rules-empty" class="rounded-[8px] border border-dashed border-border bg-background/40 px-3 py-2 text-[12px] leading-relaxed text-faint">
              还没有规矩。在派活或快捷派活里说一句「以后……」，就会记成{bot().name}的长期规矩，每次开工都带上。
            </Text>
          }
        >
          <View class="gap-1">
            <Each of={bot().rules} key={(r) => r.id}>
              {(rule) => (
                <View
                  testID={`rule-${rule().id}`}
                  class="flex-row items-start gap-1.5 rounded-[8px] border border-border/70 bg-card px-2.5 py-1.5 shadow-sm"
                >
                  <Icon name="hexagon" class="mt-0.5 size-3 shrink-0 tint-signal-ink/80" />
                  <Text class="min-w-0 flex-1 text-[12px] leading-relaxed text-foreground">{rule().text}</Text>
                  <BaseButton
                    testID={`rule-del-${rule().id}`}
                    accessibilityLabel="删掉这条规矩"
                    onPress={() => void removeBotRule(bot().id, rule().id)}
                    class="size-5 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
                  >
                    <Icon name="x" class="size-3 tint-faint" />
                  </BaseButton>
                </View>
              )}
            </Each>
          </View>
        </If>
      </View>

      <View class="flex-row gap-2">
        <View class="min-w-0 flex-1 gap-0.5 rounded-[8px] border border-border/70 bg-card px-3 py-2 shadow-sm">
          <Text class="text-[10.5px] text-faint">经手任务</Text>
          <Text class="text-[18px] font-semibold tabular-nums text-foreground">{bot().stats.total}</Text>
        </View>
        <View class="min-w-0 flex-1 gap-0.5 rounded-[8px] border border-border/70 bg-card px-3 py-2 shadow-sm">
          <Text class="text-[10.5px] text-faint">完成</Text>
          <Text class="text-[18px] font-semibold tabular-nums text-foreground">{bot().stats.done}</Text>
        </View>
        <View class="min-w-0 flex-1 gap-0.5 rounded-[8px] border border-border/70 bg-card px-3 py-2 shadow-sm">
          <Text class="text-[10.5px] text-faint">tokens</Text>
          <Text class="text-[18px] font-semibold tabular-nums text-foreground">{formatTokens(bot().stats.tokens)}</Text>
        </View>
      </View>

      <Button
        testID="hive-dispatch"
        label={bot().kind === "router" ? "快捷派活，让小助分" : `派活给 ${bot().name}`}
        size="md"
        onPress={() => openQuick(bot().kind === "router" ? null : bot().id)}
      />

      <View class="gap-1">
        <Text class="pb-1 text-[12px] font-semibold text-muted-foreground">最近经手</Text>
        <If
          when={recent().length > 0}
          else={<Text class="px-2 py-1 text-[12px] text-faint">{`${bot().name} 还没接过活`}</Text>}
        >
          <Each of={recent()} key={(t) => t.id}>
            {(t) => <TaskLine task={t} showBot={false} />}
          </Each>
        </If>
      </View>
    </View>
  );
}

function HiveAside() {
  const list = () => hiveBotList();
  const focusBot = (): HiveBotDto =>
    list().find((b) => b.id === hiveFocus()) ??
    list()[0] ?? {
      id: "assistant",
      name: "小助",
      role: "统一入口",
      brief: "听一句话派活，拆给最合适的专员，再把结果汇总成一段回复。",
      hue: 5,
      kind: "router",
      builtin: true,
      skills: [],
      tools: [],
      trust: "router",
      status: "idle",
      currentTaskId: null,
      currentTitle: null,
      activeCount: 0,
      stats: { total: 0, done: 0, failed: 0, tokens: 0, cost: 0 },
    };
  const active = () => {
    const rank: Record<string, number> = { needs_approval: 0, running: 1, queued: 1 };
    return tasks()
      .filter((t) => t.state === "needs_approval" || t.state === "running" || t.state === "queued")
      .sort((a, b) => (rank[a.state] ?? 2) - (rank[b.state] ?? 2) || b.createdAt - a.createdAt);
  };
  const done = () => tasks().filter((t) => t.state === "done").slice(0, 3);
  return (
    <View class="w-[292px] shrink-0 border-s border-border/70">
      <Scroll class="min-h-0 flex-1" fadingEdgeLength={16}>
        <View class="px-4 pb-10 pt-5">
          <If when={hiveFocus() !== null} else={
            <View testID="hive-live" class="gap-4">
              <View class="gap-2">
                <View class="flex-row items-center gap-1.5">
                  <View class={`size-1.5 rounded-full ${active().length > 0 ? "bg-done" : "bg-faint/50"}`} />
                  <Text class="text-[12px] font-semibold text-faint">LIVE · 此刻的蜂巢</Text>
                </View>
                <If
                  when={active().length > 0}
                  else={
                    <View class="gap-3 rounded-[12px] border border-border bg-card px-4 py-4 shadow-sm">
                      <View class="gap-1">
                        <Text class="text-[14px] font-medium text-foreground">蜂巢很安静</Text>
                        <Text class="text-[12px] leading-relaxed text-muted-foreground">
                          一句话派进来，小助会挑最合适的专员；要动你电脑或改代码的地方会停下来等你批准。
                        </Text>
                      </View>
                      <Button testID="quick-open-aside" label="快捷派活 · ⇧⌘Space" size="sm" variant="secondary" onPress={() => openQuick()} />
                    </View>
                  }
                >
                  <View class="gap-0.5">
                    <Each of={active()} key={(t) => t.id}>
                      {(t) => <TaskLine task={t} />}
                    </Each>
                  </View>
                </If>
              </View>

              <View class="gap-2">
                <Text class="text-[12px] font-semibold text-muted-foreground">蜂窝里都有谁</Text>
                <View class="gap-0.5">
                  <Each of={list()} key={(b) => b.id}>
                    {(b) => (
                      <BaseButton
                        testID={`hive-roster-${b().id}`}
                        onPress={() => focusHiveBot(b().id)}
                        class="h-8 w-full flex-row items-center gap-2 rounded-[8px] px-2 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
                      >
                        <View class={`size-2 rounded-full ${HUE_DOT[b().hue] ?? HUE_DOT[1]}`} />
                        <Text class="w-[38px] shrink-0 text-[12px] font-medium text-foreground">{b().name}</Text>
                        <Text class="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">{b().role}</Text>
                        <Text class={`text-[10.5px] ${b().kind === "router" ? "text-signal-ink" : STATUS_TEXT[b().status]}`}>
                          {b().kind === "router" ? (b().status === "idle" ? "待命" : "调度中") : STATUS_LABEL[b().status]}
                        </Text>
                      </BaseButton>
                    )}
                  </Each>
                </View>
              </View>

              <If when={done().length > 0}>
                <View class="gap-1">
                  <Text class="pb-1 text-[12px] font-semibold text-muted-foreground">最近完成</Text>
                  <Each of={done()} key={(t) => t.id}>
                    {(t) => <TaskLine task={t} />}
                  </Each>
                </View>
              </If>

              <Text class="pt-1 text-[10.5px] leading-relaxed text-faint">
                点蜂窝里的任意一位，看它的本事、工具与最近经手的活，也可以直接派活给它。
              </Text>
            </View>
          }>
            <BotProfile bot={focusBot} />
          </If>
        </View>
      </Scroll>
    </View>
  );
}

export function HiveView() {
  const rows = () => combRows(hiveBotList());
  const rowOffset = (row: Slot[], rowIndex: number): number => {
    if (row.length >= 3) return 0;
    if (row.length === 1) return CELL_W;
    return rowIndex % 2 === 0 ? CELL_W / 2 : 0;
  };
  let flat = 0;
  const flats: number[][] = [];
  for (const row of rows()) {
    flats.push(row.map(() => flat++));
  }
  return (
    <View class="relative min-w-0 flex-1 flex-row overflow-hidden">
      {/* 蜂窝中心的暖蜜色光晕（只铺在左半边蜂窝区，不接指针） */}
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 292,
          top: 0,
          bottom: 0,
          pointerEvents: "none",
          backgroundImage: "radial-gradient(circle at 46% 46%, rgba(255,90,31,0.10) 0%, rgba(255,90,31,0) 58%)",
        }}
      />

      <View class="min-w-0 flex-1 flex-col">
        <HiveHeader />

        <Scroll class="min-h-0 flex-1" fadingEdgeLength={16}>
          <View class="items-center px-4 pb-14 pt-4">
            <View class="items-center">
              <Each of={rows()} key={(row) => row.map((s) => s.key).join("|")}>
                {(row, ri) => (
                  <View
                    class="flex-row"
                    style={{
                      width: TOTAL_W,
                      marginLeft: rowOffset(row(), ri()),
                      marginTop: ri() === 0 ? 0 : -ROW_OVERLAP,
                    }}
                  >
                    <Each of={row()} key={(s) => s.key}>
                      {(slot) => {
                        const idx = flats[ri()]?.[row().findIndex((x) => x.key === slot().key)] ?? 0;
                        return <HexCell slot={slot()} index={idx} />;
                      }}
                    </Each>
                  </View>
                )}
              </Each>
            </View>

            <View class="mt-6 flex-row items-center gap-4">
              <View class="flex-row items-center gap-1.5">
                <View class="size-1.5 rounded-full bg-running" />
                <Text class="text-[10.5px] text-faint">在忙 · 身份色描边</Text>
              </View>
              <View class="flex-row items-center gap-1.5">
                <View class="size-1.5 rounded-full bg-approval" />
                <Text class="text-[10.5px] text-faint">等你批准 · 琥珀描边</Text>
              </View>
              <View class="flex-row items-center gap-1.5">
                <View class="size-1.5 rounded-full bg-border" />
                <Text class="text-[10.5px] text-faint">空闲</Text>
              </View>
            </View>
          </View>
        </Scroll>
      </View>

      <HiveAside />
    </View>
  );
}
