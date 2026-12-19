/**
 * 共享的表面语言：环境光、状态色渐变、阴影。
 * 颜色全部由主题令牌 + 透明度推导，浅色深色各自成立，没有一个写死的颜色。
 * 踩过的坑：内联 style 的 backgroundImage/boxShadow 不吃 var()；渐变类里也不能用
 * color-mix 作色标——所以渐变走 bg-radial / bg-linear + from-token/alpha，
 * 只有阴影用任意值 class 带 color-mix。
 */

/**
 * 环境光：主区顶部一团选中 bot 身份色的光。
 * 选中谁，整个台面就染上谁的色——身份不靠头像单独扛。
 */
export const AMBIENT: Record<number, string> = {
  1: "from-ambient-1 to-transparent",
  2: "from-ambient-2 to-transparent",
  3: "from-ambient-3 to-transparent",
  4: "from-ambient-4 to-transparent",
  5: "from-ambient-5 to-transparent",
};

/** 批准 / 失败卡片的底色渐变：从状态色淡到透明。 */
export const STATE_WASH: Record<"approval" | "destructive", string> = {
  approval: "bg-linear-[160deg] from-approval/10 to-transparent",
  destructive: "bg-linear-[160deg] from-destructive/10 to-transparent",
};

export const SHADOW = {
  card: "shadow-[0_1px_2px_color-mix(in_srgb,var(--foreground)_4%,transparent),0_12px_32px_color-mix(in_srgb,var(--foreground)_5%,transparent)]",
  raised:
    "shadow-[0_1px_2px_color-mix(in_srgb,var(--foreground)_6%,transparent),0_4px_12px_color-mix(in_srgb,var(--foreground)_6%,transparent)]",
};

/** 头像的脸：身份色的对角渐变，比平涂一层更有体积。 */
export const FACE: Record<number, string> = {
  1: "bg-linear-to-br from-chart-1/25 to-chart-1/5",
  2: "bg-linear-to-br from-chart-2/25 to-chart-2/5",
  3: "bg-linear-to-br from-chart-3/25 to-chart-3/5",
  4: "bg-linear-to-br from-chart-4/25 to-chart-4/5",
  5: "bg-linear-to-br from-chart-5/25 to-chart-5/5",
};

export const INK: Record<number, string> = {
  1: "bg-chart-1",
  2: "bg-chart-2",
  3: "bg-chart-3",
  4: "bg-chart-4",
  5: "bg-chart-5",
};

export const INK_TEXT: Record<number, string> = {
  1: "text-chart-1",
  2: "text-chart-2",
  3: "text-chart-3",
  4: "text-chart-4",
  5: "text-chart-5",
};
