import SwiftUI

struct DayBuilder: View {
    @ObservedObject var store: PlannerStore
    @State var date: Date
    @State var crafting: Bool
    @State var drafts: [PlannerEntry] = []
    @State private var name = ""
    @State private var selected: DayTemplate?
    @State private var repeating: [Int] = []
    @State private var until: Date?
    @State private var deleting: DayTemplate?
    @State private var conflict = false
    @State private var waiting = false
    @State private var saved = false
    @State private var replacing = false
    @State private var placementIssue = ""
    @State private var application = UUID().uuidString
    @Environment(\.dismiss) private var dismiss

    private var linked: [PlannerEntry] {
        guard let selected else { return [] }
        return store.linkedSeries(for: selected, on: date)
    }

    private var existing: [PlannerEntry] {
        store.events(on: first).filter { event in !replacing || !linked.contains { $0.id == event.id } }
    }

    private var first: Date {
        guard !repeating.isEmpty else { return date }
        return (0..<7).map { date.shifted(days: $0) }.first {
            repeating.contains(Calendar.current.component(.weekday, from: $0) - 1)
        } ?? date
    }

    private var proposed: [PlannerEntry] {
        return drafts.compactMap { draft in
            guard var event = PlanBlock(draft).event(on: first) else { return nil }
            // Resolve each preview block by its editor ID when linking children.
            event.id = draft.id
            event.parent = draft.parent
            event.sourceTemplate = selected?.id.uuidString
            event.sourceVersion = selected?.version
            event.applicationID = application
            event.priority = draft.priority ?? 2
            event.category = draft.category ?? "Other"
            if !repeating.isEmpty {
                var rule = EventRecurrence(type: "weekly")
                rule.weekdays = repeating
                rule.endDate = until.map { CloudDate.dayKey($0, timeZone: .current) }
                event.recurrence = rule
            }
            return event
        }
    }

    private var invalidNesting: Bool {
        drafts.contains { child in
            guard let parent = child.parent else { return false }
            guard let outer = drafts.first(where: { $0.id.uuidString == parent }) else { return true }
            return child.start < outer.start || child.end > outer.end
        }
    }

    private var invalid: Bool {
        (replacing && (linked.isEmpty || repeating.isEmpty)) || invalidNesting || drafts.isEmpty || drafts.contains { $0.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || $0.end <= $0.start || $0.duration > 1440 }
            || (!repeating.isEmpty && until.map { Calendar.current.startOfDay(for: $0) < Calendar.current.startOfDay(for: first) } == true)
    }

