import Foundation

struct AdhkarItem: Identifiable, Hashable {
    let id: String
    let text: String
    let count: Int
    let virtue: String?
    let source: String
}

struct AdhkarCategory: Identifiable {
    let id: String
    let title: String
    let subtitle: String
    let icon: String
    let keywords: String
    let items: [AdhkarItem]
}

enum AdhkarData {
    static let categories: [AdhkarCategory] = [
        morningCategory,
        eveningCategory,
        sleepCategory,
        homeCategory,
        travelCategory,
        bathroomCategory,
        foodCategory,
        prayerCategory,
        distressCategory,
        istighfarCategory,
        healingCategory,
        mosqueCategory,
        generalCategory
    ]

    static func category(id: String) -> AdhkarCategory? {
        categories.first { $0.id == id }
    }

    private static let ayatAlKursi = "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ"
    private static let surahIkhlas = "قُلْ هُوَ اللَّهُ أَحَدٌ ﴿١﴾ اللَّهُ الصَّمَدُ ﴿٢﴾ لَمْ يَلِدْ وَلَمْ يُولَدْ ﴿٣﴾ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ ﴿٤﴾"
    private static let surahFalaq = "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ﴿١﴾ مِنْ شَرِّ مَا خَلَقَ ﴿٢﴾ وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ ﴿٣﴾ وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ﴿٤﴾ وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ ﴿٥﴾"
    private static let surahNas = "قُلْ أَعُوذُ بِرَبِّ النَّاسِ ﴿١﴾ مَلِكِ النَّاسِ ﴿٢﴾ إِلَٰهِ النَّاسِ ﴿٣﴾ مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ﴿٤﴾ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ﴿٥﴾ مِنَ الْجِنَّةِ وَالنَّاسِ ﴿٦﴾"
    private static let sayyidAlIstighfar = "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ"
    private static let radiAllah = "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا"
    private static let hasbiAllah = "حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ"
    private static let bismillahLaaYadurr = "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ"
    private static let aUthuKalimat = "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ"

