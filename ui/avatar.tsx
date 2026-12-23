import { effect, Image, signal, View } from "nsh";
import type { ImageAsset } from "nsh";
import type { BotMood } from "../features/store";

import routerIdle from "../assets/avatars/router-idle.png";
import routerWorking from "../assets/avatars/router-working.png";
import routerWaiting from "../assets/avatars/router-waiting.png";
import routerFailed from "../assets/avatars/router-failed.png";

import researchIdle from "../assets/avatars/research-idle.png";
import researchWorking from "../assets/avatars/research-working.png";
import researchWaiting from "../assets/avatars/research-waiting.png";
import researchFailed from "../assets/avatars/research-failed.png";

import writerIdle from "../assets/avatars/writer-idle.png";
import writerWorking from "../assets/avatars/writer-working.png";
import writerWaiting from "../assets/avatars/writer-waiting.png";
import writerFailed from "../assets/avatars/writer-failed.png";

import opsIdle from "../assets/avatars/ops-idle.png";
import opsWorking from "../assets/avatars/ops-working.png";
import opsWaiting from "../assets/avatars/ops-waiting.png";
import opsFailed from "../assets/avatars/ops-failed.png";

import coderIdle from "../assets/avatars/coder-idle.png";
import coderWorking from "../assets/avatars/coder-working.png";
import coderWaiting from "../assets/avatars/coder-waiting.png";
import coderFailed from "../assets/avatars/coder-failed.png";

import translatorIdle from "../assets/avatars/translator-idle.png";
import translatorWorking from "../assets/avatars/translator-working.png";
import translatorWaiting from "../assets/avatars/translator-waiting.png";
import translatorFailed from "../assets/avatars/translator-failed.png";

import botIdle from "../assets/avatars/bot-idle.png";
import botWorking from "../assets/avatars/bot-working.png";
import botWaiting from "../assets/avatars/bot-waiting.png";
import botFailed from "../assets/avatars/bot-failed.png";

/**
 * 专员角色头像：参考 MeowSora 开源 Bloub（MIT）的 `PlushBot` 毛绒引擎逐帧采样
 * 渲染的全彩精灵雪碧图（横向一排，单帧 192×192）。
 *
 * 注意：NSH 的 `<Image>` 底层是静态解码器，只解 GIF 首帧；这里把雪碧图 `<Image>`
 * 放进固定尺寸的 `overflow-hidden` 裁剪框，绑定原生 `translate` 位移，由
 * `Animated.loop(Animated.sequence(...))` 的「停留 + 1ms 跳帧」原生步骤链驱动——
 * 在 UI 线程纯图层合成逐帧跳变，不跑 JS 定时器、不重新解码图片、不串帧：
 * - idle：专属造型缓慢呼吸 + 眨眼（2.4s 周期，24 帧）
 * - working：thinking 状态，头顶浮起角色同色的思考三点（3.0s 周期，30 帧）
 * - waiting：wide 状态，睁大圆眼等你拍板（1.8s 周期，18 帧）+ 右下角琥珀小点
 * - failed：收紧的眼睛（2.4s 周期，20 帧）+ 右下角红小点
 */

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarSurface = "paper" | "ink";

type RoleKey = "router" | "research" | "writer" | "ops" | "coder" | "translator" | "bot";

const PX: Record<AvatarSize, number> = { sm: 34, md: 44, lg: 68 };
const SHEET_FRAME_PX = 192;

const SHEETS: Record<RoleKey, Record<BotMood, ImageAsset>> = {
  router: { idle: routerIdle, working: routerWorking, waiting: routerWaiting, failed: routerFailed },
  research: { idle: researchIdle, working: researchWorking, waiting: researchWaiting, failed: researchFailed },
  writer: { idle: writerIdle, working: writerWorking, waiting: writerWaiting, failed: writerFailed },
  ops: { idle: opsIdle, working: opsWorking, waiting: opsWaiting, failed: opsFailed },
  coder: { idle: coderIdle, working: coderWorking, waiting: coderWaiting, failed: coderFailed },
  translator: { idle: translatorIdle, working: translatorWorking, waiting: translatorWaiting, failed: translatorFailed },
  bot: { idle: botIdle, working: botWorking, waiting: botWaiting, failed: botFailed },
};

