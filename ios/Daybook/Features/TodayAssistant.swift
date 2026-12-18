import SwiftUI

struct TodayAssistant: View {
    private struct Draft: Identifiable {
        let entry: PlannerEntry
        var original: PlannerEntry?
        var id: UUID { entry.id }
    }

    @ObservedObject var store: PlannerStore
    @State var day: Date
    @Environment(\.dismiss) private var dismiss
    @AppStorage("planner.webServer") private var server = PlannerAssistant.defaultServer
    @State private var input = ""
    private struct Message: Identifiable {
        let id = UUID()
        let text: String
        var user = false
        var section: String?
        var pending = false
    }
    @State private var messages: [Message] = []
    @State private var settings = false
    @State private var busy = false
    private var view: String? { messages.last?.section }
    @State private var draft: Draft?
    @State private var deleting: PlannerEntry?
    @State private var priorityDraft: PriorityDraft?
    @FocusState private var typing: Bool

    private var slots: [Int: DayPriority] { store.priorities(on: day) }
    private var rows: [PlannerEntry] { view == "tasks" ? store.tasks : store.events(on: day) }

    private func answer(_ text: String, section: String? = nil) {
        if messages.last?.pending == true { messages.removeLast() }
        messages.append(Message(text: text, section: section))
    }

    private func reviewClosed() {
        if messages.last?.pending == true { answer("No changes made.") }
    }

    private func summary(_ section: String?) -> String {
        let label = day.formatted(.dateTime.weekday().month().day())
        if section == "priorities" { return "Your priorities for " + label }
        if section == "tasks" { return store.tasks.isEmpty ? "You have no tasks yet." : "Here are your tasks." }
        let count = store.events(on: day).count
        return count == 0 ? "Your schedule is clear on \(label)." : "\(count) \(count == 1 ? "event" : "events") on \(label)"
    }

