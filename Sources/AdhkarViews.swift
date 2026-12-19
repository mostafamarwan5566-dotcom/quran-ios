import Combine
import SwiftUI
import UIKit

enum AdhkarTheme {
    static let bgTop = Color(red: 0.035, green: 0.058, blue: 0.075)
    static let bgBottom = Color(red: 0.028, green: 0.042, blue: 0.066)
    static let card = Color(red: 0.07, green: 0.10, blue: 0.125)
    static let row = Color.white.opacity(0.055)
    static let stroke = Color.white.opacity(0.08)
    static let accent = Color(red: 0.20, green: 0.80, blue: 0.64)
    static let accent2 = Color(red: 0.45, green: 0.62, blue: 1.0)
    static let gold = Color(red: 0.96, green: 0.78, blue: 0.35)
    static let muted = Color.white.opacity(0.55)
    static let good = Color(red: 0.30, green: 0.85, blue: 0.55)
    static let danger = Color(red: 0.96, green: 0.42, blue: 0.42)
}

struct AdhkarBackground: View {
    var body: some View {
        ZStack {
            LinearGradient(
                colors: [AdhkarTheme.bgTop, AdhkarTheme.bgBottom],
                startPoint: .top,
                endPoint: .bottom
            )
            RadialGradient(
                colors: [AdhkarTheme.accent.opacity(0.16), Color.clear],
                center: .topTrailing,
                startRadius: 10,
                endRadius: 420
            )
            RadialGradient(
                colors: [AdhkarTheme.accent2.opacity(0.10), Color.clear],
                center: .bottomLeading,
                startRadius: 10,
                endRadius: 360
            )
        }
        .ignoresSafeArea()
    }
}

enum GuidedAccess {
    static var isEnabled: Bool {
        UIAccessibility.isGuidedAccessEnabled
    }

    static func start(_ completion: @escaping (Bool) -> Void) {
        UIAccessibility.requestGuidedAccessSession(enabled: true) { success in
            DispatchQueue.main.async {
                completion(success)
            }
        }
    }

    static func stop(_ completion: (() -> Void)? = nil) {
        UIAccessibility.requestGuidedAccessSession(enabled: false) { _ in
            DispatchQueue.main.async {
                completion?()
            }
        }
    }

    static func openSettings() {
        if let url = URL(string: UIApplication.openSettingsURLString) {
            UIApplication.shared.open(url)
        }
    }
}

// MARK: - Home & Search

