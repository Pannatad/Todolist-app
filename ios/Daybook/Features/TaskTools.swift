import SwiftUI

struct QuickTask: View {
    @ObservedObject var store: PlannerStore
    let category: String
    @FocusState private var typing: Bool
    @State private var title = ""
    @State private var subject = ""
    @State private var due: Date?
    @State private var saving = false

    var body: some View {
        VStack(spacing: 10) {
            HStack {
                Image(systemName: "plus").foregroundStyle(PlannerStyle.accent)
                TextField("Add a task", text: $title).focused($typing).submitLabel(.done).onSubmit(submit)
                if typing || !title.isEmpty {
                    Button("Add", systemImage: "arrow.up.circle.fill", action: submit)
                        .labelStyle(.iconOnly).font(.title).disabled(!ready)
                }
            }.frame(minHeight: 40)
            if typing || !title.isEmpty || due != nil || !subject.isEmpty {
                HStack {
                    ForEach(0..<2) { offset in
                        let day = Date.now.shifted(days: offset)
                        let selected = due.map { Calendar.current.isDate($0, inSameDayAs: day) } ?? false
                        Button(offset == 0 ? "Today" : "Tomorrow") {
                            due = selected ? nil : day.at("09:00")
                        }.buttonStyle(.bordered).tint(selected ? PlannerStyle.accent : .secondary)
                    }
                    Spacer()
                    Button("Date", systemImage: due == nil ? "calendar" : "calendar.badge.minus") {
                        due = due == nil ? Date.now.at("09:00") : nil
                    }.labelStyle(.iconOnly).frame(width: 44, height: 40)
                }.font(.subheadline)
                if let fallback = due {
                    DatePicker("Due", selection: Binding(get: { due ?? fallback }, set: { due = $0 }))
                }
                TextField(category.isEmpty ? "Category" : category, text: $subject)
                    .font(.subheadline).frame(minHeight: 32)
            }
        }
        .padding(12).background(PlannerStyle.surface, in: RoundedRectangle(cornerRadius: 18))
        .buttonStyle(.borderless).disabled(saving)
    }

    private var ready: Bool {
        !saving && !store.isWorking && !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func submit() {
        guard ready else { return }
        var draft = PlannerEntry.draft(.task, date: .now)
        draft.hasDueDate = due != nil
        draft.start = due ?? draft.start
        draft.title = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let name = subject.isEmpty ? category : subject
        draft.category = name.isEmpty ? nil : name
        let owner = store.account?.id
        saving = true
        Task {
            if await store.save(draft, original: nil, accountID: owner) {
                title = ""
                subject = ""
                due = nil
                typing = true
            }
            saving = false
        }
    }
}

struct FocusView: View {
    @ObservedObject var store: PlannerStore
    let task: PlannerEntry
    @Environment(\.dismiss) private var dismiss
    @State private var minutes = 25
    @State private var remaining = 1500
    @State private var finish: Date?
    @State private var saving = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 30) {
                Text(task.title).font(.title2.bold()).multilineTextAlignment(.center)
                Picker("Minutes", selection: $minutes) {
                    ForEach([15, 25, 45], id: \.self) { Text("\($0) min") }
                }.pickerStyle(.segmented).onChange(of: minutes) { reset() }
                TimelineView(.periodic(from: .now, by: 1)) { tick in
                    let seconds = max(0, finish.map { Int(ceil($0.timeIntervalSince(tick.date))) } ?? remaining)
                    ZStack {
                        Circle().stroke(PlannerStyle.selection, lineWidth: 10)
                        Circle().trim(from: 0, to: Double(seconds) / Double(minutes * 60))
                            .stroke(PlannerStyle.accent, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                            .rotationEffect(.degrees(-90))
                        Text(String(format: "%02d:%02d", seconds / 60, seconds % 60))
                            .font(.system(size: 52, weight: .medium, design: .rounded)).monospacedDigit()
                    }.frame(maxWidth: 240, maxHeight: 240)
                    .onChange(of: seconds) {
                        if seconds == 0 && finish != nil {
                            finish = nil
                            remaining = 0
                            logSession()
                        }
                    }
                }
                HStack {
                    Button("Reset", systemImage: "arrow.counterclockwise", action: reset).buttonStyle(.bordered)
                    Button(remaining == 0 ? "Retry" : finish == nil ? "Start" : "Pause") {
                        if remaining == 0 { logSession() }
                        else if let finish {
                            remaining = max(1, Int(ceil(finish.timeIntervalSinceNow)))
                            self.finish = nil
                        } else { finish = .now.addingTimeInterval(Double(remaining)) }
                    }.buttonStyle(.borderedProminent)
                }.controlSize(.large)
                if let error = store.syncError { Text(error).font(.caption).foregroundStyle(.red) }
            }.padding(24).disabled(saving)
            .toolbar { Button("Close") { dismiss() } }
        }.interactiveDismissDisabled(finish != nil || saving)
    }

    private func reset() {
        finish = nil
        remaining = minutes * 60
    }

    private func logSession() {
        guard let original = store.tasks.first(where: { $0.id == task.id }) else { return }
        var updated = original
        updated.sessions = (original.sessions ?? []) + [FocusSession(minutes: minutes, endedAt: Date.now.ISO8601Format())]
        saving = true
        let owner = store.account?.id
        Task {
            if await store.save(updated, original: original, accountID: owner) { dismiss() }
            saving = false
        }
    }
}

struct StepsEditor: View {
    @Binding var steps: [TaskStep]
    var nested = false
    var body: some View {
        ForEach($steps) { $step in
            HStack {
                Button { step.completed.toggle() } label: {
                    Image(systemName: step.completed ? "checkmark.circle.fill" : "circle")
                }.buttonStyle(.borderless).accessibilityLabel("Toggle step")
                TextField(nested ? "Step" : "Subtask", text: $step.title)
                if step.subtasks.isEmpty {
                    TextField("Min", value: $step.estimatedTime, format: .number)
                        .keyboardType(.numberPad).multilineTextAlignment(.trailing).frame(width: 45)
                } else { Text("\(step.minutes)").foregroundStyle(.secondary) }
                Text("min").font(.caption).foregroundStyle(.secondary)
            }
            if !nested {
                DisclosureGroup("Steps (\(step.subtasks.count))") {
                    StepsEditor(steps: $step.subtasks, nested: true)
                }.font(.subheadline)
            }
        }
        .onMove { steps.move(fromOffsets: $0, toOffset: $1) }
        .onDelete { steps.remove(atOffsets: $0) }
        Button(nested ? "Add step" : "Add subtask", systemImage: "plus") { steps.append(TaskStep()) }
    }
}