const MOOD_TIMING: Record<BotMood, { frames: number; period: number }> = {
  idle: { frames: 24, period: 2400 },
  working: { frames: 30, period: 3000 },
  waiting: { frames: 18, period: 1800 },
  failed: { frames: 20, period: 2400 },
};

/** 全应用共享的唯一帧时钟：一个 50ms interval 驱动一个数字信号，退出订阅后自动清理 */
const tick = signal(0);
let clockSubscribers = 0;
let clockTimer: ReturnType<typeof setInterval> | null = null;

function ensureClock() {
  if (clockTimer !== null) return;
  clockTimer = setInterval(() => tick.set(Date.now()), 50);
}

function stopClock() {
  if (clockTimer === null) return;
  clearInterval(clockTimer);
  clockTimer = null;
  clockSubscribers = 0;
}

const FALLBACK_ROLES: RoleKey[] = ["bot", "research", "writer", "ops", "coder", "translator"];

function roleOf(name: string | undefined, hue: number): RoleKey {
  const n = name ?? "";
  if (n.includes("助")) return "router";
  if (n.includes("研") || n.includes("核") || n.includes("查") || n.includes("选")) return "research";
  if (n.includes("墨") || n.includes("写") || n.includes("润")) return "writer";
  if (n.includes("操")) return "ops";
  if (n.includes("码") || n.includes("测")) return "coder";
  if (n.includes("翻") || n.includes("译") || n.includes("审") || n.includes("术")) return "translator";
  return FALLBACK_ROLES[Math.abs(Math.round(hue || 0)) % FALLBACK_ROLES.length] ?? "bot";
}

export function BotAvatar(props: {
  hue: number;
  mood: BotMood;
  name?: string;
  size?: AvatarSize;
  surface?: AvatarSurface;
  /** 需要非标准尺寸时（如 BrandMark 30px）直接指定像素边长 */
  pixelSize?: number;
}) {
  const size = () => props.size ?? "md";
  const px = () => props.pixelSize ?? PX[size()];
  const role = () => roleOf(props.name, props.hue);
  const mood = () => (SHEETS[role()][props.mood] !== undefined ? props.mood : "idle");
  const sheet = () => SHEETS[role()][mood()];

  // 引用计数共享全应用唯一的一个轻量帧时钟（50ms 一跳，按墙钟算整数帧号）：
  // 所有玩偶同状态天然对齐、跨页面不累积动画实例；无头像挂载时自动停表。
  effect(() => {
    clockSubscribers += 1;
    ensureClock();
    return () => {
      clockSubscribers -= 1;
      if (clockSubscribers <= 0) stopClock();
    };
  });

  const frameIndex = () => {
    tick();
    const spec = MOOD_TIMING[mood()];
    return Math.floor(Date.now() / (spec.period / spec.frames)) % spec.frames;
  };

  const dot = () =>
    props.mood === "waiting"
      ? "bg-approval"
      : props.mood === "failed"
        ? "bg-failed"
        : "";

  return (
    <View class="relative shrink-0 overflow-hidden items-center justify-center" style={{ width: px(), height: px() }}>
      <Image
        src={sheet()}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: px() * MOOD_TIMING[mood()].frames,
          height: px(),
          flexShrink: 0,
          translate: -frameIndex() * px(),
        }}
      />
      <If when={dot() !== ""}>
        <View
          class={`absolute bottom-0 right-0 size-2 rounded-full border-[1.5px] border-card ${dot()}`}
          style={{ pointerEvents: "none" }}
        />
      </If>
    </View>
  );
}
