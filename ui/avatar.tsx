import { colorScheme, createMotion, effect, View } from "nsh";
import type { BotMood } from "../features/store";

/**
 * bot 头像：一块圆脸 + 两只眼睛 + 一张嘴，没有渐变背景、没有光晕、没有角标。
 * 身份色只出现在这一处和详情里；状态是旁边文字和圆点的事，不往脸上叠东西。
 * - paper（默认，白面/面板上）：25% 淡彩脸 + 身份色五官；
 * - ink（侧栏上）：整块身份色的圆章 + 白色五官 + 顶部一道柔光，像一枚系统彩色头像。
 * 在忙：慢慢呼吸。失败：摇一下头。其余时候不动。
 */

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarSurface = "paper" | "ink";

const BOX: Record<AvatarSize, string> = { sm: "size-6", md: "size-7", lg: "size-9" };
const EYE: Record<AvatarSize, string> = { sm: "size-[2.5px]", md: "size-[3px]", lg: "size-1" };
const GAP: Record<AvatarSize, string> = { sm: "gap-[3.5px]", md: "gap-1", lg: "gap-1.5" };
const MOUTH: Record<AvatarSize, string> = {
  sm: "h-px w-1.5 mt-[2px]",
  md: "h-[1.5px] w-[7px] mt-[2px]",
  lg: "h-[1.5px] w-2 mt-1",
};

const FACE_PAPER: Record<number, string> = {
  1: "bg-chart-1/25",
  2: "bg-chart-2/25",
  3: "bg-chart-3/25",
  4: "bg-chart-4/25",
  5: "bg-chart-5/25",
};

const FACE_INK: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

const INK_PAPER: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

/** 侧栏头像（整块身份色圆章）的五官恒为白色：两套主题下都靠白五官撑住对比，不跟 primary-foreground 翻色 */
const INK_INK_STYLE = { backgroundColor: "#ffffff" };

const PAPER_GLAZE = "linear-gradient(154deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.14) 46%, rgba(0,0,0,0.05) 100%)";
const INK_GLAZE = "linear-gradient(154deg, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.05) 46%, rgba(0,0,0,0.12) 100%)";

export function BotAvatar(props: { hue: number; mood: BotMood; size?: AvatarSize; surface?: AvatarSurface }) {
  const size = () => props.size ?? "md";
  const onInk = () => props.surface === "ink";
  const face = () => (onInk() ? FACE_INK[props.hue] : FACE_PAPER[props.hue]) ?? (onInk() ? FACE_INK[1] : FACE_PAPER[1]);
  const ink = () => (INK_PAPER[props.hue] ?? INK_PAPER[1]);
  const motion = createMotion({});

  effect(() => {
    const mood = props.mood;
    motion.reset();
    if (mood === "working") motion.play("breathe", { iterations: Infinity });
    else if (mood === "failed") motion.play("headShake");
  });

  return (
    <View class="relative" style={motion.style}>
      <View
        class={`items-center justify-center rounded-full ${BOX[size()]} ${onInk() ? `${face()} shadow-sm` : `${face()} border border-foreground/5`}`}
        style={{
          backgroundImage: onInk() ? INK_GLAZE : colorScheme() === "dark" ? "linear-gradient(154deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.02) 46%, rgba(0,0,0,0.10) 100%)" : PAPER_GLAZE,
          boxShadow: onInk() ? "0 1px 2px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.3)" : undefined,
        }}
      >
        <View class={`flex-row items-center ${GAP[size()]}`}>
          <View class={`rounded-full ${EYE[size()]} ${onInk() ? "" : ink()}`} style={onInk() ? INK_INK_STYLE : undefined} />
          <View class={`rounded-full ${EYE[size()]} ${onInk() ? "" : ink()}`} style={onInk() ? INK_INK_STYLE : undefined} />
        </View>
        <View class={`rounded-full opacity-60 ${MOUTH[size()]} ${onInk() ? "" : ink()}`} style={onInk() ? INK_INK_STYLE : undefined} />
      </View>
    </View>
  );
}
