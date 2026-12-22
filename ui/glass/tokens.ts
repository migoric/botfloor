/**
 * 玻璃设计令牌 —— liquid-glass 的动词语义移植到 NSH 原生材质。
 *
 * liquid-glass 用 WebGL2 shader 模拟 Apple 玻璃；NSH 在 macOS 26+ 直接调
 * NSGlassEffectView（真折射），所以这里不复刻 shader，只复刻它的：
 * 1. 动词语义（press / merge / travel / hold / flip）
 * 2. 弹簧物理（spring 而非 CSS ease）
 * 3. 一条纪律：玻璃只给控件，内容面保持实色
 */

/** 弹簧档位：stiffness, damping —— 数字来自 NSH 文档，spring(620,36) 过冲约 4% / 380ms */
export const SPRING = {
  /** 轻按：按钮 press 膨胀 */
  press: "spring(620, 36)",
  /** 落定：审批 merge、卡片 hold */
  settle: "spring(480, 32)",
  /** 滑动：导航 travel */
  travel: "spring(380, 30)",
  /** 翻转：开关 flip */
  flip: "spring(520, 34)",
} as const;

/** 玻璃材质：regular 从背景取色，clear 少取色（对应 liquid-glass 的 clear/tinted） */
export const MATERIAL = {
  regular: "glass backdrop-blur-xl",
  clear: "glass-clear backdrop-blur-xl",
} as const;

/** 玻璃体的通用内核：圆角 + 细边 + 材质。调用方只需拼尺寸与颜色 */
export const GLASS_SURFACE =
  "glass backdrop-blur-xl border border-foreground/10";

/** 尺寸档：与现有 Button 的 xs/sm/md/lg 对齐，保证替换后布局零位移 */
export const GLASS_SIZE = {
  xs: "h-6 rounded-sm px-2",
  sm: "h-7 rounded-md px-2.5",
  md: "h-8 rounded-md px-3.5",
  lg: "h-9 rounded-md px-4",
} as const;
