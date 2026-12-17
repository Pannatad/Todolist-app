import SwiftUI

enum PlannerStyle {
    static let canvas = adaptive(light: 0xF5F5F8, dark: 0x131318)
    static let surface = adaptive(light: 0xFFFFFF, dark: 0x1E1E26)
    static let rule = adaptive(light: 0xDDDDE5, dark: 0x393944)
    static let accent = adaptive(light: 0x5137AD, dark: 0xC2B3FF)
    static let selection = adaptive(light: 0xEBE6FC, dark: 0x362C57)

    static let priorityFill = adaptive(light: 0xF7F0E3, dark: 0x2E2820)
    static let priorityBorder = adaptive(light: 0xE6DAC5, dark: 0x4A4033)

    static func adaptive(light: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            let value = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(value >> 16) / 255,
                           green: CGFloat((value >> 8) & 255) / 255,
                           blue: CGFloat(value & 255) / 255, alpha: 1)
        })
    }

    static func fill(for energy: Energy) -> Color {
        switch energy {
        case .fulfilling: adaptive(light: 0xC8F4DA, dark: 0x144732)
        case .neutral: adaptive(light: 0xFFE89A, dark: 0x504015)
        case .draining: adaptive(light: 0xFFD0CC, dark: 0x582A2D)
        }
    }

    static func ink(for energy: Energy) -> Color {
        switch energy {
        case .fulfilling: adaptive(light: 0x205638, dark: 0xB8F2CC)
        case .neutral: adaptive(light: 0x654700, dark: 0xFFE59C)
        case .draining: adaptive(light: 0x7D302D, dark: 0xFFD0CB)
        }
    }
}

struct PlannerPage<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) { content }
                .frame(maxWidth: 620)
                .padding(.horizontal, 22)
                .padding(.top, 16)
                .padding(.bottom, 32)
                .frame(maxWidth: .infinity)
        }
        .background(PlannerStyle.canvas.ignoresSafeArea())
        .defaultScrollAnchor(.top)
    }
}

struct SectionTitle: View {
    let title: String

    var body: some View {
        Text(title)
            .font(.title3.weight(.semibold))
            .accessibilityAddTraits(.isHeader)
    }
}

struct PlannerIconStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduced
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.labelStyle(.iconOnly).font(.title2)
            .frame(minWidth: 40, minHeight: 44)
            .foregroundStyle(PlannerStyle.accent)
            .opacity(configuration.isPressed ? 0.65 : 1)
            .scaleEffect(configuration.isPressed && !reduced ? 0.92 : 1)
            .animation(reduced ? nil : .snappy(duration: 0.2), value: configuration.isPressed)
    }
}

struct PlannerAddButton: View {
    let title: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: "plus").font(.body.bold()).foregroundStyle(PlannerStyle.surface)
                .frame(width: 44, height: 44).background(PlannerStyle.accent, in: Circle())
        }.accessibilityLabel(title)
    }
}
