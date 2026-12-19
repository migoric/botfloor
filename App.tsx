import { View, Text, Scroll, signal, computed, effect, createMotion, mount } from "nsh";
import { Input } from "nsh/base";

/**
 * BotFloor —— 一个入口派活，一群 bot 各自干活。
 *
 * 头像不用 Bloub（那是 React 组件，NSH 不是 React）。这里用 NSH 的 View + Tailwind
 * 自绘"活的 bot"：状态既是数据也是表情。动画走 createMotion，全在 UI 线程。
 *
 * 状态机（对齐 superdesk 的 RunStatus）：
 *   idle → thinking → (needs_approval | done | failed) → idle
 *   idle 太久 → asleep
 */

type BotState = "idle" | "thinking" | "needs_approval" | "failed" | "asleep" | "done";

interface Bot {
  id: string;
  name: string;
  role: string;
  shape: string;
  color: string;
  face: string;
  state: BotState;
  task: string;
  tokens: number;
}

const INITIAL_BOTS: Bot[] = [
  { id: "ops", name: "小操", role: "本地操作", shape: "⬡", color: "bg-blue-500", face: "•‿•", state: "idle", task: "—", tokens: 0 },
  { id: "research", name: "小研", role: "调研分析", shape: "◈", color: "bg-purple-500", face: "◕‿◕", state: "thinking", task: "整理 NSH 文档", tokens: 1240 },
  { id: "writer", name: "小墨", role: "写稿整理", shape: "◯", color: "bg-teal-500", face: "˘‿˘", state: "idle", task: "—", tokens: 0 },
  { id: "review", name: "小审", role: "代码审查", shape: "◇", color: "bg-amber-500", face: "¬‿¬", state: "asleep", task: "—", tokens: 320 },
  { id: "assistant", name: "小助", role: "日常助理", shape: "☁", color: "bg-pink-500", face: "•ᴗ•", state: "needs_approval", task: "发送邮件：是否发送？", tokens: 88 },
];

const STATE_LABEL: Record<BotState, string> = {
  idle: "空闲",
  thinking: "思考中",
  needs_approval: "等你批准",
  failed: "失败",
  asleep: "休眠",
  done: "完成",
};

function BotAvatar(props: { bot: () => Bot }) {
  const m = createMotion({});
  // 状态变化才播放动画（命令式副作用放 effect 里，不放在组件体）
  effect(() => {
    const s = props.bot().state;
    if (s === "failed") m.play("shake");
    else if (s === "thinking") m.play("pulse", { iterations: 3 });
  });

  return (
    <View style={{ width: 96, height: 96, alignItems: "center", justifyContent: "center", ...m.style }}>
      <View
        style={{ width: 84, height: 84, borderRadius: 26, alignItems: "center", justifyContent: "center" }}
        class={props.bot().state === "asleep" ? "bg-gray-400 opacity-60" : props.bot().color}
      >
        <Text style={{ fontSize: 34, color: "#ffffff" }}>{props.bot().shape}</Text>
        <Text style={{ fontSize: 13, color: "#ffffff", marginTop: -4 }}>
          {props.bot().state === "asleep" ? "— —" : props.bot().face}
        </Text>
      </View>
      <If when={props.bot().state === "thinking"}>
        <Text class="absolute -top-2 text-sm text-amber-500" style={{ fontWeight: "600" }}>•••</Text>
      </If>
      <If when={props.bot().state === "asleep"}>
        <Text class="absolute -top-2 text-sm text-gray-500" style={{ fontWeight: "600" }}>Zzz</Text>
      </If>
      <If when={props.bot().state === "failed"}>
        <Text class="absolute -top-2 text-lg text-red-500" style={{ fontWeight: "600" }}>!</Text>
      </If>
      <If when={props.bot().state === "needs_approval"}>
        <View class="absolute -right-1 -top-1 w-5 h-5 rounded-full bg-blue-500 items-center justify-center">
          <Text class="text-white text-xs" style={{ fontWeight: "600" }}>1</Text>
        </View>
      </If>
    </View>
  );
}

