import SwiftUI
import WidgetKit

struct UpNextView: View {
    let entry: OverviewEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            if let day = entry.overview?.day(at: entry.date) {
                if let event = day.events.first(where: { $0.end > entry.date }) {
                    let active = event.start <= entry.date
                    Label(active ? "Now" : "Up next", systemImage: active ? "waveform" : "clock")
                        .font(.caption.bold()).widgetAccentable()
                    if family == .systemSmall {
                        Spacer(minLength: 1)
                        Text(active ? event.end : event.start, style: .time)
                            .font(.system(.title2, design: .serif, weight: .semibold))
                        HStack(spacing: 4) {
                            Text(active ? "Ends in" : "Starts in").fixedSize()
                            Text(timerInterval: entry.date...(active ? event.end : event.start), countsDown: true)
                                .monospacedDigit()
                        }
                        Spacer(minLength: 1)
                    }
                    Text(event.title).font(.system(.headline, design: .serif))
                        .lineLimit(family == .systemSmall ? 2 : 1)
                    if family == .accessoryRectangular {
                        HStack(spacing: 4) {
                            Text(active ? "Ends" : "Starts")
                            Text(active ? event.end : event.start, style: .time)
                        }
                    }
                } else {
                    Label("All clear today", systemImage: "sun.max").lineLimit(2)
                }
            } else {
                Text("Open Daybook to refresh").lineLimit(3)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .font(.caption).lineLimit(1).minimumScaleFactor(0.7).privacySensitive()
        .containerBackground(for: .widget) { Color.purple.opacity(0.10).background(.background) }
    }
}

struct UpNextWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Overview.nextKind, provider: OverviewProvider()) { UpNextView(entry: $0) }
            .configurationDisplayName("Up Next")
            .description("Follow today’s schedule with a live timer.")
            .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}
