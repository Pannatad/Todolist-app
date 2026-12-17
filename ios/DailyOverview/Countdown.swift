import AppIntents
import SwiftUI
import WidgetKit

enum CountdownTone: String, AppEnum {
    case lavender, peach, mint, midnight
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Color"
    static var caseDisplayRepresentations: [Self: DisplayRepresentation] = [
        .lavender: "Lavender", .peach: "Peach", .mint: "Mint", .midnight: "Midnight"
    ]

    var background: Color {
        switch self {
        case .lavender: Color(red: 0.91, green: 0.88, blue: 1)
        case .peach: Color(red: 1, green: 0.89, blue: 0.79)
        case .mint: Color(red: 0.82, green: 0.95, blue: 0.88)
        case .midnight: Color(red: 0.14, green: 0.13, blue: 0.24)
        }
    }

    var ink: Color {
        switch self {
        case .lavender: Color(red: 0.26, green: 0.16, blue: 0.54)
        case .peach: Color(red: 0.48, green: 0.19, blue: 0.10)
        case .mint: Color(red: 0.08, green: 0.32, blue: 0.23)
        case .midnight: Color(red: 0.94, green: 0.91, blue: 1)
        }
    }
}

struct CountdownSettings: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Countdown"
    @Parameter(title: "Name", default: "Countdown") var name: String
    @Parameter(title: "Target date", kind: .date) var target: Date?
    @Parameter(title: "Color", default: .lavender) var tone: CountdownTone
}

struct CountdownEntry: TimelineEntry {
    let date: Date
    let name: String
    let target: Date?
    let tone: CountdownTone

    var days: Int {
        guard let target else { return 0 }
        let calendar = Calendar.current
        return calendar.dateComponents([.day], from: calendar.startOfDay(for: date),
                                       to: calendar.startOfDay(for: target)).day ?? 0
    }
}

struct CountdownProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> CountdownEntry {
        CountdownEntry(date: .now, name: "Summer break",
                       target: Calendar.current.date(byAdding: .day, value: 24, to: .now), tone: .lavender)
    }

    func snapshot(for configuration: CountdownSettings, in context: Context) async -> CountdownEntry {
        context.isPreview ? placeholder(in: context) : entry(configuration, at: .now)
    }

    private func entry(_ settings: CountdownSettings, at date: Date) -> CountdownEntry {
        let name = settings.name.trimmingCharacters(in: .whitespacesAndNewlines)
        return CountdownEntry(date: date, name: name.isEmpty ? "Countdown" : name,
                              target: settings.target, tone: settings.tone)
    }

    func timeline(for configuration: CountdownSettings, in context: Context) async -> Timeline<CountdownEntry> {
        let now = Date.now
        let calendar = Calendar.current
        var entries = [entry(configuration, at: now)]
        guard configuration.target != nil else { return Timeline(entries: entries, policy: .never) }
        for offset in 1...7 {
            if let day = calendar.date(byAdding: .day, value: offset, to: calendar.startOfDay(for: now)) {
                entries.append(entry(configuration, at: day))
            }
        }
        return Timeline(entries: entries, policy: .atEnd)
    }
}

struct CountdownView: View {
    let entry: CountdownEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode

    var body: some View {
        Group {
            if let target = entry.target {
                if family == .accessoryRectangular {
                    VStack(alignment: .leading) {
                        Text(entry.name).font(.headline)
                        Text(entry.days == 0 ? "Today" : "\(abs(entry.days)) \(unit)")
                    }
                } else {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 5) {
                            Image(systemName: entry.days == 0 ? "sparkles" : "calendar")
                            Text(target, format: .dateTime.month(.abbreviated).day().year())
                        }.font(.caption.weight(.medium))
                        Spacer(minLength: 2)
                        Text(entry.days == 0 ? "Today" : String(abs(entry.days)))
                            .font(.system(size: 52, weight: .medium, design: .serif))
                            .contentTransition(.numericText()).widgetAccentable()
                        if entry.days != 0 {
                            Text(unit).font(.caption.weight(.medium)).opacity(0.8)
                        }
                        Spacer(minLength: 3)
                        Text(entry.name).font(.system(.headline, design: .serif)).lineLimit(2)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            } else {
                Label("Edit widget to choose a date", systemImage: "calendar.badge.plus")
                    .font(.subheadline).lineLimit(3)
            }
        }
        .minimumScaleFactor(0.65).lineLimit(1).privacySensitive()
        .foregroundStyle(mode == .fullColor ? entry.tone.ink : Color.primary)
        .containerBackground(for: .widget) {
            entry.tone.background.overlay(alignment: .topTrailing) {
                Circle().stroke(entry.tone.ink.opacity(0.075), lineWidth: 18)
                    .frame(width: 90, height: 90).offset(x: 34, y: -28)
            }.clipped()
        }
    }

    private var unit: String {
        let noun = abs(entry.days) == 1 ? "day" : "days"
        return noun + (entry.days < 0 ? " since" : " left")
    }
}

struct CountdownWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "DaybookCountdown", intent: CountdownSettings.self,
                               provider: CountdownProvider()) { CountdownView(entry: $0) }
            .configurationDisplayName("Countdown")
            .description("Choose a name, date and color for each countdown.")
            .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}
