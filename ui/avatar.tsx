import { colorScheme, createMotion, effect, Image, View } from "nsh";
import type { BotMood } from "../features/store";
import research from "../assets/icons/role-research.svg";
import writer from "../assets/icons/role-writer.svg";
import ops from "../assets/icons/role-ops.svg";
import coder from "../assets/icons/role-coder.svg";
import translator from "../assets/icons/role-translator.svg";
import router from "../assets/icons/role-router.svg";
import botMark from "../assets/icons/role-bot.svg";

/**
 * 专员角色徽标（v32）：低饱和莫兰迪柔色圆角块 + 按职责定制的角色图标，
 * 既不是彩虹圆头像，也不是生硬的单字方章。
 */

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarSurface = "paper" | "ink";

const PX: Record<AvatarSize, number> = { sm: 26, md: 32, lg: 46 };
const GLYPH: Record<AvatarSize, number> = { sm: 15, md: 18, lg: 25 };
const RADIUS: Record<AvatarSize, string> = { sm: "rounded-[9px]", md: "rounded-[11px]", lg: "rounded-[15px]" };

const TONES = [
  { bg: "bg-tone-teal-bg", light: "#0d7a64", dark: "#5fe0c2" },
  { bg: "bg-tone-blue-bg", light: "#2f6aa8", dark: "#8cc0fa" },
  { bg: "bg-tone-apricot-bg", light: "#9c5a13", dark: "#f5b66d" },
  { bg: "bg-tone-rose-bg", light: "#a84362", dark: "#f39ab4" },
  { bg: "bg-tone-lilac-bg", light: "#6351a8", dark: "#b8a7f5" },
  { bg: "bg-tone-sage-bg", light: "#4a782b", dark: "#a9d77e" },
];

function roleIcon(name: string | undefined) {
  const n = name ?? "";
  if (n.includes("助")) return router;
  if (n.includes("研") || n.includes("核") || n.includes("查")) return research;
  if (n.includes("墨") || n.includes("写") || n.includes("润")) return writer;
  if (n.includes("操")) return ops;
  if (n.includes("码")) return coder;
  if (n.includes("翻") || n.includes("译") || n.includes("审") || n.includes("术")) return translator;
  return botMark;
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
  const tone = () => {
    const h = Math.abs(Math.round(props.hue || 0)) % TONES.length;
    return TONES[h] ?? TONES[0];
  };

  const motion = createMotion({});
  effect(() => {
    const mood = props.mood;
    motion.reset();
    if (mood === "failed") motion.play("headShake");
  });

  return (
    <View
      class={`shrink-0 items-center justify-center border border-black/[0.04] ${RADIUS[size()]} ${tone().bg}`}
      style={{ ...motion.style, width: px(), height: px() }}
    >
      <Image
        src={roleIcon(props.name)}
        style={{
          width: GLYPH[size()],
          height: GLYPH[size()],
          tintColor: colorScheme() === "dark" ? tone().dark : tone().light,
        }}
      />
    </View>
  );
}
