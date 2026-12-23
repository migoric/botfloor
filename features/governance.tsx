import { effect, Scroll, signal, Text, View } from "nsh";
import { Button as BaseButton, Dialog, Input, Switch } from "nsh/base";
import { MONO } from "../ui/type";
import { SHADOW_CARD, SHADOW_FLOAT } from "../ui/atmosphere";
import { Button } from "../ui/button";
import {
  auditData,
  cancelTrustConfirm,
  closeCoderKeyDialog,
  coderCredentials,
  coderKeyBaseUrl,
  coderKeyDialogEngine,
  coderKeyError,
  coderKeyInput,
  coderKeyModel,
  coderKeySaving,
  coderKeyClearing,
  coders,
  confirmCodeCwdEnable,
  confirmTrustEnable,
  gatewayPolicy,
  governanceError,
  memoryData,
  memoryRevoking,
  openCoderKeyDialog,
  refreshCodersNow,
  refreshGovernance,
  removeCoderKey,
  requestCodeCwdToggle,
  submitCoderKey,
  requestTrustToggle,
  revokeMemoryEntry,
  trustConfirmCwd,
  trustConfirmTool,
  trustSaving,
} from "./store";
import type { AuditDto, GatewayPolicyDto, MemoryDto, TrustCandidateDto } from "./api";

const LEVEL_TEXT: Record<string, string> = {
  L0: "text-done",
  L1: "text-foreground",
  L2: "text-approval",
  L3: "text-destructive",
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
      <View class="mb-4 flex-row items-baseline gap-2.5 border-b border-border/60 pb-3">
        <Text class="text-caption font-medium tabular-nums text-faint" style={{ fontFamily: MONO }}>{props.index}</Text>
        <Text class="text-body font-semibold text-foreground">{props.label}</Text>
        <View class="flex-1" />
        <Text class="text-caption text-faint">{props.note}</Text>
      </View>
      {props.children}
    </View>
  );
}

function ToolChip(props: { name: string; level: string }) {
  const tone = () => LEVEL_TEXT[props.level] ?? "text-foreground";
  return (
    <View class="flex-row items-center gap-1.5 rounded-md border border-border/70 bg-card px-2 py-1">
      <Text class={`text-caption font-semibold ${tone()}`} style={{ fontFamily: MONO }}>{props.level}</Text>
      <Text class="text-caption text-muted-foreground">{props.name}</Text>
    </View>
  );
}

