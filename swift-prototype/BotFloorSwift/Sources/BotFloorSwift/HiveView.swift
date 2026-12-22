import SwiftUI

/// 层级灰需要具体 Color 时（填色/描边/三元），用 NSColor 桥接；
/// .quaternary/.tertiary 是 ShapeStyle，不能直接当 Color 用。
private extension Color {
    static let faintGray = Color(nsColor: .tertiaryLabelColor)
    static let hairlineGray = Color(nsColor: .quaternaryLabelColor)
}

// MARK: - 蜂巢：一次派活的全部专员，摊成一张会呼吸的蜂窝
// 对应 TSX features/hive.tsx。六边形在 SwiftUI 里是一个 Path 六顶点，
// 取代 TSX 用「上下三角 + 矩形」拼出来的 clip-path hack。

private enum Hex {
    static let w: CGFloat = 164
    static let h: CGFloat = 190
    static let overlap: CGFloat = 44

    /// pointy-top 六边形：尖朝上下，左右是垂直边（对齐 TSX 的三角形拼法）
    static func path(inset: CGFloat = 0) -> Path {
        let x = inset, y = inset
        let w = Self.w - inset * 2, h = Self.h - inset * 2
        let tip = h * 0.247          // 47/190
        var p = Path()
        p.move(to: CGPoint(x: x + w / 2, y: y))
        p.addLine(to: CGPoint(x: x + w, y: y + tip))
        p.addLine(to: CGPoint(x: x + w, y: y + h - tip))
        p.addLine(to: CGPoint(x: x + w / 2, y: y + h))
        p.addLine(to: CGPoint(x: x, y: y + h - tip))
        p.addLine(to: CGPoint(x: x, y: y + tip))
        p.closeSubpath()
        return p
    }

    /// hue 1–5 映射到系统的五种语义色，深浅色自动跟随
    static func tint(_ hue: Int) -> Color {
        switch hue {
        case 1: return .blue
        case 2: return .teal
        case 3: return .purple
        case 4: return .pink
        case 5: return .indigo
        default: return .gray
        }
    }
}

struct HiveView: View {
    @Environment(Store.self) private var store

    /// 与 TSX combRows 同构：3 行咬合，小助（router）在中心，新建专员格收尾
    private var rows: [[HiveBot?]] {
        let bots = store.hive?.bots ?? []
        func byId(_ id: String) -> HiveBot? { bots.first { $0.id == id } }
        let customs = bots.filter { !$0.builtin && !$0.isRouter }
        return [
            [byId("research"), byId("writer")],
            [byId("ops"), byId("assistant"), byId("coder")],
            [byId("translator"), nil],                       // nil = 新建专员格
        ] + stride(from: 0, to: customs.count, by: 3).map { i in
            Array(customs[i..<min(i + 3, customs.count)])
        }
    }

