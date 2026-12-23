import { Clipboard, Notifications, Scroll, Text, View, effect, openUrl, signal } from "nsh";
import { Button as BaseButton, Dialog, Input, Switch } from "nsh/base";
import { API_BASE, API_KEY, DEFAULT_API_BASE, isValidApiBase, probeBackend, setApiBase, setApiKey } from "./api";
import {
  remoteNotify,
  remoteNotifyDirty,
  remoteNotifyError,
  remoteNotifySaving,
  remotePushTestOk,
  remotePushTestResult,
  remotePushTesting,
  saveRemoteNotify,
  setRemoteDraft,
  testRemotePush,
  toggleRemoteNotifyEnabled,
} from "./remote-push";
import { SHADOW_CARD, SHADOW_FLOAT } from "../ui/atmosphere";
import { Button, IconButton } from "../ui/button";
import { Icon, type IconName } from "../ui/icon";
import { Kbd } from "../ui/kbd";
import { MONO } from "../ui/type";
import { riseIn } from "../ui/motion";
import {
  sendTestNotification,
  settingsHydrated,
  type TestNotificationResult,
} from "./store";
import {
  closeCoderKeyDialog,
  closeSettings,
  coderCredentials,
  coderKeyBaseUrl,
  coderKeyDialogEngine,
  coderKeyError,
  coderKeyInput,
  coderKeyModel,
  coderKeySaving,
  coderKeyClearing,
  coders,
  codeCwd,
  codeDefaultsError,
  codeDefaultsSaving,
  codeEngine,
  codeMode,
  codeSummaryLabel,
  connection,
  notificationPrefs,
  notificationPrefsError,
  notificationPrefsSaving,
  openGovernance,
  openCoderKeyDialog,
  projectOptions,
  refresh,
  resetRefreshCaches,
  removeCoderKey,
  resetCodeDefaults,
  setCodeCwd,
  setCodeEngine,
  setCodeMode,
  setNotificationEnabled,
  setNotificationScope,
  settingsOpen,
  settingsTab,
  submitCoderKey,
} from "./store";

/**
 * 设置弹窗（macOS 系统设置式双栏面板）：
 * 左侧导航（编程引擎 / 通用），右侧分组卡片。
 * 把原先塞在派活框里的引擎/模式/目录面板与准则页的密钥卡收拢到这里；
 * 密钥配置用面板内下钻页而不是叠一层 Dialog，层级干净。
 */

const FIELD =
  "h-9 w-full rounded-xl border border-border/70 bg-background/70 px-3 text-small text-foreground transition-colors duration-200 placeholder:text-faint focus:border-signal/40 focus:bg-card";

const ENGINES: { id: string; label: string }[] = [
  { id: "auto", label: "自动" },
  { id: "claude", label: "Claude" },
  { id: "codex", label: "Codex" },
  { id: "kimi", label: "Kimi" },
  { id: "deepseek", label: "DeepSeek" },
];

const ENGINE_FALLBACK: Array<{ id: string; label: string; kind: "cli" | "api" }> = [
  { id: "claude", label: "Claude Code", kind: "cli" },
  { id: "codex", label: "Codex", kind: "cli" },
  { id: "kimi", label: "Kimi Code", kind: "api" },
  { id: "deepseek", label: "DeepSeek", kind: "api" },
];

function NavItem(props: { id: "code" | "general"; label: string; icon: IconName; tileClass: string; iconTint: string }) {
  const on = () => settingsTab() === props.id;
  return (
    <BaseButton
      testID={`settings-tab-${props.id}`}
      onPress={() => settingsTab.set(props.id)}
      class={`h-10 w-full flex-row items-center gap-2.5 rounded-xl px-2.5 transition-all duration-150 ${
        on() ? "bg-card shadow-[0_1px_3px_rgba(22,28,25,0.07)]" : "hover:bg-foreground/[0.04]"
      }`}
    >
      <View class={`size-7 shrink-0 items-center justify-center rounded-lg ${props.tileClass}`}>
        <Icon name={props.icon} class={`size-4 ${props.iconTint}`} />
      </View>
      <Text class={`text-small ${on() ? "font-semibold text-foreground" : "font-medium text-muted-foreground"}`}>
        {props.label}
      </Text>
    </BaseButton>
  );
}