export function trustCwdTestKey(cwd: string): string {
  return cwd.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function ToolTrustRow(props: { item: () => TrustCandidateDto }) {
  const t = props.item;
  const open = () => trustConfirmTool() === t().name;
  const busy = () => trustSaving() === t().name;
  return (
    <View
      testID={`trust-row-${t().name}`}
      class={`gap-3 rounded-2xl border px-4 py-3.5 transition-colors ${t().autoApprove ? "border-signal/35 bg-accent/45" : "border-border/55 bg-secondary/25"}`}
    >
      <View class="flex-row items-center gap-4">
        <View class="min-w-0 flex-1 gap-1">
          <View class="flex-row flex-wrap items-center gap-2">
            <Text class="text-small font-semibold text-foreground">{t().label}</Text>
            <Text class="text-caption text-faint" style={{ fontFamily: MONO }}>{t().name}</Text>
            <If when={t().autoApprove}>
              <View class="rounded-full bg-accent px-2 py-0.5">
                <Text class="text-caption font-medium text-signal-ink">{busy() ? "收回中…" : "免审批中"}</Text>
              </View>
            </If>
          </View>
          <Text class="text-caption leading-snug text-muted-foreground">{t().description}</Text>
        </View>
        <Switch
          testID={`trust-toggle-${t().name}`}
          accessibilityLabel={t().autoApprove ? `收回${t().label}免审批` : `开启${t().label}免审批`}
          checked={t().autoApprove}
          onChange={() => requestTrustToggle(t().name, t().autoApprove)}
          class="shrink-0"
          trackClass="h-[26px] w-[46px] flex-row items-center rounded-full bg-border px-[3px] transition-colors duration-200 checked:bg-primary"
          thumbClass="size-[20px] rounded-full bg-white transition-transform duration-200 checked:translate-x-[20px]"
          thumbStyle={{ boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }}
        />
      </View>

      <If when={open()}>
        <View class="gap-2.5 rounded-xl border border-approval/35 bg-card px-3.5 py-3" testID={`trust-confirm-card-${t().name}`}>
          <Text class="text-small font-semibold text-foreground">确认开启「{t().label}」免审批？</Text>
          <Text class="text-small leading-relaxed text-muted-foreground">{t().warning}</Text>
          <Text class="text-caption leading-relaxed text-faint">
            开启后，正在等这批工具审批的任务也会立即接着跑。每次自动批准都会写进下方执行记录，详情里标注「放权自动批准」。随时可拨回开关收回。
          </Text>
          <View class="flex-row items-center justify-end gap-2 pt-0.5">
            <Button
              testID={`trust-cancel-${t().name}`}
              label="再想想"
              variant="ghost"
              size="sm"
              disabled={busy()}
              onPress={() => cancelTrustConfirm()}
            />
            <Button
              testID={`trust-confirm-${t().name}`}
              label={busy() ? "开启中…" : "确认放权"}
              variant="primary"
              size="sm"
              disabled={trustSaving() !== null}
              onPress={() => void confirmTrustEnable(t().name)}
            />
          </View>
        </View>
      </If>
    </View>
  );
}

function CodeDirTrustCard(props: { item: () => TrustCandidateDto; projects: () => Array<{ name: string; path: string }> }) {
  const t = props.item;
  const expanded = signal(false);
  const cwds = () => t().cwds ?? [];
  const dirList = () => {
    const out: Array<{ name: string; path: string }> = [];
    const seen = new Set<string>();
    for (const p of props.projects()) {
      if (!seen.has(p.path)) {
        seen.add(p.path);
        out.push({ name: p.name, path: p.path });
      }
    }
    for (const cwd of cwds()) {
      if (!seen.has(cwd)) {
        seen.add(cwd);
        out.push({ name: cwd.split("/").filter(Boolean).pop() ?? cwd, path: cwd });
      }
    }
    return out;
  };
  const summary = () => {
    if (cwds().length === 0) return "尚未放权任何项目目录。点右侧「项目目录」勾选要免审批的目录。";
    const names = cwds().map((p) => p.split("/").filter(Boolean).pop() ?? p);
    const shown = names.slice(0, 4).join("、");
    return `已放权目录：${shown}${names.length > 4 ? ` 等 ${names.length} 个` : ""}`;
  };

  return (
    <View
      testID={`trust-row-${t().name}`}
      class={`gap-3 rounded-2xl border px-4 py-3.5 transition-colors ${cwds().length > 0 ? "border-signal/35 bg-accent/45" : "border-border/55 bg-secondary/25"}`}
    >
      <View class="gap-1">
        <View class="flex-row flex-wrap items-center gap-2">
          <Text class="text-small font-semibold text-foreground">{t().label}</Text>
          <Text class="text-caption text-faint" style={{ fontFamily: MONO }}>{t().name}</Text>
          <If when={cwds().length > 0}>
            <View class="rounded-full bg-accent px-2 py-0.5">
              <Text class="text-caption font-medium text-signal-ink">已放权 {cwds().length} 个目录</Text>
            </View>
          </If>
        </View>
        <Text class="text-caption leading-snug text-muted-foreground">
          按项目目录精确放权：只对勾选目录本身生效，子目录与其他目录里的编程任务（Claude Code / Codex / Kimi / DeepSeek）仍然每次问你。
        </Text>
      </View>

      <View class="flex-row items-center gap-3 rounded-xl bg-card/85 px-3.5 py-2.5">
        <Text class={`min-w-0 flex-1 truncate text-caption ${cwds().length > 0 ? "text-signal-ink" : "text-faint"}`}>{summary()}</Text>
        <Button
          testID="trust-code-expand"
          label={expanded() ? "收起目录" : `项目目录（${dirList().length}）`}
          variant="secondary"
          size="xs"
          onPress={() => expanded.set(!expanded())}
        />
      </View>

      <If when={expanded()}>
      <View class="gap-2" testID="trust-code-dirs">
        <Each of={dirList()} key={(d) => d.path}>
          {(d) => {
            const on = () => cwds().includes(d().path);
            const key = () => trustCwdTestKey(d().path);
            const confirmOpen = () => trustConfirmCwd() === d().path;
            const busy = () => trustSaving() === `code_agent:${d().path}`;
            return (
              <View class={`rounded-xl border px-3.5 py-2.5 ${confirmOpen() || on() ? "border-signal/25 bg-card" : "border-border/45 bg-card/80"}`}>
                <View class="flex-row items-center gap-3">
                  <View class="min-w-0 flex-1 gap-0.5">
                    <Text class="text-small font-medium text-foreground">{d().name}</Text>
                    <Text class="truncate text-caption text-faint" style={{ fontFamily: MONO }}>{d().path}</Text>
                  </View>
                  <Switch
                    testID={`trust-cwd-toggle-${key()}`}
                    accessibilityLabel={on() ? `收回 ${d().name} 的编程任务免审批` : `开启 ${d().name} 的编程任务免审批`}
                    checked={on()}
                    onChange={() => requestCodeCwdToggle(d().path, on())}
                    class="shrink-0"
                    trackClass="h-[26px] w-[46px] flex-row items-center rounded-full bg-border px-[3px] transition-colors duration-200 checked:bg-primary"
                    thumbClass="size-[20px] rounded-full bg-white transition-transform duration-200 checked:translate-x-[20px]"
                    thumbStyle={{ boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }}
                  />
                </View>

                <If when={confirmOpen()}>
                  <View class="mt-2.5 gap-2 rounded-lg border border-approval/35 bg-secondary/40 p-3" testID={`trust-cwd-card-${key()}`}>
                    <Text class="text-small font-semibold text-foreground">只对「{d().name}」开启编程任务免审批？</Text>
                    <Text class="text-caption leading-relaxed text-muted-foreground">
                      仅当调用的工作目录精确等于下面这个目录时才自动批准，其他目录与它的子目录仍然逐次问你：
                    </Text>
                    <Text class="text-caption text-signal-ink" style={{ fontFamily: MONO }}>{d().path}</Text>
                    <Text class="text-caption leading-relaxed text-faint">{t().warning}正在等审批的同目录任务也会立即接着跑。</Text>
                    <View class="flex-row items-center justify-end gap-2 pt-0.5">
                      <Button
                        testID={`trust-cwd-cancel-${key()}`}
                        label="再想想"
                        variant="ghost"
                        size="sm"
                        disabled={busy()}
                        onPress={() => cancelTrustConfirm()}
                      />
                      <Button
                        testID={`trust-cwd-confirm-${key()}`}
                        label={busy() ? "开启中…" : "确认放权"}
                        variant="primary"
                        size="sm"
                        disabled={trustSaving() !== null}
                        onPress={() => void confirmCodeCwdEnable(d().path)}
                      />
                    </View>
                  </View>
                </If>
              </View>
            );
          }}
        </Each>
        <If when={dirList().length === 0}>
          <Text class="text-caption text-faint">本机暂未扫到可选的项目目录，稍后再打开准则页刷新。</Text>
        </If>
      </View>
      </If>
    </View>
  );
}

function TrustCandidateRow(props: { item: () => TrustCandidateDto; projects: () => Array<{ name: string; path: string }> }) {
  return (
    <If when={props.item().name === "code_agent"} else={<ToolTrustRow item={props.item} />}>
      <CodeDirTrustCard item={props.item} projects={props.projects} />
    </If>
  );
}

function GatewaySection(props: { policy: () => GatewayPolicyDto | null }) {
  const p = () => props.policy();
  const candidates = () => p()?.trust?.candidates ?? [];
  const enabledCount = () => p()?.trust?.autoApprove.length ?? 0;
  return (
    <SectionCard testID="gov-gateway" index="01" label="工具权限分级" note="默认逐项批准 · 放权需亲手确认">
      <If when={p() !== null}>
        <View class="gap-5">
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
                    <Text class={`w-6 text-caption font-semibold ${LEVEL_TEXT[row()[0]] ?? "text-foreground"}`} style={{ fontFamily: MONO }}>{row()[0]}</Text>
                    <Text class="min-w-0 flex-1 text-small leading-snug text-muted-foreground">{row()[1]}</Text>
                  </View>
                )}
              </Each>
            </View>
          </View>

          <View class="gap-3 border-t border-border/50 pt-4" testID="trust-section">
            <View class="flex-row items-center gap-3">
              <Text class="text-body font-semibold text-foreground">按工具免审批放权</Text>
              <View class="flex-1" />
              <Text class={`text-caption font-medium ${enabledCount() > 0 ? "text-signal-ink" : "text-faint"}`}>
                {enabledCount() > 0 ? `已放权 ${enabledCount()} 项` : "当前全部需要人工批准"}
              </Text>
            </View>
            <Text class="text-caption leading-relaxed text-muted-foreground">
              只有你亲手开启并确认的工具类型才会自动执行；其余工具一律逐次等你批准。放权设置保存在本机，重启服务依然有效。
            </Text>

            <If when={p()?.trust !== undefined}>
              <View class="gap-2.5">
                <Each of={candidates().slice()} key={(c) => c.name}>
                  {(c) => <TrustCandidateRow item={c} projects={() => p()?.trust?.projects ?? []} />}
                </Each>
              </View>
            </If>
            <If when={p()?.trust === undefined}>
              <Text class="text-small text-faint">当前连接的 superdesk 还没有放权接口，重启升级到最新后端后即可在这里逐项放权。</Text>
            </If>

            <If when={governanceError() !== null}>
              <Text testID="trust-error" class="text-small text-destructive">{governanceError() ?? ""}</Text>
            </If>
          </View>
        </View>
      </If>
      <If when={p() === null}>
        <Text class="text-small text-faint">正在读取权限配置；若一直空白，请确认 superdesk 已升级到当前版本。</Text>
      </If>
    </SectionCard>
  );
}