    var body: some View {
        HSplitView {
            GeometryReader { geo in
                ScrollView {
                    VStack(spacing: 0) {
                        HiveHeader()
                        // 蜂窝：三行负边距咬合，行的水平偏移让六边形错开
                        VStack(spacing: -Hex.overlap) {
                            ForEach(Array(rows.enumerated()), id: \.offset) { ri, row in
                                HStack(spacing: 0) {
                                    ForEach(Array(row.enumerated()), id: \.offset) { ci, bot in
                                        HexCell(bot: bot, isRouter: bot?.isRouter ?? false,
                                                index: ri * 3 + ci)
                                    }
                                }
                                .frame(height: Hex.h)
                                // 2 格行右移半格，3 格行居中，与六边形咬合
                                .padding(.leading, row.count < 3 ? Hex.w / 2 : 0)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.top, 12)
                        .padding(.bottom, 24)

                        HStack(spacing: 16) {
                            legend(.blue, "在忙 · 身份色描边")
                            legend(.orange, "等你批准 · 琥珀描边")
                            legend(.hairlineGray, "空闲")
                        }
                        .font(.caption2)
                        .foregroundStyle(.tertiary)
                    }
                    .frame(minWidth: geo.size.width)
                }
            }
            .frame(minWidth: 560)

            HiveAside()
                .frame(minWidth: 280, idealWidth: 300, maxWidth: 340)
        }
        .background(Color(nsColor: .windowBackgroundColor))
    }

    private func legend(_ color: Color, _ text: String) -> some View {
        HStack(spacing: 5) {
            Circle().fill(color).frame(width: 6, height: 6)
            Text(text)
        }
    }
}

// MARK: - 蜂窝顶栏
private struct HiveHeader: View {
    @Environment(Store.self) private var store

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("HIVE · 蜂巢调度台")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.tertiary)
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text("蜂巢")
                            .font(.system(size: 26, weight: .semibold, design: .rounded))
                            .tracking(-0.03)
                        Text("一句话派进来，专员各自开一段独立会话，小助把结果汇总回去")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
                Spacer()
                Button("快捷派活", systemImage: "bolt.fill") {}
                    .buttonStyle(.glassProminent)
                    .tint(.accentColor)
            }
            // 汇总条：数字用等宽，跟随系统 Dynamic Type
            if let s = store.hive?.summary {
                HStack(spacing: 10) {
                    stat(s.inFlight, "在飞", color: s.inFlight > 0 ? .blue : .secondary)
                    Text("·").foregroundStyle(.quaternary)
                    stat(s.needsAction, "待你拍板", color: s.needsAction > 0 ? .orange : .secondary)
                    Text("·").foregroundStyle(.quaternary)
                    Text("\(s.working + s.waiting) 位在忙 · \(s.idle) 位空闲 · 累计 \(Int(s.tokensTotal)) tok")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .padding(.horizontal, 28)
        .padding(.top, 20)
    }

    private func stat(_ n: Int, _ label: String, color: Color) -> some View {
        HStack(spacing: 4) {
            Circle().fill(color).frame(width: 6, height: 6)
            Text("\(n) \(label)")
                .font(.caption.monospacedDigit())
                .foregroundStyle(color == .secondary ? .secondary : color)
        }
    }
}

// MARK: - 单个六边形格
private struct HexCell: View {
    @Environment(Store.self) private var store
    let bot: HiveBot?
    let isRouter: Bool
    let index: Int
    @State private var appeared = false

    private var selected: Bool {
        guard let bot else { return false }
        return store.selectedBotId == bot.id
    }

    private var ring: Color {
        guard let bot else { return .hairlineGray }
        if selected { return .accentColor }
        if bot.waiting { return .orange }
        if bot.working { return Hex.tint(bot.hue) }
        if isRouter { return .primary }
        return .hairlineGray
    }

    private var statusText: String {
        guard let bot else { return "新建专员" }
        if isRouter {
            return bot.waiting ? "有人等你拍板" : bot.working ? "正在调度" : "待命 · 等你派活"
        }
        return bot.waiting ? "等你批准" : bot.working ? "在忙" : "空闲"
    }

