import { Scroll, Text, View } from "nsh";
import { MONO } from "../ui/type";
import { SHADOW_CARD } from "../ui/atmosphere";
import { auditData, gatewayPolicy, memoryData } from "./store";
import type { AuditDto, GatewayPolicyDto, MemoryDto } from "./api";

const LEVEL_CHIP: Record<string, string> = {
  L0: "bg-done/10 text-done",
  L1: "bg-tone-blue-bg text-tone-blue-ink",
  L2: "bg-approval/10 text-approval",
  L3: "bg-destructive/10 text-destructive",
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

function SectionCard(props: { index: string; label: string; note: string; testID?: string; children?: ReturnType<typeof View> }) {
  return (
    <View
      testID={props.testID}
      class="rounded-[22px] border border-border/50 bg-card p-5"
      style={{ boxShadow: SHADOW_CARD }}
    >
      <View class="mb-4 flex-row items-center gap-3">
        <View class="size-7 items-center justify-center rounded-lg bg-secondary">
          <Text class="text-caption font-semibold tabular-nums text-muted-foreground" style={{ fontFamily: MONO }}>{props.index}</Text>
        </View>
        <Text class="text-body font-semibold text-foreground">{props.label}</Text>
        <View class="flex-1" />
        <Text class="text-caption text-faint">{props.note}</Text>
      </View>
      {props.children}
    </View>
  );
}

function ToolChip(props: { name: string; level: string }) {
  const tone = () => LEVEL_CHIP[props.level] ?? "bg-secondary text-foreground";
  return (
    <View class={`flex-row items-center gap-1.5 rounded-full px-2.5 py-1 ${tone()}`}>
      <Text class="text-caption font-bold" style={{ fontFamily: MONO }}>{props.level}</Text>
      <Text class="text-caption font-medium">{props.name}</Text>
    </View>
  );
}

function GatewaySection(props: { policy: () => GatewayPolicyDto | null }) {
  const p = () => props.policy();
  return (
    <SectionCard testID="gov-gateway" index="01" label="工具网关" note="L0–L3 分级 · 模型无权自评">
      <If when={p() !== null}>
        <View class="gap-4">
          <View class="flex-row flex-wrap gap-1.5">
            <Each of={(p()?.tools ?? []).slice()} key={(t) => t.name}>
              {(t) => <ToolChip name={t().name} level={t().level} />}
            </Each>
          </View>
          <View class="gap-2 rounded-2xl bg-secondary/40 px-3.5 py-3">
            <Each of={Object.entries(p()?.levels ?? {}).slice()} key={(row) => row[0]}>
              {(row) => (
                <View class="flex-row items-center gap-3">
                  <Text class={`w-6 text-caption font-bold ${LEVEL_CHIP[row()[0]] ?? "text-foreground"}`} style={{ fontFamily: MONO }}>{row()[0]}</Text>
                  <Text class="min-w-0 flex-1 text-small leading-snug text-muted-foreground">{row()[1]}</Text>
                </View>
              )}
            </Each>
          </View>
        </View>
      </If>
      <If when={p() === null}>
        <Text class="text-small text-faint">服务未提供网关策略端点（需 superdesk 新版）</Text>
      </If>
    </SectionCard>
  );
}

function MemorySection(props: { data: () => MemoryDto | null }) {
  const entries = () => (props.data()?.entries ?? []).filter((e) => !e.revoked);
  return (
    <SectionCard testID="gov-memory" index="02" label="记忆系统" note="分层 · 来源可溯 · 可撤销">
      <If when={entries().length > 0}>
        <View class="gap-1.5">
          <Each of={entries().slice()} key={(e) => e.key}>
            {(e) => (
              <View class="flex-row items-center gap-3 rounded-xl bg-secondary/35 px-3 py-2.5">
                <Text class="w-10 shrink-0 text-caption font-medium text-signal-ink">{TIER_LABEL[e().tier] ?? e().tier}</Text>
                <View class="min-w-0 flex-1 gap-0.5">
                  <Text class="text-small font-medium leading-snug text-foreground">{e().value}</Text>
                  <Text class="truncate text-caption text-faint" style={{ fontFamily: MONO }}>{`${e().key} · ${e().source}`}</Text>
                </View>
                <Text class="shrink-0 text-caption text-faint">{e().origin}</Text>
              </View>
            )}
          </Each>
        </View>
      </If>
      <If when={entries().length === 0}>
        <Text class="text-small text-faint">还没有沉淀的记忆。说一句「以后……」就会写成画像层记忆。</Text>
      </If>
    </SectionCard>
  );
}

function AuditSection(props: { data: () => AuditDto | null }) {
  const events = () => (props.data()?.events ?? []).slice().reverse();
  return (
    <SectionCard testID="gov-audit" index="03" label="行为记录" note="append-only · 每一步都有 trace_id">
      <If when={events().length > 0}>
        <View class="gap-1">
          <Each of={events().slice(0, 40)} key={(e) => e.seq}>
            {(e) => (
              <View class="flex-row items-start gap-3 rounded-xl px-2 py-2 hover:bg-secondary/40">
                <Text class="w-7 shrink-0 text-caption text-faint" style={{ fontFamily: MONO }}>{String(e().seq).padStart(3, "0")}</Text>
                <Text class={`w-12 shrink-0 text-caption font-semibold ${e().decision === "deny" ? "text-failed" : e().decision === "confirm" ? "text-approval" : "text-done"}`}>
                  {DECISION_LABEL[e().decision] ?? e().decision}
                </Text>
                <View class="min-w-0 flex-1 gap-0.5">
                  <Text class="text-small leading-snug text-foreground">{e().action}</Text>
                  <If when={typeof e().detail?.reason === "string" && (e().detail?.reason as string).length > 0}>
                    <Text class="truncate text-caption text-faint">{e().detail?.reason as string}</Text>
                  </If>
                </View>
                <Text class="shrink-0 text-caption text-faint" style={{ fontFamily: MONO }}>{e().traceId.slice(0, 8)}</Text>
              </View>
            )}
          </Each>
        </View>
      </If>
      <If when={events().length === 0}>
        <Text class="text-small text-faint">还没有行为记录。派活、批准、网关判定都会落在这里。</Text>
      </If>
    </SectionCard>
  );
}

export function GovernancePanel() {
  return (
    <Scroll class="min-h-0 flex-1 bg-transparent" testID="governance-scroll">
      <View class="mx-auto w-full max-w-[880px] gap-4 px-8 pb-14 pt-5">
        <View class="mb-2 gap-2">
          <Text class="text-caption font-medium tracking-[0.04em] text-signal-ink">GOVERNANCE · 策略层</Text>
          <Text class="text-hero font-semibold tracking-[-0.03em] text-foreground">准则与边界</Text>
          <Text class="text-body leading-relaxed text-muted-foreground">
            工具分级、记忆分层、行为记录——都是 superdesk 上真实执行的策略，模型无权自评。
          </Text>
        </View>
        <GatewaySection policy={gatewayPolicy} />
        <MemorySection data={memoryData} />
        <AuditSection data={auditData} />
      </View>
    </Scroll>
  );
}