function ChoiceChip(props: { testID: string; label: string; on: boolean; onPress: () => void }) {
  return (
    <BaseButton
      testID={props.testID}
      onPress={props.onPress}
      class={`h-7 shrink-0 flex-row items-center rounded-lg border px-3 transition-colors duration-150 ${
        props.on
          ? "border-primary bg-primary"
          : "border-border/60 bg-background/70 hover:bg-secondary"
      }`}
    >
      <Text class={`text-small font-medium ${props.on ? "text-primary-foreground" : "text-muted-foreground"}`}>
        {props.label}
      </Text>
    </BaseButton>
  );
}

function CodeDefaultsCard() {
  const selectedCwdPath = () => projectOptions().find((p) => p.path === codeCwd())?.path ?? codeCwd();
  return (
    <View
      testID="code-options-panel"
      class="gap-4 rounded-[20px] border border-border/60 bg-card p-5"
      style={{ boxShadow: SHADOW_CARD }}
    >
      <View class="flex-row items-center gap-3 border-b border-border/60 pb-3.5">
        <View class="min-w-0 flex-1 gap-0.5">
          <Text class="text-body font-semibold text-foreground">默认编程参数</Text>
          <Text class="text-caption text-muted-foreground">自动保存，重开 App 沿用；小助仍按任务内容与放权规则执行</Text>
        </View>
        <Text class={`shrink-0 text-caption ${codeDefaultsError() !== null ? "font-medium text-destructive" : "text-faint"}`}>
          {codeDefaultsSaving() ? "保存中…" : codeDefaultsError() !== null ? "保存失败" : settingsHydrated() ? "已自动保存" : "读取中…"}
        </Text>
        <If when={codeSummaryLabel() !== null}>
          <BaseButton
            testID="code-reset-defaults"
            onPress={resetCodeDefaults}
            class="h-7 shrink-0 rounded-lg px-2.5 transition-colors hover:bg-secondary"
          >
            <Text class="text-caption font-medium text-muted-foreground">恢复默认</Text>
          </BaseButton>
        </If>
      </View>

      <View class="flex-row flex-wrap items-center gap-2">
        <Text class="w-[72px] shrink-0 text-small font-medium text-foreground">默认引擎</Text>
        <Each of={ENGINES} key={(e) => e.id}>
          {(e) => (
            <ChoiceChip
              testID={`code-engine-${e().id}`}
              label={e().label}
              on={codeEngine() === e().id}
              onPress={() => setCodeEngine(e().id)}
            />
          )}
        </Each>
      </View>

      <View class="flex-row flex-wrap items-center gap-2">
        <Text class="w-[72px] shrink-0 text-small font-medium text-foreground">默认模式</Text>
        <ChoiceChip testID="code-mode-edit" label="直接改" on={codeMode() === "edit"} onPress={() => setCodeMode("edit")} />
        <ChoiceChip testID="code-mode-plan" label="只读方案" on={codeMode() === "plan"} onPress={() => setCodeMode("plan")} />
        <Text class="text-caption text-faint">只读方案只给分析建议，不改文件</Text>
      </View>

      <View class="gap-2.5 border-t border-border/50 pt-3.5">
        <View class="flex-row flex-wrap items-center gap-2">
          <Text class="w-[72px] shrink-0 text-small font-medium text-foreground">默认目录</Text>
          <ChoiceChip testID="code-cwd-auto" label="自动选目录" on={codeCwd() === ""} onPress={() => setCodeCwd("")} />
          <Each of={projectOptions().slice(0, 12)} key={(p) => p.path}>
            {(p, i) => (
              <ChoiceChip
                testID={`code-cwd-${i()}`}
                label={p().name}
                on={codeCwd() === p().path}
                onPress={() => setCodeCwd(p().path)}
              />
            )}
          </Each>
        </View>
        <If when={codeDefaultsError() !== null}>
          <Text testID="code-defaults-error" class="text-caption text-destructive">{codeDefaultsError() ?? ""}</Text>
        </If>
        <If when={codeCwd() !== ""}>
          <Text class="pl-[80px] truncate text-caption text-faint" style={{ fontFamily: MONO }}>
            {selectedCwdPath()}
          </Text>
        </If>
      </View>
    </View>
  );
}