function BotCard(props: { bot: () => Bot; onTap: (id: string) => void }) {
  return (
    <View
      onPress={() => props.onTap(props.bot().id)}
      role="button"
      class={`w-[170px] p-4 rounded-2xl gap-2 bg-card border border-border ${
        props.bot().state === "needs_approval" ? "ring-2 ring-blue-500" :
        props.bot().state === "failed" ? "ring-2 ring-red-500" : ""
      }`}
    >
      <BotAvatar bot={props.bot} />
      <View class="flex-row items-center justify-between">
        <Text class="text-base text-foreground" style={{ fontWeight: "600" }}>{props.bot().name}</Text>
        <Text class="text-xs text-muted-foreground">{STATE_LABEL[props.bot().state]}</Text>
      </View>
      <Text class="text-xs text-muted-foreground">{props.bot().role}</Text>
      <Text class="text-xs text-foreground" style={{ numberOfLines: 2 }}>{props.bot().task}</Text>
      {props.bot().tokens > 0 ? <Text class="text-xs text-muted-foreground">{props.bot().tokens} tok</Text> : null}
    </View>
  );
}

function App() {
  const bots = signal<Bot[]>(INITIAL_BOTS);
  const draft = signal("");
  const status = signal("给一个任务，派给最合适的 bot。点卡片可切换状态。");

  function patch(id: string, partial: Partial<Bot>) {
    bots.update((list) => list.map((b) => (b.id === id ? { ...b, ...partial } : b)));
  }

  function dispatch() {
    const text = draft().trim();
    if (!text) return;
    let target = "research";
    if (/写|润色|起草|整理/.test(text)) target = "writer";
    else if (/打开|点击|填写|发送|操作/.test(text)) target = "ops";
    patch(target, { state: "thinking", task: text, tokens: 0 });
    status.set(`已派给 ${target}：${text}`);
    draft.set("");
    setTimeout(() => patch(target, { state: "needs_approval", tokens: 120 }), 2000);
  }

  function tapBot(id: string) {
    const b = bots().find((x) => x.id === id);
    if (!b) return;
    const next: BotState =
      b.state === "idle" ? "thinking" :
      b.state === "thinking" ? "needs_approval" :
      b.state === "needs_approval" ? "done" :
      b.state === "done" ? "failed" :
      b.state === "failed" ? "asleep" : "idle";
    patch(id, { state: next, tokens: b.tokens + (next === "thinking" ? 40 : 0) });
    status.set(`${b.name}：${STATE_LABEL[b.state]} → ${STATE_LABEL[next]}`);
  }

  const totalTokens = computed(() => bots().reduce((s, b) => s + b.tokens, 0));
  const needApproval = computed(() => bots().filter((b) => b.state === "needs_approval").length);

  return (
    <View class="flex-1 bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <View class="px-6 pt-6 pb-4 gap-1">
        <Text class="text-2xl text-foreground" style={{ fontWeight: "600" }}>BotFloor</Text>
        <Text class="text-sm text-muted-foreground">一个入口派活，{bots().length} 个 bot 各自干活 · 共 {totalTokens()} tokens · {needApproval()} 个待批准</Text>
      </View>

      <View class="px-6 pb-4 flex-row gap-2">
        <Input
          value={draft()}
          onChange={({ value }) => draft.set(value)}
          placeholder="派个活，比如：帮我写封邮件"
          class="flex-1 px-4 py-3 rounded-xl bg-secondary text-foreground"
        />
        <View onPress={dispatch} role="button" class="px-5 py-3 rounded-xl bg-primary items-center justify-center active:opacity-80">
          <Text class="text-foreground" style={{ fontWeight: "600" }}>派活</Text>
        </View>
      </View>

      <View class="px-6 pb-2">
        <Text class="text-xs text-muted-foreground">{status()}</Text>
      </View>

      <Scroll class="flex-1 px-6 pb-6">
        <View class="flex-row flex-wrap gap-4">
          <Each of={bots()} key={(b) => b.id}>
            {(bot) => <BotCard bot={bot} onTap={tapBot} />}
          </Each>
        </View>
      </Scroll>
    </View>
  );
}

mount(App);
