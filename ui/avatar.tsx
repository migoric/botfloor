import { createMotion, effect, Text, View } from "nsh";
import type { BotMood } from "../features/store";

/**
 * bot 头像（v25）：圆形 monogram，对齐 macOS 联系人头像的原生形态。
 *
 * 圆脸 + 五官是整套界面里最「消费级 / AI 玩具」的一处，和克制专业的目标冲突。
 * v22 先用方章取代彩色圆脸；v25 把方章进一步收成圆形——方形字标是 Web 社交头像的惯例，
 * 圆形 monogram 才是 macOS Contacts / Mail 的原生语言。中性底 + 名字末字（研 / 墨 / 操…）
 * + 右下角一枚 3px 身份色点；身份色只在那一个点上，状态靠极轻的呼吸 / 摇头表达，不叠色。
 */

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarSurface = "paper" | "ink";

const BOX: Record<AvatarSize, string> = { sm: "size-[22px]", md: "size-[26px]", lg: "size-[32px]" };
const GLYPH: Record<AvatarSize, string> = { sm: "text-caption", md: "text-small", lg: "text-body" };
const DOT: Record<AvatarSize, string> = { sm: "size-[3px]", md: "size-[3.5px]", lg: "size-[4px]" };

/** 身份色点：只有这一枚点带色，用来在名册里一眼分人 */
const HUE_DOT: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

/** 取名字的末字作字标：「小研」→「研」，「Bot」→「t」→ 大写 T */
function glyph(name: string | undefined): string {
  if (!name) return "∙";
  const chars = Array.from(name.trim());
  if (chars.length === 0) return "∙";
  const last = chars[chars.length - 1] ?? "∙";
  return /[a-z]/.test(last) ? last.toUpperCase() : last;
}

export function BotAvatar(props: {
  hue: number;
  mood: BotMood;
  name?: string;
  size?: AvatarSize;
  surface?: AvatarSurface;
}) {
  const size = () => props.size ?? "md";
  const onInk = () => props.surface === "ink";
  const motion = createMotion({});

  effect(() => {
    const mood = props.mood;
    motion.reset();
    if (mood === "working") motion.play("breathe", { iterations: Infinity });
    else if (mood === "failed") motion.play("headShake");
  });

  return (
    <View class="relative shrink-0" style={motion.style}>
      <View
        class={`items-center justify-center rounded-full border ${BOX[size()]} ${
          onInk() ? "border-foreground/10 bg-background" : "border-border bg-secondary"
        }`}
      >
        <Text class={`${GLYPH[size()]} font-semibold leading-none tracking-[-0.02em] text-muted-foreground`}>
          {glyph(props.name)}
        </Text>
      </View>
      {/* 身份色点：压在右下角，跨出字标方块半步 */}
      <View
        class={`absolute -bottom-px -end-px rounded-full ring-1 ring-background ${DOT[size()]} ${
          HUE_DOT[props.hue] ?? HUE_DOT[1]
        }`}
      />
    </View>
  );
}