function EngineList() {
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
  const readyCount = () => rows().filter((r) => r.ready).length;

  return (
    <View class="gap-3 rounded-[20px] border border-border/60 bg-card p-5" style={{ boxShadow: SHADOW_CARD }} testID="coder-engines-card">
      <View class="flex-row items-baseline gap-2.5">
        <Text class="text-body font-semibold text-foreground">引擎与密钥</Text>
        <Text class="text-caption text-faint">{`${readyCount()} 个就绪`}</Text>
        <View class="flex-1" />
        <Text class="text-caption text-muted-foreground">CLI 走本机订阅 · API 用密钥即时启用</Text>
      </View>
      <View class="gap-2.5">
        <Each of={rows()} key={(r) => r.id}>
          {(r) => {
            const cred = () => credFor(r().id);
            const isApi = () => r().kind === "api";
            return (
              <View class="gap-2 rounded-2xl border border-border/60 bg-background/40 px-4 py-3" testID={`coder-row-${r().id}`}>
                <View class="flex-row items-center gap-2.5">
                  <View class={`size-2 shrink-0 rounded-full ${r().ready ? "bg-done" : "bg-border"}`} />
                  <Text class="text-small font-semibold text-foreground">{r().label}</Text>
                  <View class="rounded-md bg-secondary/80 px-1.5 py-0.5">
                    <Text class="text-caption text-muted-foreground">{isApi() ? "内置 Agent" : "本机 CLI"}</Text>
                  </View>
                  <If when={r().model !== null}>
                    <Text class="text-caption text-faint" style={{ fontFamily: MONO }}>{r().model ?? ""}</Text>
                  </If>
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
        <Text testID="coder-key-card-error" class="text-small text-destructive">{coderKeyError() ?? ""}</Text>
      </If>
    </View>
  );
}

function KeyEditor() {
  const engine = () => coderKeyDialogEngine();
  const isDeepSeek = () => engine() === "deepseek";
  const title = () => (isDeepSeek() ? "配置 DeepSeek 密钥" : "配置 Kimi Code 密钥");
  const cred = () => {
    const e = engine();
    return e ? coderCredentials()?.[e] ?? null : null;
  };
  return (
    <View class="w-full gap-4 rounded-[20px] border border-border/60 bg-card p-5" style={{ boxShadow: SHADOW_CARD }}>
      <View class="gap-2">
        <BaseButton
          testID="coder-key-back"
          onPress={closeCoderKeyDialog}
          class="h-7 self-start flex-row items-center gap-1 rounded-lg px-2 transition-colors hover:bg-secondary"
        >
          <Icon name="breeze-chevron-left" class="size-3.5 tint-muted-foreground" />
          <Text class="text-caption font-medium text-muted-foreground">返回引擎设置</Text>
        </BaseButton>
        <Text class="text-title font-semibold tracking-[-0.02em] text-foreground">{title()}</Text>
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
          class={FIELD}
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
            class={FIELD}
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
            class={FIELD}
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
  );
}

function CodeTab() {
  return (
    <View class="gap-4 px-6 py-5">
      <If when={coderKeyDialogEngine() === null} else={<KeyEditor />}>
        <CodeDefaultsCard />
        <EngineList />
      </If>
    </View>
  );
}

const SHORTCUTS: Array<{ label: string; keys: string }> = [
  { label: "快捷派活", keys: "⇧⌘Space" },
  { label: "命令面板", keys: "⌘K" },
  { label: "打开设置", keys: "⌘," },
  { label: "聚焦派活框", keys: "⇧⌘K" },
  { label: "搜索任务", keys: "⌘F" },
  { label: "筛选全部 / 待批 / 进行 / 结束", keys: "⌘1–4" },
  { label: "批准当前任务", keys: "⌘↵" },
  { label: "拒绝当前任务", keys: "⌘⌫" },
];

function GeneralTab() {
  const notifPerm = signal("unknown");
  const syncing = signal(false);
  const testState = signal<"" | "sending" | TestNotificationResult>("");
  const apiBaseDraft = signal(API_BASE);
  const apiBaseSaving = signal(false);
  const apiBaseMsg = signal<string | null>(null);
  const apiBaseMsgOk = signal(false);
  const currentBase = signal(API_BASE);
  const apiKeyDraft = signal(API_KEY);
  const apiKeySaving = signal(false);
  const apiKeyMsg = signal<string | null>(null);
  const apiKeyMsgOk = signal(false);

  const applyApiBase = async (value: string | null) => {
    if (apiBaseSaving()) return;
    if (value !== null && !isValidApiBase(value)) {
      apiBaseMsgOk.set(false);
      apiBaseMsg.set("接口地址格式不对：请填 http:// 或 https:// 开头的完整地址，例如 http://192.168.1.20:8788");
      return;
    }
    apiBaseSaving.set(true);
    apiBaseMsg.set(null);
    try {
      const target = value === null ? DEFAULT_API_BASE : value.trim().replace(/\/+$/, "");
      const probe = await probeBackend(target, API_KEY.trim());
      // 非默认地址必须先真实探测通过才写入 Storage 和 API_BASE；失败保持当前连接不变
      if (!probe.ok && value !== null) {
        apiBaseMsgOk.set(false);
        apiBaseMsg.set(`未保存（探测未通过）：${probe.error ?? "目标服务不可达"}`);
        return;
      }
      await setApiBase(value);
      currentBase.set(API_BASE);
      apiBaseDraft.set(API_BASE);
      resetRefreshCaches();
      await refresh();
      apiBaseMsgOk.set(probe.ok);
      if (value === null) {
        apiBaseMsg.set(
          probe.ok
            ? "已恢复默认本机地址并立即重连。"
            : `已恢复默认本机地址，但默认服务暂未响应：${probe.error ?? "请点「重新连接」重试"}`,
        );
      } else {
        apiBaseMsg.set(`已验证连通并记住新地址：${API_BASE}`);
      }
    } catch (e) {
      apiBaseMsgOk.set(false);
      apiBaseMsg.set(e instanceof Error ? e.message : "保存接口地址失败");
    } finally {
      apiBaseSaving.set(false);
    }
  };

  const applyApiKey = async (clear = false) => {
    if (apiKeySaving()) return;
    const next = clear ? "" : apiKeyDraft().trim();
    apiKeySaving.set(true);
    apiKeyMsg.set(null);
    try {
      if (clear) {
        // 清除本地密钥始终允许（避免服务端仍要求密钥时把用户锁死在本页），清除后如实反馈连接状态
        await setApiKey(null);
        apiKeyDraft.set("");
        resetRefreshCaches();
        await refresh();
        apiKeyMsgOk.set(connection() === "online");
        apiKeyMsg.set(
          connection() === "online"
            ? "已清除访问密钥，恢复本机免密钥直连。"
            : "已清除本机访问密钥；当前服务仍要求密钥，请重新填写有效密钥。",
        );
        return;
      }
      const probe = await probeBackend(API_BASE, next);
      if (!probe.ok) {
        apiKeyMsgOk.set(false);
        apiKeyMsg.set(`未保存密钥（验证未通过）：${probe.error ?? "连接失败"}`);
        return;
      }
      await setApiKey(next || null);
      apiKeyDraft.set(next);
      resetRefreshCaches();
      await refresh();
      apiKeyMsgOk.set(true);
      apiKeyMsg.set("访问密钥已验证并保存，后续请求会自动携带 x-api-key。");
    } catch (e) {
      apiKeyMsgOk.set(false);
      apiKeyMsg.set(e instanceof Error ? e.message : "保存访问密钥失败");
    } finally {
      apiKeySaving.set(false);
    }
  };

  const copyLanAddress = () => {
    void Clipboard.writeText("http://migordeMac-Mini.local:8788").then(
      () => {
        apiBaseMsgOk.set(true);
        apiBaseMsg.set("已复制 Bonjour 直连地址：http://migordeMac-Mini.local:8788");
      },
      () => {
        apiBaseMsgOk.set(false);
        apiBaseMsg.set("复制到剪贴板失败，可手动填入：http://migordeMac-Mini.local:8788");
      },
    );
  };

  const testFeedback = () => {
    switch (testState()) {
      case "sending":
        return "正在发送测试横幅…";
      case "sent":
        return "已发出测试横幅，请留意屏幕右上角（若被专注模式收纳，可在系统通知中心查看）。";
      case "denied":
        return "系统通知权限未开启，测试横幅发不出来；点右侧按钮开启后再试。";
      case "unsupported":
        return "当前运行环境不支持系统横幅通知。";
      case "failed":
        return "测试横幅发送失败，请确认应用已签名安装后重试。";
      default:
        return "";
    }
  };

  const refreshNotif = async () => {
    try {
      notifPerm.set(await Notifications.permission());
    } catch {
      notifPerm.set("unsupported");
    }
  };
  effect(() => {
    if (settingsOpen()) void refreshNotif();
  });

  const statusText = () =>
    connection() === "online" ? "已连接" : connection() === "offline" ? "未连接" : "连接中…";
  const permLabel = () => {
    switch (notifPerm()) {
      case "granted":
        return "已授权";
      case "denied":
        return "已在系统设置关闭";
      case "default":
        return "尚未决定";
      case "unsupported":
        return "当前环境不支持系统通知";
      default:
        return "读取中…";
    }
  };

  return (
    <View class="gap-3.5 px-6 py-4">
      <View class="gap-2.5 rounded-[20px] border border-border/60 bg-card p-4" style={{ boxShadow: SHADOW_CARD }}>
        <Text class="text-body font-semibold text-foreground">服务连接</Text>
        <View class="flex-row items-center gap-2.5 border-b border-border/50 pb-2.5">
          <Text class="w-24 text-small text-muted-foreground">本地服务</Text>
          <View class={`size-2 rounded-full ${connection() === "online" ? "bg-done" : connection() === "offline" ? "bg-failed" : "bg-faint"}`} />
          <Text class="text-small font-medium text-foreground">{statusText()}</Text>
          <View class="flex-1" />
          <Button
            testID="settings-reconnect"
            label={syncing() ? "重连中…" : "重新连接"}
            variant="secondary"
            size="sm"
            disabled={syncing()}
            onPress={() => {
              syncing.set(true);
              void refresh().finally(() => syncing.set(false));
            }}
          />
        </View>
        <View class="flex-row items-center gap-2.5">
          <Text class="w-24 shrink-0 text-small text-muted-foreground">接口地址</Text>
          <Text testID="settings-api-base" class="min-w-0 flex-1 truncate text-caption text-muted-foreground" style={{ fontFamily: MONO }}>
            {currentBase()}
          </Text>
        </View>
        <View class="gap-1.5 rounded-xl bg-background/50 px-3 py-2">
          <View class="flex-row items-center gap-2">
            <View class="min-w-0 flex-1">
              <Input
                testID="settings-api-base-input"
                value={apiBaseDraft()}
                onChange={({ value }) => apiBaseDraft.set(value)}
                placeholder="http://127.0.0.1:8788 或局域网 IP"
                class={FIELD}
              />
            </View>
            <View class="shrink-0 flex-row items-center gap-1.5">
              <Button
                testID="settings-api-base-save"
                label={apiBaseSaving() ? "连接中…" : "保存并重连"}
                size="sm"
                disabled={apiBaseSaving()}
                onPress={() => void applyApiBase(apiBaseDraft())}
              />
              <Button
                testID="settings-api-base-reset"
                label="恢复默认"
                variant="ghost"
                size="sm"
                disabled={apiBaseSaving()}
                onPress={() => void applyApiBase(null)}
              />
            </View>
          </View>
          <Text class={`text-caption leading-snug ${apiBaseMsg() !== null && !apiBaseMsgOk() ? "text-destructive" : "text-faint"}`}>
            {apiBaseMsg() ?? "保存前会先真实探测目标服务，连不上不会写入配置；手机/局域网连接需配合下方访问密钥。"}
          </Text>
          <View class="flex-row items-center gap-2 pt-0.5">
            <Text class="text-caption text-faint">Bonjour 直连：</Text>
            <Text testID="settings-lan-hint" class="min-w-0 flex-1 truncate text-caption text-muted-foreground" style={{ fontFamily: MONO }}>
              {`http://migordeMac-Mini.local:8788`}
            </Text>
            <Button
              testID="settings-lan-fill"
              label="填入地址"
              variant="ghost"
              size="sm"
              onPress={() => apiBaseDraft.set("http://migordeMac-Mini.local:8788")}
            />
            <Button
              testID="settings-lan-copy"
              label="复制"
              variant="ghost"
              size="sm"
              onPress={copyLanAddress}
            />
          </View>
        </View>
        <View class="gap-1.5 rounded-xl bg-background/50 px-3 py-2">
          <View class="flex-row items-center gap-2">
            <Text class="w-24 shrink-0 text-small text-muted-foreground">访问密钥</Text>
            <View class="min-w-0 flex-1">
              <Input
                testID="settings-api-key-input"
                value={apiKeyDraft()}
                onChange={({ value }) => apiKeyDraft.set(value)}
                placeholder="可选：后端配置 API_KEY 后在此填写"
                autoComplete="off"
                class={FIELD}
              />
            </View>
            <View class="shrink-0 flex-row items-center gap-1.5">
              <Button
                testID="settings-api-key-save"
                label={apiKeySaving() ? "验证中…" : "验证并保存"}
                size="sm"
                variant="secondary"
                disabled={apiKeySaving()}
                onPress={() => void applyApiKey(false)}
              />
              <Button
                testID="settings-api-key-clear"
                label="清除"
                variant="ghost"
                size="sm"
                disabled={apiKeySaving()}
                onPress={() => void applyApiKey(true)}
              />
            </View>
          </View>
          <Text class={`text-caption leading-snug ${apiKeyMsg() !== null && !apiKeyMsgOk() ? "text-destructive" : "text-faint"}`}>
            {apiKeyMsg() ?? "手机/局域网连接前提：在 ~/.superdesk/env.sh 设 SUPERDESK_HOST=0.0.0.0 与 API_KEY=<随机密钥>，执行 service.sh restart 后在此填同一密钥。"}
          </Text>
        </View>
        <View class="flex-row items-center border-t border-border/50 pt-2.5">
          <Text class="min-w-0 flex-1 text-caption text-muted-foreground">审批放权、长期规矩与执行记录仍在「准则」里管理</Text>
          <Button
            testID="settings-open-governance"
            label="打开准则"
            variant="ghost"
            size="sm"
            onPress={() => {
              closeSettings();
              openGovernance();
            }}
          />
        </View>
      </View>

      <View class="gap-3 rounded-[20px] border border-border/60 bg-card p-4" style={{ boxShadow: SHADOW_CARD }} testID="settings-notif-card">
        <View class="flex-row items-center gap-3">
          <View class="min-w-0 flex-1 gap-0.5">
            <Text class="text-body font-semibold text-foreground">系统通知</Text>
            <Text class="text-caption text-muted-foreground">横幅提醒偏好自动保存，重开 App 沿用</Text>
          </View>
          <Text class={`text-caption ${notificationPrefsError() !== null ? "font-medium text-destructive" : "text-faint"}`}>
            {notificationPrefsSaving() ? "保存中…" : notificationPrefsError() !== null ? "保存失败" : settingsHydrated() ? "已自动保存" : "读取中…"}
          </Text>
        </View>

        <View class="flex-row items-center gap-3 rounded-xl bg-background/50 px-3 py-2.5">
          <View class="min-w-0 flex-1 gap-0.5">
            <Text class="text-small font-medium text-foreground">应用内桌面横幅</Text>
            <Text class="text-caption text-muted-foreground">关闭后不再弹横幅，不影响任务执行与图标待批角标</Text>
          </View>
          <Switch
            testID="settings-notif-enabled"
            accessibilityLabel="应用内桌面横幅开关"
            checked={notificationPrefs().enabled}
            onChange={() => setNotificationEnabled(!notificationPrefs().enabled)}
            class="shrink-0"
            trackClass="h-[26px] w-[46px] flex-row items-center rounded-full bg-border px-[3px] transition-colors duration-200 checked:bg-primary"
            thumbClass="size-[20px] rounded-full bg-white transition-transform duration-200 checked:translate-x-[20px]"
            thumbStyle={{ boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }}
          />
        </View>

        <View class={`gap-2 px-1 ${notificationPrefs().enabled ? "" : "opacity-45"}`}>
          <Text class="text-small font-medium text-foreground">提醒范围</Text>
          <View class="flex-row flex-wrap items-center gap-2">
            <ChoiceChip testID="notif-scope-all" label="待批准与完成" on={notificationPrefs().scope === "all"} onPress={() => setNotificationScope("all")} />
            <ChoiceChip testID="notif-scope-approval" label="仅待批准" on={notificationPrefs().scope === "approval"} onPress={() => setNotificationScope("approval")} />
            <ChoiceChip testID="notif-scope-attention" label="待批准与失败" on={notificationPrefs().scope === "attention"} onPress={() => setNotificationScope("attention")} />
          </View>
        </View>

        <View class="flex-row items-center gap-2 border-t border-border/50 pt-2.5">
          <Text class="min-w-0 flex-1 text-caption text-muted-foreground">macOS 系统权限：{permLabel()}</Text>
          <Button
            testID="settings-notif-test"
            label={testState() === "sending" ? "发送中…" : "测试通知"}
            variant="primary"
            size="sm"
            disabled={testState() === "sending"}
            onPress={() => {
              testState.set("sending");
              void sendTestNotification().then((r) => {
                testState.set(r);
                void refreshNotif();
              });
            }}
          />
          <If when={notifPerm() === "default"}>
            <Button
              testID="settings-notif-request"
              label="授权通知"
              variant="secondary"
              size="sm"
              onPress={() => {
                void Notifications.requestPermission().then(() => refreshNotif()).catch(() => {});
              }}
            />
          </If>
          <If when={notifPerm() === "denied" || notifPerm() === "granted"}>
            <Button
              testID="settings-notif-open"
              label={notifPerm() === "granted" ? "系统通知设置" : "去系统设置开启"}
              variant="secondary"
              size="sm"
              onPress={() => {
                void openUrl("x-apple.systempreferences:com.apple.preference.notifications").catch(() => {});
              }}
            />
          </If>
        </View>
        <If when={testState() !== ""}>
          <Text testID="notif-test-feedback" class={`text-caption leading-snug ${testState() === "sent" || testState() === "sending" ? "text-signal-ink" : "text-muted-foreground"}`}>
            {testFeedback()}
          </Text>
        </If>
        <If when={notificationPrefsError() !== null}>
          <Text testID="notification-prefs-error" class="text-caption text-destructive">{notificationPrefsError() ?? ""}</Text>
        </If>
      </View>

      <View class="gap-3 rounded-[20px] border border-border/60 bg-card p-4" style={{ boxShadow: SHADOW_CARD }} testID="settings-remote-notify-card">
        <View class="flex-row items-center gap-3">
          <View class="min-w-0 flex-1 gap-0.5">
            <Text class="text-body font-semibold text-foreground">远程推送（离开 Mac 也能收到）</Text>
            <Text class="text-caption text-muted-foreground">由后端直接发 HTTP 到手机，关掉 SuperBot 窗口也有效</Text>
          </View>
          <Text class={`text-caption ${remoteNotifyError() !== null ? "font-medium text-destructive" : "text-faint"}`}>
            {remoteNotifySaving() ? "保存中…" : remoteNotifyError() !== null ? "保存失败" : remoteNotifyDirty() ? "有未保存修改" : "已保存到本机后端"}
          </Text>
        </View>

        <View class="flex-row items-center gap-3 rounded-xl bg-background/50 px-3 py-2.5">
          <View class="min-w-0 flex-1 gap-0.5">
            <Text class="text-small font-medium text-foreground">启用远程推送</Text>
            <Text class="text-caption text-muted-foreground">手机装好 Bark（iPhone）或建好企业微信群机器人，把地址粘到下面即可</Text>
          </View>
          <Switch
            testID="remote-notify-enabled"
            accessibilityLabel="启用远程推送开关"
            checked={remoteNotify().enabled}
            onChange={() => void toggleRemoteNotifyEnabled(!remoteNotify().enabled)}
            class="shrink-0"
            trackClass="h-[26px] w-[46px] flex-row items-center rounded-full bg-border px-[3px] transition-colors duration-200 checked:bg-primary"
            thumbClass="size-[20px] rounded-full bg-white transition-transform duration-200 checked:translate-x-[20px]"
            thumbStyle={{ boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }}
          />
        </View>

        <View class={`gap-2 ${remoteNotify().enabled ? "" : "opacity-60"}`}>
          <Input
            testID="remote-bark-input"
            value={remoteNotify().barkUrl}
            onChange={({ value }) => setRemoteDraft({ barkUrl: value })}
            placeholder="Bark 地址：https://api.day.app/你的key"
            class={FIELD}
          />
          <Input
            testID="remote-wechat-input"
            value={remoteNotify().wechatWebhook}
            onChange={({ value }) => setRemoteDraft({ wechatWebhook: value })}
            placeholder="企业微信群机器人 Webhook（可选）"
            class={FIELD}
          />
          <Input
            testID="remote-webhook-input"
            value={remoteNotify().webhookUrl}
            onChange={({ value }) => setRemoteDraft({ webhookUrl: value })}
            placeholder="通用 Webhook URL，POST JSON（可选）"
            class={FIELD}
          />
        </View>

        <View class="flex-row flex-wrap items-center gap-2">
          <Text class="mr-1 text-small text-muted-foreground">推送时机</Text>
          <ChoiceChip
            testID="remote-events-attention"
            label="仅待批准与失败"
            on={remoteNotify().events === "attention"}
            onPress={() => setRemoteDraft({ events: "attention" })}
          />
          <ChoiceChip
            testID="remote-events-all"
            label="含完成也推"
            on={remoteNotify().events === "all"}
            onPress={() => setRemoteDraft({ events: "all" })}
          />
        </View>

        <View class="flex-row items-center gap-2 border-t border-border/50 pt-2.5">
          <Text class="min-w-0 flex-1 text-caption leading-snug text-faint">「测试推送」用当前草稿真实发一条，不用先保存</Text>
          <Button
            testID="remote-notify-test"
            label={remotePushTesting() ? "发送中…" : "发送测试推送"}
            variant="secondary"
            size="sm"
            disabled={remotePushTesting()}
            onPress={() => void testRemotePush(remoteNotify())}
          />
          <Button
            testID="remote-notify-save"
            label={remoteNotifySaving() ? "保存中…" : "保存推送配置"}
            size="sm"
            disabled={remoteNotifySaving()}
            onPress={() => void saveRemoteNotify(remoteNotify())}
          />
        </View>

        <If when={remotePushTestResult() !== null}>
          <Text testID="remote-test-feedback" class={`text-caption leading-snug ${remotePushTestOk() ? "text-done" : "text-destructive"}`}>
            {remotePushTestResult() ?? ""}
          </Text>
        </If>
        <If when={remoteNotifyError() !== null}>
          <Text testID="remote-notify-error" class="text-caption text-destructive">{remoteNotifyError() ?? ""}</Text>
        </If>
      </View>

      <View class="gap-2.5 rounded-[20px] border border-border/60 bg-card p-4" style={{ boxShadow: SHADOW_CARD }}>
        <Text class="text-body font-semibold text-foreground">键盘快捷键</Text>
        <View class="flex-row flex-wrap gap-x-4 gap-y-1.5">
          <Each of={SHORTCUTS} key={(s) => s.label}>
            {(s) => (
              <View class="w-[232px] flex-row items-center gap-2 py-0">
                <Text class="min-w-0 flex-1 truncate text-small text-muted-foreground">{s().label}</Text>
                <Kbd label={s().keys} />
              </View>
            )}
          </Each>
        </View>
      </View>
    </View>
  );
}

export function SettingsPanel() {
  const pop = riseIn({ distance: 8, duration: 300 });
  const title = () => (settingsTab() === "code" ? "编程引擎" : "通用");
  return (
    <Dialog
      open={settingsOpen()}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closeSettings();
      }}
      backdropClass="bg-black/30"
      accessibilityLabel="设置"
      class="relative m-auto w-[780px] max-w-[95%]"
    >
      <View
        testID="settings-panel"
        class="h-[576px] w-full flex-row overflow-hidden rounded-[26px] border border-border/60 bg-popover"
        style={{ ...pop.style, boxShadow: SHADOW_FLOAT }}
      >
        <View class="w-[198px] shrink-0 flex-col border-r border-border/60 bg-secondary/40 px-3 pb-4 pt-5">
          <Text class="px-2.5 pb-3 text-title font-semibold tracking-[-0.02em] text-foreground">设置</Text>
          <View class="gap-1">
            <NavItem id="code" label="编程引擎" icon="terminal" tileClass="bg-primary/12" iconTint="tint-primary" />
            <NavItem id="general" label="通用" icon="breeze-settings" tileClass="bg-foreground/[0.08]" iconTint="tint-muted-foreground" />
          </View>
          <View class="mt-auto flex-row items-center gap-2 px-2.5">
            <View class={`size-1.5 rounded-full ${connection() === "online" ? "bg-done" : connection() === "offline" ? "bg-failed" : "bg-faint"}`} />
            <Text class="text-caption text-muted-foreground">
              {connection() === "online" ? "服务在线" : connection() === "offline" ? "服务离线" : "连接中"}
            </Text>
          </View>
        </View>

        <View class="min-w-0 flex-1 flex-col">
          <View class="h-[58px] shrink-0 flex-row items-center gap-3 border-b border-border/60 px-6">
            <View class="min-w-0 flex-1 flex-row items-baseline gap-2.5">
              <Text class="text-title font-semibold tracking-[-0.02em] text-popover-foreground">{title()}</Text>
              <If when={settingsTab() === "code"}>
                <Text class="text-caption text-muted-foreground">引擎、默认参数与密钥</Text>
              </If>
            </View>
            <IconButton testID="settings-close" icon="x" label="关闭设置" size="sm" onPress={closeSettings} />
          </View>
          <Scroll testID="settings-scroll" class="min-h-0 flex-1" fadingEdgeLength={10}>
            <If when={settingsTab() === "code"} else={<GeneralTab />}>
              <CodeTab />
            </If>
          </Scroll>
        </View>
      </View>
    </Dialog>
  );
}
