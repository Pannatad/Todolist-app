import SwiftUI

struct EntryEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State var entry: PlannerEntry
    let occurrence: PlannerEntry
    @State private var scope = "Date"
    let isNew: Bool
    @ObservedObject var store: PlannerStore
    let save: (PlannerEntry) async -> Bool
    let delete: () async -> Bool
    @State private var confirmDelete = false

    private var title: String { entry.title.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var invalidTime: Bool { entry.kind == .event && entry.end <= entry.start }

    private var limited: Bool { !isNew && occurrence.recurrence != nil && scope != "Series" }
    private var series: PlannerEntry { store.editableEntry(occurrence) }
    private var key: String { scope == "Weekday" ? occurrence.weekdayKey : occurrence.dateKey }
    private var outsideBlock: Bool {
        guard let parent = entry.parent else { return false }
        guard let block = store.events(on: entry.start).first(where: { store.identifier(for: $0) == parent }) else { return true }
        return entry.start < block.start || entry.end > block.end
    }

    private var invalid: Bool {
        if title.isEmpty || invalidTime || outsideBlock || store.isWorking || (entry.estimate ?? 0) < 0 { return true }
        if !limited, let end = entry.recurrence?.endDate, end < entry.dateKey { return true }
        if entry.recurrence?.type == "custom" && entry.recurrence?.weekdays.isEmpty == true { return true }
        return entry.steps.contains { step in
            step.estimatedTime < 0 || step.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
            step.subtasks.contains { $0.estimatedTime < 0 || $0.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
        }
    }

    private func commit(_ value: PlannerEntry) {
        Task { if await save(value) { dismiss() } }
    }

    private func finish() {
        entry.title = title
        if limited {
            var updated = series
            updated.recurrence?.overrides[key] = .init(title: title, notes: entry.detail, startTime: entry.clock,
                duration: entry.duration, color: entry.energy.cloudColor, category: entry.category, priority: entry.priority)
            commit(updated)
        } else {
            entry.steps = entry.steps.map { step in
                var result = step
                result.estimatedTime = step.minutes
                return result
            }
            commit(entry)
        }
    }

    var body: some View {
        NavigationStack {
            Form {
                if !isNew && occurrence.recurrence != nil {
                    Picker("Edit", selection: $scope) {
                        Text("This date").tag("Date")
                        Text(occurrence.start.formatted(.dateTime.weekday(.wide)) + "s").tag("Weekday")
                        Text("Series").tag("Series")
                    }.pickerStyle(.segmented)
                    .onChange(of: scope) {
                        if scope == "Weekday" {
                            var base = series
                            base.recurrence?.overrides[occurrence.dateKey] = nil
                            entry = base.recurrence?.occurrence(of: base, on: occurrence.start, calendar: .current) ?? occurrence
                        } else { entry = limited ? occurrence : series }
                    }
                }
                Section {
                    TextField("Title", text: $entry.title)
                    HStack {
                        TextField("Category", text: Binding(get: { entry.category ?? "" }, set: { entry.category = $0.isEmpty ? nil : $0 }))
                        Menu {
                            ForEach(Set(store.entries.compactMap(\.category)).sorted(), id: \.self) { name in
                                Button(name) { entry.category = name }
                            }
                            Button("Clear") { entry.category = nil }
                        } label: { Image(systemName: "tag") }.accessibilityLabel("Choose category")
                    }
                    TextField("Notes", text: $entry.detail, axis: .vertical)
                }
                if entry.kind == .task {
                    Section {
                        Toggle("Due date", isOn: $entry.hasDueDate)
                            .onChange(of: entry.hasDueDate) { _, hasDueDate in
                                if hasDueDate && entry.start == .distantFuture { entry.start = .now }
                            }
                        if entry.hasDueDate {
                            DatePicker("Due", selection: $entry.start)
                        }
                        HStack {
                            Text("Estimate")
                            TextField("Minutes", value: $entry.estimate, format: .number)
                                .multilineTextAlignment(.trailing).keyboardType(.numberPad)
                        }
                        Toggle("Completed", isOn: $entry.isComplete)
                    }
                    Section {
                        StepsEditor(steps: $entry.steps)
                    } header: {
                        HStack {
                            Text(entry.steps.isEmpty ? "Subtasks" : "Subtasks · \(entry.minutes) min")
                            Spacer()
                            if !entry.steps.isEmpty { EditButton() }
                        }
                    }
                } else {
                    Section {
                        DatePicker("Starts", selection: Binding(get: { entry.start }, set: { date in
                            let duration = entry.end.timeIntervalSince(entry.start)
                            entry.start = date
                            entry.end = date.addingTimeInterval(duration)
                        }), displayedComponents: limited ? [.hourAndMinute] : [.date, .hourAndMinute])
                        DatePicker("Ends", selection: $entry.end)
                        Picker("Priority", selection: Binding(get: { entry.priority ?? 2 }, set: { entry.priority = $0 })) {
                            Text("Optional").tag(1)
                            Text("Should").tag(2)
                            Text("Must").tag(3)
                        }
                        Picker("Energy", selection: $entry.energy) {
                            ForEach(Energy.allCases) { energy in
                                Text(energy.title).tag(energy)
                            }
                        }
                    } footer: {
                        if outsideBlock { Text("Keep this event inside its block or detach it.") }
                        if invalidTime { Text("End time must be after start time.") }
                    }
                    if !limited {
                        if entry.parent == nil { RepeatFields(entry: $entry) }
                        else { Button("Detach from block") { entry.parent = nil } }
                        if entry.parent == nil {
                            Toggle("Flexible block", isOn: Binding(get: { entry.shell == true }, set: { entry.shell = $0 }))
                                .disabled(store.entries.contains { $0.parent == store.identifier(for: entry) })
                        }
                    } else if series.recurrence?.overrides[key] != nil {
                        Button("Reset to series") {
                            var updated = series
                            updated.recurrence?.overrides[key] = nil
                            commit(updated)
                        }
                    }
                    let overlaps = store.events(on: entry.start).filter {
                        $0.id != entry.id && $0.end > entry.start && $0.start < entry.end &&
                        $0.parent != store.identifier(for: entry) && entry.parent != store.identifier(for: $0)
                    }
                    if let first = overlaps.first {
                        Label("Overlaps \(first.title)", systemImage: "clock.badge.exclamationmark")
                            .font(.footnote).foregroundStyle(.orange)
                    }
                }
                if let error = store.syncError {
                    Label(error, systemImage: "exclamationmark.circle")
                        .foregroundStyle(.red)
                }
                if !isNew {
                    Button(limited ? "Skip this date" : occurrence.recurrence == nil ? "Delete \(entry.kind.rawValue)" : "Delete series", role: .destructive) {
                        confirmDelete = true
                    }
                }
            }
            .disabled(store.isWorking)
            .navigationTitle("\(isNew ? "New" : "Edit") \(entry.kind.rawValue)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        finish()
                    }
                    .disabled(invalid)
                }
            }
            .confirmationDialog(limited ? "Skip this date?" : occurrence.recurrence == nil ? "Delete this \(entry.kind.rawValue)?" : "Delete the entire series?", isPresented: $confirmDelete,
                                titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    if limited {
                        var updated = series
                        updated.recurrence?.exceptions.append(occurrence.dateKey)
                        commit(updated)
                    } else { Task { if await delete() { dismiss() } } }
                }
            }
        }
    }
}

