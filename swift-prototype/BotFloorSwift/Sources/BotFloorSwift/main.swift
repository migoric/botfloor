import SwiftUI
import AppKit

@main
struct BotFloorSwiftApp: App {
    @State private var store = Store()
    // 验证用：命令行传 -dark 强制深色，便于确定性截图
    private var forceDark: Bool { CommandLine.arguments.contains("-dark") }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
                .frame(minWidth: 900, minHeight: 620)
                .preferredColorScheme(forceDark ? .dark : nil)
        }
        .windowStyle(.titleBar)
        .windowToolbarStyle(.unified)
        .defaultSize(width: 1180, height: 760)
        .commands {
            CommandGroup(replacing: .newItem) {}
        }
    }
}
