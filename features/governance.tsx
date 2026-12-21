import { Scroll, Text, View } from "nsh";
import { Icon, type IconName } from "../ui/icon";
import { MONO } from "../ui/type";
import { riseIn } from "../ui/motion";
import { auditData, gatewayPolicy, memoryData } from "./store";
import type { AuditDto, GatewayPolicyDto, MemoryDto } from "./api";

/**
 * 治理面板 —— superdesk 六图策略层的可视化（图 2/4/5/6）。
 *
 * 三张卡：工具网关 L0-L3 分级、记忆分层、行为记录（append-only 审计）。
 * 数据全部来自 superdesk 的只读端点（/gateway/policy、/memory、/audit），
 * 轮询跟着 refresh 走；老服务没有这些端点时显示空态，不假装有数据。
 */

const LEVEL_TINT: Record<string, string> = {
  L0: "bg-done/15 text-done",
  L1: "bg-approval/15 text-approval",
  L2: "bg-signal/15 text-signal-ink",
  L3: "bg-destructive/15 text-destructive",
};

const TIER_LABEL: Record<string, string> = {
  working: "工作",
  episodic: "情景",
  semantic: "语义",
  profile: "画像",
};

const DECISION_LABEL: Record<string, string> = {
  allow: "放行",
  confirm: "待确认",
  deny: "拒绝",
  record: "记录",
};

function SectionHead(props: { label: string; note: string; icon: IconName }) {
  return (
    <View class="mb-3 flex-row items-center gap-2">
      <View class="size-[6px] shrink-0 rounded-[1px] bg-foreground/25" />
      <Text class="shrink-0 text-[10.5px] font-semibold tracking-[0.02em] text-muted-foreground">{props.label}</Text>
      <Text class="min-w-0 flex-1 truncate text-[10.5px] text-faint">{props.note}</Text>
      <Icon name={props.icon} class="size-3.5 tint-faint" />
    </View>
  );
}

function ToolChip(props: { name: string; level: string }) {
  return (
    <View class={`flex-row items-center gap-1.5 rounded-[6px] px-2 py-1 ${LEVEL_TINT[props.level] ?? "bg-secondary text-foreground"}`}>
      <Text class="text-[10.5px] font-semibold" style={{ fontFamily: MONO }}>{props.level}</Text>
      <Text class="text-[12px]">{props.name}</Text>
    </View>
  );
}

function LevelLine(props: { level: string; why: string }) {
  return (
    <View class="flex-row gap-2">
      <Text class="w-5 shrink-0 text-[10.5px] font-semibold text-foreground" style={{ fontFamily: MONO }}>{props.level}</Text>
      <Text class="min-w-0 flex-1 text-[12px] leading-snug text-muted-foreground">{props.why}</Text>
    </View>
  );
}

function GatewayCard(props: { policy: () => GatewayPolicyDto | null }) {
  const p = () => props.policy();
  return (
    <View
      testID="gov-gateway"
      class="rounded-[12px] border border-border bg-card p-4 shadow-sm"
      style={riseIn({ delay: 30, distance: 6, duration: 320 }).style}
    >
      <SectionHead label="工具网关" note="L0–L3 分级 · 模型无权自评" icon="check-circle" />
      <If when={p() !== null}>
        <View class="gap-3">
          <View class="flex-row flex-wrap gap-1.5">
            <Each of={(p()?.tools ?? []).slice()} key={(t) => t.name}>
              {(t) => <ToolChip name={t().name} level={t().level} />}
            </Each>
          </View>
          <View class="gap-1.5">
            <Each of={Object.entries(p()?.levels ?? {}).slice()} key={(row) => row[0]}>
              {(row) => <LevelLine level={row()[0]} why={row()[1]} />}
            </Each>
          </View>
        </View>
      </If>
      <If when={p() === null}>
        <Text class="text-[12px] text-faint">服务未提供网关策略端点（需 superdesk 新版）</Text>
      </If>
    </View>
  );
}

