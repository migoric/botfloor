import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import {
  botDraftBrief,
  botDraftHue,
  botDraftName,
  botDraftRole,
  botFormError,
  botSaving,
  closeBotForm,
  submitBot,
} from "./store";

/**
 * 新建 bot 弹层：像 Mira 的「新建助手」——只问名字、一个角色标签、一句话职责，
 * 再加一个身份色（和侧栏头像同一套 5 色）。提交后打 POST /bots，superdesk 写盘并重建 Router 名单。
 * 自建 bot 只能是纯文本专员：会碰本机、要审批闸的能力不能自建（服务端会拒绝）。
 */

const HUES: { hue: number; dot: string }[] = [
  { hue: 1, dot: "bg-chart-1" },
  { hue: 2, dot: "bg-chart-2" },
  { hue: 3, dot: "bg-chart-3" },
  { hue: 4, dot: "bg-chart-4" },
  { hue: 5, dot: "bg-chart-5" },
];

const FIELD =
  "h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-[13px] text-foreground placeholder:text-faint focus:border-ring";

function TextField(props: {
  label: string;
  hint?: string;
  testID: string;
  value: () => string;
  onInput: (v: string) => void;
  placeholder: string;
}) {
  return (
    <View class="gap-1.5">
      <View class="flex-row items-baseline gap-1.5">
        <Text class="text-[11px] font-medium text-muted-foreground">{props.label}</Text>
        <If when={props.hint !== undefined}>
          <Text class="text-[11px] text-faint">{props.hint ?? ""}</Text>
        </If>
      </View>
      <Input
        testID={props.testID}
        value={props.value()}
        onChange={({ value }) => props.onInput(value)}
        onSubmit={() => void submitBot()}
        submitBehavior="submit"
        placeholder={props.placeholder}
        class={FIELD}
      />
    </View>
  );
}

function HuePicker() {
  return (
    <View class="flex-row items-center gap-1.5">
      <Each of={HUES} key={(h) => String(h.hue)}>
        {(item) => {
          const selected = () => botDraftHue() === item().hue;
          return (
            <View
              testID={`bot-hue-${item().hue}`}
              onPress={() => botDraftHue.set(item().hue)}
              class={`size-6 items-center justify-center rounded-full border transition-colors duration-100 ${
                selected() ? "border-foreground" : "border-transparent hover:border-border"
              }`}
            >
              <View class={`size-3.5 rounded-full ${item().dot}`} />
            </View>
          );
        }}
      </Each>
    </View>
  );
}

export function BotForm() {
  const busy = () => botSaving();
  return (
    <View class="absolute inset-0 z-50 items-center justify-center">
      <View class="absolute inset-0 bg-background/70" onPress={closeBotForm} />

      <View class="w-[380px] gap-4 rounded-xl border border-border bg-popover p-5">
        <View class="gap-1">
          <Text class="text-[15px] font-semibold tracking-tight text-popover-foreground">新建 bot</Text>
          <Text class="text-xs leading-relaxed text-muted-foreground">
            写清它帮你做什么。建好后它出现在侧栏，Router 派活时会按职责找它。
          </Text>
        </View>

        <View class="flex-row items-center gap-3 rounded-lg border border-border px-3 py-2.5">
          <BotAvatar hue={botDraftHue()} mood="idle" size="md" />
          <View class="min-w-0 flex-1 gap-0.5">
            <Text class="truncate text-[13px] font-medium text-foreground">
              {botDraftName().trim() || "它的名字"}
            </Text>
            <Text class="truncate text-[11px] text-muted-foreground">
              {`${botDraftRole().trim() || "角色标签"} · 纯文本专员`}
            </Text>
          </View>
          <HuePicker />
        </View>

        <TextField
          label="名字"
          hint="侧栏和任务里显示"
          testID="bot-name"
          value={botDraftName}
          onInput={(v) => botDraftName.set(v)}
          placeholder="比如 小译"
        />
        <TextField
          label="角色标签"
          hint="可选，四五个字"
          testID="bot-role"
          value={botDraftRole}
          onInput={(v) => botDraftRole.set(v)}
          placeholder="比如 翻译"
        />
        <TextField
          label="它帮你做什么"
          hint="一句话，会写进它的职责"
          testID="bot-brief"
          value={botDraftBrief}
          onInput={(v) => botDraftBrief.set(v)}
          placeholder="比如：把中英文材料互译，保留术语不意译"
        />

        <If when={botFormError() !== null}>
          <Text class="text-xs text-destructive" testID="bot-error">
            {botFormError() ?? ""}
          </Text>
        </If>

        <View class="flex-row items-center gap-2 pt-0.5">
          <Text class="flex-1 text-[11px] text-faint">自建 bot 只做纯文本；写代码交给内置的小码</Text>
          <Button label="取消" variant="ghost" size="md" onPress={closeBotForm} disabled={busy()} />
          <Button label={botSaving() ? "创建中…" : "创建"} size="md" onPress={() => void submitBot()} disabled={busy()} />
        </View>
      </View>
    </View>
  );
}
