import { Text, View } from "nsh";

/**
 * 品牌章：一枚方印，里面是衬线 B。
 * - 默认（侧栏）：象牙印 + 墨字——侧栏永远是墨色，印章不跟主题翻转；
 * - adaptive（浅色表面，如手机顶栏）：印与字取前景/背景，随深浅色翻转。
 */
export function BrandMark(props: { tone?: "seal" | "adaptive" }) {
  const adaptive = () => props.tone === "adaptive";
  return (
    <View
      class={`size-[22px] shrink-0 items-center justify-center rounded-[6px] ${
        adaptive() ? "bg-foreground" : "bg-sidebar-foreground"
      }`}
    >
      <Text
        class={`text-[13px] font-semibold leading-none ${adaptive() ? "text-background" : "text-sidebar"}`}
        style={{ fontFamily: "ui-serif, 'New York', 'Songti SC', serif" }}
      >
        B
      </Text>
    </View>
  );
}