const ORIGIN_LABEL: Record<string, string> = {
  user: "你定的",
  tool: "工具产生",
  web: "外部读取",
  inferred: "推断",
};

function safeTestIdKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function MemorySection(props: { data: () => MemoryDto | null }) {
  const entries = () => (props.data()?.entries ?? []).filter((e) => !e.revoked);
  return (
    <SectionCard testID="gov-memory" index="02" label="长期规矩与记忆" note="落盘保存 · 撤销立即生效">
      <If when={entries().length > 0}>
        <View class="gap-1.5">
          <Each of={entries().slice()} key={(e) => e.key}>
            {(e) => (
              <View class="flex-row items-center gap-3 rounded-xl bg-secondary/35 px-3 py-2.5">
                <Text class="w-10 shrink-0 text-caption font-medium text-signal-ink">{TIER_LABEL[e().tier] ?? e().tier}</Text>
                <View class="min-w-0 flex-1 gap-0.5">
                  <Text class="text-small font-medium leading-snug text-foreground">{e().value}</Text>
                  <Text class="truncate text-caption text-faint">
                    {e().key.startsWith("rule:") ? "长期规矩 · 每次开工都会带给对应专员" : `${ORIGIN_LABEL[e().origin] ?? e().origin} · ${e().source}`}
                  </Text>
                </View>
                <BaseButton
                  testID={`memory-revoke-${safeTestIdKey(e().key)}`}
                  accessibilityLabel={`撤销 ${e().value}`}
                  onPress={() => void revokeMemoryEntry(e().key)}
                  class="h-7 shrink-0 flex-row items-center rounded-lg border border-border/70 bg-card px-2.5 transition-colors hover:border-destructive/40"
                >
                  <Text class="text-caption font-medium text-muted-foreground">{memoryRevoking() === e().key ? "撤销中" : "撤销"}</Text>
                </BaseButton>
              </View>
            )}
          </Each>
        </View>
        <Text class="mt-3 text-caption leading-relaxed text-faint">
          长期规矩和专员档案里的是同一份真值：点「撤销」会同步从专员身上移除、停止注入，并记进下方执行记录。
        </Text>
      </If>
      <If when={entries().length === 0}>
        <Text class="text-small text-faint">还没有长期规矩。说一句「以后……」就会记在这里，并真正写进专员每次开工的要求。</Text>
      </If>
      <If when={governanceError() !== null}>
        <Text testID="gov-error" class="mt-2 text-small text-destructive">{governanceError() ?? ""}</Text>
      </If>
    </SectionCard>
  );
}

