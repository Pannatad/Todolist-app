import Foundation

struct PlannerSession: Codable {
    struct User: Codable {
        let id: UUID
        let email: String?
    }

    let accessToken: String
    let refreshToken: String
    let expiresAt: TimeInterval
    let user: User

    enum CodingKeys: String, CodingKey {
        case accessToken = "access_token"
        case refreshToken = "refresh_token"
        case expiresAt = "expires_at"
        case user
    }

    private enum TokenKeys: String, CodingKey {
        case expiresIn = "expires_in"
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        accessToken = try values.decode(String.self, forKey: .accessToken)
        refreshToken = try values.decode(String.self, forKey: .refreshToken)
        user = try values.decode(User.self, forKey: .user)
        if let timestamp = try values.decodeIfPresent(TimeInterval.self, forKey: .expiresAt) {
            expiresAt = timestamp
        } else {
            let token = try decoder.container(keyedBy: TokenKeys.self)
            expiresAt = Date.now.timeIntervalSince1970 + (try token.decode(TimeInterval.self, forKey: .expiresIn))
        }
    }
}

enum PlannerSyncError: LocalizedError {
    case configuration
    case response
    case request(status: Int, code: String?)
    case missingRecord
    case sessionExpired
    case keychain

    var errorDescription: String? {
        switch self {
        case .configuration: return "This build is missing the web app’s Supabase configuration."
        case .response: return "Daybook couldn’t read the response from the server."
        case .request(_, "invalid_credentials"): return "Check the email and password you use on the web."
        case .request(_, "email_not_confirmed"): return "Confirm your email address before signing in."
        case .request(429, _): return "Too many requests. Try again in a moment."
        case .request: return "The server couldn’t complete the request. Try again."
        case .missingRecord: return "This item is no longer available. Sync now to update your planner."
        case .sessionExpired: return "Your session expired. Sign in again to resume syncing."
        case .keychain: return "Daybook couldn’t access your saved sign-in."
        }
    }
}

struct PlannerCloud {
    struct Configuration: Decodable {
        let url: URL
        let key: String

        init(url: URL, key: String) {
            self.url = url
            self.key = key
        }

        init(from decoder: Decoder) throws {
            enum Keys: String, CodingKey { case url, key }
            let values = try decoder.container(keyedBy: Keys.self)
            let urlText = try values.decode(String.self, forKey: .url)
            guard let url = URL(string: urlText), url.scheme == "https", url.host != nil else {
                throw PlannerSyncError.configuration
            }
            self.init(url: url, key: try values.decode(String.self, forKey: .key))
        }
    }

    let configuration: Configuration
    var network: URLSession = URLSession(configuration: .ephemeral)

    static func configured() -> Self? {
        guard let file = Bundle.main.url(forResource: "PlannerCloud", withExtension: "plist"),
              let data = try? Data(contentsOf: file),
              let config = try? PropertyListDecoder().decode(Configuration.self, from: data) else { return nil }
        return Self(configuration: config)
    }

    func signIn(email: String, password: String) async throws -> PlannerSession {
        try await token(grant: "password", payload: ["email": email, "password": password])
    }

    func refresh(_ session: PlannerSession) async throws -> PlannerSession {
        do {
            return try await token(grant: "refresh_token", payload: ["refresh_token": session.refreshToken])
        } catch PlannerSyncError.request(let status, _) where [400, 401, 403].contains(status) {
            throw PlannerSyncError.sessionExpired
        }
    }

    func signOut(_ session: PlannerSession) async throws {
        _ = try await request("auth/v1/logout", query: [.init(name: "scope", value: "local")],
                              method: "POST", session: session)
    }

    private func token(grant: String, payload: [String: String]) async throws -> PlannerSession {
        let data = try await request("auth/v1/token", query: [.init(name: "grant_type", value: grant)],
                                     method: "POST", body: try JSONEncoder().encode(payload))
        return try JSONDecoder().decode(PlannerSession.self, from: data)
    }

    func list(_ kind: EntryKind, session: PlannerSession) async throws -> [CloudRecord] {
        var results: [CloudRecord] = []
        let pageSize = 250
        while true {
            let data = try await request("rest/v1/\(kind.table)", query: [
                owner(session), .init(name: "order", value: "id.asc"),
                .init(name: "limit", value: String(pageSize)),
                .init(name: "offset", value: String(results.count))
            ], session: session)
            let page = try JSONDecoder().decode([CloudRecord].self, from: data)
            results.append(contentsOf: page)
            if page.count < pageSize { return results }
        }
    }

    func save(_ entry: PlannerEntry, original: PlannerEntry?, remoteID: String?,
              session: PlannerSession) async throws -> CloudRecord? {
        var values = entry.cloudChanges(from: original)
        if remoteID == nil { values["user_id"] = session.user.id.uuidString }
        guard !values.isEmpty else { return nil }

        let data = try await request("rest/v1/\(entry.kind.table)", query: filters(remoteID, session: session),
                                     method: remoteID == nil ? "POST" : "PATCH", session: session,
                                     body: try JSONSerialization.data(withJSONObject: values), returningRows: true)
        guard let updated = try JSONDecoder().decode([CloudRecord].self, from: data).first else {
            throw PlannerSyncError.missingRecord
        }
        return updated
    }