function MemoryRow(props: { item: () => MemoryDto["entries"][number] }) {
  const e = () => props.item();
  return (
    <View class="flex-row items-start gap-2 border-b border-border/60 py-2 last:border-b-0">
      <View class="mt-0.5 w-9 shrink-0 rounded-[6px] bg-secondary px-1.5 py-0.5">
        <Text class="text-center text-[10.5px] font-medium text-foreground">{TIER_LABEL[e().tier] ?? e().tier}</Text>
      </View>
      <View class="min-w-0 flex-1 gap-0.5">
        <Text class="text-[12px] font-medium leading-snug text-foreground">{e().value}</Text>
        <Text class="truncate text-[10.5px] text-faint" style={{ fontFamily: MONO }}>{e().key} · {e().source}</Text>
      </View>
      <Text class="shrink-0 text-[10.5px] text-faint">{e().origin}</Text>
    </View>
  );
}

function MemoryCard(props: { data: () => MemoryDto | null }) {
  const entries = () => (props.data()?.entries ?? []).filter((e) => !e.revoked);
  return (
    <View
      testID="gov-memory"
      class="rounded-[12px] border border-border bg-card p-4 shadow-sm"
      style={riseIn({ delay: 70, distance: 6, duration: 320 }).style}
    >
      <SectionHead label="记忆系统" note="分层 · 来源可溯 · 可撤销" icon="sparkles" />
      <If when={entries().length > 0}>
        <Each of={entries().slice()} key={(e) => e.key}>
          {(e) => <MemoryRow item={e} />}
        </Each>
      </If>
      <If when={entries().length === 0}>
        <Text class="text-[12px] text-faint">还没有沉淀的记忆。说一句「以后……」就会写成画像层记忆。</Text>
      </If>
    </View>
  );
}

function AuditRow(props: { item: () => AuditDto["events"][number] }) {
  const e = () => props.item();
  return (
    <View class="flex-row items-start gap-2 border-b border-border/60 py-1.5 last:border-b-0">
      <Text class="w-6 shrink-0 text-[10.5px] text-faint" style={{ fontFamily: MONO }}>{String(e().seq).padStart(3, "0")}</Text>
      <Text class={`w-10 shrink-0 text-[10.5px] font-semibold ${e().decision === "deny" ? "text-destructive" : e().decision === "confirm" ? "text-approval" : "text-done"}`}>
        {DECISION_LABEL[e().decision] ?? e().decision}
      </Text>
      <View class="min-w-0 flex-1">
        <Text class="text-[12px] leading-snug text-foreground">{e().action}</Text>
        <If when={typeof e().detail?.reason === "string" && (e().detail?.reason as string).length > 0}>
          <Text class="truncate text-[10.5px] text-faint">{e().detail?.reason as string}</Text>
        </If>
      </View>
      <Text class="shrink-0 text-[10.5px] text-faint" style={{ fontFamily: MONO }}>{e().traceId.slice(0, 8)}</Text>
    </View>
  );
}

function AuditCard(props: { data: () => AuditDto | null }) {
  const events = () => (props.data()?.events ?? []).slice().reverse();
  return (
    <View
      testID="gov-audit"
      class="rounded-[12px] border border-border bg-card p-4 shadow-sm"
      style={riseIn({ delay: 110, distance: 6, duration: 320 }).style}
    >
      <SectionHead label="行为记录" note="append-only · 每一步都有 trace_id" icon="activity" />
      <If when={events().length > 0}>
        <Each of={events().slice(0, 40)} key={(e) => e.seq}>
          {(e) => <AuditRow item={e} />}
        </Each>
      </If>
      <If when={events().length === 0}>
        <Text class="text-[12px] text-faint">还没有行为记录。派活、批准、网关判定都会落在这里。</Text>
      </If>
    </View>
  );
}

export function GovernancePanel() {
  return (
    <Scroll class="min-h-0 flex-1" testID="governance-scroll">
      <View class="mx-auto w-full max-w-[720px] gap-4 px-6 py-5">
        <View class="gap-1">
          <View class="flex-row items-center gap-2">
            <View class="size-[6px] rounded-[1px] bg-signal" />
            <Text class="text-[10.5px] font-semibold tracking-[0.02em] text-muted-foreground">常驻型个人 Agent · 策略层</Text>
          </View>
          <Text class="text-[22px] font-semibold leading-[1.28] tracking-[-0.03em] text-foreground">治理与可观测</Text>
          <Text class="text-[12px] leading-relaxed text-muted-foreground">
            工具分级、记忆分层、行为记录——都是 superdesk 上的真实策略层，模型只做模型擅长的事。
          </Text>
        </View>
        <GatewayCard policy={gatewayPolicy} />
        <MemoryCard data={memoryData} />
        <AuditCard data={auditData} />
      </View>
    </Scroll>
  );
}
