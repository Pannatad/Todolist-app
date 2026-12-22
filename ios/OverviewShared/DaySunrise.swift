import SwiftUI

struct DaySunrise: View {
    var body: some View {
        ZStack {
            Circle().frame(width: 98, height: 98)
            ForEach(0..<36, id: \.self) { index in
                Capsule().frame(width: 2, height: index.isMultiple(of: 2) ? 42 : 26)
                    .offset(y: -79).rotationEffect(.degrees(Double(index) * 10))
            }
        }
    }
}
