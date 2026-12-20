import { Text, View } from "nsh";

/** 品牌标：钴蓝方章里一个白 B。旁边跟字标 BotFloor，两者一起出现。 */
export function BrandMark() {
  return (
    <View class="size-[18px] shrink-0 items-center justify-center rounded-[5px] bg-primary">
      <Text class="text-[11px] font-bold leading-none text-primary-foreground">B</Text>
    </View>
  );
}
