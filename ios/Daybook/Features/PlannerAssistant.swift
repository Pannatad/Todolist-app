import SwiftUI
import PhotosUI

struct PlannerAssistant: View {
    @ObservedObject var store: PlannerStore
    let date: Date
    let task: PlannerEntry?
    @State private var mode = "Add"
    @State private var target: UUID?
    @State private var review: PlannerEntry?
    @State private var confirmDelete = false
    @State private var prompt = ""
    @State private var photo: PhotosPickerItem?
    @State private var response = ""
    @State private var error = ""
    @State private var busy = false
    @State private var proposed: [PlannerEntry] = []
    @State private var preview = false
    @AppStorage("planner.webServer") private var server = defaultServer

    private static var defaultServer: String {
        #if targetEnvironment(simulator)
        "http://127.0.0.1:5173"
        #else
        ""
        #endif
    }

    private var events: [PlannerEntry] { store.events(on: date) }
    private var selected: PlannerEntry? { events.first { $0.id == target } }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(task?.title ?? date.formatted(.dateTime.weekday(.wide).month().day())).font(.headline)
                    if task == nil {
                        Picker("Action", selection: $mode) {
                            ForEach(["Add", "Change", "Delete", "Ask"], id: \.self) { Text($0) }
                        }.pickerStyle(.segmented).disabled(busy)
                        if mode == "Change" || mode == "Delete" {
                            Picker("Event", selection: $target) {
                                Text("Choose").tag(UUID?.none)
                                ForEach(events) { event in
                                    Text("\(event.clock) · \(event.title)").tag(Optional(event.id))
                                }
                            }.disabled(busy)
                        }
                    }
                    if mode != "Delete" {
                        TextField(task == nil ? "What would you like to do?" : "Help me break this down…", text: $prompt, axis: .vertical)
                            .lineLimit(2...8)
                    }
                    if task == nil && mode == "Add" {
                        PhotosPicker(selection: $photo, matching: .images) {
                            Label(photo == nil ? "Import photo" : "Change photo", systemImage: "photo")
                        }
                        if photo != nil { Button("Remove photo") { photo = nil } }
                    }
                    if mode == "Delete" {
                        Button("Delete event", role: .destructive) { confirmDelete = true }.disabled(selected == nil)
                    } else {
                        Button {
                            Task { await send() }
                        } label: {
                            if busy { ProgressView() }
                            else { Label("Send", systemImage: "arrow.up.circle.fill") }
                        }.disabled(busy || (mode == "Change" && selected == nil))
                    }
                } footer: {
                    Text(task == nil ? "Sends your prompt, the day’s events and any selected photo to your web assistant." :
                            "Sends this task and your question to your web assistant.")
                }
                if !error.isEmpty { Text(error).foregroundStyle(.red) }
                if !response.isEmpty { Text(response).textSelection(.enabled) }
                if !proposed.isEmpty { Button("Review \(proposed.count) events") { preview = true } }
                DisclosureGroup("Web server") {
                    TextField("https://…", text: $server).textInputAutocapitalization(.never).keyboardType(.URL)
                }
            }
            .onChange(of: mode) {
                response = ""
                error = ""
                photo = nil
            }
            .confirmationDialog("Delete this event on the selected day?", isPresented: $confirmDelete, titleVisibility: .visible) {
                if let selected {
                    Button("Delete", role: .destructive) {
                        let owner = store.account?.id
                        Task {
                            if selected.recurrence != nil {
                                let original = store.editableEntry(selected)
                                var updated = original
                                updated.recurrence?.exceptions.append(selected.dateKey)
                                _ = await store.save(updated, original: original, accountID: owner)
                            } else { _ = await store.delete(selected, accountID: owner) }
                            target = nil
                        }
                    }
                }
            }
            .sheet(item: $review) { proposal in
                if let selected {
                    let owner = store.account?.id
                    EntryEditor(entry: proposal, occurrence: selected, isNew: false, store: store) { edited in
                        await store.save(edited, original: store.editableEntry(selected), accountID: owner)
                    } delete: {
                        await store.delete(selected, accountID: owner)
                    }
                }
            }
            .navigationTitle("Assistant").navigationBarTitleDisplayMode(.inline)
            .sheet(isPresented: $preview, onDismiss: { proposed = [] }) {
                DayBuilder(store: store, date: date, crafting: true, drafts: proposed)
            }
        }
    }

    private func send() async {
        error = ""
        response = ""
        proposed = []
        guard let url = URL(string: server), let host = url.host,
              url.scheme == "https" || (url.scheme == "http" && ["localhost", "127.0.0.1"].contains(host)) else {
            error = "Enter your web app’s HTTPS address under Web server."
            return
        }
        busy = true
        defer { busy = false }
        do {
            let instruction: String
            if let task {
                instruction = "Give concise practical advice for \(task.title). Notes: \(task.detail). Question: \(prompt)"
            } else {
                let schedule = store.events(on: date).map { "\($0.clock) \($0.title) \($0.duration) min" }
                if mode == "Ask" {
                    instruction = "Answer concisely about this schedule: \(schedule). Question: \(prompt)"
                } else {
                    let action = selected.flatMap { mode == "Change" ? "Return exactly one revised event for \($0.clock) \($0.title), duration \($0.duration) minutes." : nil } ?? "Propose new events."
                    instruction = """
                    \(action) Date: \(CloudDate.dayKey(date, timeZone: .current)).
                    Existing events: \(schedule). Request: \(prompt). Extract events from any attached timetable.
                    Return only JSON array of {"title":"name","startTime":"HH:mm","duration":60,"category":"Other"}.
                    """
                }
            }
            var contents: [Any] = [["text": instruction]]
            if let photo, task == nil {
                guard let data = try await photo.loadTransferable(type: Data.self),
                      let image = UIImage(data: data), let jpeg = image.jpegData(compressionQuality: 0.75) else {
                    error = "Choose another photo."
                    return
                }
                contents.append(["inlineData": ["mimeType": "image/jpeg", "data": jpeg.base64EncodedString()]])
            }
            var request = URLRequest(url: url.appending(path: "api/ai/generate"))
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: ["contents": contents])
            let (data, result) = try await URLSession.shared.data(for: request)
            struct Reply: Decodable { let text: String }
            guard (result as? HTTPURLResponse)?.statusCode == 200 else { throw PlannerSyncError.response }
            let text = try JSONDecoder().decode(Reply.self, from: data).text
            if task == nil, mode != "Ask", let start = text.firstIndex(of: "["), let end = text.lastIndex(of: "]"), start <= end,
               let blocks = try? JSONDecoder().decode([PlanBlock].self, from: Data(text[start...end].utf8)) {
                if mode == "Change", var event = selected, let first = blocks.first, let change = first.event(on: date) {
                    event.title = change.title
                    event.start = change.start
                    event.end = change.end
                    event.category = first.category ?? event.category
                    review = event
                    return
                }
                proposed = blocks.compactMap { $0.event(on: date) }
                if proposed.isEmpty { error = "No events found." }
                else { preview = true }
            } else { response = text }
        } catch {
            self.error = "Couldn’t reach the assistant. Check the web server and its AI settings."
        }
    }
}