function AuditSection(props: { data: () => AuditDto | null }) {
  const events = () => (props.data()?.events ?? []).slice().reverse();
  return (
    <SectionCard testID="gov-audit" index="03" label="执行记录" note="只增不改 · 重启后仍保留">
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
        <Text class="text-small text-faint">还没有执行记录。派活、批准、拒绝和网关判定都会记在这里。</Text>
      </If>
    </SectionCard>
  );
}

const CODER_FIELD =
  "h-9 w-full rounded-xl border border-border/70 bg-secondary/45 px-3 text-small text-foreground transition-colors duration-200 placeholder:text-faint focus:border-signal/40 focus:bg-card";

const ENGINE_FALLBACK: Array<{ id: string; label: string; kind: "cli" | "api" }> = [
  { id: "claude", label: "Claude Code", kind: "cli" },
  { id: "codex", label: "Codex", kind: "cli" },
  { id: "kimi", label: "Kimi Code", kind: "api" },
  { id: "deepseek", label: "DeepSeek", kind: "api" },
];

function CoderEnginesCard() {
  const rows = () => {
    const list = coders();
    return ENGINE_FALLBACK.map((fb) => {
      const found = list.find((c) => c.id === fb.id);
      return { id: fb.id, label: found?.label ?? fb.label, kind: found?.kind ?? fb.kind, model: found?.model ?? null, ready: found?.ready ?? false, note: found?.note ?? null };
    });
  };
  const credFor = (id: string) => {
    if (id !== "kimi" && id !== "deepseek") return null;
    return coderCredentials()?.[id] ?? null;
  };

  return (
    <View class="rounded-[22px] border border-border/50 bg-card p-5" style={{ boxShadow: SHADOW_CARD }} testID="coder-engines-card">
      <View class="mb-3 flex-row items-baseline gap-2.5 border-b border-border/60 pb-3">
        <Text class="text-body font-semibold text-foreground">编程引擎</Text>
        <View class="flex-1" />
        <Text class="text-caption text-faint">任一引擎就绪即可派活 · 点名哪个就用哪个</Text>
      </View>
      <View class="gap-2.5">
        <Each of={rows()} key={(r) => r.id}>
          {(r) => {
            const cred = () => credFor(r().id);
            const isApi = () => r().kind === "api";
            return (
              <View class="gap-2 rounded-2xl border border-border/60 px-4 py-3" testID={`coder-row-${r().id}`}>
                <View class="flex-row items-center gap-2.5">
                  <View class={`size-2 shrink-0 rounded-full ${r().ready ? "bg-done" : "bg-border"}`} />
                  <Text class="text-small font-semibold text-foreground">{r().label}</Text>
                  <View class="rounded-md bg-secondary/80 px-1.5 py-0.5">
                    <Text class="text-caption text-muted-foreground">{isApi() ? "内置 Agent" : "本机 CLI"}</Text>
                  </View>
                  {r().model ? (
                    <Text class="text-caption text-faint" style={{ fontFamily: MONO }}>{r().model}</Text>
                  ) : null}
                  <View class="flex-1" />
                  {r().ready ? <Text class="text-caption font-medium text-done">已就绪</Text> : null}
                  {isApi() ? (
                    <Button
                      testID={`coder-key-open-${r().id}`}
                      label={cred()?.source === "saved" ? "更换密钥" : "配置密钥"}
                      variant="secondary"
                      size="sm"
                      onPress={() => openCoderKeyDialog(r().id as "deepseek" | "kimi")}
                    />
                  ) : null}
                  {cred()?.source === "saved" ? (
                    <Button
                      testID={`coder-key-clear-${r().id}`}
                      label={coderKeyClearing() === r().id ? "清除中…" : "清除"}
                      variant="ghost"
                      size="sm"
                      disabled={coderKeyClearing() !== null}
                      onPress={() => void removeCoderKey(r().id as "deepseek" | "kimi")}
                    />
                  ) : null}
                </View>
                <Text class="pl-[18px] text-caption leading-relaxed text-muted-foreground">
                  {cred()?.source === "saved"
                    ? `本机已存密钥 ${cred()?.preview ?? ""} · 对所有指定该引擎的编程任务立即生效`
                    : cred()?.source === "env"
                      ? `使用环境变量密钥 ${cred()?.preview ?? ""} · 保存界面密钥可覆盖，清除后自动回退`
                      : r().ready
                        ? "本机已安装并登录，直接调用你的订阅额度"
                        : r().note ?? (isApi() ? "未配置 API Key，点右侧「配置密钥」即可启用（无需安装 CLI）" : "未就绪")}
                </Text>
              </View>
            );
          }}
        </Each>
      </View>
      <If when={coderKeyError() !== null && coderKeyDialogEngine() === null}>
        <Text testID="coder-key-card-error" class="mt-3 text-small text-destructive">{coderKeyError() ?? ""}</Text>
      </If>
    </View>
  );
}

