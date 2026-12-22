import SwiftUI

// MARK: - 治理与可观测：superdesk 六图策略层的可视化
// 对应 TSX features/governance.tsx 的三张卡（网关 / 记忆 / 审计）。
// 这里刻意用系统控件表达信息层级：字阶靠 .font 语义、分隔靠 Divider、
// 状态色靠系统语义色，不复制 TSX 那套手写 token。
struct GovernanceView: View {
    @Environment(Store.self) private var store

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                header
                GatewayCard(policy: store.gatewayPolicy)
                MemoryCard(data: store.memory)
                AuditCard(data: store.audit)
            }
            .frame(maxWidth: 720, alignment: .leading)
            .padding(.horizontal, 28)
            .padding(.vertical, 20)
            .frame(maxWidth: .infinity)   // 让 720 的内容列在宽窗口里居中（对应 TSX mx-auto）
        }
        .background(Color(nsColor: .windowBackgroundColor))
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("常驻型个人 Agent · 策略层", systemImage: "shield.checkered")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
            Text("治理与可观测")
                .font(.system(size: 26, weight: .semibold, design: .rounded))
                .tracking(-0.03)
            Text("工具分级、记忆分层、行为记录——都是 superdesk 上的真实策略层，模型只做模型擅长的事。")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }
}

// MARK: - 卡片外壳：原生 grouped background，不用玻璃（玻璃只属于导航层）
private struct GovCard<Content: View>: View {
    let label: String
    let note: String
    let icon: String
    let delay: Double
    @ViewBuilder let content: Content

    @State private var appeared = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 6) {
                Label(label, systemImage: icon)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                Spacer(minLength: 6)
                Text(note)
                    .font(.caption2)
                    .foregroundStyle(.tertiary)
                    .lineLimit(1)
            }
            content
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(.quaternary, lineWidth: 0.5)
        }
        .opacity(appeared ? 1 : 0)
        .offset(y: appeared ? 0 : 6)
        .onAppear {
            withAnimation(.spring(response: 0.4, dampingFraction: 0.82).delay(delay)) {
                appeared = true
            }
        }
    }
}

// MARK: - 卡 1：工具网关 L0–L3
private struct GatewayCard: View {
    let policy: GatewayPolicy?

    private func levelColor(_ level: String) -> Color {
        switch level {
        case "L0": return .green
        case "L1": return .blue
        case "L2": return .orange
        case "L3": return .red
        default: return .secondary
        }
    }

    var body: some View {
        GovCard(label: "工具网关", note: "L0–L3 分级 · 模型无权自评", icon: "checkerboard.shield", delay: 0.03) {
            if let policy {
                // 工具 chip：Flow 布局交给系统，TSX 里要手写 flex-wrap + gap
                ViewThatFits {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 118), spacing: 6)], spacing: 6) {
                        ForEach(policy.tools) { tool in
                            HStack(spacing: 5) {
                                Text(tool.level)
                                    .font(.caption2.monospaced().weight(.semibold))
                                    .foregroundStyle(levelColor(tool.level))
                                Text(tool.name)
                                    .font(.caption)
                                    .lineLimit(1)
                            }
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(levelColor(tool.level).opacity(0.10), in: Capsule())
                        }
                    }
                }

                Divider().padding(.vertical, 2)

                VStack(alignment: .leading, spacing: 6) {
                    ForEach(policy.orderedLevels, id: \.level) { row in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(row.level)
                                .font(.caption2.monospaced().weight(.semibold))
                                .foregroundStyle(levelColor(row.level))
                                .frame(width: 20, alignment: .leading)
                            Text(row.why)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
            } else {
                Text("服务未提供网关策略端点（需 superdesk 新版）")
                    .font(.caption)
                    .foregroundStyle(.tertiary)
            }
        }
    }
}

// MARK: - 卡 2：记忆分层
private struct MemoryCard: View {
    let data: MemoryData?

    private func tierLabel(_ tier: String) -> String {
        switch tier {
        case "working": return "工作"
        case "episodic": return "情景"
        case "semantic": return "语义"
        case "profile": return "画像"
        default: return tier
        }
    }

    private func originLabel(_ origin: String) -> String {
        switch origin {
        case "user": return "你"
        case "tool": return "工具"
        case "web": return "网页"
        case "inferred": return "推断"
        default: return origin
        }
    }

    var body: some View {
        GovCard(label: "记忆系统", note: "分层 · 来源可溯 · 可撤销", icon: "brain", delay: 0.07) {
            let entries = data?.active ?? []
            if entries.isEmpty {
                Text("还没有沉淀的记忆。说一句「以后……」就会写成画像层记忆。")
                    .font(.caption)
                    .foregroundStyle(.tertiary)
            } else {
                VStack(spacing: 0) {
                    ForEach(entries) { entry in
                        HStack(alignment: .top, spacing: 8) {
                            Text(tierLabel(entry.tier))
                                .font(.caption2.weight(.medium))
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(.quaternary, in: RoundedRectangle(cornerRadius: 4))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(entry.value)
                                    .font(.caption)
                                    .fontWeight(.medium)
                                    .fixedSize(horizontal: false, vertical: true)
                                Text("\(entry.key) · \(entry.source)")
                                    .font(.caption2.monospaced())
                                    .foregroundStyle(.tertiary)
                                    .lineLimit(1)
                            }
                            Spacer(minLength: 4)
                            Text(originLabel(entry.origin))
                                .font(.caption2)
                                .foregroundStyle(.tertiary)
                        }
                        .padding(.vertical, 7)
                        if entry.id != entries.last?.id {
                            Divider()
                        }
                    }
                }
            }
        }
    }
}

// MARK: - 卡 3：append-only 审计
private struct AuditCard: View {
    let data: AuditData?

    private func decisionColor(_ decision: String) -> Color {
        switch decision {
        case "deny": return .red
        case "confirm": return .orange
        case "record": return .secondary
        default: return .green
        }
    }

    private func decisionLabel(_ decision: String) -> String {
        switch decision {
        case "allow": return "放行"
        case "confirm": return "待确认"
        case "deny": return "拒绝"
        case "record": return "记录"
        default: return decision
        }
    }

    var body: some View {
        GovCard(label: "行为记录", note: "append-only · 每一步都有 trace_id", icon: "waveform.path.ecg", delay: 0.11) {
            let events = Array(data?.reversed.prefix(40) ?? [])
            if events.isEmpty {
                Text("还没有行为记录。派活、批准、网关判定都会落在这里。")
                    .font(.caption)
                    .foregroundStyle(.tertiary)
            } else {
                VStack(spacing: 0) {
                    ForEach(events) { event in
                        HStack(alignment: .top, spacing: 8) {
                            Text(String(format: "%03d", event.seq))
                                .font(.caption2.monospaced())
                                .foregroundStyle(.tertiary)
                                .frame(width: 24, alignment: .leading)
                            Text(decisionLabel(event.decision))
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(decisionColor(event.decision))
                                .frame(width: 38, alignment: .leading)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(event.action)
                                    .font(.caption)
                                    .fixedSize(horizontal: false, vertical: true)
                                if let reason = event.reason {
                                    Text(reason)
                                        .font(.caption2)
                                        .foregroundStyle(.tertiary)
                                        .lineLimit(1)
                                }
                            }
                            Spacer(minLength: 4)
                            Text(String(event.traceId.prefix(8)))
                                .font(.caption2.monospaced())
                                .foregroundStyle(.tertiary)
                        }
                        .padding(.vertical, 5)
                        if event.id != events.last?.id {
                            Divider()
                        }
                    }
                }
            }
        }
    }
}
