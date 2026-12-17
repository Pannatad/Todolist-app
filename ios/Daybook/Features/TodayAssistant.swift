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
    @State private var previous = ""
    @State private var message = ""
    @State private var busy = false
    @State private var view = "schedule"
    @State private var draft: Draft?
    @State private var deleting: PlannerEntry?
    @State private var priorityDraft: PriorityDraft?
    @FocusState private var typing: Bool

    private var slots: [Int: DayPriority] { store.priorities(on: day) }
    private var rows: [PlannerEntry] { view == "tasks" ? store.tasks : store.events(on: day) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack {
                        TextField("Add a task, move an event…", text: $input, axis: .vertical)
                            .focused($typing).lineLimit(1...4)
                        Button { Task { await send() } } label: {
                            if busy { ProgressView() }
                            else { Image(systemName: "arrow.up.circle.fill").font(.title) }
                        }.buttonStyle(.borderless).accessibilityLabel("Send")
                        .disabled(input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    if !message.isEmpty { Text(message).font(.callout).textSelection(.enabled) }
                }
                Section {
                    DatePicker("Day", selection: $day, displayedComponents: .date)
                    Picker("View", selection: $view) {
                        Text("Schedule").tag("schedule")
                        Text("Tasks").tag("tasks")
                        Text("Priorities").tag("priorities")
                    }.pickerStyle(.segmented)
                    if view == "priorities" {
                        ForEach(1...3, id: \.self) { index in
                            Button { editPriority(index, slots[index]?.title) } label: {
                                Text("\(index).  \(slots[index]?.title ?? "Set priority")")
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
                        }
                        if rows.isEmpty { Text("No " + view + (view == "tasks" ? " yet" : " for this day")).foregroundStyle(.secondary) }
                        ForEach(rows) { item in
                            Button { draft = Draft(entry: item, original: item) } label: {
                                HStack {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(item.title).strikethrough(item.isComplete)
                                        Text(item.kind == .event ? item.timeRange : item.hasDueDate ? item.start.formatted() : "No deadline")
                                            .font(.caption).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                                }
                            }.foregroundStyle(.primary)
                        }
                    }
                }
                Section {
                    DisclosureGroup("Web server") {
                        TextField("https://…", text: $server).textInputAutocapitalization(.never).autocorrectionDisabled()
                    }
                } footer: {
                    Text("Simple commands work offline. For other requests, your web assistant receives your question, tasks, priorities and the selected day’s events.")
                }
            }
            .disabled(busy)
            .navigationTitle("AI assistant").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
            .onAppear { typing = true }
            .sheet(item: $draft) { review in
                let owner = store.account?.id
                EntryEditor(entry: review.entry, occurrence: review.original ?? review.entry, isNew: review.original == nil, store: store) { updated in
                    await store.save(updated, original: review.original.map { store.editableEntry($0) }, accountID: owner)
                } delete: {
                    await store.delete(review.entry, accountID: owner)
                }
            }
            .sheet(item: $priorityDraft) { draft in
                PriorityEditor(draft: draft, day: day) { store.setPriority($0, at: draft.rank, on: day) }
            }
            .confirmationDialog("Delete \(deleting?.title ?? "")?", isPresented: Binding(
                get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible, presenting: deleting) { item in
                Button(item.recurrence == nil ? "Delete" : "Skip this date only", role: .destructive) {
                    let owner = store.account?.id
                    Task {
                        if item.recurrence != nil {
                            let original = store.editableEntry(item)
                            var updated = original
                            updated.recurrence?.exceptions.append(item.dateKey)
                            _ = await store.save(updated, original: original, accountID: owner)
                        } else { _ = await store.delete(item, accountID: owner) }
                        message = store.syncError ?? ""
                    }
                }
            }
        }.tint(PlannerStyle.accent)
    }

    private func editPriority(_ index: Int, _ title: String?) {
        priorityDraft = PriorityDraft(rank: index, current: slots[index], suggested: title)
    }

    private func send() async {
        guard !busy else { return }
        busy = true
        typing = false
        defer { busy = false }
        do {
            var args: [String: Any] = ["day": CloudDate.dayKey(day, timeZone: .current),
                "today": CloudDate.dayKey(.now, timeZone: .current), "input": input, "previous": previous]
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
            view = command.view ?? "schedule"
            message = command.message ?? ""
            previous = input + " " + message
            input = ""
            guard let action = command.action else { return }
            if command.kind == "priority" {
                let index = command.rank ?? 1
                editPriority(index, command.title ?? slots[index]?.title)
                return
            }
            let original = rows.first { $0.id == command.id }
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
                    message = "Recurring events can only change time on this date."
                    return
                }
                entry.start = base.at(command.time ?? (entry.hasDueDate ? entry.clock : "09:00")) ?? base
                entry.hasDueDate = true
            }
            if entry.kind == .event { entry.end = entry.start.addingTimeInterval(Double(length * 60)) }
            else { entry.estimate = command.minutes ?? entry.estimate }
            draft = Draft(entry: entry, original: original)
        } catch {
            message = "Try “Add task Read chapter 2” or choose an item below. For other requests, check your web server."
        }
    }
}