    var body: some View {
        ZStack {
            // 外描边（状态色）+ 内填充（卡片底 + 身份色淡光），两层 Path 就是 2px 描边
            Hex.path().fill(ring)
            Hex.path(inset: 2).fill(Color(nsColor: .controlBackgroundColor))
            if let bot, bot.working && !isRouter {
                Hex.path(inset: 2).fill(Hex.tint(bot.hue).opacity(0.08))
            }

            if let bot {
                VStack(spacing: 3) {
                    ZStack {
                        Circle().fill((isRouter ? Color.primary : Hex.tint(bot.hue)).opacity(0.12))
                            .frame(width: isRouter ? 52 : 44, height: isRouter ? 52 : 44)
                        Image(systemName: symbol(for: bot))
                            .font(.system(size: isRouter ? 22 : 18, weight: .medium))
                            .foregroundStyle(isRouter ? .primary : Hex.tint(bot.hue))
                    }
                    Text(bot.name)
                        .font(.system(size: 14, weight: .semibold))
                        .lineLimit(1)
                    Text(bot.role)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                    HStack(spacing: 4) {
                        Circle().fill(bot.waiting ? .orange : bot.working ? .green : .secondary)
                            .frame(width: 5, height: 5)
                        Text(statusText)
                            .font(.caption2)
                            .foregroundStyle(bot.waiting ? .orange : .secondary)
                    }
                    if !isRouter {
                        Text("\(bot.stats.total) 次 · \(bot.stats.tokens) tok")
                            .font(.caption2.monospacedDigit())
                            .foregroundStyle(.tertiary)
                    }
                }
                .contentShape(Hex.path())
                .onTapGesture {
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.82)) {
                        store.selectedBotId = selected ? nil : bot.id
                    }
                }
            } else {
                // 新建专员格
                Button {
                    // 原型：仅演示入口存在
                } label: {
                    VStack(spacing: 6) {
                        Image(systemName: "plus")
                            .font(.system(size: 18, weight: .medium))
                            .foregroundStyle(.primary)
                            .frame(width: 32, height: 32)
                            .background(.primary.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                        Text("新建专员").font(.caption.weight(.medium))
                        Text("一句话职责 + 技能").font(.caption2).foregroundStyle(.tertiary)
                    }
                }
                .buttonStyle(.plain)
            }
        }
        .frame(width: Hex.w, height: Hex.h)
        .opacity(appeared ? 1 : 0)
        .scaleEffect(appeared ? 1 : 0.88)
        .offset(y: appeared ? 0 : 10)
        .onAppear {
            withAnimation(.spring(response: 0.45, dampingFraction: 0.78).delay(Double(index) * 0.04)) {
                appeared = true
            }
        }
    }

    private func symbol(for bot: HiveBot) -> String {
        if isRouter { return "waveform.path.ecg" }
        switch bot.kind {
        case "ops": return "desktopcomputer"
        case "code": return "chevron.left.forwardslash.chevron.right"
        default: return "sparkles"
        }
    }
}

// MARK: - 右侧：蜂巢概览 / 专员档案
private struct HiveAside: View {
    @Environment(Store.self) private var store

    private var focused: HiveBot? {
        guard let id = store.selectedBotId else { return nil }
        return store.hive?.bots.first { $0.id == id }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let bot = focused {
                BotProfile(bot: bot)
            } else {
                HiveLive()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(16)
        .background(Color(nsColor: .windowBackgroundColor))
        .overlay(alignment: .leading) {
            Rectangle().fill(.quaternary).frame(width: 0.5)
        }
    }
}

private struct HiveLive: View {
    @Environment(Store.self) private var store

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 8) {
                Label("LIVE · 此刻的蜂巢", systemImage: "waveform")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                let active = store.tasks.filter { $0.state != .done }
                if active.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("蜂巢很安静").font(.subheadline.weight(.medium))
                        Text("一句话派进来，小助会挑最合适的专员；要动你电脑或改代码的地方会停下来等你批准。")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    .padding(14)
                    .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
                } else {
                    ForEach(active.prefix(6)) { task in
                        HStack(alignment: .top, spacing: 8) {
                            Circle().fill(task.state == .needsApproval ? .orange : .blue)
                                .frame(width: 6, height: 6).padding(.top, 5)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(task.title)
                                    .font(.caption)
                                    .lineLimit(2)
                                    .fixedSize(horizontal: false, vertical: true)
                                Text("\(task.botName) · \(task.state == .needsApproval ? "等你批准" : "进行中")")
                                    .font(.caption2).foregroundStyle(.tertiary)
                            }
                        }
                    }
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                Text("蜂窝里都有谁").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                ForEach(store.hive?.bots ?? []) { bot in
                    Button {
                        withAnimation(.spring(response: 0.35, dampingFraction: 0.82)) {
                            store.selectedBotId = bot.id
                        }
                    } label: {
                        HStack(spacing: 8) {
                            Circle().fill(Hex.tint(bot.hue)).frame(width: 8, height: 8)
                            Text(bot.name).font(.caption.weight(.medium)).frame(width: 38, alignment: .leading)
                            Text(bot.role).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            Spacer()
                            Text(bot.isRouter ? "待命" : bot.waiting ? "待批准" : bot.working ? "在忙" : "空闲")
                                .font(.caption2).foregroundStyle(bot.waiting ? Color.orange : Color.faintGray)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .frame(height: 28)
                }
            }
        }
    }
}

