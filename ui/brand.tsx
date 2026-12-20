import { Text, View } from "nsh";
import { SERIF } from "./type";

/**
 * 品牌章：一枚刻出来的方印，里面是衬线 B。
 * - 默认（侧栏）：象牙色印面 + 顶部受光 + 底部压深的微渐变 + 内高光/外投影（石印压在墨面上的感觉）；
 * - adaptive（浅色表面，如手机顶栏）：印与字取前景/背景，随深浅色翻转，只留一层轻影。
 */
export function BrandMark(props: { tone?: "seal" | "adaptive" }) {
  const adaptive = () => props.tone === "adaptive";
  return (
    <View
      class={`size-[24px] shrink-0 items-center justify-center rounded-[7px] ${
        adaptive() ? "bg-foreground shadow-sm" : "shadow-sm"
      }`}
      style={
        adaptive()
          ? undefined
          : {
              backgroundImage: "linear-gradient(154deg, #fdf9ef 0%, #f1e9d7 52%, #e0d2b6 100%)",
              borderWidth: 1,
              borderStyle: "solid",
              borderColor: "rgba(255,255,255,0.28)",
              boxShadow: "0 1px 2px rgba(0,0,0,0.5), 0 0 0 1px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 0 rgba(110,86,44,0.22)",
            }
      }
    >
      <Text
        class={`text-[13.5px] font-semibold leading-none ${adaptive() ? "text-background" : ""}`}
        style={{ fontFamily: SERIF, color: adaptive() ? undefined : "#1b1712" }}
      >
        B
      </Text>
    </View>
  );
}