function CoderKeyDialog() {
  const engine = () => coderKeyDialogEngine();
  const isDeepSeek = () => engine() === "deepseek";
  const title = () => (isDeepSeek() ? "配置 DeepSeek 密钥" : "配置 Kimi Code 密钥");
  const cred = () => {
    const e = engine();
    return e ? coderCredentials()?.[e] ?? null : null;
  };
  return (
    <Dialog
      open={engine() !== null}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closeCoderKeyDialog();
      }}
      backdropClass="bg-black/30"
      accessibilityLabel="配置编程引擎密钥"
      class="relative m-auto w-[480px] max-w-[94%]"
    >
      <View class="w-full gap-4 rounded-[26px] border border-border/60 bg-popover p-6" style={{ boxShadow: SHADOW_FLOAT }}>
        <View class="gap-1.5 pe-4">
          <Text class="text-title font-semibold tracking-[-0.02em] text-popover-foreground">{title()}</Text>
          <Text class="text-small leading-relaxed text-muted-foreground">
            密钥只保存在本机 coder-keys.json（0600 权限），界面和接口只回显尾号，保存后立即生效、不用重启后端。
          </Text>
        </View>
        <If when={cred()?.source === "saved"}>
          <View class="rounded-xl bg-secondary/60 px-3 py-2">
            <Text class="text-caption text-muted-foreground">当前已保存密钥 {cred()?.preview ?? ""}；密钥框留空点保存可只改模型或接口地址。</Text>
          </View>
        </If>
        <If when={cred()?.source === "env"}>
          <View class="rounded-xl bg-secondary/60 px-3 py-2">
            <Text class="text-caption text-muted-foreground">当前环境变量已提供密钥（{cred()?.preview ?? ""}）。在这里保存会优先使用界面保存的密钥，清除后自动回退环境变量。</Text>
          </View>
        </If>
        <View class="gap-1.5">
          <Text class="text-small font-medium text-foreground">API Key</Text>
          <Input
            testID="coder-key-input"
            masked
            value={coderKeyInput()}
            onChange={({ value }) => coderKeyInput.set(value)}
            onSubmit={() => void submitCoderKey()}
            submitBehavior="submit"
            placeholder={cred()?.source === "saved" ? "留空沿用已存密钥" : "粘贴 sk-… 密钥"}
            autoComplete="off"
            class={CODER_FIELD}
          />
        </View>
        <View class="flex-row gap-3">
          <View class="flex-1 gap-1.5">
            <Text class="text-small font-medium text-foreground">模型</Text>
            <Input
              testID="coder-key-model"
              value={coderKeyModel()}
              onChange={({ value }) => coderKeyModel.set(value)}
              placeholder={isDeepSeek() ? "deepseek-chat" : "kimi-k2.5"}
              autoComplete="off"
              class={CODER_FIELD}
            />
          </View>
          <View class="flex-[1.4] gap-1.5">
            <Text class="text-small font-medium text-foreground">接口地址（可选）</Text>
            <Input
              testID="coder-key-baseurl"
              value={coderKeyBaseUrl()}
              onChange={({ value }) => coderKeyBaseUrl.set(value)}
              placeholder={isDeepSeek() ? "https://api.deepseek.com" : "默认 Anthropic 兼容地址"}
              autoComplete="off"
              class={CODER_FIELD}
            />
          </View>
        </View>
        <If when={coderKeyError() !== null}>
          <Text testID="coder-key-error" class="text-small text-destructive">{coderKeyError() ?? ""}</Text>
        </If>
        <View class="flex-row items-center justify-end gap-2 pt-1">
          <Button testID="coder-key-cancel" label="取消" variant="ghost" size="sm" disabled={coderKeySaving()} onPress={closeCoderKeyDialog} />
          <Button
            testID="coder-key-save"
            label={coderKeySaving() ? "保存中…" : "保存并启用"}
            variant="primary"
            size="sm"
            disabled={coderKeySaving()}
            onPress={() => void submitCoderKey()}
          />
        </View>
      </View>
    </Dialog>
  );
}

export function GovernancePanel() {
  effect(() => {
    void refreshGovernance();
    void refreshCodersNow();
  });
  return (
    <Scroll class="min-h-0 flex-1 bg-transparent" testID="governance-scroll">
      <View class="mx-auto w-full max-w-[880px] gap-4 px-8 pb-14 pt-5">
        <View class="mb-2 gap-2">
          <Text class="text-caption text-faint">准则 · 权限与记录</Text>
          <Text class="text-hero font-semibold tracking-[-0.03em] text-foreground">准则与边界</Text>
          <Text class="text-body leading-relaxed text-muted-foreground">
            哪些操作可以直接跑、哪些必须你点头，你定下的长期规矩，以及每一次派活和拍板的真实记录。
          </Text>
        </View>
        <CoderEnginesCard />
        <GatewaySection policy={gatewayPolicy} />
        <MemorySection data={memoryData} />
        <AuditSection data={auditData} />
      </View>
      <CoderKeyDialog />
    </Scroll>
  );
}
