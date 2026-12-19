import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { Button } from "../ui/button";
import { composerRef, dispatch, draft, routePreview } from "./store";

/**
 * 派活行：像 Things 的快速录入 / Linear 的新建行——不是一张卡片，就是列表上方的一行。
 * 左侧一个加号，中间是输入；输入时右侧安静地告诉你交给谁、要不要批准。
 */
export function Composer() {
  const route = () => routePreview();
  return (
    <View class="h-11 flex-row items-center gap-2.5 border-b border-border px-4 transition-colors duration-100 focus-within:bg-card">
      <View class="relative size-3.5 shrink-0 items-center justify-center">
        <View class="h-[1.5px] w-2.5 rounded-full bg-faint" />
        <View class="absolute h-2.5 w-[1.5px] rounded-full bg-faint" />
      </View>

      <Input
        ref={composerRef}
        testID="dispatch"
        value={draft()}
        onChange={({ value }) => draft.set(value)}
        onSubmit={() => dispatch()}
        submitBehavior="submit"
        returnKeyType="send"
        placeholder="派一个活，比如：帮我写封邮件"
        class="h-9 min-w-0 flex-1 bg-transparent px-0 text-[13px] text-foreground placeholder:text-faint"
      />

      <If when={route()}>
        {(bot) => (
          <View class="flex-row items-center gap-1.5">
            <Text class="text-xs text-muted-foreground">{`交给 ${bot().name}`}</Text>
            <If when={bot().acts}>
              <Text class="text-[11px] text-approval">需批准</Text>
            </If>
          </View>
        )}
      </If>

      <If when={draft().trim().length > 0} else={<Text class="rounded border border-border px-1 py-px text-[10px] text-faint">⏎</Text>}>
        <Button label="派活" size="sm" onPress={dispatch} />
      </If>
    </View>
  );
}
