import { View, Text, Scroll, signal, computed, effect, createMotion, mount } from "nsh";
import { Input } from "nsh/base";

/**
 * BotFloor —— 一个入口派活，一群 bot 各自干活。
 * 视觉：暗色控制室 v2。系统无衬线；头像 = 圆脸 + 眼睛 + 嘴；2×3 工位图填满窗口。
 */

type BotState = "idle" | "thinking" | "needs_approval" | "failed" | "asleep" | "done";

interface Bot {
  id: string;
  name: string;
  role: string;
  accent: string;     // 身份色（柔和 pastel）
  state: BotState;
  task: string;
  tokens: number;
}

const C = {
  bg: "#080A0F",
  card: "#11141B",
  cardHi: "#161B24",
  line: "#1C222D",
  fg: "#EDF2F9",
  dim: "#8B95A7",
  faint: "#4E5869",
  thinking: "#F0B24A",
  approval: "#4C9AFF",
  failed: "#F0564A",
  asleep: "#485060",
  done: "#46C46A",
  idle: "#5A6578",
};

const STATE_META: Record<BotState, { label: string; color: string }> = {
  idle:           { label: "空闲",     color: C.idle },
  thinking:       { label: "思考中",   color: C.thinking },
  needs_approval: { label: "等你批准", color: C.approval },
  failed:         { label: "失败",     color: C.failed },
  asleep:         { label: "休眠",     color: C.asleep },
  done:           { label: "完成",     color: C.done },
};

const INITIAL_BOTS: Bot[] = [
  { id: "ops",       name: "小操", role: "本地操作", accent: "#5EEAD4", state: "idle",           task: "—",               tokens: 0 },
  { id: "research",  name: "小研", role: "调研分析", accent: "#C4B5FD", state: "thinking",       task: "整理 NSH 文档",    tokens: 1240 },
  { id: "writer",    name: "小墨", role: "写稿整理", accent: "#93C5FD", state: "idle",           task: "—",               tokens: 0 },
  { id: "review",    name: "小审", role: "代码审查", accent: "#FDBA74", state: "asleep",         task: "—",               tokens: 320 },
  { id: "assistant", name: "小助", role: "日常助理", accent: "#F9A8D4", state: "needs_approval", task: "发送邮件：是否发送？", tokens: 88 },
];

