import SwiftUI
import WidgetKit

struct OverviewEntry: TimelineEntry {
    let date: Date
    let overview: Overview?
}

struct OverviewProvider: TimelineProvider {
    func placeholder(in context: Context) -> OverviewEntry {
        let now = Date.now
        return OverviewEntry(date: now, overview: Overview(owner: "preview", days: [
            .init(start: Calendar.current.startOfDay(for: now), events: [
                .init(title: "Design review", start: now.addingTimeInterval(1800), end: now.addingTimeInterval(3600)),
                .init(title: "Gym", start: now.addingTimeInterval(7200), end: now.addingTimeInterval(10800))
            ], priority: "Finish project brief", priorityToken: "preview")
        ], tasks: ["Submit report", "Book tickets", "Read chapter 3"].map {
            .init(id: $0, title: $0, due: nil)
        }))
    }

    func getSnapshot(in context: Context, completion: @escaping (OverviewEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : OverviewEntry(date: .now, overview: Overview.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<OverviewEntry>) -> Void) {
        let now = Date.now
        let snapshot = Overview.read()
        var dates = Set([now])
        if let day = snapshot?.day(at: now), let midnight = Calendar.current.dateInterval(of: .day, for: now)?.end {
            dates.insert(midnight)
            for event in day.events {
                for date in [event.start, event.end] where date > now && date < midnight {
                    dates.insert(date)
                }
            }
        }
        completion(Timeline(entries: dates.sorted().map { OverviewEntry(date: $0, overview: snapshot) }, policy: dates.count == 1 ? .never : .atEnd))
    }
}

struct OverviewView: View {
    let entry: OverviewEntry
    @Environment(\.colorScheme) private var scheme
    private var accent: Color {
        scheme == .dark ? Color(red: 0.76, green: 0.70, blue: 1) : Color(red: 0.32, green: 0.22, blue: 0.68)
    }

    var body: some View {
        Group {
            if let snapshot = entry.overview, let day = snapshot.day(at: entry.date) {
                HStack(spacing: 12) {
                    schedule(day.events.filter { $0.end > entry.date })
                    Divider()
                    checklist(snapshot.checklist(at: entry.date), owner: snapshot.owner)
                }.privacySensitive()
            } else {
                VStack(spacing: 6) {
                    Image(systemName: "calendar").foregroundStyle(accent)
                    Text("Open Daybook to update your day").font(.subheadline)
                }
            }
        }
        .lineLimit(1)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .containerBackground(for: .widget) {
            (scheme == .dark ? Color(red: 0.10, green: 0.10, blue: 0.13) : Color(red: 0.97, green: 0.96, blue: 1))
        }
    }

    private func schedule(_ events: [Overview.Event]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(entry.date, format: .dateTime.weekday(.abbreviated).month(.abbreviated).day())
                .font(.system(.headline, design: .serif)).minimumScaleFactor(0.75)
            if events.isEmpty {
                Spacer()
                Label("All clear", systemImage: "sun.max").font(.subheadline).foregroundStyle(.secondary)
            }
            ForEach(Array(events.prefix(2).enumerated()), id: \.offset) { _, event in
                Spacer(minLength: 3)
                VStack(alignment: .leading, spacing: 1) {
                    Text(event.start <= entry.date ? "Now" : event.start.formatted(date: .omitted, time: .shortened))
                        .font(.caption2.bold()).foregroundStyle(accent).widgetAccentable()
                    Text(event.title).font(.subheadline.weight(.medium))
                }
            }
            if events.count < 2 { Spacer() }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func checklist(_ tasks: [Overview.Item], owner: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Tasks").font(.system(.headline, design: .serif))
                Spacer()
                Text(tasks.count, format: .number).font(.caption.bold()).foregroundStyle(accent)
                    .padding(.horizontal, 7).padding(.vertical, 2).background(accent.opacity(0.12), in: Capsule())
            }.padding(.bottom, 4)
            if tasks.isEmpty {
                Spacer()
                Label("All done", systemImage: "checkmark.circle").font(.subheadline).foregroundStyle(.secondary)
                Spacer()
            }
            ForEach(tasks.prefix(3), id: \.id) { task in
                Button(intent: CompleteOverviewTask(owner: owner, taskID: task.id)) {
                    HStack(spacing: 7) {
                        Image(systemName: "circle").font(.body).foregroundStyle(accent).widgetAccentable()
                        Text(task.title).font(.subheadline)
                    }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).contentShape(Rectangle())
                }.buttonStyle(.plain).accessibilityLabel("Complete \(task.title)")
            }
            ForEach((tasks.isEmpty ? 3 : min(tasks.count, 3))..<3, id: \.self) { _ in
                Color.clear.frame(maxHeight: .infinity)
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

@main
struct DaybookWidgets: WidgetBundle {
    var body: some Widget {
        DailyOverview()
        CountdownWidget()
        UpNextWidget()
        SchedulePriorityWidget()
        DayLiveActivity()
    }
}

struct DailyOverview: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Overview.kind, provider: OverviewProvider()) { OverviewView(entry: $0) }
            .configurationDisplayName("Daily Overview")
            .description("See what’s next and check off today’s tasks.")
            .supportedFamilies([.systemMedium])
    }
}
