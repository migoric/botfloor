import { Text, View } from "nsh";

/**
 * 品牌章（v22）：一枚纯墨圆角方章 + 骨白 B。v19 的渐变和内高光落影让图标像一枚
 * 拟物徽章，和「白纸与秩序」的克制冲突。v22 只留一块干净的墨色，右上角一颗信号点。
 * tone="adaptive"（手机顶栏）：随主题翻转成 bg-foreground / text-background。
 */
export function BrandMark(props?: { tone?: "seal" | "adaptive" }) {
  const adaptive = () => props?.tone === "adaptive";
  return (
    <View
      class={`relative size-[24px] shrink-0 items-center justify-center rounded-[6px] bg-foreground ${
        adaptive() ? "" : ""
      }`}
    >
      <Text class="text-[12px] font-bold leading-none tracking-[-0.02em] text-background">B</Text>
      <View class="absolute right-[3px] top-[3px] size-[4px] rounded-full bg-signal" />
    </View>
  );
}
