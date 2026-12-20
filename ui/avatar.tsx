import { createMotion, effect, View } from "nsh";
import type { BotMood } from "../features/store";

/**
 * bot 头像：平涂的色块圆脸 + 两只眼睛 + 一张嘴，没有渐变、没有光晕、没有角标。
 * 身份色只出现在这一处和详情里；状态是旁边文字和圆点的事，不往脸上叠东西。
 * - paper（默认，纸面/面板上）：25% 淡彩脸 + 身份色五官；
 * - ink（墨色侧栏上）：整块身份色的漆面圆章 + 墨色五官——在深底上仍然亮得起来。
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

const INK_INK = "bg-sidebar";

export function BotAvatar(props: { hue: number; mood: BotMood; size?: AvatarSize; surface?: AvatarSurface }) {
  const size = () => props.size ?? "md";
  const onInk = () => props.surface === "ink";
  const face = () => (onInk() ? FACE_INK[props.hue] : FACE_PAPER[props.hue]) ?? (onInk() ? FACE_INK[1] : FACE_PAPER[1]);
  const ink = () => (onInk() ? INK_INK : (INK_PAPER[props.hue] ?? INK_PAPER[1]));
  const motion = createMotion({});

  effect(() => {
    const mood = props.mood;
    motion.reset();
    if (mood === "working") motion.play("breathe", { iterations: Infinity });
    else if (mood === "failed") motion.play("headShake");
  });

  return (
    <View class="relative" style={motion.style}>
      <View class={`items-center justify-center rounded-full ${BOX[size()]} ${face()}`}>
        <View class={`flex-row items-center ${GAP[size()]}`}>
          <View class={`rounded-full ${EYE[size()]} ${ink()}`} />
          <View class={`rounded-full ${EYE[size()]} ${ink()}`} />
        </View>
        <View class={`rounded-full opacity-60 ${MOUTH[size()]} ${ink()}`} />
      </View>
    </View>
  );
}