function BotAvatar(props: { bot: () => Bot }) {
  const m = createMotion({});
  effect(() => {
    const s = props.bot().state;
    if (s === "failed") m.play("shake");
    else if (s === "thinking") m.play("pulse", { iterations: 3 });
  });

  return (
    <View style={{ width: 100, height: 100, ...m.style }}>
      {/* 圆脸 */}
      <View
        style={{
          width: 100,
          height: 100,
          borderRadius: 50,
          backgroundColor: props.bot().accent,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* 眼睛：醒着是圆点，睡着是闭眼横条 */}
        <View class="flex-row gap-4">
          <View
            style={{
              width: 10,
              height: props.bot().state === "asleep" ? 4 : 10,
              borderRadius: 5,
              backgroundColor: C.bg,
            }}
          />
          <View
            style={{
              width: 10,
              height: props.bot().state === "asleep" ? 4 : 10,
              borderRadius: 5,
              backgroundColor: C.bg,
            }}
          />
        </View>
        {/* 嘴 */}
        <If when={props.bot().state !== "asleep"}>
          <View style={{ width: 20, height: 4, borderRadius: 2, backgroundColor: C.bg, marginTop: 12 }} />
        </If>
      </View>

      {/* 思考中：三个点 */}
      <If when={props.bot().state === "thinking"}>
        <Text style={{ position: "absolute", top: -4, right: 4, fontSize: 13, color: C.thinking, fontWeight: "700" }}>•••</Text>
      </If>
      {/* 休眠：Zzz */}
      <If when={props.bot().state === "asleep"}>
        <Text style={{ position: "absolute", top: -6, right: -2, fontSize: 12, color: C.dim, fontWeight: "600" }}>Zzz</Text>
      </If>
      {/* 待批准：蓝色角标 */}
      <If when={props.bot().state === "needs_approval"}>
        <View style={{ position: "absolute", top: -2, right: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: C.approval, borderWidth: 3, borderColor: C.card, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 12, color: C.bg, fontWeight: "700" }}>1</Text>
        </View>
      </If>
      {/* 失败：红色角标 */}
      <If when={props.bot().state === "failed"}>
        <View style={{ position: "absolute", top: -2, right: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: C.failed, borderWidth: 3, borderColor: C.card, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 13, color: C.bg, fontWeight: "700" }}>!</Text>
        </View>
      </If>
    </View>
  );
}

function BotCard(props: { bot: () => Bot; onTap: (id: string) => void }) {
  const st = () => STATE_META[props.bot().state];
  const border = () => props.bot().state === "needs_approval" ? C.approval :
                       props.bot().state === "failed" ? C.failed : C.line;
  return (
    <View
      onPress={() => props.onTap(props.bot().id)}
      role="button"
      style={{
        width: 560,
        height: 184,
        backgroundColor: C.card,
        borderWidth: 1,
        borderColor: border(),
        borderRadius: 22,
        padding: 22,
      }}
    >
      <View class="flex-row gap-5" style={{ flex: 1 }}>
        <BotAvatar bot={props.bot} />

        <View style={{ flex: 1 }}>
          {/* 名字 + 角色 + 状态 pill */}
          <View class="flex-row items-center">
            <Text style={{ fontSize: 20, fontWeight: "600", color: C.fg }}>{props.bot().name}</Text>
            <Text style={{ fontSize: 12, color: C.faint, marginLeft: 8 }}>{props.bot().role}</Text>
            <View style={{ flex: 1 }} />
            <View class="flex-row items-center gap-2" style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: C.cardHi }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: st().color }} />
              <Text style={{ fontSize: 11, color: st().color, fontWeight: "600" }}>{st().label}</Text>
            </View>
          </View>

          {/* 当前任务 */}
          <Text style={{ fontSize: 14, color: props.bot().state === "idle" ? C.faint : C.dim, marginTop: 14 }}>
            {props.bot().task}
          </Text>

          <View style={{ flex: 1 }} />

          {/* token 用量条 */}
          <View class="flex-row items-center gap-3">
            <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: C.line }}>
              <View style={{ width: Math.min(props.bot().tokens / 15, 300), height: 4, borderRadius: 2, backgroundColor: props.bot().accent }} />
            </View>
            <Text style={{ fontSize: 11, color: C.faint }}>{props.bot().tokens} tok</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function App() {
  const bots = signal<Bot[]>(INITIAL_BOTS);
  const draft = signal("");
  const status = signal("给一个任务，派给最合适的人 · 点卡片切换状态");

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
    status.set(`${b.name}：${STATE_META[b.state].label} → ${STATE_META[next].label}`);
  }

  const pending = computed(() => bots().filter((b) => b.state === "needs_approval").length);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* 标题 */}
      <View style={{ paddingHorizontal: 32, paddingTop: 26, paddingBottom: 16 }}>
        <View class="flex-row items-center gap-3">
          <Text style={{ fontSize: 27, fontWeight: "700", color: C.fg }}>BotFloor</Text>
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: C.cardHi }}>
            <Text style={{ fontSize: 12, color: C.dim }}>{bots().length} 个 bot · {pending()} 个待批准</Text>
          </View>
        </View>
        <Text style={{ fontSize: 13, color: C.dim, marginTop: 5 }}>一个入口派活，每个 bot 各自干活</Text>
      </View>

      {/* 派活 */}
      <View style={{ paddingHorizontal: 32, paddingTop: 4, paddingBottom: 16 }}>
        <View class="flex-row items-center gap-3">
          <Input
            value={draft()}
            onChange={({ value }) => draft.set(value)}
            placeholder="派个活，比如：帮我写封邮件"
            style={{
              flex: 1,
              backgroundColor: C.card,
              color: C.fg,
              borderWidth: 1,
              borderColor: C.line,
              borderRadius: 14,
              paddingHorizontal: 18,
              paddingVertical: 14,
              fontSize: 15,
            }}
          />
          <View onPress={dispatch} role="button" style={{ backgroundColor: C.approval, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14 }}>
            <Text style={{ color: C.bg, fontWeight: "700", fontSize: 15 }}>派活</Text>
          </View>
        </View>
        <Text style={{ fontSize: 12, color: C.faint, marginTop: 10 }}>{status()}</Text>
      </View>

      {/* 工位图：2 列 × 3 行 */}
      <Scroll style={{ flex: 1, paddingHorizontal: 32, paddingBottom: 16 }}>
        <View class="flex-row flex-wrap gap-4">
          <Each of={bots()} key={(b) => b.id}>
            {(bot) => <BotCard bot={bot} onTap={tapBot} />}
          </Each>
          <View style={{ width: 560, height: 184, borderRadius: 22, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 14, color: C.faint }}>＋ 招募一个新 bot</Text>
          </View>
        </View>
      </Scroll>
    </View>
  );
}

mount(App);
