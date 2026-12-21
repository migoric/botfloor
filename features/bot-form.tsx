import { createMotion, Text, View } from "nsh";
import { Button as BaseButton, Dialog, Input } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button, IconButton } from "../ui/button";
import { Icon } from "../ui/icon";
import { SETTLE, SNAP } from "../ui/atmosphere";
import {
  botDraftAgent,
  botDraftBrief,
  botDraftEffort,
  botDraftHue,
  botDraftName,
  botDraftQuota,
  botDraftRole,
  botDraftSkills,
  botDraftWorkspace,
  botEditingId,
  botFormError,
  botFormOpen,
  botSaving,
  closeBotForm,
  openMarket,
  submitBot,
} from "./store";

/**
 * 新建 / 编辑专员对话框——版式对照 Mira 的「新建助手 / 助手设置」：
 * 上面一张身份卡（大头像 + 名字 / 角色 + 身份色），同一张卡下半是「它帮你做什么」；
 * 中间两列设置卡：左边「智能体 / 推理强度 / 额度来源」三行，右边「工作区」；
 * 下面「会的本事」，底部左边「去助手市场挑现成的」，右边 取消 / 创建。
 * 新建走 POST /bots，编辑（从蜂巢档案的「编辑设置」进）走 PATCH /bots/:id；
 * 提交后 superdesk 写盘并重建 Router 名单；建好的专员会直接长在蜂巢里（多一格六边形）。
 * 用 nsh/base 的 Dialog（原生层、Esc/点背景关闭、关闭后焦点回到原控件）；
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
  "h-9 w-full rounded-[8px] border border-border bg-background px-3 text-[12px] text-foreground transition-[border-color,box-shadow] duration-200 ease-out placeholder:text-faint focus:border-ring focus:shadow-sm";

const BARE =
  "w-full bg-transparent px-0 text-foreground placeholder:text-faint";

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
          <Text class="text-[12px] text-faint">{props.hint ?? ""}</Text>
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

const AGENTS: { id: string; label: string }[] = [
  { id: "agentia", label: "Agentia" },
  { id: "claude-code", label: "Claude Code" },
  { id: "default", label: "跟随空间" },
];
const EFFORTS: { id: string; label: string }[] = [
  { id: "low", label: "低" },
  { id: "medium", label: "中" },
  { id: "high", label: "高" },
  { id: "xhigh", label: "极高" },
];
const QUOTAS: { id: string; label: string }[] = [
  { id: "auto", label: "自动" },
  { id: "space", label: "空间额度" },
];

/** 一排胶囊单选（智能体 / 推理强度 / 额度来源）：对照 Mira 的「模型、推理强度、额度来源」 */
function ChipRow(props: {
  label: string;
  hint?: string;
  testPrefix: string;
  options: { id: string; label: string }[];
  value: () => string;
  onPick: (id: string) => void;
}) {
  return (
    <View class="gap-1.5">
      <View class="flex-row items-baseline gap-1.5">
        <Text class="text-[12px] font-medium text-foreground">{props.label}</Text>
        <If when={props.hint !== undefined}>
          <Text class="text-[10.5px] text-faint">{props.hint ?? ""}</Text>
        </If>
      </View>
      <View class="flex-row flex-wrap gap-1.5">
        <Each of={props.options} key={(o) => o.id}>
          {(opt) => {
            const on = () => props.value() === opt().id;
            return (
              <BaseButton
                testID={`${props.testPrefix}-${opt().id}`}
                onPress={() => props.onPick(opt().id)}
                class={`h-7 flex-row items-center rounded-full border px-2.5 transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 ${
                  on() ? "border-primary bg-primary shadow-sm" : "border-border bg-background hover:border-foreground/20 hover:bg-accent"
                }`}
              >
                <Text class={`text-[12px] ${on() ? "font-medium text-primary-foreground" : "text-foreground"}`}>{opt().label}</Text>
              </BaseButton>
            );
          }}
        </Each>
      </View>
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
  const editing = () => botEditingId() !== null;
  const pop = createMotion({
    enter: {
      duration: 340,
      keyframes: [
        { opacity: 0, translateY: 12, scale: 0.955, easing: SNAP },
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
      accessibilityLabel={editing() ? "编辑专员" : "新建 bot"}
      class="relative m-auto w-[560px] max-w-[94%]"
    >
      <View
        class="w-full gap-4 rounded-[16px] border border-border bg-popover p-5 shadow-lg"
        style={{ ...pop.style, boxShadow: "0 2px 4px rgba(16,16,18,0.06), 0 28px 60px -24px rgba(16,16,18,0.4)" }}
      >
        <View class="absolute end-3 top-3">
          <IconButton icon="x" label="关闭" size="sm" onPress={closeBotForm} />
        </View>

        <View class="gap-1 pe-8">
          <Text class="text-[22px] font-semibold tracking-[-0.025em] text-popover-foreground">
            {editing() ? "编辑专员" : "新建 bot"}
          </Text>
          <Text class="text-xs leading-relaxed text-muted-foreground">
            {editing()
              ? "改它的职责、本事、智能体和推理强度——保存后 Router 与蜂巢立刻按新设置来。"
              : "一句话就够，建好直接用。以后跟它说「以后……」，它会自己记成规矩。"}
          </Text>
        </View>

        {/* 身份卡：大头像 + 名字 / 角色 + 身份色；下半是「它帮你做什么」（对照 Mira 的第一张卡） */}
        <View class="gap-3 rounded-[12px] border border-border bg-card p-3.5">
          <View class="flex-row items-center gap-3">
            <BotAvatar hue={botDraftHue()} mood="idle" name={botDraftName()} size="lg" />
            <View class="min-w-0 flex-1 gap-0.5">
              <Input
                testID="bot-name"
                value={botDraftName()}
                onChange={({ value }) => botDraftName.set(value)}
                onSubmit={() => void submitBot()}
                submitBehavior="submit"
                placeholder="它的名字，比如 小译"
                class={`h-7 ${BARE} text-[14px] font-medium`}
              />
              <Input
                testID="bot-role"
                value={botDraftRole()}
                onChange={({ value }) => botDraftRole.set(value)}
                onSubmit={() => void submitBot()}
                submitBehavior="submit"
                placeholder="角色标签（可选），比如 翻译"
                class={`h-6 ${BARE} text-[12px] text-muted-foreground`}
              />
            </View>
            <HuePicker />
          </View>
          <View class="h-px bg-border/70" />
          <View class="gap-1.5">
            <View class="flex-row items-baseline gap-1.5">
              <Text class="text-xs font-medium text-foreground">它帮你做什么</Text>
              <Text class="text-[12px] text-faint">一句话，会写进它的职责</Text>
            </View>
            <Input
              testID="bot-brief"
              value={botDraftBrief()}
              onChange={({ value }) => botDraftBrief.set(value)}
              onSubmit={() => void submitBot()}
              submitBehavior="submit"
              placeholder="比如：把中英文材料互译，保留术语不意译"
              class={FIELD}
            />
          </View>
        </View>

        {/* 两列设置卡：左 智能体 / 推理强度 / 额度来源，右 工作区（对照 Mira 的第二排卡片） */}
        <View class="flex-row items-stretch gap-3">
          <View class="min-w-0 flex-1 gap-3 rounded-[12px] border border-border bg-card p-3.5">
            <ChipRow
              label="智能体"
              hint="谁在背后干"
              testPrefix="bot-agent"
              options={AGENTS}
              value={botDraftAgent}
              onPick={(id) => botDraftAgent.set(id)}
            />
            <View class="h-px bg-border/70" />
            <ChipRow
              label="推理强度"
              testPrefix="bot-effort"
              options={EFFORTS}
              value={botDraftEffort}
              onPick={(id) => botDraftEffort.set(id)}
            />
            <View class="h-px bg-border/70" />
            <ChipRow
              label="额度来源"
              hint="花哪份额度"
              testPrefix="bot-quota"
              options={QUOTAS}
              value={botDraftQuota}
              onPick={(id) => botDraftQuota.set(id)}
            />
          </View>
          <View class="w-[184px] shrink-0 gap-1.5 rounded-[12px] border border-border bg-card p-3.5">
            <Text class="text-[12px] font-medium text-foreground">工作区</Text>
            <Input
              testID="bot-workspace"
              value={botDraftWorkspace()}
              onChange={({ value }) => botDraftWorkspace.set(value)}
              onSubmit={() => void submitBot()}
              submitBehavior="submit"
              placeholder="/Users/me/work/blog"
              class="h-8 w-full rounded-[8px] border border-border bg-background px-2 text-[12px] text-foreground transition-[border-color] duration-200 ease-out placeholder:text-faint focus:border-ring"
            />
            <Text class="text-[10.5px] leading-relaxed text-faint">没指明位置的活在哪个文件夹里跑；留空 = 跟随任务</Text>
          </View>
        </View>

        <TextField
          label="会的本事"
          hint="可选，用逗号隔开，最多 6 个"
          testID="bot-skills"
          value={botDraftSkills}
          onInput={(v) => botDraftSkills.set(v)}
          placeholder="比如：中英互译，保留术语，润色"
        />

        <If when={botFormError() !== null}>
          <Text class="text-xs text-destructive" testID="bot-error">
            {botFormError() ?? ""}
          </Text>
        </If>

        <View class="flex-row items-center gap-2 border-t border-border pt-4">
          <View class="min-w-0 flex-1 gap-0.5">
            <View class="flex-row items-center gap-1">
              <BaseButton
                testID="bot-open-market"
                onPress={() => {
                  closeBotForm();
                  openMarket();
                }}
                class="h-6 flex-row items-center gap-1 rounded-[6px] px-1 transition-colors duration-150 hover:bg-foreground/5 active:bg-selected"
              >
                <Icon name="store" class="size-3 tint-signal-ink" />
                <Text class="text-[12px] font-medium text-foreground">去助手市场挑现成的</Text>
              </BaseButton>
            </View>
            <Text class="text-[10.5px] text-faint">自建 bot 只做纯文本；写代码交给内置的小码</Text>
          </View>
          <Button label="取消" variant="ghost" size="md" onPress={closeBotForm} disabled={busy()} />
          <Button
            label={botSaving() ? (editing() ? "保存中…" : "创建中…") : editing() ? "保存" : "创建"}
            size="md"
            onPress={() => void submitBot()}
            disabled={busy()}
          />
        </View>
      </View>
    </Dialog>
  );
}