    var body: some View {
        NavigationStack {
            Form {
                if crafting {
                    DatePicker("Date", selection: $date, displayedComponents: .date)
                        .onChange(of: date) { replacing = false }
                    Section("Preview") {
                        ForEach($drafts) { $draft in
                            DisclosureGroup {
                                TextField("Title", text: $draft.title)
                                DatePicker("Starts", selection: Binding(get: { draft.start }, set: { value in
                                    let length = draft.duration
                                    draft.start = value
                                    draft.end = value.addingTimeInterval(Double(length) * 60)
                                }), displayedComponents: .hourAndMinute)
                                Stepper("\(draft.duration) min", value: Binding(get: { draft.duration }, set: {
                                    draft.end = draft.start.addingTimeInterval(Double($0) * 60)
                                }), in: 5...1440, step: 5)
                                TextField("Category", text: Binding(get: { draft.category ?? "" }, set: { draft.category = $0 }))
                                Picker("Energy", selection: $draft.energy) {
                                    ForEach(Energy.allCases) { Text($0.title).tag($0) }
                                }
                                Picker("Priority", selection: Binding(get: { draft.priority ?? 2 }, set: { draft.priority = $0 })) {
                                    Text("Optional").tag(1)
                                    Text("Should").tag(2)
                                    Text("Must").tag(3)
                                }
                                TextField("Notes", text: $draft.detail)
                                if draft.parent != nil {
                                    Button("Detach from block") { draft.parent = nil }
                                } else {
                                    Toggle("Flexible block", isOn: Binding(get: { draft.shell == true }, set: { draft.shell = $0 }))
                                        .disabled(drafts.contains { $0.parent == draft.id.uuidString })
                                    if draft.shell == true {
                                        Button("Add nested event") {
                                            drafts.append(PlannerEntry(kind: .event, start: draft.start,
                                                end: min(draft.end, draft.start.addingTimeInterval(1800)), parent: draft.id.uuidString))
                                        }
                                    }
                                }
                            } label: {
                                VStack(alignment: .leading) {
                                    HStack {
                                        if draft.parent != nil { Image(systemName: "arrow.turn.down.right") }
                                        Text(draft.title.isEmpty ? "New event" : draft.title)
                                    }
                                    Text(draft.timeRange).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }.onDelete { indices in
                            let removed = Set(indices.map { drafts[$0].id.uuidString })
                            drafts.remove(atOffsets: indices)
                            for index in drafts.indices where removed.contains(drafts[index].parent ?? "") {
                                drafts[index].parent = nil
                            }
                        }
                        if invalidNesting { Text("Keep nested events inside their block.").foregroundStyle(.red) }
                        Button("Add block", systemImage: "plus") {
                            var draft = PlannerEntry.draft(.event, date: date)
                            if let end = drafts.last?.end {
                                draft.start = end
                                draft.end = end.addingTimeInterval(3600)
                            }
                            drafts.append(draft)
                        }
                        if drafts.isEmpty {
                            Button("Copy selected day", systemImage: "doc.on.doc") {
                                let source = store.events(on: date)
                                let blocks = source.filter { $0.parent == nil }.map { event in
                                    var block = PlanBlock(event)
                                    block.children = source.filter { $0.parent == store.identifier(for: event) }.map(PlanBlock.init)
                                    return block
                                }
                                load(blocks)
                            }
                        }
                    }
                    if let source = linked.first {
                        Section {
                            Toggle("Update future repeats", isOn: $replacing)
                                .onChange(of: replacing) {
                                    if replacing {
                                        let days = source.recurrence?.weekdays ?? []
                                        repeating = days.isEmpty ? [Calendar.current.component(.weekday, from: source.start) - 1] : days
                                        until = source.recurrence?.endDate.flatMap(CloudDate.parse)
                                    }
                                }
                        } footer: {
                            if replacing {
                                Text("Replaces \(linked.count) repeating blocks from the selected date. Earlier dates stay in your calendar.")
                            }
                        }
                    }
                    Section("Repeat on") {
                        WeekdayButtons(days: $repeating)
                        if !repeating.isEmpty {
                            Toggle("End repeat", isOn: Binding(get: { until != nil }, set: { until = $0 ? first.shifted(days: 28) : nil }))
                            if let end = Binding($until) {
                                DatePicker("Through", selection: end, in: Calendar.current.startOfDay(for: first)..., displayedComponents: .date)
                            }
                        }
                    }
                    Section {
                        TextField("Template name", text: $name)
                        Button(selected == nil ? "Save template" : "Update template") { saveTemplate() }
                            .disabled(invalid || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        if saved { Label("Saved", systemImage: "checkmark") }
                    }
                    if !placementIssue.isEmpty { Text(placementIssue).foregroundStyle(.orange) }
                    if let error = store.syncError { Text(error).foregroundStyle(.red) }
                } else {
                    Button("New template", systemImage: "plus") { crafting = true }
                    ForEach(store.templates) { template in
                        Button {
                            name = template.name
                            selected = template
                            load(template.blocks)
                            crafting = true
                        } label: {
                            LabeledContent(template.name, value: "\(template.blocks.count) blocks")
                        }.swipeActions {
                            Button("Delete", role: .destructive) { deleting = template }
                        }
                    }
                }
            }
            .navigationTitle(crafting ? "Craft a day" : "Templates")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                if crafting {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Apply") {
                            let events = proposed
                            var seen = existing
                            for event in events {
                                if seen.contains(where: { $0.id.uuidString != event.parent && $0.start < event.end && $0.end > event.start }) {
                                    conflict = true
                                    return
                                }
                                seen.append(event)
                            }
                            apply()
                        }.disabled(invalid || store.isWorking || waiting)
                    }
                }
            }
            .disabled(waiting)
            .interactiveDismissDisabled(waiting)
            .confirmationDialog("Overlapping events on the first day", isPresented: $conflict, titleVisibility: .visible) {
                Button("Find free times") { resolve(shift: true) }
                Button("Skip overlaps") { resolve(shift: false) }
                Button("Keep both") { apply() }
                Button("Review", role: .cancel) {}
            }
            .confirmationDialog("Delete template?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
                                titleVisibility: .visible, presenting: deleting) { template in
                Button("Delete", role: .destructive) { Task { _ = await store.changeTemplate(template, deleting: true) } }
            }
        }
    }

    private func load(_ blocks: [PlanBlock]) {
        drafts = []
        for block in blocks {
            guard let event = block.event(on: date) else { continue }
            drafts.append(event)
            for child in block.children ?? [] {
                guard var nested = child.event(on: date) else { continue }
                nested.parent = event.id.uuidString
                drafts.append(nested)
            }
        }
    }

    private func saveTemplate() {
        var template = selected ?? DayTemplate()
        template.name = name
        template.blocks = drafts.filter { $0.parent == nil }.map { event in
            var block = PlanBlock(event)
            block.children = drafts.filter { $0.parent == event.id.uuidString }.map(PlanBlock.init)
            return block
        }
        template.version = (selected?.version ?? 0) + 1
        waiting = true
        Task {
            if await store.changeTemplate(template) {
                selected = template
                saved = true
            }
            waiting = false
        }
    }

    private func resolve(shift: Bool) {
        let adjusted = DayPlacement.resolve(proposed, around: existing, shift: shift)
        if adjusted.isEmpty || (shift && adjusted.count < drafts.count) {
            placementIssue = "There isn’t enough room. Shorten a block or choose another date."
            return
        }
        let skipped = drafts.count - adjusted.count
        placementIssue = skipped > 0 ? "Skipped \(skipped) overlapping blocks. Review before applying." : ""
        drafts = adjusted
    }

    private func apply() {
        let owner = store.account?.id
        let events = proposed
        waiting = true
        Task {
            let success: Bool
            if replacing { success = await store.updateFuture(events, replacing: linked, from: date, owner: owner) }
            else { success = await store.applyEvents(events, owner: owner) }
            if success { dismiss() }
            waiting = false
        }
    }
}