    private static let morningCategory = AdhkarCategory(
        id: "morning",
        title: "أذكار الصباح",
        subtitle: "حصن يومك من أول ضوء",
        icon: "sunrise.fill",
        keywords: "الصباح الفجر اصبحنا الاستيقاظ Morning",
        items: [
            AdhkarItem(id: "morning_kursi", text: ayatAlKursi, count: 1, virtue: "من قالها حين يصبح أُجير من الجن حتى يمسي.", source: "البخاري"),
            AdhkarItem(id: "morning_ikhlas", text: surahIkhlas, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كفته من كل شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "morning_falaq", text: surahFalaq, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كفته من كل شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "morning_nas", text: surahNas, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كفته من كل شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "morning_asbahna", text: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ", count: 1, virtue: nil, source: "مسلم"),
            AdhkarItem(id: "morning_bika", text: "اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ", count: 1, virtue: nil, source: "الترمذي"),
            AdhkarItem(id: "morning_sayyid", text: sayyidAlIstighfar, count: 1, virtue: "من قالها موقنًا بها حين يصبح فمات من يومه دخل الجنة.", source: "البخاري"),
            AdhkarItem(id: "morning_radi", text: radiAllah, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كان حقًا على الله أن يرضيه.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "morning_hasbi", text: hasbiAllah, count: 7, virtue: "من قالها كفاه الله ما أهمه من أمر الدنيا والآخرة.", source: "أبو داود"),
            AdhkarItem(id: "morning_bismillah", text: bismillahLaaYadurr, count: 3, virtue: "من قالها ثلاثًا لم يضره شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "morning_tasbih", text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", count: 100, virtue: "من قالها مائة مرة حُطّت خطاياه وإن كانت مثل زبد البحر.", source: "متفق عليه")
        ]
    )

    private static let eveningCategory = AdhkarCategory(
        id: "evening",
        title: "أذكار المساء",
        subtitle: "حصن ليلتك قبل النوم",
        icon: "sunset.fill",
        keywords: "المساء الليل المغرب امسينا Evening",
        items: [
            AdhkarItem(id: "evening_kursi", text: ayatAlKursi, count: 1, virtue: "من قالها حين يمسي أُجير من الجن حتى يصبح.", source: "البخاري"),
            AdhkarItem(id: "evening_ikhlas", text: surahIkhlas, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كفته من كل شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "evening_falaq", text: surahFalaq, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كفته من كل شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "evening_nas", text: surahNas, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كفته من كل شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "evening_amsayna", text: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ", count: 1, virtue: nil, source: "مسلم"),
            AdhkarItem(id: "evening_bika", text: "اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ", count: 1, virtue: nil, source: "الترمذي"),
            AdhkarItem(id: "evening_sayyid", text: sayyidAlIstighfar, count: 1, virtue: "من قالها موقنًا بها حين يمسي فمات من ليلته دخل الجنة.", source: "البخاري"),
            AdhkarItem(id: "evening_radi", text: radiAllah, count: 3, virtue: "من قالها ثلاثًا حين يصبح وحين يمسي كان حقًا على الله أن يرضيه.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "evening_hasbi", text: hasbiAllah, count: 7, virtue: "من قالها كفاه الله ما أهمه.", source: "أبو داود"),
            AdhkarItem(id: "evening_bismillah", text: bismillahLaaYadurr, count: 3, virtue: "من قالها ثلاثًا لم يضره شيء.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "evening_audhu", text: aUthuKalimat, count: 3, virtue: "من قالها ثلاثًا حين يمسي لم يضره شيء تلك الليلة.", source: "مسلم")
        ]
    )

    private static let sleepCategory = AdhkarCategory(
        id: "sleep",
        title: "النوم والاستيقاظ",
        subtitle: "خاتمة يومك وأول صباحك",
        icon: "moon.stars.fill",
        keywords: "النوم الاستيقاظ قبل النوم الفراش Bedtime sleep",
        items: [
            AdhkarItem(id: "sleep_bismika", text: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا", count: 1, virtue: "كان النبي ﷺ يقوله إذا أوى إلى فراشه.", source: "البخاري"),
            AdhkarItem(id: "sleep_qini", text: "اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ", count: 3, virtue: "كان ﷺ يضع يده اليمنى تحت خده ثم يقولها ثلاثًا.", source: "أبو داود"),
            AdhkarItem(id: "sleep_tasbih", text: "سُبْحَانَ اللَّهِ", count: 33, virtue: "تسبيح فاطمة رضي الله عنها قبل النوم — خير لك من خادم.", source: "متفق عليه"),
            AdhkarItem(id: "sleep_tahmid", text: "الْحَمْدُ لِلَّهِ", count: 33, virtue: "تسبيح فاطمة رضي الله عنها قبل النوم.", source: "متفق عليه"),
            AdhkarItem(id: "sleep_takbir", text: "اللَّهُ أَكْبَرُ", count: 34, virtue: "تسبيح فاطمة رضي الله عنها قبل النوم.", source: "متفق عليه"),
            AdhkarItem(id: "sleep_aslamtu", text: "اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ", count: 1, virtue: "إذا أوى إلى فراشه وقالها ثم مات من ليلته مات على الفطرة.", source: "متفق عليه"),
            AdhkarItem(id: "sleep_wake", text: "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَمَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ", count: 1, virtue: "كان يقوله إذا استيقظ من نومه.", source: "البخاري")
        ]
    )

    private static let homeCategory = AdhkarCategory(
        id: "home",
        title: "الخروج من المنزل ودخوله",
        subtitle: "توكّل قبل ما تفتح الباب",
        icon: "house.fill",
        keywords: "الخروج الدخول المنزل البيت السفر الطلوع",
        items: [
            AdhkarItem(id: "home_exit1", text: "بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", count: 1, virtue: "يُقال له حين يخرج: هُديت وكُفيت ووُقيت.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "home_exit2", text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ أَنْ أَضِلَّ أَوْ أُضَلَّ، أَوْ أَزِلَّ أَوْ أُزَلَّ، أَوْ أَظْلِمَ أَوْ أُظْلَمَ، أَوْ أَجْهَلَ أَوْ يُجْهَلَ عَلَيَّ", count: 1, virtue: nil, source: "أبو داود"),
            AdhkarItem(id: "home_enter", text: "بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى رَبِّنَا تَوَكَّلْنَا", count: 1, virtue: "ثم يُسلّم على أهله.", source: "أبو داود")
        ]
    )

    private static let travelCategory = AdhkarCategory(
        id: "travel",
        title: "السفر والركوب",
        subtitle: "دعاء الراكب والمسافر",
        icon: "airplane",
        keywords: "السفر الركوب السيارة الطائرة القطار الرجوع",
        items: [
            AdhkarItem(id: "travel_ride", text: "اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ، اللَّهُمَّ إِنَّا نَسْأَلُكَ فِي سَفَرِنَا هَذَا الْبِرَّ وَالتَّقْوَى، وَمِنَ الْعَمَلِ مَا تَرْضَى، اللَّهُمَّ هَوِّنْ عَلَيْنَا سَفَرَنَا هَذَا وَاطْوِ عَنَّا بُعْدَهُ، اللَّهُمَّ أَنْتَ الصَّاحِبُ فِي السَّفَرِ وَالْخَلِيفَةُ فِي الْأَهْلِ، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ وَعْثَاءِ السَّفَرِ وَكَآبَةِ الْمَنْظَرِ وَسُوءِ الْمُنْقَلَبِ فِي الْمَالِ وَالْأَهْلِ", count: 1, virtue: "كان يقوله إذا استوى على راحلته.", source: "مسلم"),
            AdhkarItem(id: "travel_return", text: "آيِبُونَ تَائِبُونَ عَابِدُونَ لِرَبِّنَا حَامِدُونَ", count: 1, virtue: "كان يقوله إذا قفل من سفر أو غزو.", source: "مسلم")
        ]
    )

    private static let bathroomCategory = AdhkarCategory(
        id: "bathroom",
        title: "دخول الحمام والخروج منه",
        subtitle: "ما يُقال عند الخلاء",
        icon: "drop.fill",
        keywords: "الحمام الخلاء التواليت دخول الخروج",
        items: [
            AdhkarItem(id: "bath_enter", text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْخُبْثِ وَالْخَبَائِثِ", count: 1, virtue: "كان يقوله إذا دخل الخلاء.", source: "متفق عليه"),
            AdhkarItem(id: "bath_exit", text: "غُفْرَانَكَ", count: 1, virtue: "كان يقوله إذا خرج من الخلاء.", source: "أبو داود والترمذي")
        ]
    )

    private static let foodCategory = AdhkarCategory(
        id: "food",
        title: "الطعام والشراب",
        subtitle: "قبل الأكل وبعده",
        icon: "fork.knife",
        keywords: "الطعام الشراب الأكل الشرب قبل بعد",
        items: [
            AdhkarItem(id: "food_before", text: "بِسْمِ اللَّهِ", count: 1, virtue: "إذا أكل أحدكم فليقل: بسم الله.", source: "متفق عليه"),
            AdhkarItem(id: "food_forgot", text: "بِسْمِ اللَّهِ أَوَّلَهُ وَآخِرَهُ", count: 1, virtue: "إذا نسي أن يسمي في أوله فليقلها.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "food_after1", text: "الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَذَا وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ", count: 1, virtue: "من قالها غُفر له ما تقدم من ذنبه.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "food_after2", text: "الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا وَجَعَلَنَا مُسْلِمِينَ", count: 1, virtue: "كان يقوله إذا فرغ من طعامه.", source: "أبو داود والترمذي")
        ]
    )

    private static let prayerCategory = AdhkarCategory(
        id: "prayer",
        title: "أذكار الصلاة",
        subtitle: "بعد السلام وقبل الخروج من الصلاة",
        icon: "sparkles",
        keywords: "الصلاة بعد الصلاة التسليم التسبيح الفرض",
        items: [
            AdhkarItem(id: "prayer_istighfar", text: "أَسْتَغْفِرُ اللَّهَ", count: 3, virtue: "كان يقوله ﷺ بعد الصلاة ثلاثًا.", source: "مسلم"),
            AdhkarItem(id: "prayer_salam", text: "اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ", count: 1, virtue: nil, source: "مسلم"),
            AdhkarItem(id: "prayer_tasbih", text: "سُبْحَانَ اللَّهِ", count: 33, virtue: "يعقدن خمسمائة حسنة، ومن قال تمام المائة غُفر له.", source: "مسلم"),
            AdhkarItem(id: "prayer_tahmid", text: "الْحَمْدُ لِلَّهِ", count: 33, virtue: "ثلاث وثلاثون بعد كل صلاة.", source: "مسلم"),
            AdhkarItem(id: "prayer_takbir", text: "اللَّهُ أَكْبَرُ", count: 33, virtue: "ثلاث وثلاثون بعد كل صلاة.", source: "مسلم"),
            AdhkarItem(id: "prayer_tamam", text: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ", count: 1, virtue: "تمام المائة: غُفرت خطاياه وإن كانت مثل زبد البحر.", source: "مسلم")
        ]
    )

    private static let distressCategory = AdhkarCategory(
        id: "distress",
        title: "الهم والغم والكرب",
        subtitle: "آيات الفرج عند الضيق",
        icon: "cloud.rain.fill",
        keywords: "الهم الغم الحزن الكرب الضيق الفرج الخوف",
        items: [
            AdhkarItem(id: "distress_azim", text: "لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ", count: 1, virtue: "كان يقوله عند الكرب.", source: "متفق عليه"),
            AdhkarItem(id: "distress_ham", text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ", count: 1, virtue: nil, source: "البخاري"),
            AdhkarItem(id: "distress_yunus", text: "لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ", count: 1, virtue: "دعوة ذي النون: ما دعا بها مسلم في شيء إلا استجاب الله له.", source: "الترمذي"),
            AdhkarItem(id: "distress_hasbuna", text: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ", count: 1, virtue: "قالها إبراهيم حين أُلقي في النار، وقالها محمد ﷺ وأصحابه.", source: "البخاري"),
            AdhkarItem(id: "distress_hawla", text: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ", count: 10, virtue: "كنز من كنوز الجنة.", source: "متفق عليه")
        ]
    )

    private static let istighfarCategory = AdhkarCategory(
        id: "istighfar",
        title: "الاستغفار والتوبة",
        subtitle: "غسل الذنوب في أي وقت",
        icon: "arrow.triangle.2.circlepath",
        keywords: "الاستغفار التوبة الذنوب المغفرة",
        items: [
            AdhkarItem(id: "istighfar_sayyid", text: sayyidAlIstighfar, count: 1, virtue: "سيد الاستغفار: من قالها موقنًا بها فمات دخل الجنة.", source: "البخاري"),
            AdhkarItem(id: "istighfar_100", text: "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ", count: 100, virtue: "كان ﷺ يستغفر في اليوم أكثر من سبعين مرة.", source: "متفق عليه"),
            AdhkarItem(id: "istighfar_rabbi", text: "رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ", count: 1, virtue: "كان يقوله في المجلس الواحد مائة مرة.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "istighfar_azim", text: "أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَهَ إِلَّا هُوَ الْحَيَّ الْقَيُّومَ وَأَتُوبُ إِلَيْهِ", count: 3, virtue: "غُفر له وإن كان قد فرّ من الزحف.", source: "أبو داود والترمذي")
        ]
    )

    private static let healingCategory = AdhkarCategory(
        id: "healing",
        title: "الرقية والشفاء",
        subtitle: "دعاء المريض ورقية الشافي",
        icon: "cross.case.fill",
        keywords: "الرقية الشفاء المرض الألم العين الحسد",
        items: [
            AdhkarItem(id: "healing_arqik", text: "بِسْمِ اللَّهِ أَرْقِيكَ مِنْ كُلِّ شَيْءٍ يُؤْذِيكَ، مِنْ شَرِّ كُلِّ نَفْسٍ أَوْ عَيْنِ حَاسِدٍ، اللَّهُ يَشْفِيكَ، بِسْمِ اللَّهِ أَرْقِيكَ", count: 1, virtue: "كان يعوّذ بها الحسن والحسين.", source: "مسلم"),
            AdhkarItem(id: "healing_azim", text: "أَسْأَلُ اللَّهَ الْعَظِيمَ رَبَّ الْعَرْشِ الْعَظِيمِ أَنْ يَشْفِيَكَ", count: 7, virtue: "من عاد مريضًا لم يحضر أجله فقالها سبع مرات عُوفي.", source: "أبو داود والترمذي"),
            AdhkarItem(id: "healing_labas", text: "لَا بَأْسَ، طَهُورٌ إِنْ شَاءَ اللَّهُ", count: 1, virtue: "كان يقولها للمريض.", source: "البخاري"),
            AdhkarItem(id: "healing_audhu", text: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّةِ مِنْ كُلِّ شَيْطَانٍ وَهَامَّةٍ وَمِنْ كُلِّ عَيْنٍ لَامَّةٍ", count: 3, virtue: "كان يعوّذ بها الحسن والحسين.", source: "البخاري")
        ]
    )

    private static let mosqueCategory = AdhkarCategory(
        id: "mosque",
        title: "المسجد",
        subtitle: "عند الدخول والخروج",
        icon: "building.columns.fill",
        keywords: "المسجد الجامع الدخول الخروج",
        items: [
            AdhkarItem(id: "mosque_enter", text: "اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ", count: 1, virtue: "إذا دخل أحدكم المسجد فليقلها.", source: "مسلم"),
            AdhkarItem(id: "mosque_exit", text: "اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ", count: 1, virtue: "إذا خرج أحدكم من المسجد فليقلها.", source: "مسلم")
        ]
    )

    private static let generalCategory = AdhkarCategory(
        id: "general",
        title: "أذكار متنوعة",
        subtitle: "أذكار خفيفة على اللسان",
        icon: "sparkles",
        keywords: "تسبيح الصلاة على النبي حسنات متنوعة",
        items: [
            AdhkarItem(id: "general_two_words", text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ", count: 10, virtue: "كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن.", source: "متفق عليه"),
            AdhkarItem(id: "general_salat", text: "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ", count: 10, virtue: "من صلى علي حين يصبح وحين يمسي عشرًا أدركته شفاعتي يوم القيامة.", source: "الطبراني وحسنه الألباني"),
            AdhkarItem(id: "general_ahabb", text: "سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ", count: 1, virtue: "أحب الكلام إلى الله أربع: سبحان الله والحمد لله ولا إله إلا الله والله أكبر.", source: "مسلم"),
            AdhkarItem(id: "general_matar", text: "اللَّهُمَّ صَيِّبًا نَافِعًا", count: 1, virtue: "كان يقوله إذا رأى المطر.", source: "البخاري"),
            AdhkarItem(id: "general_dunya", text: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ", count: 1, virtue: "كان أكثر دعاء النبي ﷺ.", source: "متفق عليه")
        ]
    )
}
