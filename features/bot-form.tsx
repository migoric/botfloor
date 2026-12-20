import { createMotion, Text, View } from "nsh";
import { Dialog, Input } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button, IconButton } from "../ui/button";
import { SERIF } from "../ui/type";
import { SETTLE } from "../ui/atmosphere";
import {
  botDraftBrief,
  botDraftHue,
  botDraftName,
  botDraftRole,
  botDraftSkills,
  botFormError,
  botFormOpen,
  botSaving,
  closeBotForm,
  submitBot,
} from "./store";

/**
 * 新建 bot 对话框：像 Mira 的「新建助手」——只问名字、一个角色标签、一句话职责、几样本事（可选），
 * 再加一个身份色（和侧栏头像同一套 5 色）。提交后 POST /bots，superdesk 写盘并重建 Router 名单；
 * 建好的专员会直接长在蜂巢里（多一格六边形），蜂巢档案里能看到它的本事与工具。
 * 用 nsh/base 的 Dialog（原生层、Esc/点背景关闭、关闭后焦点回到原控件），不是手搭的遮罩；
 * 遮罩带一层模糊，卡片本身从 97% 放大到 100% 并上浮 6pt（280ms soft settle）。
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
  "h-9 w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground transition-[border-color,box-shadow] duration-200 ease-out placeholder:text-faint focus:border-ring focus:shadow-sm";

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
        <Text class="text-xs font-medium text-foreground">{props.label}</Text>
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
    <View class="shrink-0 flex-row items-center gap-0.5">
      <Each of={HUES} key={(h) => String(h.hue)}>
        {(item) => {
          const selected = () => botDraftHue() === item().hue;
          return (
            <View
              testID={`bot-hue-${item().hue}`}
              accessibilityLabel={`身份色 ${item().hue}`}
              role="button"
              onPress={() => botDraftHue.set(item().hue)}
              class={`size-6 items-center justify-center rounded-full border transition-[border-color,transform] duration-150 ease-out active:scale-90 ${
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
  const pop = createMotion({
    enter: {
      duration: 280,
      keyframes: [
        { opacity: 0, translateY: 6, scale: 0.97, easing: SETTLE },
        { opacity: 1, translateY: 0, scale: 1 },
      ],
    },
  });

  return (
    <Dialog
      open={botFormOpen()}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closeBotForm();
      }}
      backdropClass="bg-black/25 backdrop-blur-[3px]"
      accessibilityLabel="新建 bot"
      class="relative m-auto w-[400px]"
    >
      <View
        class="w-full gap-5 rounded-[14px] border border-border bg-popover p-5 shadow-lg"
        style={pop.style}
      >
        <View class="absolute end-3 top-3">
          <IconButton icon="x" label="关闭" size="sm" onPress={closeBotForm} />
        </View>

        <View class="gap-1 pe-8">
          <Text class="text-[19px] font-semibold tracking-[-0.01em] text-popover-foreground" style={{ fontFamily: SERIF }}>
            新建 bot
          </Text>
          <Text class="text-xs leading-relaxed text-muted-foreground">
            写清它帮你做什么。建好后它长在蜂巢里，Router 派活时会按职责和本事找它。
          </Text>
        </View>

        <View class="flex-row items-center gap-3 rounded-[10px] border border-border bg-background p-3">
          <BotAvatar hue={botDraftHue()} mood="idle" size="lg" />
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

        <View class="gap-4">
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
          <TextField
            label="会的本事"
            hint="可选，用逗号隔开，最多 6 个"
            testID="bot-skills"
            value={botDraftSkills}
            onInput={(v) => botDraftSkills.set(v)}
            placeholder="比如：中英互译，保留术语，润色"
          />
        </View>

        <If when={botFormError() !== null}>
          <Text class="text-xs text-destructive" testID="bot-error">
            {botFormError() ?? ""}
          </Text>
        </If>

        <View class="flex-row items-center gap-2 border-t border-border pt-4">
          <Text class="min-w-0 flex-1 text-[11px] leading-relaxed text-faint">自建 bot 只做纯文本；写代码交给内置的小码</Text>
          <Button label="取消" variant="ghost" size="md" onPress={closeBotForm} disabled={busy()} />
          <Button label={botSaving() ? "创建中…" : "创建"} size="md" onPress={() => void submitBot()} disabled={busy()} />
        </View>
      </View>
    </Dialog>
  );
}