private struct BotProfile: View {
    @Environment(Store.self) private var store
    let bot: HiveBot

    private var trustText: String {
        switch bot.trust {
        case "approval": return "动手前要你批准（写操作先挂起）"
        case "router": return "只调度不亲自动手，不直接改任何东西"
        default: return "在独立上下文直接产出成品，不改本机"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("专员档案").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                Spacer()
                Button {
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.82)) {
                        store.selectedBotId = nil
                    }
                } label: {
                    Image(systemName: "xmark").font(.caption)
                }
                .buttonStyle(.plain)
            }

            HStack(spacing: 12) {
                ZStack {
                    Circle().fill(Hex.tint(bot.hue).opacity(0.12)).frame(width: 48, height: 48)
                    Image(systemName: bot.isRouter ? "waveform.path.ecg" : "sparkles")
                        .font(.system(size: 20, weight: .medium))
                        .foregroundStyle(Hex.tint(bot.hue))
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(bot.name).font(.system(size: 20, weight: .semibold, design: .rounded))
                    HStack(spacing: 4) {
                        Text(bot.role).font(.caption).foregroundStyle(.secondary)
                        Text("·").foregroundStyle(.quaternary)
                        Circle().fill(bot.waiting ? .orange : bot.working ? .green : .secondary)
                            .frame(width: 5, height: 5)
                        Text(bot.waiting ? "等你批准" : bot.working ? "在忙" : "空闲")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
            }

            Text(bot.brief).font(.caption).foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)

            VStack(alignment: .leading, spacing: 6) {
                Text("会的本事").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                WrapChips(items: bot.skills.isEmpty ? ["通用文本"] : bot.skills, style: .outline)
            }

            if !bot.tools.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text("带的工具").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    WrapChips(items: bot.tools, style: .mono)
                }
            }

            HStack(alignment: .top, spacing: 8) {
                Image(systemName: bot.trust == "approval" ? "hand.raised" : "checkmark.shield")
                    .font(.caption).foregroundStyle(bot.trust == "approval" ? .orange : .green)
                Text(trustText).font(.caption).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(10)
            .background(.quaternary.opacity(0.4), in: RoundedRectangle(cornerRadius: 8))

            HStack(spacing: 8) {
                metric("\(bot.stats.total)", "经手")
                metric("\(bot.stats.done)", "完成")
                metric("\(bot.stats.tokens)", "tokens")
            }

            if !bot.rules.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text("长期规矩 · \(bot.rules.count) 条")
                        .font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    ForEach(bot.rules) { rule in
                        HStack(alignment: .top, spacing: 6) {
                            Image(systemName: "hexagon").font(.caption2).foregroundStyle(Color.accentColor)
                            Text(rule.text).font(.caption).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
            }

            Button(bot.isRouter ? "快捷派活，让小助分" : "派活给 \(bot.name)", systemImage: "paperplane.fill") {}
                .buttonStyle(.glassProminent)
                .tint(.accentColor)
        }
    }

    private func metric(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.caption2).foregroundStyle(.tertiary)
            Text(value).font(.system(size: 17, weight: .semibold)).monospacedDigit()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 8))
    }
}

/// 简单的流式 chip 排布——SwiftUI 没有 flex-wrap，用 LazyVGrid 自适应列宽近似
private struct WrapChips: View {
    enum Style { case outline, mono }
    let items: [String]
    let style: Style

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 64), spacing: 6)], alignment: .leading, spacing: 6) {
            ForEach(items, id: \.self) { item in
                Text(item)
                    .font(style == .mono ? .caption2.monospaced() : .caption2)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(.quaternary, in: Capsule())
            }
        }
    }
}
