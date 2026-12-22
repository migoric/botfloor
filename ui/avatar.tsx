import { Image, View } from "nsh";
import type { ImageAsset } from "nsh";
import type { BotMood } from "../features/store";

import routerIdle from "../assets/avatars/router-idle.gif";
import routerWorking from "../assets/avatars/router-working.gif";
import routerWaiting from "../assets/avatars/router-waiting.gif";
import routerFailed from "../assets/avatars/router-failed.gif";

import researchIdle from "../assets/avatars/research-idle.gif";
import researchWorking from "../assets/avatars/research-working.gif";
import researchWaiting from "../assets/avatars/research-waiting.gif";
import researchFailed from "../assets/avatars/research-failed.gif";

import writerIdle from "../assets/avatars/writer-idle.gif";
import writerWorking from "../assets/avatars/writer-working.gif";
import writerWaiting from "../assets/avatars/writer-waiting.gif";
import writerFailed from "../assets/avatars/writer-failed.gif";

import opsIdle from "../assets/avatars/ops-idle.gif";
import opsWorking from "../assets/avatars/ops-working.gif";
import opsWaiting from "../assets/avatars/ops-waiting.gif";
import opsFailed from "../assets/avatars/ops-failed.gif";

import coderIdle from "../assets/avatars/coder-idle.gif";
import coderWorking from "../assets/avatars/coder-working.gif";
import coderWaiting from "../assets/avatars/coder-waiting.gif";
import coderFailed from "../assets/avatars/coder-failed.gif";

import translatorIdle from "../assets/avatars/translator-idle.gif";
import translatorWorking from "../assets/avatars/translator-working.gif";
import translatorWaiting from "../assets/avatars/translator-waiting.gif";
import translatorFailed from "../assets/avatars/translator-failed.gif";

import botIdle from "../assets/avatars/bot-idle.gif";
import botWorking from "../assets/avatars/bot-working.gif";
import botWaiting from "../assets/avatars/bot-waiting.gif";
import botFailed from "../assets/avatars/bot-failed.gif";

/**
 * 专员角色头像（v33）：软陶玩偶风 Q 版角色 + 原生 GIF 微动画。
 * 不依赖 JS 逐帧驱动，也不套彩色方块底——玩偶直接站在纸面上：
 * - idle：缓慢呼吸起伏
 * - working：轻快忙碌小跳
 * - waiting：轻轻歪头等你拍板
 * - failed：摇头后安静停住
 */

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarSurface = "paper" | "ink";

type RoleKey = "router" | "research" | "writer" | "ops" | "coder" | "translator" | "bot";

const PX: Record<AvatarSize, number> = { sm: 32, md: 42, lg: 64 };

const GIFS: Record<RoleKey, Record<BotMood, ImageAsset>> = {
  router: { idle: routerIdle, working: routerWorking, waiting: routerWaiting, failed: routerFailed },
  research: { idle: researchIdle, working: researchWorking, waiting: researchWaiting, failed: researchFailed },
  writer: { idle: writerIdle, working: writerWorking, waiting: writerWaiting, failed: writerFailed },
  ops: { idle: opsIdle, working: opsWorking, waiting: opsWaiting, failed: opsFailed },
  coder: { idle: coderIdle, working: coderWorking, waiting: coderWaiting, failed: coderFailed },
  translator: { idle: translatorIdle, working: translatorWorking, waiting: translatorWaiting, failed: translatorFailed },
  bot: { idle: botIdle, working: botWorking, waiting: botWaiting, failed: botFailed },
};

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
}) {
  const size = () => props.size ?? "md";
  const px = () => PX[size()];
  const role = () => roleOf(props.name, props.hue);
  const mood = () => (GIFS[role()][props.mood] !== undefined ? props.mood : "idle");
  const asset = () => GIFS[role()][mood()];
  const assetKey = () => `${role()}-${mood()}-${size()}`;
  const dot = () =>
    props.mood === "working"
      ? "bg-running"
      : props.mood === "waiting"
        ? "bg-approval"
        : props.mood === "failed"
          ? "bg-failed"
          : "";

  return (
    <View class="relative shrink-0 items-center justify-center" style={{ width: px(), height: px() }}>
      <Image {...({ key: assetKey() } as Record<string, string>)} src={asset()} style={{ width: px(), height: px() }} />
      <If when={dot() !== ""}>
        <View
          class={`absolute bottom-0 right-0 size-2 rounded-full border-[1.5px] border-card ${dot()}`}
          style={{ pointerEvents: "none" }}
        />
      </If>
    </View>
  );
}
