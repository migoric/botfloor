import { createMotion, effect, View } from "nsh";
import type { BotMood } from "../features/store";

/**
 * bot 头像：平涂的色块圆脸 + 两只眼睛 + 一张嘴，没有渐变、没有光晕、没有角标。
 * 身份色只出现在这一处和详情里；状态是旁边文字和圆点的事，不往脸上叠东西。
 * 在忙：慢慢呼吸。失败：摇一下头。其余时候不动。
 */

export type AvatarSize = "sm" | "md" | "lg";

const BOX: Record<AvatarSize, string> = { sm: "size-[18px]", md: "size-6", lg: "size-8" };
const EYE: Record<AvatarSize, string> = { sm: "size-[2px]", md: "size-[3px]", lg: "size-1" };
const GAP: Record<AvatarSize, string> = { sm: "gap-[2.5px]", md: "gap-[3px]", lg: "gap-1" };
const MOUTH: Record<AvatarSize, string> = {
  sm: "h-px w-[5px] mt-[1.5px]",
  md: "h-[1.5px] w-[6px] mt-[2px]",
  lg: "h-[1.5px] w-2 mt-1",
};

const FACE: Record<number, string> = {
  1: "bg-chart-1/20",
  2: "bg-chart-2/20",
  3: "bg-chart-3/20",
  4: "bg-chart-4/20",
  5: "bg-chart-5/20",
};

const INK: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

export function BotAvatar(props: { hue: number; mood: BotMood; size?: AvatarSize }) {
  const size = () => props.size ?? "md";
  const motion = createMotion({});

  effect(() => {
    const mood = props.mood;
    motion.reset();
    if (mood === "working") motion.play("breathe", { iterations: Infinity });
    else if (mood === "failed") motion.play("headShake");
  });

  return (
    <View class="relative" style={motion.style}>
      <View class={`items-center justify-center rounded-full ${BOX[size()]} ${FACE[props.hue] ?? FACE[1]}`}>
        <View class={`flex-row items-center ${GAP[size()]}`}>
          <View class={`rounded-full ${EYE[size()]} ${INK[props.hue] ?? INK[1]}`} />
          <View class={`rounded-full ${EYE[size()]} ${INK[props.hue] ?? INK[1]}`} />
        </View>
        <View class={`rounded-full opacity-60 ${MOUTH[size()]} ${INK[props.hue] ?? INK[1]}`} />
      </View>
    </View>
  );
}