    private var snapshot: some View {
        VStack(alignment: .leading, spacing: 10) {
            if view == "priorities" {
                ForEach(1...3, id: \.self) { index in
                    Button { editPriority(index, slots[index]?.title) } label: {
                        Text("\(index).  \(slots[index]?.title ?? "Set priority")")
                            .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                    }
                }
                if let empty = (1...3).first(where: { slots[$0] == nil }) {
                    PrioritySuggestions(day: day, entries: store.tasks.filter {
                        $0.hasDueDate && Calendar.current.isDate($0.start, inSameDayAs: day)
                    } + store.events(on: day), priorities: slots) { title in
                        store.setPriority(DayPriority(title: title), at: empty, on: day)
                    }.id(day)
                }
            } else {
                let kind: EntryKind = view == "tasks" ? .task : .event
                Button("Add " + kind.rawValue, systemImage: "plus") {
                    draft = Draft(entry: .draft(kind, date: day))
                }.frame(minHeight: 38)
                ForEach(rows) { item in
                    Divider()
                    Button { draft = Draft(entry: item, original: item) } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(item.title).strikethrough(item.isComplete)
                                Text(item.kind == .event ? item.timeRange : item.hasDueDate ? item.start.formatted() : "No deadline")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                        }.contentShape(Rectangle())
                    }.buttonStyle(.plain)
                }
            }
        }
        .padding(14)
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.secondary.opacity(0.25)))
    }

    private func bubble(_ message: Message) -> some View {
        Text(message.text)
            .textSelection(.enabled)
            .padding(.vertical, 10).padding(.horizontal, 14)
            .foregroundStyle(message.user ? Color.white : Color.primary)
            .background(message.user ? PlannerStyle.accent : Color(uiColor: .secondarySystemBackground),
                        in: RoundedRectangle(cornerRadius: 18))
            .padding(message.user ? .leading : .trailing, 32)
            .frame(maxWidth: .infinity, alignment: message.user ? .trailing : .leading)
            .accessibilityLabel((message.user ? "You, " : "Assistant, ") + message.text)
    }

    private var conversation: some View {
        ScrollViewReader { reader in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    bubble(Message(text: "What would you like to plan?"))
                    if messages.isEmpty {
                        ForEach(["When am I free?", "Add a task", "Set priority 1"], id: \.self) { text in
                            Button(text) { Task { await send(text) } }
                                .buttonStyle(.bordered).buttonBorderShape(.capsule)
                        }
                    }
                    ForEach(messages) { message in
                        bubble(message).id(message.id)
                    }
                    if busy { ProgressView("Thinking…").font(.caption) }
                    if view != nil { snapshot }
                }.padding()
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: messages.last?.id) { _, id in
                if let id { reader.scrollTo(id, anchor: .top) }
            }
        }
    }

    private func shortcut(_ label: String, _ icon: String) -> some View {
        Button(label, systemImage: icon) { Task { await send("Show my " + label.lowercased()) } }
            .font(.subheadline).buttonStyle(.bordered).buttonBorderShape(.capsule)
    }

    private var composer: some View {
        VStack(spacing: 8) {
            Divider()
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    shortcut("Schedule", "calendar")
                    shortcut("Tasks", "checklist")
                    shortcut("Priorities", "flag")
                }.padding(.horizontal)
            }
            HStack(alignment: .bottom) {
                TextField("Message assistant…", text: $input, axis: .vertical)
                    .focused($typing).lineLimit(1...4).padding(.vertical, 8)
                Button {
                    let text = input
                    input = ""
                    Task { await send(text) }
                } label: {
                    Image(systemName: "arrow.up.circle.fill").font(.largeTitle)
                }.accessibilityLabel("Send")
                    .disabled(input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .padding(.leading, 16).padding(6)
            .background(Color(uiColor: .secondarySystemBackground), in: RoundedRectangle(cornerRadius: 24))
            .padding(.horizontal)
            DatePicker("Planning date", selection: Binding(get: { day }, set: { date in
                day = date
                Task { await send("Show my schedule on " + CloudDate.dayKey(date, timeZone: .current)) }
            }), displayedComponents: .date).labelsHidden().scaleEffect(0.85)
        }
    }

    var body: some View {
        NavigationStack {
            conversation
            .safeAreaInset(edge: .bottom) { composer.background(.background) }
            .disabled(busy)
            .navigationTitle("AI assistant").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Settings", systemImage: "info.circle") { settings = true }
                }
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
            .sheet(isPresented: $settings) {
                NavigationStack {
                    Form {
                        Section("Web server") {
                            TextField("https://…", text: $server).textInputAutocapitalization(.never).autocorrectionDisabled()
                        }
                        Text("Chat history clears when you close the assistant. For complex requests, your web assistant receives recent messages, tasks, priorities and the selected day’s events.")
                    }
                    .navigationTitle("About this chat").navigationBarTitleDisplayMode(.inline)
                    .toolbar { Button("Done") { settings = false } }
                }.presentationDetents([.medium, .large])
            }
            .sheet(item: $draft, onDismiss: reviewClosed) { review in
                let owner = store.account?.id
                EntryEditor(entry: review.entry, occurrence: review.original ?? review.entry, isNew: review.original == nil, store: store) { updated in
                    let success = await store.save(updated, original: review.original.map { store.editableEntry($0) }, accountID: owner)
                    if success {
                        if updated.kind == .event && updated.recurrence == nil { day = updated.start }
                        answer("Saved changes to “" + updated.title + "”.", section: updated.kind == .event ? "schedule" : "tasks")
                    }
                    return success
                } delete: {
                    let success = await store.delete(review.entry, accountID: owner)
                    if success { answer("Deleted “" + review.entry.title + "”.", section: review.entry.kind == .event ? "schedule" : "tasks") }
                    return success
                }
            }
            .sheet(item: $priorityDraft, onDismiss: reviewClosed) { draft in
                PriorityEditor(draft: draft, day: day) { priority in
                    store.setPriority(priority, at: draft.rank, on: day)
                    answer(priority.map { "Saved priority “" + $0.title + "”." } ?? "Cleared priority.", section: "priorities")
                }
            }
            .confirmationDialog("Delete \(deleting?.title ?? "")?", isPresented: Binding(
                get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible, presenting: deleting) { item in
                Button(item.recurrence == nil ? "Delete" : "Skip this date only", role: .destructive) {
                    let owner = store.account?.id
                    Task {
                        let success: Bool
                        if item.recurrence != nil {
                            let original = store.editableEntry(item)
                            var updated = original
                            updated.recurrence?.exceptions.append(item.dateKey)
                            success = await store.save(updated, original: original, accountID: owner)
                        } else { success = await store.delete(item, accountID: owner) }
                        answer(success ? "Deleted “" + item.title + "”." : "Couldn’t delete that item.",
                               section: item.kind == .event ? "schedule" : "tasks")
                    }
                }
            }
        }.tint(PlannerStyle.accent)
    }

    private func editPriority(_ index: Int, _ title: String?) {
        priorityDraft = PriorityDraft(rank: index, current: slots[index], suggested: title)
    }

    private func send(_ text: String) async {
        guard !busy, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        let previous = messages.suffix(8).map { ["role": $0.user ? "user" : "assistant", "text": $0.text, "view": $0.section ?? ""] }
        messages.append(Message(text: text, user: true))
        busy = true
        typing = false
        defer { busy = false }
        do {
            var args: [String: Any] = ["day": CloudDate.dayKey(day, timeZone: .current),
                "today": CloudDate.dayKey(.now, timeZone: .current), "input": text, "previous": previous]
            let current = Calendar.current.dateComponents([.hour, .minute], from: .now)
            args["now"] = String(format: "%02d:%02d", current.hour ?? 0, current.minute ?? 0)
            args["dateOnly"] = true
            let key = try TodayCommand.parse(args).day
            guard let date = CloudDate.parse(key) else { throw PlannerSyncError.response }
            day = date
            args["dateOnly"] = false
            args["priorities"] = (1...3).map { slots[$0]?.title ?? "" }
            args["items"] = (store.events(on: date) + store.tasks).map { item -> [String: Any] in
                ["id": item.id.uuidString, "kind": item.kind.rawValue, "title": item.title,
                 "date": item.hasDueDate ? item.dateKey : "", "time": item.hasDueDate ? item.clock : "",
                 "minutes": item.kind == .event ? item.duration : item.estimate ?? 0,
                 "category": item.category ?? "", "completed": item.isComplete]
            }
            var command = try TodayCommand.parse(args)
            if let prompt = command.prompt {
                args["reply"] = try await TodayCommand.ask(prompt, server: server)
                command = try TodayCommand.parse(args)
            }
            guard let action = command.action else {
                let reply = command.message ?? ""
                answer(reply.isEmpty ? summary(command.view) : reply, section: command.view)
                return
            }
            if action != "delete" || command.kind == "priority" {
                messages.append(Message(text: "Review the " + (command.kind ?? "item") + " details before saving.", pending: true))
            }
            if command.kind == "priority" {
                let index = command.rank ?? 1
                editPriority(index, command.title ?? slots[index]?.title)
                return
            }
            let original = (command.kind == "task" ? store.tasks : store.events(on: date)).first { $0.id == command.id }
            guard action == "add" || original != nil else { throw PlannerSyncError.response }
            if action == "delete" { deleting = original; return }
            let target = command.date.flatMap(CloudDate.parse) ?? date
            var entry = original ?? .draft(command.kind == "task" ? .task : .event, date: target)
            entry.title = command.title ?? entry.title
            entry.category = command.category ?? entry.category
            entry.detail = command.notes ?? entry.detail
            let length = command.minutes ?? entry.duration
            if command.time != nil || command.date != nil {
                let base = command.date == nil && entry.hasDueDate ? entry.start : target
                if entry.recurrence != nil && !Calendar.current.isDate(base, inSameDayAs: date) {
                    answer("Recurring events can only change time on this date.", section: "schedule")
                    return
                }
                entry.start = base.at(command.time ?? (entry.hasDueDate ? entry.clock : "09:00")) ?? base
                entry.hasDueDate = true
            }
            if entry.kind == .event { entry.end = entry.start.addingTimeInterval(Double(length * 60)) }
            else { entry.estimate = command.minutes ?? entry.estimate }
            draft = Draft(entry: entry, original: original)
        } catch {
            answer("I couldn’t finish that. Try “Add task Read chapter 2” or check the web server in Settings.")
        }
    }
}
