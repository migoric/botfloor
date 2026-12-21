import Foundation

// MARK: - 后端契约（对齐 superdesk /board, /bots）

struct Board: Decodable {
    let summary: Summary
    let needsAction: [TaskRecord]
    let recent: [TaskRecord]

    struct Summary: Decodable {
        let total: Int
        let inFlight: Int
        let needsAction: Int
    }
}

struct TaskRecord: Decodable, Identifiable {
    let taskId: String
    let status: String
    let spec: Spec
    let createdAt: Int64
    var startedAt: Int64?
    var result: ResultPayload?

    var id: String { taskId }

    struct Spec: Decodable {
        let messages: [Message]
        let source: String?
    }

    struct Message: Decodable {
        let role: String
        // content 可能是字符串，也可能是 tool_use 数组——只需要第一个 user 文本
        let content: Content

        enum Content: Decodable {
            case text(String)
            case blocks([Block])

            init(from decoder: Decoder) throws {
                let c = try decoder.singleValueContainer()
                if let s = try? c.decode(String.self) {
                    self = .text(s)
                } else if let arr = try? c.decode([Block].self) {
                    self = .blocks(arr)
                } else {
                    self = .text("")
                }
            }

            var userText: String? {
                switch self {
                case .text(let s): return s
                case .blocks: return nil
                }
            }
        }

        struct Block: Decodable {
            let type: String?
            let name: String?
            let input: ApproveInput?
        }

        struct ApproveInput: Decodable {
            let why: String?
            let id: String?
        }
    }

    struct ResultPayload: Decodable {
        let trace: Trace?
    }

    struct Trace: Decodable {
        let traceId: String?
        let spans: [Span]?
    }

    struct Span: Decodable {
        let events: [TraceEvent]?
    }

    struct TraceEvent: Decodable {
        let name: String?
        let body: EventBody?
    }

    struct EventBody: Decodable {
        let tool: String?
        let approved: Bool?
        let decidedBy: String?
    }
}

struct BotsResponse: Decodable {
    let bots: [Bot]

    struct Bot: Decodable, Identifiable {
        let id: String
        let name: String
        let role: String
        let hue: Int
        var skills: [String]?
    }
}

// MARK: - 视图模型

enum TaskState: String {
    case needsApproval = "needs_approval"
    case inFlight = "in_flight"
    case queued
    case done
    case failed
    case unknown

    init(from status: String) {
        switch status {
        case "needs_approval", "suspended": self = .needsApproval
        case "in_flight", "running": self = .inFlight
        case "queued", "pending": self = .queued
        case "succeeded", "done": self = .done
        case "failed": self = .failed
        default: self = .unknown
        }
    }
}

struct DisplayTask: Identifiable {
    let id: String
    let title: String
    let source: String
    let state: TaskState
    let createdAt: Int64
    let approvalWhy: String?
    let botName: String
    let botHue: Int

    static func from(_ record: TaskRecord, bots: [BotsResponse.Bot]) -> DisplayTask {
        let title = record.spec.messages.first(where: { $0.role == "user" })?
            .content.userText ?? "（无标题任务）"

        // 从 trace 里找 approval.decided + tool.input 组装「需要你批准」的文案
        var why: String? = nil
        for span in record.result?.trace?.spans ?? [] {
            for ev in span.events ?? [] {
                if ev.name == "tool.input", let w = ev.body?.tool {
                    why = w
                }
            }
        }
        // 从 spec 里的 tool_use 找 why
        for msg in record.spec.messages {
            if case .blocks(let blocks) = msg.content {
                for b in blocks {
                    if let w = b.input?.why { why = w }
                }
            }
        }

        let state = TaskState(from: record.status)
        let bot = bots.first
        return DisplayTask(
            id: record.taskId,
            title: title,
            source: record.spec.source ?? "unknown",
            state: state,
            createdAt: record.createdAt,
            approvalWhy: state == .needsApproval ? (why ?? "有一项操作等你拍板") : nil,
            botName: bot?.name ?? "小助",
            botHue: bot?.hue ?? 0
        )
    }
}
