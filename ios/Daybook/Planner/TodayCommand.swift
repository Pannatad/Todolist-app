import Foundation
import JavaScriptCore

struct TodayCommand: Decodable {
    let day: String
    var view: String?
    var action: String?
    var kind: String?
    var id: UUID?
    var title: String?
    var category: String?
    var notes: String?
    var minutes: Int?
    var rank: Int?
    var time: String?
    var date: String?
    var prompt: String?
    var message: String?

    // Execute only the bundled parser. Requests and model replies are arguments.
    static func parse(_ arguments: [String: Any]) throws -> Self {
        try run("TodayCommands", function: "todayCommand", arguments: arguments)
    }

    static func run<T: Decodable>(_ resource: String, function: String, arguments: [String: Any]) throws -> T {
        guard let url = Bundle.main.url(forResource: resource, withExtension: "js"),
              let context = JSContext() else { throw PlannerSyncError.response }
        let script = try String(contentsOf: url, encoding: .utf8)
        context.evaluateScript(script.replacingOccurrences(of: "export default function", with: "function"))
        guard let result = context.objectForKeyedSubscript(function)?.call(withArguments: [arguments])?.toDictionary(),
              context.exception == nil else { throw PlannerSyncError.response }
        return try JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: result))
    }

    static func ask(_ prompt: String, server: String) async throws -> String {
        guard let url = URL(string: server), let host = url.host,
              url.scheme == "https" || (url.scheme == "http" && ["localhost", "127.0.0.1"].contains(host))
        else { throw PlannerSyncError.response }
        var request = URLRequest(url: url.appending(path: "api/ai/generate"), timeoutInterval: 40)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["contents": [["text": prompt]]])
        let (data, result) = try await URLSession.shared.data(for: request)
        struct Reply: Decodable { let text: String }
        guard (result as? HTTPURLResponse)?.statusCode == 200 else { throw PlannerSyncError.response }
        return try JSONDecoder().decode(Reply.self, from: data).text
    }
}