    func delete(_ kind: EntryKind, remoteID: String, session: PlannerSession) async throws {
        let data = try await request("rest/v1/\(kind.table)", query: filters(remoteID, session: session),
                                     method: "DELETE", session: session, returningRows: true)
        if try JSONDecoder().decode([CloudRecord].self, from: data).isEmpty {
            throw PlannerSyncError.missingRecord
        }
    }

    private func filters(_ id: String?, session: PlannerSession) -> [URLQueryItem] {
        guard let id else { return [] }
        return [owner(session), .init(name: "id", value: "eq.\(id)")]
    }

    private func owner(_ session: PlannerSession) -> URLQueryItem {
        .init(name: "user_id", value: "eq.\(session.user.id.uuidString)")
    }

    private func request(_ path: String, query: [URLQueryItem] = [], method: String = "GET",
                         session: PlannerSession? = nil, body: Data? = nil,
                         returningRows: Bool = false) async throws -> Data {
        var url = configuration.url.appending(path: path)
        url.append(queryItems: query)
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.httpMethod = method
        request.setValue(configuration.key, forHTTPHeaderField: "apikey")
        if let session {
            request.setValue("Bearer \(session.accessToken)", forHTTPHeaderField: "Authorization")
        }
        if returningRows { request.setValue("return=representation", forHTTPHeaderField: "Prefer") }
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }

        let (data, response) = try await network.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw PlannerSyncError.response }
        guard (200..<300).contains(response.statusCode) else {
            struct Failure: Decodable { let error_code: String?; let code: String? }
            let failure = try? JSONDecoder().decode(Failure.self, from: data)
            throw PlannerSyncError.request(status: response.statusCode, code: failure?.error_code ?? failure?.code)
        }
        return data
    }
}

extension EntryKind {
    var table: String { self == .task ? "tasks" : "schedule_items" }
}

extension PlannerCloud {
    func extras<Record: Decodable>(_ table: String, fields: String, session: PlannerSession) async throws -> [Record] {
        let data = try await request("rest/v1/\(table)", query: [owner(session), .init(name: "select", value: fields)],
                                     session: session)
        return try JSONDecoder().decode([Record].self, from: data)
    }

    func changeTemplate(_ template: DayTemplate, method: String, session: PlannerSession) async throws {
        let query = filters(method == "POST" ? nil : template.id.uuidString, session: session)
        var payload: Data?
        if method != "DELETE" {
            var values: [String: Any] = ["name": template.name, "version": template.version ?? 1, "schema_version": 2]
            values["blocks"] = template.blocks.jsonValue
            if method == "POST" {
                values["id"] = template.id.uuidString
                values["user_id"] = session.user.id.uuidString
            }
            payload = try JSONSerialization.data(withJSONObject: values)
        }
        let data = try await request("rest/v1/schedule_templates", query: query, method: method, session: session,
                                     body: payload, returningRows: true)
        guard try !JSONDecoder().decode([DayTemplate].self, from: data).isEmpty else { throw PlannerSyncError.missingRecord }
    }

    func removeApplication(_ application: String, session: PlannerSession) async throws {
        _ = try await request("rest/v1/schedule_items", query: [
            owner(session), .init(name: "template_application_id", value: "eq.\(application)")
        ], method: "DELETE", session: session)
    }

    func insertEvents(_ entries: [PlannerEntry], session: PlannerSession) async throws -> [CloudRecord] {
        let rows = entries.map { entry in
            var values = entry.cloudChanges(from: nil)
            values["user_id"] = session.user.id.uuidString
            return values
        }
        let data = try await request("rest/v1/schedule_items", method: "POST", session: session,
                                     body: try JSONSerialization.data(withJSONObject: rows), returningRows: true)
        return try JSONDecoder().decode([CloudRecord].self, from: data)
    }
}

extension PlannerCloud {
    func dayPlans(session: PlannerSession) async throws -> [DesktopPlan] {
        let since = Calendar.current.date(byAdding: .day, value: -60, to: .now) ?? .now
        let data = try await request("rest/v1/day_plans", query: [
            owner(session), .init(name: "select", value: "day,top_tasks,updated_at"),
            .init(name: "day", value: "gte." + CloudDate.dayKey(since, timeZone: .current)),
            .init(name: "order", value: "day.asc")
        ], session: session)
        return try DesktopPlan.decode(data)
    }

    func savePriority(_ priority: DayPriority?, rank: Int, day: String,
                      original: DesktopPlan?, session: PlannerSession) async throws -> DesktopPlan {
        var body: DesktopPlan.Row = ["top_tasks": DesktopPlan.editing(original, rank: rank, value: priority)]
        var query = [URLQueryItem]()
        if let original {
            // Compare-and-swap prevents an older phone snapshot overwriting desktop edits.
            query = [owner(session), .init(name: "day", value: "eq." + day),
                     .init(name: "updated_at", value: "eq." + original.version.replacingOccurrences(of: "+00:00", with: "Z"))]
        } else {
            body["user_id"] = session.user.id.uuidString
            body["day"] = day
        }
        let data = try await request("rest/v1/day_plans", query: query,
                                     method: original == nil ? "POST" : "PATCH", session: session,
                                     body: try JSONSerialization.data(withJSONObject: body), returningRows: true)
        guard let updated = try DesktopPlan.decode(data).first else { throw PlannerSyncError.missingRecord }
        return updated
    }
}
