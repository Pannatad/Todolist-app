import SwiftUI

struct PlannerAccount: View {
    @ObservedObject var store: PlannerStore
    @Environment(\.dismiss) private var dismiss
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        NavigationStack {
            Form {
                if let account = store.account {
                    Section {
                        Text(account.email ?? "Signed in")
                        if let lastSynced = store.lastSynced {
                            LabeledContent("Last synced") {
                                Text(lastSynced, format: .dateTime.month(.abbreviated).day().hour().minute())
                            }
                        }
                        Button("Sync now") {
                            Task { await store.refresh() }
                        }
                    } header: {
                        Text("Web account")
                    } footer: {
                        Text("Tasks and schedule events sync with the web app. Daily priorities are saved on this device.")
                    }
                    Section {
                        Button("Sign out", role: .destructive) {
                            Task { await store.signOut() }
                        }
                    }
                } else if store.cloudAvailable {
                    Section {
                        TextField("Email", text: $email)
                            .textContentType(.username)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("Password", text: $password)
                            .textContentType(.password)
                        Button("Sign in") {
                            Task {
                                await store.signIn(email: email.trimmingCharacters(in: .whitespacesAndNewlines),
                                                   password: password)
                                if store.account != nil { password = "" }
                            }
                        }
                        .disabled(email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || password.isEmpty)
                    } footer: {
                        Text("Use the email and password you use on the web. Items created in guest mode reappear when you sign out.")
                    }
                } else {
                    Text("Account sync is unavailable in this build.")
                }
                if let error = store.syncError {
                    Section {
                        Label(error, systemImage: "exclamationmark.circle")
                            .foregroundStyle(.red)
                    }
                }
            }
            .disabled(store.isWorking)
            .navigationTitle("Account")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
                if store.isWorking {
                    ToolbarItem(placement: .confirmationAction) { ProgressView().accessibilityLabel("Syncing") }
                }
            }
        }
        .fontDesign(.default)
    }
}
