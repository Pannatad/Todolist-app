import SwiftUI
import WidgetKit

struct SchedulePriorityWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Overview.focusKind, provider: OverviewProvider()) {
            SchedulePriorityView(entry: $0)
        }
        .configurationDisplayName("Schedule & Priority")
        .description("See your current or next event and check off your top priority.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

private struct SchedulePriorityView: View {
    let entry: OverviewEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme

    private var lockScreen: Bool { family == .accessoryRectangular }
    private var accent: Color {
        if lockScreen { return .primary }
        return scheme == .dark ? Color(red: 0.78, green: 0.72, blue: 1)
            : Color(red: 0.32, green: 0.22, blue: 0.68)
    }

    var body: some View {
        Group {
            if let snapshot = entry.overview, let day = snapshot.day(at: entry.date) {
                let event = snapshot.days.lazy.flatMap(\.events).first { $0.end > entry.date }
                if family == .systemMedium {
                    HStack(spacing: 14) {
                        schedule(event)
                        Divider()
                        priority(day, owner: snapshot.owner)
                    }
                } else {
                    VStack(alignment: .leading, spacing: lockScreen ? 1 : 4) {
                        schedule(event)
                        if !lockScreen {
                            Spacer(minLength: 0)
                            Divider()
                            Spacer(minLength: 0)
                        }
                        priority(day, owner: snapshot.owner)
                    }
                }
            } else {
                Label("Open Daybook to refresh", systemImage: "calendar")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .privacySensitive()
        .minimumScaleFactor(0.8)
        .containerBackground(for: .widget) { accent.opacity(0.08).background(.background) }
    }

    private func schedule(_ event: Overview.Event?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            if let event {
                let active = event.start <= entry.date
                HStack(spacing: 4) {
                    if active {
                        Text("Now · until")
                    } else if Calendar.current.isDate(event.start, inSameDayAs: entry.date) {
                        Text("Next")
                    } else {
                        Text(event.start, format: .dateTime.weekday(.abbreviated))
                    }
                    Text(active ? event.end : event.start, style: .time)
                }
                .font(.caption.bold()).lineLimit(1).foregroundStyle(accent).widgetAccentable()
                Text(event.title)
                    .font(.system(lockScreen ? .subheadline : .headline, design: .serif, weight: .semibold))
                    .lineLimit(lockScreen ? 1 : family == .systemSmall ? 2 : 3)
            } else {
                Label("All clear today", systemImage: "sun.max").font(.subheadline.bold())
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func priority(_ day: Overview.Day, owner: String) -> some View {
        let done = day.prioritiesDone == true
        return VStack(alignment: .leading, spacing: 3) {
            if !lockScreen {
                Label("Priority", systemImage: "flag.fill")
                    .font(.caption.bold()).foregroundStyle(accent).widgetAccentable()
            }
            if let title = day.priority, let token = day.priorityToken {
                Button(intent: CompleteOverviewPriority(owner: owner, token: token)) {
                    HStack(spacing: lockScreen ? 4 : 6) {
                        Image(systemName: "circle")
                            .font(lockScreen ? .subheadline : .title3)
                            .foregroundStyle(accent).widgetAccentable()
                        Text(title).multilineTextAlignment(.leading)
                    }
                    .frame(maxWidth: .infinity, minHeight: lockScreen ? 18 : 32, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Complete priority: \(title)")
            } else {
                Label(day.priority ?? (done ? "Priorities done" : "No priority set"),
                      systemImage: done ? "checkmark.circle" : "flag")
            }
        }
        .font(lockScreen ? .caption : .subheadline.weight(.medium))
        .lineLimit(lockScreen ? 1 : family == .systemSmall ? 2 : 3)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
