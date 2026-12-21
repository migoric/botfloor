import { Text, View } from "nsh";

/**
 * 品牌章（v19）：一枚墨色圆角方印，骨白 B，右上角一颗信号橙圆点。
 * 墨块 + 一个高饱和的「在线信号」点是整套界面的缩影：底是克制的墨，动的东西才用橙。
 * tone="adaptive"（手机顶栏）：随主题翻转成 bg-foreground / text-background，深色下仍然清楚。
 */
export function BrandMark(props?: { tone?: "seal" | "adaptive" }) {
  const adaptive = () => props?.tone === "adaptive";
  return (
    <View
      class={`relative size-[24px] shrink-0 items-center justify-center rounded-[8px] ${adaptive() ? "bg-foreground" : ""}`}
      style={
        adaptive()
          ? undefined
          : {
              backgroundImage: "linear-gradient(180deg, #2c2c31 0%, #121214 100%)",
              boxShadow: "0 1px 2px rgba(0,0,0,0.28), 0 0 0 0.5px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.16)",
            }
      }
    >
      <Text
        class={`text-[12px] font-bold leading-none tracking-[-0.02em] ${adaptive() ? "text-background" : ""}`}
        style={adaptive() ? undefined : { color: "#fbfaf6" }}
      >
        B
      </Text>
      <View class="absolute right-[3px] top-[3px] size-[4px] rounded-full bg-signal" />
    </View>
  );
}