struct RepeatFields: View {
    @Binding var entry: PlannerEntry
    var body: some View {
        Section {
            Picker("Repeat", selection: Binding(get: { entry.recurrence?.type ?? "none" }, set: { type in
                entry.recurrence = type == "none" ? nil : EventRecurrence(type: type)
            })) {
                Text("Never").tag("none")
                ForEach(["daily", "weekly", "monthly", "yearly", "custom"], id: \.self) { Text($0.capitalized).tag($0) }
            }
            if let rule = Binding($entry.recurrence) {
                let type = rule.wrappedValue.type
                let unit = ["daily":"day", "monthly":"month", "yearly":"year"][type] ?? "week"
                let count = rule.wrappedValue.interval
                Stepper("Every \(count) \(unit)\(count > 1 ? "s" : "")", value: rule.interval, in: 1...365)
                if type == "weekly" || type == "custom" {
                    WeekdayButtons(days: rule.weekdays)
                }
                Toggle("End repeat", isOn: Binding(get: { entry.recurrence?.endDate != nil }, set: {
                    entry.recurrence?.endDate = $0 ? CloudDate.dayKey(entry.start.shifted(days: 28), timeZone: .current) : nil
                }))
                if let end = entry.recurrence?.endDate {
                    DatePicker("Through", selection: Binding(get: { CloudDate.parse(end) ?? entry.start },
                        set: { entry.recurrence?.endDate = CloudDate.dayKey($0, timeZone: .current) }),
                               in: Calendar.current.startOfDay(for: entry.start)..., displayedComponents: .date)
                }
            }
        }
    }
}

struct WeekdayButtons: View {
    @Binding var days: [Int]
    var body: some View {
        HStack(spacing: 3) {
            ForEach([1,2,3,4,5,6,0], id: \.self) { day in
                Button {
                    if days.contains(day) { days.removeAll { $0 == day } }
                    else { days.append(day) }
                } label: {
                    Text(Calendar.current.veryShortWeekdaySymbols[day])
                        .font(.subheadline.bold()).frame(maxWidth: .infinity, minHeight: 38)
                        .foregroundStyle(days.contains(day) ? PlannerStyle.accent : .secondary)
                        .background(days.contains(day) ? PlannerStyle.selection : Color.clear, in: Circle())
                }.buttonStyle(.plain).accessibilityLabel(Calendar.current.weekdaySymbols[day])
                .accessibilityAddTraits(days.contains(day) ? .isSelected : [])
            }
        }
    }
}
