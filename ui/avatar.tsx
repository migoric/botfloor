import { createMotion, effect, View } from "nsh";
import type { BotMood } from "../features/store";

/**
 * bot 的头像：小圆脸 + 两只眼睛 + 一张嘴。
 * 状态不靠颜色单独表达——等批准和失败各带一个角标，在忙会呼吸，失败会摇头。
 */

export type AvatarSize = "sm" | "md" | "lg";

const BOX: Record<AvatarSize, string> = { sm: "size-5", md: "size-7", lg: "size-10" };
const EYE: Record<AvatarSize, string> = { sm: "size-[3px]", md: "size-1", lg: "size-1.5" };
const GAP: Record<AvatarSize, string> = { sm: "gap-[3px]", md: "gap-1", lg: "gap-1.5" };
const MOUTH: Record<AvatarSize, string> = {
  sm: "mt-[2px] h-[1.5px] w-2",
  md: "mt-1 h-[2px] w-2.5",
  lg: "mt-1.5 h-[2px] w-3",
};

const TINT: Record<number, string> = {
  1: "bg-chart-1/15",
  2: "bg-chart-2/15",
  3: "bg-chart-3/15",
  4: "bg-chart-4/15",
  5: "bg-chart-5/15",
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
      <View class={`items-center justify-center rounded-full ${BOX[size()]} ${TINT[props.hue] ?? TINT[1]}`}>
        <View class={`flex-row items-center ${GAP[size()]}`}>
          <View class={`rounded-full ${EYE[size()]} ${INK[props.hue] ?? INK[1]}`} />
          <View class={`rounded-full ${EYE[size()]} ${INK[props.hue] ?? INK[1]}`} />
        </View>
        <View class={`rounded-full opacity-60 ${MOUTH[size()]} ${INK[props.hue] ?? INK[1]}`} />
      </View>

      <If when={props.mood === "waiting" || props.mood === "failed"}>
        <View
          class={`absolute -top-0.5 -end-0.5 size-2 rounded-full border border-background ${
            props.mood === "waiting" ? "bg-approval" : "bg-failed"
          }`}
        />
      </If>
    </View>
  );
}