struct AdhkarHomeView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = AdhkarStore.shared
    @State private var searchText = ""

    private var isSearching: Bool {
        !searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    var body: some View {
        NavigationStack {
            ZStack {
                AdhkarBackground()

                ScrollView {
                    VStack(spacing: 14) {
                        header
                        searchBar

                        if isSearching {
                            searchResults
                        } else {
                            featuredRow
                            allCategories
                        }
                    }
                    .padding(16)
                    .padding(.bottom, 26)
                }
            }
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: String.self) { categoryID in
                if let category = AdhkarData.category(id: categoryID) {
                    AdhkarCategoryView(category: category)
                }
            }
        }
        .environment(\.layoutDirection, .rightToLeft)
        .preferredColorScheme(.dark)
        .onAppear {
            store.refreshDay()
        }
    }

    private var header: some View {
        HStack(spacing: 10) {
            Button {
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(.white)
                    .frame(width: 36, height: 36)
                    .background(AdhkarTheme.row, in: Circle())
            }

            VStack(alignment: .leading, spacing: 2) {
                Text("الأذكار")
                    .font(.title3.weight(.heavy))
                    .foregroundColor(.white)
                Text("أذكار كاملة • ابحث عن أي ذكر")
                    .font(.caption)
                    .foregroundColor(AdhkarTheme.muted)
            }

            Spacer()

            HStack(spacing: 4) {
                Image(systemName: "flame.fill")
                    .font(.caption2)
                Text("\(store.focusStreak)")
                    .font(.caption.weight(.bold))
                Text("يوم التزام")
                    .font(.caption2)
            }
            .foregroundColor(AdhkarTheme.gold)
            .padding(.horizontal, 9)
            .padding(.vertical, 6)
            .background(AdhkarTheme.gold.opacity(0.12), in: Capsule())
        }
        .padding(.top, 8)
    }

    private var searchBar: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .foregroundColor(AdhkarTheme.muted)
            TextField("ابحث: الصباح، السفر، دخول الحمام…", text: $searchText)
                .font(.footnote)
                .foregroundColor(.white)
                .autocorrectionDisabled()
            if !searchText.isEmpty {
                Button {
                    searchText = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundColor(AdhkarTheme.muted)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 11)
        .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .stroke(AdhkarTheme.stroke, lineWidth: 1)
        )
    }

    private var searchResults: some View {
        let results = AdhkarStore.search(searchText)
        return VStack(alignment: .leading, spacing: 10) {
            Text(results.isEmpty ? "مفيش ذكر مطابق لبحثك" : "نتائج البحث: \(results.count) ذكر")
                .font(.caption.weight(.semibold))
                .foregroundColor(AdhkarTheme.muted)
                .padding(.top, 2)
            if results.isEmpty {
                Text("جرّب كلمة تانية زي: الصباح، المساء، النوم، المنزل، السفر، الحمام، الطعام، الهم، الاستغفار، الشفاء.")
                    .font(.footnote)
                    .foregroundColor(AdhkarTheme.muted)
                    .fixedSize(horizontal: false, vertical: true)
            } else {
                ForEach(results) { result in
                    AdhkarItemCard(
                        categoryID: result.category.id,
                        item: result.item,
                        showCategory: result.category.title
                    )
                }
            }
        }
    }

    private var featuredRow: some View {
        HStack(spacing: 12) {
            NavigationLink(value: "morning") {
                featuredCard(categoryID: "morning", tint: AdhkarTheme.gold)
            }
            .buttonStyle(.plain)

            NavigationLink(value: "evening") {
                featuredCard(categoryID: "evening", tint: AdhkarTheme.accent2)
            }
            .buttonStyle(.plain)
        }
    }

    private func featuredCard(categoryID: String, tint: Color) -> some View {
        let category = AdhkarData.category(id: categoryID)
        let total = category?.items.count ?? 0
        let done = category.map { store.doneCount(categoryID: $0.id, itemIDs: $0.items.map(\.id)) } ?? 0
        return VStack(alignment: .leading, spacing: 8) {
            Image(systemName: category?.icon ?? "sparkles")
                .font(.system(size: 22, weight: .bold))
                .foregroundColor(tint)
            Text(category?.title ?? "")
                .font(.subheadline.weight(.heavy))
                .foregroundColor(.white)
            Text(category?.subtitle ?? "")
                .font(.caption2)
                .foregroundColor(AdhkarTheme.muted)
                .lineLimit(2)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                Image(systemName: done >= total && total > 0 ? "checkmark.circle.fill" : "circle")
                    .font(.caption2)
                Text("\(done)/\(total) النهارده")
                    .font(.caption2.weight(.semibold))
            }
            .foregroundColor(done >= total && total > 0 ? AdhkarTheme.good : AdhkarTheme.muted)
        }
        .frame(maxWidth: .infinity, minHeight: 140, alignment: .topLeading)
        .padding(14)
        .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(AdhkarTheme.stroke, lineWidth: 1)
        )
    }

    private var allCategories: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("كل الأقسام")
                .font(.footnote.weight(.bold))
                .foregroundColor(AdhkarTheme.muted)
                .padding(.top, 4)

            ForEach(AdhkarData.categories) { category in
                NavigationLink(value: category.id) {
                    categoryRow(category)
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func categoryRow(_ category: AdhkarCategory) -> some View {
        let total = category.items.count
        let done = store.doneCount(categoryID: category.id, itemIDs: category.items.map(\.id))
        return HStack(spacing: 12) {
            Image(systemName: category.icon)
                .font(.system(size: 17, weight: .semibold))
                .foregroundColor(AdhkarTheme.accent)
                .frame(width: 40, height: 40)
                .background(
                    AdhkarTheme.accent.opacity(0.12),
                    in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                )

            VStack(alignment: .leading, spacing: 2) {
                Text(category.title)
                    .font(.subheadline.weight(.bold))
                    .foregroundColor(.white)
                Text(category.subtitle)
                    .font(.caption2)
                    .foregroundColor(AdhkarTheme.muted)
                    .lineLimit(1)
            }

            Spacer(minLength: 0)

            if done > 0 {
                Text("\(done)/\(total)")
                    .font(.caption2.weight(.bold))
                    .foregroundColor(done >= total ? AdhkarTheme.good : AdhkarTheme.accent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(
                        (done >= total ? AdhkarTheme.good : AdhkarTheme.accent).opacity(0.12),
                        in: Capsule()
                    )
            }

            Image(systemName: "chevron.left")
                .font(.caption.weight(.bold))
                .foregroundColor(AdhkarTheme.muted)
        }
        .padding(12)
        .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(AdhkarTheme.stroke, lineWidth: 1)
        )
    }
}

// MARK: - Category

struct AdhkarCategoryView: View {
    let category: AdhkarCategory

    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = AdhkarStore.shared
    @State private var showFocus = false

    private var doneCount: Int {
        store.doneCount(categoryID: category.id, itemIDs: category.items.map(\.id))
    }

    var body: some View {
        ZStack {
            AdhkarBackground()

            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    header
                    focusCard

                    ForEach(category.items) { item in
                        AdhkarItemCard(categoryID: category.id, item: item, showCategory: nil)
                    }
                }
                .padding(16)
                .padding(.bottom, 28)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .fullScreenCover(isPresented: $showFocus) {
            FocusFlowView(category: category)
        }
        .preferredColorScheme(.dark)
        .onAppear {
            store.refreshDay()
        }
    }

    private var header: some View {
        HStack(spacing: 10) {
            Button {
                dismiss()
            } label: {
                Image(systemName: "chevron.right")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundColor(.white)
                    .frame(width: 36, height: 36)
                    .background(AdhkarTheme.row, in: Circle())
            }

            Image(systemName: category.icon)
                .font(.system(size: 18, weight: .bold))
                .foregroundColor(AdhkarTheme.accent)

            VStack(alignment: .leading, spacing: 2) {
                Text(category.title)
                    .font(.subheadline.weight(.heavy))
                    .foregroundColor(.white)
                Text("\(doneCount) من \(category.items.count) النهارده")
                    .font(.caption2)
                    .foregroundColor(AdhkarTheme.muted)
            }

            Spacer(minLength: 0)

            Text("\(category.items.count) ذكر")
                .font(.caption2.weight(.semibold))
                .foregroundColor(AdhkarTheme.muted)
                .padding(.horizontal, 8)
                .padding(.vertical, 5)
                .background(AdhkarTheme.row, in: Capsule())
        }
        .padding(.top, 8)
    }

    private var focusCard: some View {
        Button {
            showFocus = true
        } label: {
            HStack(spacing: 12) {
                Image(systemName: "lock.shield.fill")
                    .font(.system(size: 22, weight: .bold))
                    .foregroundColor(Color(red: 0.09, green: 0.08, blue: 0.02))
                    .frame(width: 46, height: 46)
                    .background(AdhkarTheme.gold, in: RoundedRectangle(cornerRadius: 14, style: .continuous))

                VStack(alignment: .leading, spacing: 3) {
                    Text("وضع الإلزام")
                        .font(.subheadline.weight(.heavy))
                        .foregroundColor(.white)
                    Text("اقرأ الأذكار كاملة بتركيز — التطبيقات المقفولة هتتفتح بعد ما تخلص")
                        .font(.caption2)
                        .foregroundColor(AdhkarTheme.muted)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }

                Spacer(minLength: 0)

                Image(systemName: "arrow.left")
                    .font(.subheadline.weight(.bold))
                    .foregroundColor(AdhkarTheme.gold)
            }
            .padding(14)
            .background(
                LinearGradient(
                    colors: [AdhkarTheme.gold.opacity(0.18), AdhkarTheme.card],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                ),
                in: RoundedRectangle(cornerRadius: 20, style: .continuous)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .stroke(AdhkarTheme.gold.opacity(0.35), lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }
}

struct AdhkarItemCard: View {
    let categoryID: String
    let item: AdhkarItem
    var showCategory: String?

    @ObservedObject private var store = AdhkarStore.shared
    @State private var remaining = 0
    @State private var initialized = false

    private var compositeKey: String { "\(categoryID)|\(item.id)" }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let showCategory = showCategory {
                Text(showCategory)
                    .font(.caption2.weight(.bold))
                    .foregroundColor(AdhkarTheme.accent)
            }

            Text(item.text)
                .font(.system(size: 19, weight: .regular))
                .foregroundColor(.white)
                .lineSpacing(9)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)

            if let virtue = item.virtue, !virtue.isEmpty {
                Text(virtue)
                    .font(.caption)
                    .foregroundColor(AdhkarTheme.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }

            HStack(spacing: 8) {
                Text(item.source)
                    .font(.caption2.weight(.semibold))
                    .foregroundColor(AdhkarTheme.accent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(AdhkarTheme.accent.opacity(0.12), in: Capsule())

                Spacer(minLength: 0)

                counterButton
            }
        }
        .padding(14)
        .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .stroke(AdhkarTheme.stroke, lineWidth: 1)
        )
        .onAppear {
            if !initialized {
                remaining = store.isDone(categoryID: categoryID, itemID: item.id) ? 0 : item.count
                initialized = true
            }
        }
        .onChange(of: store.doneToday) { done in
            if done.contains(compositeKey) {
                remaining = 0
            }
        }
    }

    private var counterButton: some View {
        Button {
            guard remaining > 0 else { return }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            remaining -= 1
            if remaining == 0 {
                store.markDone(categoryID: categoryID, itemID: item.id)
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            }
        } label: {
            HStack(spacing: 5) {
                Image(systemName: remaining == 0 ? "checkmark.circle.fill" : "circle.dashed")
                Text(counterLabel)
            }
            .font(.caption.weight(.bold))
            .foregroundColor(remaining == 0 ? AdhkarTheme.good : AdhkarTheme.accent)
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(
                (remaining == 0 ? AdhkarTheme.good : AdhkarTheme.accent).opacity(0.13),
                in: Capsule()
            )
        }
        .buttonStyle(.plain)
        .disabled(remaining == 0)
    }

    private var counterLabel: String {
        if remaining == 0 { return "تمّ" }
        if item.count == 1 { return "اضغط عند الانتهاء" }
        return "باقي \(remaining) من \(item.count)"
    }
}

// MARK: - Focus / Commitment flow

struct FocusFlowView: View {
    let category: AdhkarCategory

    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = AdhkarStore.shared

    enum Stage {
        case setup
        case reading
        case rushed
        case done
    }

    @State private var stage: Stage = .setup
    @State private var index = 0
    @State private var remaining = 0
    @State private var itemStart = Date()
    @State private var rushed = false
    @State private var tick = Date()
    @State private var newApp = ""
    @State private var showGAAlert = false
    @State private var gaAlertMessage = ""
    @State private var confirmCancel = false

    private let timer = Timer.publish(every: 0.2, on: .main, in: .common).autoconnect()

    var body: some View {
        ZStack {
            AdhkarBackground()

            switch stage {
            case .setup:
                setupView
            case .reading:
                readingView
            case .rushed:
                rushedView
            case .done:
                doneView
            }
        }
        .onReceive(timer) { _ in
            if stage == .reading {
                tick = Date()
            }
        }
        .interactiveDismissDisabled(stage == .reading || stage == .rushed)
        .alert("قفل التركيز", isPresented: $showGAAlert) {
            Button("فتح الإعدادات") {
                GuidedAccess.openSettings()
            }
            Button("ابدأ بدون قفل النظام") {
                startReading()
            }
            Button("إلغاء", role: .cancel) {}
        } message: {
            Text(gaAlertMessage)
        }
        .confirmationDialog("إلغاء جلسة الإلزام؟", isPresented: $confirmCancel, titleVisibility: .visible) {
            Button("إنهاء الجلسة والخروج", role: .destructive) {
                leaveSession()
            }
            Button("أكمل القراءة", role: .cancel) {}
        } message: {
            Text("لسه مخلصتش الأذكار — لو خرجت كده مش هتاخد أجر الالتزام.")
        }
        .onDisappear {
            GuidedAccess.stop()
        }
        .preferredColorScheme(.dark)
    }

    // MARK: Setup

    private var allApps: [String] {
        var list = AdhkarStore.presetApps
        for app in store.blockedApps where !list.contains(app) {
            list.append(app)
        }
        return list
    }

    private var setupView: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 10) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundColor(.white)
                            .frame(width: 36, height: 36)
                            .background(AdhkarTheme.row, in: Circle())
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        Text("وضع الإلزام")
                            .font(.title3.weight(.heavy))
                            .foregroundColor(.white)
                        Text(category.title)
                            .font(.caption)
                            .foregroundColor(AdhkarTheme.muted)
                    }
                    Spacer()
                }
                .padding(.top, 8)

                VStack(alignment: .leading, spacing: 8) {
                    Label("إزاي الوضع ده بيشتغل؟", systemImage: "lock.shield.fill")
                        .font(.subheadline.weight(.bold))
                        .foregroundColor(AdhkarTheme.gold)
                    Text("iOS مش بيسمح لأي تطبيق يقفل تطبيقات معينة لوحده، فبنستخدم «الوصول الموجّه» (Guided Access): أول ما تبدأ، الموبايل كله بيتقفل على شاشة الأذكار ومش هتقدر تخرج أو تفتح التطبيقات اللي اخترتها غير لما تخلص (أو بباسكود الوصول الموجّه).")
                        .font(.footnote)
                        .foregroundColor(.white.opacity(0.85))
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .stroke(AdhkarTheme.stroke, lineWidth: 1)
                )

                VStack(alignment: .leading, spacing: 10) {
                    Text("التطبيقات اللي هتفتح بعد ما تخلص")
                        .font(.subheadline.weight(.bold))
                        .foregroundColor(.white)
                    Text("اختار تطبيق واحد على الأقل — هيتقفلوا عليك مع باقي الموبايل لحد ما تخلّص.")
                        .font(.caption2)
                        .foregroundColor(AdhkarTheme.muted)
                        .fixedSize(horizontal: false, vertical: true)

                    LazyVGrid(
                        columns: [GridItem(.adaptive(minimum: 96), spacing: 8)],
                        spacing: 8
                    ) {
                        ForEach(allApps, id: \.self) { app in
                            appChip(app)
                        }
                    }

                    HStack(spacing: 8) {
                        TextField("أضف تطبيق تاني…", text: $newApp)
                            .font(.footnote)
                            .foregroundColor(.white)
                            .autocorrectionDisabled()
                            .padding(.horizontal, 12)
                            .padding(.vertical, 9)
                            .background(AdhkarTheme.row, in: Capsule())
                        Button {
                            store.addBlockedApp(newApp)
                            newApp = ""
                        } label: {
                            Text("إضافة")
                                .font(.caption.weight(.bold))
                                .foregroundColor(AdhkarTheme.accent)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 9)
                                .background(AdhkarTheme.accent.opacity(0.12), in: Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .stroke(AdhkarTheme.stroke, lineWidth: 1)
                )

                gaCard

                if store.blockedApps.isEmpty {
                    Text("اختار تطبيق واحد على الأقل الأول عشان تبدأ الإلزام.")
                        .font(.caption.weight(.semibold))
                        .foregroundColor(AdhkarTheme.gold)
                }

                Button {
                    startFocus()
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "lock.fill")
                        Text("ابدأ الإلزام الآن")
                    }
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                }
                .buttonStyle(.borderedProminent)
                .tint(AdhkarTheme.gold)
                .foregroundColor(Color(red: 0.09, green: 0.08, blue: 0.02))
                .disabled(store.blockedApps.isEmpty)
                .opacity(store.blockedApps.isEmpty ? 0.5 : 1)

                Text("هيتم قراءة \(category.items.count) ذكر بالترتيب. لو استعجلت وخلّصت بسرعة مش هينفع — هيطلعلك تنبيه وتعيد من الأول.")
                    .font(.caption2)
                    .foregroundColor(AdhkarTheme.muted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity)
            }
            .padding(16)
            .padding(.bottom, 26)
        }
    }

    private func appChip(_ app: String) -> some View {
        let selected = store.blockedApps.contains(app)
        return Button {
            store.toggleBlockedApp(app)
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        } label: {
            Text(app)
                .font(.caption.weight(.semibold))
                .foregroundColor(selected ? Color(red: 0.09, green: 0.08, blue: 0.02) : .white)
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity)
                .background(selected ? AdhkarTheme.gold : AdhkarTheme.row, in: Capsule())
                .overlay(
                    Capsule().stroke(selected ? Color.clear : AdhkarTheme.stroke, lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
    }

    private var gaCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Image(systemName: GuidedAccess.isEnabled ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
                    .foregroundColor(GuidedAccess.isEnabled ? AdhkarTheme.good : AdhkarTheme.gold)
                Text(GuidedAccess.isEnabled ? "الوصول الموجّه مفعّل" : "الوصول الموجّه مش مفعّل")
                    .font(.subheadline.weight(.bold))
                    .foregroundColor(.white)
            }
            if !GuidedAccess.isEnabled {
                Text("فعّله مرة واحدة: الإعدادات ← تسهيلات الاستخدام ← الوصول الموجّه ← شغّله وحدّد باسكود.")
                    .font(.caption)
                    .foregroundColor(AdhkarTheme.muted)
                    .fixedSize(horizontal: false, vertical: true)
                Button {
                    GuidedAccess.openSettings()
                } label: {
                    Label("فتح الإعدادات", systemImage: "gearshape")
                        .font(.caption.weight(.bold))
                        .foregroundColor(AdhkarTheme.gold)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(AdhkarTheme.gold.opacity(0.12), in: Capsule())
                }
                .buttonStyle(.plain)
            } else {
                Text("هيتم قفل الموبايل على شاشة الأذكار لحد ما تخلص.")
                    .font(.caption)
                    .foregroundColor(AdhkarTheme.muted)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .stroke(AdhkarTheme.stroke, lineWidth: 1)
        )
    }

    private func startFocus() {
        prepareFirstItem()
        if GuidedAccess.isEnabled {
            GuidedAccess.start { success in
                if success {
                    withAnimation {
                        stage = .reading
                    }
                } else {
                    gaAlertMessage = "مقدرتش أشغّل الوصول الموجّه. فعّله من الإعدادات ← تسهيلات الاستخدام ← الوصول الموجّه، أو ابدأ من غير قفل النظام."
                    showGAAlert = true
                }
            }
        } else {
            gaAlertMessage = "علشان نقفل الموبايل عليك لازم تفعّل «الوصول الموجّه» مرة واحدة: الإعدادات ← تسهيلات الاستخدام ← الوصول الموجّه ← شغّله وحدّد باسكود. أو ابدأ من غير قفل النظام."
            showGAAlert = true
        }
    }

    private func startReading() {
        prepareFirstItem()
        withAnimation {
            stage = .reading
        }
    }

    // MARK: Reading

    private var currentItem: AdhkarItem {
        category.items[min(index, category.items.count - 1)]
    }

    private var expectedSeconds: Double {
        let item = currentItem
        return max(1.8, Double(item.text.count) / 11.0) + Double(max(0, item.count - 1)) * 0.18
    }

    private var elapsed: Double {
        tick.timeIntervalSince(itemStart)
    }

    private var gateReached: Bool {
        elapsed >= expectedSeconds * 0.35
    }

    private var canAdvance: Bool {
        remaining == 0 && gateReached
    }

    private var isLast: Bool {
        index == category.items.count - 1
    }

    private func prepareFirstItem() {
        index = 0
        rushed = false
        setupCurrentItem()
    }

    private func setupCurrentItem() {
        guard index < category.items.count else { return }
        remaining = category.items[index].count
        itemStart = Date()
        tick = Date()
    }

    private var readingView: some View {
        VStack(spacing: 12) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("وضع الإلزام")
                        .font(.caption.weight(.bold))
                        .foregroundColor(AdhkarTheme.gold)
                    Text(category.title)
                        .font(.subheadline.weight(.bold))
                        .foregroundColor(.white)
                }
                Spacer()
                Text("\(index + 1) / \(category.items.count)")
                    .font(.caption.weight(.bold))
                    .foregroundColor(AdhkarTheme.muted)
            }

            GeometryReader { geometry in
                let ratio = Double(index) / Double(max(1, category.items.count))
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.white.opacity(0.08))
                    Capsule()
                        .fill(AdhkarTheme.accent)
                        .frame(width: max(4, geometry.size.width * CGFloat(ratio)))
                }
            }
            .frame(height: 5)

            if !store.blockedApps.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        Image(systemName: "lock.fill")
                            .font(.caption2)
                            .foregroundColor(AdhkarTheme.gold)
                        ForEach(store.blockedApps, id: \.self) { app in
                            Text(app)
                                .font(.caption2.weight(.semibold))
                                .foregroundColor(AdhkarTheme.gold)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(AdhkarTheme.gold.opacity(0.12), in: Capsule())
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }

            ScrollView {
                VStack(spacing: 10) {
                    Text(currentItem.text)
                        .font(.system(size: 24, weight: .regular))
                        .foregroundColor(.white)
                        .lineSpacing(12)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)

                    if let virtue = currentItem.virtue, !virtue.isEmpty {
                        Text(virtue)
                            .font(.caption)
                            .foregroundColor(AdhkarTheme.muted)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    Text(currentItem.source)
                        .font(.caption2.weight(.semibold))
                        .foregroundColor(AdhkarTheme.accent)
                }
                .padding(18)
                .frame(maxWidth: .infinity)
                .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 24, style: .continuous)
                        .stroke(AdhkarTheme.stroke, lineWidth: 1)
                )
            }

            Button {
                if remaining > 0 {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    remaining -= 1
                } else if canAdvance {
                    advance()
                }
            } label: {
                HStack(spacing: 8) {
                    if remaining > 0 {
                        Image(systemName: "circle.dashed")
                        Text(currentItem.count == 1 ? "قرأت — تمّ" : "باقي \(remaining) من \(currentItem.count)")
                    } else if canAdvance {
                        Image(systemName: isLast ? "checkmark.seal.fill" : "arrow.left.circle.fill")
                        Text(isLast ? "إنهاء الأذكار" : "التالي")
                    } else {
                        Image(systemName: "hourglass")
                        Text("اقرأ بتأنٍّ…")
                    }
                }
                .font(.headline)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 12)
            }
            .buttonStyle(.borderedProminent)
            .tint(remaining > 0 ? AdhkarTheme.accent2 : (canAdvance ? AdhkarTheme.accent : AdhkarTheme.muted.opacity(0.45)))
            .disabled(remaining == 0 && !canAdvance)

            Button {
                confirmCancel = true
            } label: {
                Text("إلغاء الجلسة")
                    .font(.caption)
                    .foregroundColor(AdhkarTheme.muted)
            }
            .buttonStyle(.plain)
            .padding(.bottom, 4)
        }
        .padding(.horizontal, 18)
        .padding(.top, 12)
    }

    private func advance() {
        let spent = Date().timeIntervalSince(itemStart)
        if spent < expectedSeconds * 0.6 {
            rushed = true
        }
        if index < category.items.count - 1 {
            index += 1
            setupCurrentItem()
        } else {
            finishReading()
        }
    }

    private func finishReading() {
        if rushed {
            withAnimation {
                stage = .rushed
            }
        } else {
            store.markCategoryDone(categoryID: category.id, itemIDs: category.items.map(\.id))
            store.registerFocusCompleted()
            GuidedAccess.stop()
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            withAnimation {
                stage = .done
            }
        }
    }

    private var rushedView: some View {
        VStack(spacing: 16) {
            Spacer()

            Image(systemName: "exclamationmark.triangle.fill")
                .font(.system(size: 44, weight: .bold))
                .foregroundColor(AdhkarTheme.gold)

            Text("استعجلت! أجرك بيضيع")
                .font(.title2.weight(.heavy))
                .foregroundColor(.white)
                .multilineTextAlignment(.center)

            Text("الأذكار مش مجرد عدّي سريع — كده بتبقى كأنك مقرأتهاش. خد نفسك واقرأ كل ذكر بهدوء وتدبّر، وأعد من الأول.")
                .font(.footnote)
                .foregroundColor(AdhkarTheme.muted)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 10)

            Button {
                startReading()
            } label: {
                Label("أعد القراءة بتركيز", systemImage: "arrow.counterclockwise")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
            }
            .buttonStyle(.borderedProminent)
            .tint(AdhkarTheme.accent)

            Button {
                confirmCancel = true
            } label: {
                Text("إلغاء الجلسة والخروج")
                    .font(.footnote.weight(.semibold))
                    .foregroundColor(AdhkarTheme.muted)
            }
            .buttonStyle(.plain)

            Spacer()
        }
        .padding(22)
    }

    private var doneView: some View {
        VStack(spacing: 16) {
            Spacer()

            Image(systemName: "checkmark.seal.fill")
                .font(.system(size: 54, weight: .bold))
                .foregroundColor(AdhkarTheme.accent)

            Text("تقبّل الله!")
                .font(.title2.weight(.heavy))
                .foregroundColor(.white)

            Text("خلصت \(category.title) بتركيز. التطبيقات المقفولة بقت متاحة ليك تاني — بس خد بالك تكمّل على نفس الإلزام.")
                .font(.footnote)
                .foregroundColor(AdhkarTheme.muted)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 10)

            HStack(spacing: 10) {
                doneTile(title: "أذكار", value: "\(category.items.count)")
                doneTile(title: "التزام", value: "\(store.focusStreak) يوم")
                doneTile(title: "إجمالي", value: "\(store.focusCount)")
            }

            Button {
                dismiss()
            } label: {
                Text("تمام")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
            }
            .buttonStyle(.borderedProminent)
            .tint(AdhkarTheme.accent)

            Spacer()
        }
        .padding(22)
    }

    private func doneTile(title: String, value: String) -> some View {
        VStack(spacing: 4) {
            Text(value)
                .font(.headline.weight(.heavy))
                .foregroundColor(AdhkarTheme.accent)
            Text(title)
                .font(.caption2)
                .foregroundColor(AdhkarTheme.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(AdhkarTheme.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func leaveSession() {
        GuidedAccess.stop()
        dismiss()
    }
}
