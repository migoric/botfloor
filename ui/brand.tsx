import { Text, View } from "nsh";

/**
 * 品牌章：一枚系统应用图标样式的蓝色圆角方印，里面是白色 B。
 * 有顶光、有发丝边、有一层很轻的落影；放在浅灰侧栏上像 Dock 里的一枚原生图标。
 */
export function BrandMark(_props?: { tone?: "seal" | "adaptive" }) {
  return (
    <View
      class="size-[22px] shrink-0 items-center justify-center rounded-[6px]"
      style={{
        backgroundImage: "linear-gradient(160deg, #5aa9ff 0%, #0a7aff 52%, #0062d6 100%)",
        boxShadow: "0 1px 2px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.38)",
      }}
    >
      <Text class="text-[12.5px] font-bold leading-none" style={{ color: "#ffffff" }}>
        B
      </Text>
    </View>
  );
}
