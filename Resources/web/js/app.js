(() => {
  'use strict';

  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const TEXT_ENDPOINT = 'https://api.alquran.cloud/v1/surah';
  const AUDIO_ENDPOINT = 'https://everyayah.com/data';
  const STORAGE_KEY = 'quran.reader.settings.v2';
  const SURAHS = Array.isArray(window.SURAHS) ? window.SURAHS : [];
  const RECITERS = Array.isArray(window.RECITERS) ? window.RECITERS : [];
  const TOTAL_AYAHS = Number(window.TOTAL_AYAHS) || SURAHS.reduce((total, surah) => total + surah.ayahs, 0);
  const REPEAT_STEPS = [0, 1, 2, 4, -1];
  const SPEED_STEPS = [0.75, 1, 1.25, 1.5];
  const BOOKMARKS_KEY = 'quran.reader.bookmarks.v1';
  const KHATMA_KEY = 'quran.reader.khatma.v1';
  const KHATMA_DONE_KEY = 'quran.reader.khatma.done.v1';
  const HIFZ_MODES = ['off', 'hide', 'first'];
  const SLEEP_STEPS = [0, 15, 30, 45, 60, 90, 'surah'];
  const KHATMA_DAYS = [7, 10, 15, 20, 30, 40, 60, 90, 120];
  const BASMALA = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
  const OVERLAY_COLORS = [
    ['ذهبي', '#ffe066'],
    ['أبيض', '#ffffff'],
    ['كريمي', '#fff1c1'],
    ['ليموني', '#f7ff7a'],
    ['برتقالي', '#ffb74d'],
    ['مرجاني', '#ff8a65'],
    ['أحمر', '#ff5c5c'],
    ['وردي', '#ff9ec4'],
    ['بنفسجي', '#c9a7ff'],
    ['أزرق', '#6ea8ff'],
    ['سماوي', '#67e8f9'],
    ['فيروزي', '#2dd4bf'],
    ['أخضر', '#7cffb2'],
    ['زيتوني', '#b5e655'],
    ['فضي', '#d0d7de'],
    ['رملي', '#e8c99b'],
  ];
  // بداية كل جزء [سورة، آية] وآيات السجدة — المصدر: api.alquran.cloud/v1/meta
  const JUZ_STARTS = [
    [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
    [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
    [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
  ];
  const SAJDAS = new Set([
    '7:206', '13:15', '16:50', '17:109', '19:58', '22:18', '22:77', '25:60',
    '27:26', '32:15', '38:24', '41:38', '53:62', '84:21', '96:19',
  ]);

  const DESKTOP = Boolean(window.quranAPI && window.quranAPI.isDesktop);
  const GAPLESS =
    DESKTOP &&
    typeof window.GaplessEngine === 'function' &&
    Boolean(window.quranAPI && window.quranAPI.getAudioData);
  const $ = (id) => document.getElementById(id);

  const el = {
    audio: $('audio'),
    audio2: $('audio2'),
    themeBtn: $('themeBtn'),
    tajweedBtn: $('tajweedBtn'),
    compactBtn: $('compactBtn'),
    menuBtn: $('menuBtn'),
    sidebarClose: $('sidebarClose'),
    backdrop: $('backdrop'),
    sidebar: $('sidebar'),
    surahSearch: $('surahSearch'),
    searchClear: $('searchClear'),
    surahList: $('surahList'),
    surahCount: $('surahCount'),
    totalAyahs: $('totalAyahs'),
    nowSurah: $('nowSurah'),
    nowAyah: $('nowAyah'),
    reader: $('reader'),
    readerInner: $('readerInner'),
    ccSurah: $('ccSurah'),
    ccAyah: $('ccAyah'),
    ccRepeat: $('ccRepeat'),
    sourceBadge: $('sourceBadge'),
    ccState: $('ccState'),
    ccText: $('ccText'),
    prevBtn: $('prevBtn'),
    playBtn: $('playBtn'),
    nextBtn: $('nextBtn'),
    reciterSelect: $('reciterSelect'),
    reciterQuality: $('reciterQuality'),
    audioBar: $('audioBar'),
    audioFill: $('audioFill'),
    audioKnob: $('audioKnob'),
    curTime: $('curTime'),
    durTime: $('durTime'),
    repeatBtn: $('repeatBtn'),
    repeatLabel: $('repeatLabel'),
    speedBtn: $('speedBtn'),
    muteBtn: $('muteBtn'),
    autoBtn: $('autoBtn'),
    fontMinus: $('fontMinus'),
    fontVal: $('fontVal'),
    fontPlus: $('fontPlus'),
    ccToggle: $('ccToggle'),
    downloadBtn: $('downloadBtn'),
    pipBtn: $('pipBtn'),
    ovSettingsBtn: $('ovSettingsBtn'),
    ovSettingsPanel: $('ovSettingsPanel'),
    ovSettingsClose: $('ovSettingsClose'),
    ovColorInput: $('ovColorInput'),
    ovSwatches: $('ovSwatches'),
    ovSizeInput: $('ovSizeInput'),
    ovSizeVal: $('ovSizeVal'),
    ovOpacityInput: $('ovOpacityInput'),
    ovOpacityVal: $('ovOpacityVal'),
    ovPositionSelect: $('ovPositionSelect'),
    ovModeSelect: $('ovModeSelect'),
    ovPreview: $('ovPreview'),
    expandBtn: $('expandBtn'),
    toast: $('toast'),
    toastMsg: $('toastMsg'),
    toastActions: $('toastActions'),
    toastClose: $('toastClose'),
    hifzBtn: $('hifzBtn'),
    sideTabs: document.querySelectorAll('.side-tab'),
    sideSearch: $('sideSearch'),
    juzPanel: $('juzPanel'),
    juzList: $('juzList'),
    marksPanel: $('marksPanel'),
    marksList: $('marksList'),
    wirdPanel: $('wirdPanel'),
    recitePanel: $('recitePanel'),
    app: $('app'),
    wirdBody: $('wirdBody'),
    ccRange: $('ccRange'),
    markBtn: $('markBtn'),
    tafsirBtn: $('tafsirBtn'),
    copyBtn: $('copyBtn'),
    rangeBtn: $('rangeBtn'),
    rangeLabel: $('rangeLabel'),
    sleepBtn: $('sleepBtn'),
    sleepLabel: $('sleepLabel'),
    rangePanel: $('rangePanel'),
    rangeClose: $('rangeClose'),
    rangeFrom: $('rangeFrom'),
    rangeTo: $('rangeTo'),
    rangeTimes: $('rangeTimes'),
    rangeHint: $('rangeHint'),
    rangeStart: $('rangeStart'),
    rangeStop: $('rangeStop'),
    tafsirPanel: $('tafsirPanel'),
    tafsirTitle: $('tafsirTitle'),
    tafsirAyah: $('tafsirAyah'),
    tafsirText: $('tafsirText'),
    tafsirPrev: $('tafsirPrev'),
    tafsirNext: $('tafsirNext'),
    tafsirClose: $('tafsirClose'),
    ayahMenu: $('ayahMenu'),
    ayahMenuTitle: $('ayahMenuTitle'),
    ovAlignSelect: $('ovAlignSelect'),
    ovLockSelect: $('ovLockSelect'),
    keepAlive: $('mediaKeepAlive'),
  };

  const AUDIO_ELEMENTS = [el.audio, el.audio2];

  const state = {
    surah: 1,
    ayah: 1,
    ayahs: [],
    meta: null,
    reciter: RECITERS[0] ? RECITERS[0].id : '',
    playing: false,
    loading: false,
    buffering: false,
    autoscroll: true,
    repeat: 0,
    repeatsDone: 0,
    rate: 1,
    fontSize: 22,
    ccSize: 19,
    theme: 'light',
    compact: false,
    muted: false,
    ccVisible: true,
    continueNext: true,
    preloaded: null,
    loadToken: 0,
    preloadToken: 0,
    currentUrl: '',
    token: 0,
    pendingSurah: 1,
    pip: null,
    wakeLock: null,
    toastTimer: null,
    audioError: false,
    tajweed: true,
    audioOffline: false,
    nativeActive: false,
    nativeDuration: 0,
    nativeTime: 0,
    overlayMode: 'off',
    overlaySettings: {
      mode: 'auto',
      position: 'top',
      align: 'center',
      fontSize: 30,
      opacity: 1,
      color: '#ffe066',
      lockMode: 'caption',
    },
    downloading: false,
    surahDownloaded: false,
    hifz: 'off',
    bookmarks: [],
    range: null,
    sleep: { value: 0, endsAt: 0, timer: null, ticker: null },
    khatma: null,
    khatmaDone: 0,
    locked: false,
    lockChunk: 0,
    sideTab: 'surahs',
    tafsir: { surah: 0, ayah: 0, follow: true },
    menuAyah: 0,
    surahMatches: SURAHS.length,
    ayahSearch: null,
    ayahSearchToken: 0,
    ayahSearchPending: false,
  };

  let saveTimer = null;
  let currentAyahEl = null;
  let lastOverlayProgressAt = 0;
  let lastGaplessTick = 0;
  let downloadStatusToken = 0;
  let localTextPromise = null;
  let gaplessPlayer = null;
  let bgHandoff = false;
  const surahCache = new Map();
  const surahItems = new Map();
  let surahEmpty = null;
  let ayahResults = null;
  let ayahSearchTimer = null;
  let tafsirToken = 0;
  const tafsirCache = new Map();
  let lockChunks = { key: '', chunks: [] };
  let reciteMode = null;

  const arNum = (value) => String(value).replace(/[0-9]/g, (digit) => AR_DIGITS[Number(digit)]);
  const pad3 = (value) => String(value).padStart(3, '0');
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const getReciter = () => RECITERS.find((reciter) => reciter.id === state.reciter) || RECITERS[0];
  const getSurahMeta = (number) => SURAHS[number - 1];

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '٠:٠٠';
    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    const rest = String(total % 60).padStart(2, '0');
    return `${arNum(minutes)}:${arNum(rest)}`;
  }

  function formatRate(rate) {
    return `${arNum(String(rate).replace('.', '٫'))}×`;
  }

  function ayahCountLabel(count) {
    if (count === 1) return 'آية واحدة';
    if (count === 2) return 'آيتان';
    if (count >= 3 && count <= 10) return `${arNum(count)} آيات`;
    return `${arNum(count)} آية`;
  }

  function normalizeArabic(value) {
    return String(value)
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit)))
      .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .trim();
  }

  function cleanText(text) {
    return String(text || '')
      .replace(/\uFEFF/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function readSettings() {
    let raw = {};
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch (error) {
      raw = {};
    }

    const meta = SURAHS.find((surah) => surah.number === Number(raw.surah));
    state.surah = meta ? meta.number : 1;
    state.ayah = meta ? clamp(Number(raw.ayah) || 1, 1, meta.ayahs) : 1;
    state.pendingSurah = state.surah;

    const fallbackReciter = RECITERS.find((reciter) => reciter.id === 'alafasy') || RECITERS[0];
    state.reciter = RECITERS.some((reciter) => reciter.id === raw.reciter)
      ? raw.reciter
      : fallbackReciter.id;

    if (raw.theme === 'dark' || raw.theme === 'light') {
      state.theme = raw.theme;
    } else if (DESKTOP) {
      state.theme = 'dark';
    } else {
      state.theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    state.fontSize = clamp(Number(raw.fontSize) || 22, 16, 36);
    state.autoscroll = raw.autoscroll !== false;
    state.repeat = REPEAT_STEPS.includes(Number(raw.repeat)) ? Number(raw.repeat) : 0;
    state.rate = SPEED_STEPS.includes(Number(raw.rate)) ? Number(raw.rate) : 1;
    state.muted = raw.muted === true;
    state.compact = raw.compact === true;
    state.ccVisible = raw.ccVisible !== false;
    state.tajweed = raw.tajweed !== false;
    state.hifz = HIFZ_MODES.includes(raw.hifz) ? raw.hifz : 'off';
    if (state.compact && !state.ccVisible) state.ccVisible = true;
  }

  function saveSettingsNow() {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          surah: state.surah,
          ayah: state.ayah,
          reciter: state.reciter,
          theme: state.theme,
          fontSize: state.fontSize,
          autoscroll: state.autoscroll,
          repeat: state.repeat,
          rate: state.rate,
          muted: state.muted,
          compact: state.compact,
          ccVisible: state.ccVisible,
          tajweed: state.tajweed,
          hifz: state.hifz,
        })
      );
    } catch (error) {
      return;
    }
  }

  function saveSettings() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveSettingsNow, 300);
  }

  function buildSurahList() {
    surahItems.clear();
    const fragment = document.createDocumentFragment();

    for (const surah of SURAHS) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'surah-item';
      item.dataset.n = String(surah.number);
      item.setAttribute('aria-label', `سورة ${surah.name}، ${ayahCountLabel(surah.ayahs)}`);

      const number = document.createElement('span');
      number.className = 's-num';
      number.textContent = arNum(surah.number);

      const name = document.createElement('span');
      name.className = 's-name';
      name.textContent = surah.name;

      const count = document.createElement('span');
      count.className = 's-count';
      count.textContent = ayahCountLabel(surah.ayahs);

      item.append(number, name, count);
      fragment.append(item);
      surahItems.set(surah.number, item);
    }

    surahEmpty = document.createElement('div');
    surahEmpty.className = 'surah-empty';
    surahEmpty.hidden = true;
    surahEmpty.textContent = 'لا توجد نتائج مطابقة';
    fragment.append(surahEmpty);

    ayahResults = document.createElement('div');
    ayahResults.className = 'ayah-results';
    ayahResults.hidden = true;
    fragment.append(ayahResults);

    el.surahList.replaceChildren(fragment);
    el.surahCount.textContent = `${arNum(SURAHS.length)} سورة`;
    if (TOTAL_AYAHS) el.totalAyahs.textContent = `${arNum(TOTAL_AYAHS)} آية`;
  }

  function buildReciters() {
    const fragment = document.createDocumentFragment();
    for (const reciter of RECITERS) {
      const option = document.createElement('option');
      option.value = reciter.id;
      option.textContent = reciter.name;
      option.title = reciter.bitrate.replace('kbps', 'k');
      fragment.append(option);
    }
    el.reciterSelect.replaceChildren(fragment);
    if (!RECITERS.some((reciter) => reciter.id === state.reciter)) {
      state.reciter = RECITERS[0].id;
    }
    el.reciterSelect.value = state.reciter;
    updateReciterQuality();
  }

  function updateReciterQuality() {
    const reciter = getReciter();
    if (el.reciterQuality) {
      el.reciterQuality.textContent = reciter ? reciter.bitrate.replace('kbps', 'k') : '';
    }
  }

  function applyTheme(theme, persist = true) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = state.theme;

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = state.theme === 'dark' ? '#0a0f13' : '#efe7d8';

    const use = el.themeBtn.querySelector('use');
    const icon = state.theme === 'dark' ? '#i-sun' : '#i-moon';
    if (use) {
      use.setAttribute('href', icon);
      use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', icon);
    }

    const label = state.theme === 'dark' ? 'المظهر الفاتح' : 'المظهر الداكن';
    el.themeBtn.setAttribute('aria-label', label);
    el.themeBtn.title = `${label} (T)`;
    if (state.pip) syncPip();
    if (persist) saveSettings();
  }

  function applyFont(persist = true) {
    state.ccSize = Math.max(15, state.fontSize - 3);
    document.documentElement.style.setProperty('--mushaf-size', `${state.fontSize}px`);
    document.documentElement.style.setProperty('--cc-size', `${state.ccSize}px`);
    el.fontVal.textContent = arNum(state.fontSize);
    el.fontMinus.disabled = state.fontSize <= 16;
    el.fontPlus.disabled = state.fontSize >= 36;
    if (state.pip) syncPip();
    if (persist) {
      saveSettings();
      requestAnimationFrame(() => {
        if (!state.compact) scrollToAyah(state.ayah, 'auto');
      });
    }
  }

  function applyMuted(persist = true) {
    if (state.nativeActive) window.quranAPI.bgMute(state.muted).catch(() => {});
    if (gaplessPlayer) gaplessPlayer.setMuted(state.muted);
    for (const element of AUDIO_ELEMENTS) element.muted = state.muted;
    document.body.classList.toggle('muted', state.muted);
    el.muteBtn.classList.toggle('active', state.muted);
    const label = state.muted ? 'إلغاء كتم الصوت' : 'كتم الصوت';
    el.muteBtn.setAttribute('aria-label', label);
    el.muteBtn.title = `${label} (M)`;
    if (persist) saveSettings();
  }

  function applyCCVisibility(persist = true) {
    document.body.classList.toggle('cc-off', !state.ccVisible);
    el.ccToggle.classList.toggle('active', state.ccVisible);
    el.ccToggle.setAttribute('aria-pressed', String(state.ccVisible));
    el.ccToggle.title = state.ccVisible ? 'إخفاء كلام الآية' : 'إظهار كلام الآية';
    if (persist) saveSettings();
  }

  function updateTajweedUI() {
    const available = state.ayahs.some((ayah) => Boolean(ayah.tajweed));
    const active = state.tajweed && available;
    el.tajweedBtn.classList.toggle('active', active);
    el.tajweedBtn.setAttribute('aria-pressed', String(active));
    el.tajweedBtn.disabled = !available;
    el.tajweedBtn.title = available ? 'تلوين أحكام التجويد' : 'بيانات التجويد غير متاحة';
  }

  function toggleTajweed() {
    if (!state.ayahs.some((ayah) => Boolean(ayah.tajweed))) return;
    state.tajweed = !state.tajweed;
    updateTajweedUI();
    if (state.ayahs.length) {
      renderSurah();
      updateCurrentAyahUI();
      scrollToAyah(state.ayah, 'auto');
      updateCC();
    }
    saveSettings();
  }

  function applyCompact(compact, persist = true) {
    state.compact = Boolean(compact);
    if (state.compact && !state.ccVisible) {
      state.ccVisible = true;
      applyCCVisibility(false);
    }
    document.body.classList.toggle('compact', state.compact);
    if (state.compact) closeSidebar();
    if (persist) {
      saveSettings();
      if (!state.compact) {
        requestAnimationFrame(() => scrollToAyah(state.ayah, 'auto'));
      }
    }
  }

  function updateRepeatUI() {
    const active = state.repeat !== 0;
    el.repeatBtn.classList.toggle('active', active);
    el.repeatBtn.setAttribute('aria-pressed', String(active));
    el.repeatLabel.textContent =
      state.repeat === 0 ? 'تكرار' : state.repeat === -1 ? '∞' : `×${arNum(state.repeat + 1)}`;
    el.repeatBtn.title =
      state.repeat === 0
        ? 'تكرار الآية: متوقف'
        : state.repeat === -1
          ? 'تكرار الآية: لا نهائي'
          : `تكرار الآية: ${arNum(state.repeat + 1)} مرات`;

    if (!active) {
      el.ccRepeat.hidden = true;
      return;
    }

    el.ccRepeat.hidden = false;
    if (state.repeat === -1) {
      el.ccRepeat.textContent = 'تكرار ∞';
    } else {
      const total = state.repeat + 1;
      const current = Math.min(state.repeatsDone + 1, total);
      el.ccRepeat.textContent = `تكرار ${arNum(current)}/${arNum(total)}`;
    }
  }

  function updateSpeedUI() {
    el.speedBtn.textContent = formatRate(state.rate);
    el.speedBtn.setAttribute('aria-label', `سرعة التلاوة: ${formatRate(state.rate)}`);
    el.speedBtn.title = `سرعة التلاوة: ${formatRate(state.rate)}`;
  }

  function updateAutoUI() {
    el.autoBtn.classList.toggle('active', state.autoscroll);
    el.autoBtn.setAttribute('aria-pressed', String(state.autoscroll));
    el.autoBtn.title = state.autoscroll ? 'التمرير التلقائي: مفعّل' : 'التمرير التلقائي: متوقف';
  }

  function updatePlayButton() {
    const busy = state.loading || state.buffering;
    el.playBtn.classList.toggle('busy', busy);
    el.playBtn.classList.toggle('playing', state.playing && !busy);
    el.playBtn.disabled = state.loading;
    const label = state.playing ? 'إيقاف' : 'تشغيل';
    el.playBtn.setAttribute('aria-label', label);
    el.playBtn.title = `${label} (مسافة)`;
    document.body.classList.toggle('is-playing', state.playing);
    updatePipPlayButton();
    updateKeepAlive();
  }

  function updatePipButton() {
    if (DESKTOP) {
      const active = state.overlayMode !== 'off';
      el.pipBtn.classList.toggle('active', active);
      el.pipBtn.title = active
        ? 'كابشن فوق النوافذ: مفعّل (Ctrl+Shift+H)'
        : 'كابشن فوق النوافذ: متوقف (Ctrl+Shift+H)';
      el.pipBtn.setAttribute('aria-label', active ? 'إيقاف كابشن النوافذ' : 'تشغيل كابشن النوافذ');
      return;
    }
    el.pipBtn.classList.toggle('active', Boolean(state.pip));
    el.pipBtn.title = state.pip ? 'إغلاق النافذة العائمة' : 'نافذة عائمة دائمًا في المقدمة';
    el.pipBtn.setAttribute('aria-label', state.pip ? 'إغلاق النافذة العائمة' : 'فتح نافذة عائمة');
  }

  function updatePipPlayButton() {
    if (!state.pip) return;
    if (state.pip.closed) {
      state.pip = null;
      updatePipButton();
      return;
    }
    const doc = state.pip.document;
    const button = doc.getElementById('pipPlay');
    if (button) button.textContent = state.playing ? 'إيقاف' : 'تشغيل';
    const status = doc.getElementById('pipState');
    if (status) status.textContent = state.playing ? 'يُتلى الآن' : 'متوقف';
  }

  function syncPip() {
    if (!state.pip) return;
    if (state.pip.closed) {
      state.pip = null;
      updatePipButton();
      return;
    }
    const doc = state.pip.document;
    doc.documentElement.dataset.theme = state.theme;
    doc.documentElement.style.setProperty('--cc-size', `${state.ccSize}px`);
    const text = doc.getElementById('pipText');
    const meta = doc.getElementById('pipMeta');
    if (text) text.textContent = el.ccText.textContent;
    if (meta) meta.textContent = `${el.ccSurah.textContent} • ${el.ccAyah.textContent}`;
    updatePipPlayButton();
  }

  function updateNowMeta() {
    const meta = getSurahMeta(state.surah);
    if (!meta) return;
    const total = state.ayahs.length || meta.ayahs;
    const ayah = clamp(state.ayah, 1, total);
    el.nowSurah.textContent = `سورة ${meta.name}`;
    el.nowAyah.textContent = `الآية ${arNum(ayah)} من ${arNum(total)} • الجزء ${arNum(juzOf(state.surah, ayah))}`;
    markCurrentJuz();
    el.ccSurah.textContent = `سورة ${meta.name}`;
    el.ccAyah.textContent = `الآية ${arNum(ayah)} من ${arNum(total)}`;
    document.title = `سورة ${meta.name} • الآية ${arNum(ayah)} — القرآن الكريم`;
    updateMediaSession();
    syncPip();
  }

  function sendOverlayCaption(resetProgress = false) {
    if (!DESKTOP || !window.quranAPI || !window.quranAPI.sendCaption) return;
    const ayah = state.ayahs[state.ayah - 1];
    if (!ayah) return;
    const meta = getSurahMeta(state.surah);
    const payload = {
      text: ayah.text,
      tajweed: ayah.tajweed || '',
      tajweedOn: state.tajweed && Boolean(ayah.tajweed),
      surahName: meta ? meta.name : '',
      ayah: state.ayah,
      total: state.ayahs.length,
      reciter: getReciter() ? getReciter().name : '',
      playing: state.playing,
      hifz: state.hifz,
    };
    if (state.hifz === 'first') {
      const parts = splitForHifz(state.surah, ayah);
      payload.hifzShown = parts.shown;
      payload.hifzHidden = parts.hidden;
    }
    if (resetProgress) payload.progress = 0;
    window.quranAPI.sendCaption(payload);
  }

  function sendOverlayProgress() {
    if (!DESKTOP || !window.quranAPI || !window.quranAPI.sendProgress) return;
    const now = performance.now();
    if (now - lastOverlayProgressAt < 250) return;
    lastOverlayProgressAt = now;
    const duration = el.audio.duration;
    const progress =
      Number.isFinite(duration) && duration > 0 ? clamp(el.audio.currentTime / duration, 0, 1) : 0;
    window.quranAPI.sendProgress({ progress });
  }

  function updateSourceUI() {
    if (!el.sourceBadge) return;
    if (!DESKTOP || !state.currentUrl) {
      el.sourceBadge.hidden = true;
      return;
    }
    el.sourceBadge.hidden = false;
    el.sourceBadge.textContent = state.audioOffline ? 'محلي' : 'أونلاين';
    el.sourceBadge.classList.toggle('online', !state.audioOffline);
    el.sourceBadge.title = state.audioOffline
      ? 'الصوت محفوظ على الجهاز ويعمل أوفلاين'
      : 'الصوت يُبث من الإنترنت';
  }

  function updateMediaSession() {
    if (NATIVE_AUDIO) return;
    if (!('mediaSession' in navigator)) return;
    try {
      const meta = getSurahMeta(state.surah);
      const reciter = getReciter() ? getReciter().name : '';
      if ('MediaMetadata' in window) {
        const chunks = lockScreenChunks();
        if (chunks.length) {
          const index = clamp(state.lockChunk, 0, chunks.length - 1);
          const part = chunks.length > 1 ? ` (${arNum(index + 1)}/${arNum(chunks.length)})` : '';
          navigator.mediaSession.metadata = new MediaMetadata({
            title: chunks[index],
            artist: `سورة ${meta ? meta.name : ''} • الآية ${arNum(state.ayah)}${part}`,
            album: reciter,
          });
        } else {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: `سورة ${meta ? meta.name : ''} — الآية ${arNum(state.ayah)}`,
            artist: reciter,
            album: 'القرآن الكريم',
          });
        }
      }
      navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused';
    } catch (error) {
      return;
    }
  }

  function setupMediaSession() {
    if (NATIVE_AUDIO) return;
    if (!('mediaSession' in navigator)) return;
    const handlers = {
      play: () => playAudio(),
      pause: () => {
        if (GAPLESS && gaplessPlayer) gaplessPlayer.pause();
        else el.audio.pause();
      },
      previoustrack: () => prevAyah(),
      nexttrack: () => nextAyah(),
      seekbackward: (details) => {
        const delta = (details && details.seekOffset) || 10;
        if (GAPLESS && gaplessPlayer) {
          const info = gaplessPlayer.getCurrentInfo();
          if (info) gaplessPlayer.seekTo(clamp(info.currentTime - delta, 0, info.duration));
          return;
        }
        if (!Number.isFinite(el.audio.duration)) return;
        el.audio.currentTime = clamp(
          el.audio.currentTime - delta,
          0,
          el.audio.duration
        );
      },
      seekforward: (details) => {
        const delta = (details && details.seekOffset) || 10;
        if (GAPLESS && gaplessPlayer) {
          const info = gaplessPlayer.getCurrentInfo();
          if (info) gaplessPlayer.seekTo(clamp(info.currentTime + delta, 0, info.duration));
          return;
        }
        if (!Number.isFinite(el.audio.duration)) return;
        el.audio.currentTime = clamp(
          el.audio.currentTime + delta,
          0,
          el.audio.duration
        );
      },
      stop: () => {
        if (GAPLESS && gaplessPlayer) {
          gaplessPlayer.pause();
          gaplessPlayer.seekTo(0);
        } else {
          el.audio.pause();
          el.audio.currentTime = 0;
        }
      },
    };

    for (const [action, handler] of Object.entries(handlers)) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch (error) {
        continue;
      }
    }
  }

  function updateWakeLock() {
    if (!('wakeLock' in navigator)) return;
    if (state.playing && !state.wakeLock) {
      navigator.wakeLock
        .request('screen')
        .then((lock) => {
          state.wakeLock = lock;
          lock.addEventListener('release', () => {
            state.wakeLock = null;
          });
        })
        .catch(() => {
          state.wakeLock = null;
        });
    } else if (!state.playing && state.wakeLock) {
      const lock = state.wakeLock;
      state.wakeLock = null;
      lock.release().catch(() => {});
    }
  }

  function updateCurrentAyahUI() {
    if (currentAyahEl) {
      currentAyahEl.classList.remove('current');
      currentAyahEl.removeAttribute('aria-current');
    }
    const next = document.getElementById(`ayah-${state.ayah}`);
    if (next) {
      next.classList.add('current');
      next.setAttribute('aria-current', 'true');
    }
    currentAyahEl = next;
  }

  function scrollToAyah(index, behavior = 'smooth') {
    if (state.compact) return;
    const node = document.getElementById(`ayah-${index}`);
    if (!node) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The reader has CSS smooth scrolling, so 'auto' would still animate; a
    // jump to another surah or a search result should land at once.
    const mode = reduce || behavior === 'auto' ? 'instant' : behavior;
    node.scrollIntoView({ block: 'center', behavior: mode });
  }

  function updateCC() {
    const ayah = state.ayahs[state.ayah - 1];
    state.lockChunk = 0;
    el.ccText.classList.remove('revealed');
    if (ayah) {
      if (state.hifz !== 'off') {
        const parts = splitForHifz(state.surah, ayah);
        const shown = document.createElement('span');
        shown.textContent = state.hifz === 'first' ? parts.shown : '';
        const hidden = document.createElement('span');
        hidden.className = 'cc-hidden';
        hidden.textContent = state.hifz === 'first' ? parts.hidden : ayah.text;
        el.ccText.replaceChildren(shown, document.createTextNode(' '), hidden);
      } else if (state.tajweed && ayah.tajweed) {
        el.ccText.innerHTML = ayah.tajweed;
      } else {
        el.ccText.textContent = ayah.text;
      }
    } else {
      el.ccText.textContent = '';
    }
    el.ccText.scrollTop = 0;
    updateNowMeta();
    sendOverlayCaption(true);
    if (el.ovSettingsPanel && !el.ovSettingsPanel.hidden) updateOverlayPreview();
    updateBookmarkButton();
    if (
      el.tafsirPanel &&
      !el.tafsirPanel.hidden &&
      state.tafsir.follow &&
      (state.tafsir.surah !== state.surah || state.tafsir.ayah !== state.ayah)
    ) {
      renderTafsir(state.surah, state.ayah, true);
    }
  }

  function setCCState(text) {
    el.ccState.textContent = text;
    el.ccState.hidden = !text;
  }

  function setCurrent(index, options = {}) {
    const {
      scroll = false,
      instant = false,
      loadAudio = true,
      autoplay = false,
      resetRepeats = true,
    } = options;
    if (!state.ayahs.length) return;
    if (loadAudio && state.nativeActive) endNativeSession();
    state.ayah = clamp(Number(index) || 1, 1, state.ayahs.length);
    if (resetRepeats) state.repeatsDone = 0;
    updateCurrentAyahUI();
    updateCC();
    updateRepeatUI();
    if (loadAudio) loadAudioForCurrent({ autoplay });
    if (scroll) scrollToAyah(state.ayah, instant ? 'auto' : 'smooth');
    saveSettings();
  }

  function selectAyah(index) {
    if (!state.ayahs.length) return;
    setCurrent(index, { scroll: true, loadAudio: true, autoplay: true });
  }

  async function resolveAudioSourceFor(surah, ayah) {
    const reciter = getReciter();
    if (!reciter) return { url: '', offline: false };
    if (DESKTOP && window.quranAPI && window.quranAPI.getAudioSource) {
      try {
        const info = await window.quranAPI.getAudioSource({
          folder: reciter.folder,
          surah,
          ayah,
        });
        if (info && info.url) return info;
      } catch (error) {
        /* fall back to online streaming */
      }
    }
    return {
      url: `${AUDIO_ENDPOINT}/${reciter.folder}/${pad3(surah)}${pad3(ayah)}.mp3`,
      offline: false,
    };
  }

  function resolveAudioSource() {
    return resolveAudioSourceFor(state.surah, state.ayah);
  }

  // ---- Background playback (iOS) --------------------------------------
  // WKWebView suspends WebAudio when the app goes to the background, so
  // playback is handed to the native AVQueuePlayer. The native player keeps
  // owning playback after the app returns, and the web UI drives it through
  // the bridge until another verse/surah is picked.

  const NATIVE_AUDIO = Boolean(window.quranAPI && window.quranAPI.isIOS && window.quranAPI.bgPlay);

  // On iOS every playback starts in the native AVQueuePlayer (never WebAudio),
  // so going to the background is seamless: there is no player handoff gap.
  function nativePayload(time) {
    const reciter = getReciter();
    const metaSurah = getSurahMeta(state.surah);
    if (!reciter || !reciter.folder || !metaSurah) return null;
    const range = activeRange();
    return {
      folder: reciter.folder,
      surah: state.surah,
      ayah: state.ayah,
      count: metaSurah.ayahs || state.ayahs.length,
      time: Math.max(0, time || 0),
      rate: state.rate || 1,
      reciter: reciter.name || '',
      surahName: metaSurah.name || '',
      repeatExtra: state.repeat || 0,
      rangeFrom: range ? range.from : 0,
      rangeTo: range ? range.to : 0,
      rangeTimes: range ? range.times : 0,
      rangeLoop: range ? range.loop : 0,
    };
  }

  function startNativeFromCurrent(time = 0) {
    if (!NATIVE_AUDIO || !state.ayahs.length || !state.surah) return false;
    const payload = nativePayload(time);
    if (!payload) return false;
    state.nativeActive = true;
    state.playing = true;
    state.buffering = false;
    state.currentUrl = 'native';
    webAudioSilenced = true;
    updatePlayButton();
    updateSourceUI();
    try {
      window.quranAPI.bgPlay(payload);
    } catch (error) {
      state.nativeActive = false;
      state.playing = false;
      updatePlayButton();
      return false;
    }
    if (typeof state.sleep.value === 'number' && state.sleep.value > 0 && state.sleep.endsAt) {
      const seconds = Math.max(0, (state.sleep.endsAt - Date.now()) / 1000);
      if (window.quranAPI.bgSetSleep) window.quranAPI.bgSetSleep(seconds).catch(() => {});
    }
    updateWakeLock();
    return true;
  }

  function webAudioPlaying() {
    if (GAPLESS && gaplessPlayer && gaplessPlayer.isPlaying()) return true;
    return Boolean(el.audio && !el.audio.paused && !el.audio.ended);
  }

  function backgroundPayload() {
    if (!NATIVE_AUDIO || !state.ayahs.length || !state.surah) return null;
    if (el.app && el.app.classList.contains('reciting')) return null;
    if (!state.playing && !webAudioPlaying()) return null;
    const reciter = getReciter();
    const metaSurah = getSurahMeta(state.surah);
    if (!reciter || !reciter.folder || !metaSurah) return null;

    let time = 0;
    let ayah = state.ayah;
    if (GAPLESS && gaplessPlayer && gaplessPlayer.isPrepared()) {
      const info = gaplessPlayer.getCurrentInfo();
      if (info) {
        if (Number.isFinite(info.currentTime)) time = info.currentTime;
        if (Number.isFinite(info.index) && info.index > 0) ayah = info.index;
      }
    } else if (el.audio) {
      time = Number.isFinite(el.audio.currentTime) ? el.audio.currentTime : 0;
    }

    return {
      folder: reciter.folder,
      surah: state.surah,
      ayah,
      count: metaSurah.ayahs || state.ayahs.length,
      time: Math.max(0, time || 0),
      rate: state.rate || 1,
      reciter: reciter.name || '',
      surahName: metaSurah.name || '',
    };
  }

  let webAudioSilenced = true;

  function silenceWebAudio() {
    if (webAudioSilenced) return;
    webAudioSilenced = true;
    if (GAPLESS && gaplessPlayer) gaplessPlayer.pause();
    else if (el.audio) {
      try {
        el.audio.pause();
      } catch (error) {
        /* ignore */
      }
    }
    try {
      if (navigator.mediaSession) {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
      }
    } catch (error) {
      /* ignore */
    }
  }

  function handoffToNative() {
    if (!NATIVE_AUDIO || state.nativeActive) return;
    const payload = backgroundPayload();
    if (!payload) return;
    state.nativeActive = true;
    state.playing = true;
    webAudioSilenced = false;
    try {
      window.quranAPI.bgPlay(payload);
    } catch (error) {
      state.nativeActive = false;
      webAudioSilenced = true;
    }
  }

  async function syncFromNative() {
    if (!state.nativeActive) return;
    let info = null;
    try {
      info = await window.quranAPI.bgState();
    } catch (error) {
      /* ignore */
    }
    if (!info || !info.active) {
      state.nativeActive = false;
      state.playing = false;
      updatePlayButton();
      return;
    }
    silenceWebAudio();
    const ayah = Number(info.ayah) || state.ayah;
    if (state.ayahs.length && ayah !== state.ayah) {
      setCurrent(ayah, {
        scroll: state.autoscroll,
        loadAudio: false,
        autoplay: false,
        resetRepeats: false,
      });
    }
    state.playing = Boolean(info.playing);
    const time = Number(info.time);
    const duration = Number(info.duration);
    if (Number.isFinite(time)) state.nativeTime = Math.max(0, time);
    if (Number.isFinite(duration) && duration > 0) {
      state.nativeDuration = duration;
      if (Number.isFinite(time)) {
        updateProgressUI(Math.max(0, time), duration);
      }
    }
    updatePlayButton();
    updateWakeLock();
  }

  function endNativeSession() {
    if (!state.nativeActive) return false;
    state.nativeActive = false;
    webAudioSilenced = true;
    try {
      window.quranAPI.bgStop();
    } catch (error) {
      /* ignore */
    }
    return true;
  }

  // The native host calls these on willResignActive / didEnterBackground /
  // willEnterForeground because WKWebView does not always deliver
  // visibilitychange or pagehide when the app is backgrounded.
  window.quranNativeHandoff = handoffToNative;
  window.quranNativeSync = syncFromNative;

  function handleNativeProgress(payload) {
    if (!state.nativeActive || !payload) return;
    if (payload.active === false) {
      state.nativeActive = false;
      state.playing = false;
      if (state.range) {
        finishRange();
      }
      updatePlayButton();
      return;
    }
    silenceWebAudio();
    const ayah = Number(payload.ayah) || state.ayah;
    if (state.ayahs.length && ayah !== state.ayah) {
      setCurrent(ayah, {
        scroll: state.autoscroll,
        loadAudio: false,
        autoplay: false,
        resetRepeats: false,
      });
    }
    if (payload.rangeLoop !== undefined && state.range) {
      const loop = Number(payload.rangeLoop);
      if (Number.isFinite(loop) && loop !== state.range.loop) {
        state.range.loop = loop;
        updateRangeUI();
      }
    }
    state.playing = Boolean(payload.playing);
    const time = Number(payload.time);
    const duration = Number(payload.duration);
    if (Number.isFinite(time)) state.nativeTime = Math.max(0, time);
    if (Number.isFinite(duration) && duration > 0) {
      state.nativeDuration = duration;
      if (Number.isFinite(time)) {
        updateProgressUI(Math.max(0, time), duration);
      }
    }
    updatePlayButton();
  }

  function resetProgressUI() {
    el.audioFill.style.width = '0%';
    el.audioKnob.style.left = '0%';
    el.audioBar.setAttribute('aria-valuenow', '0');
    el.curTime.textContent = formatTime(0);
    el.durTime.textContent = formatTime(0);
  }

  function updateProgressUI(current, duration) {
    const safeCurrent = Number.isFinite(current) ? Math.max(0, current) : 0;
    const safeDuration = Number.isFinite(duration) ? Math.max(0, duration) : 0;
    const percent =
      safeDuration > 0 ? clamp((safeCurrent / safeDuration) * 100, 0, 100) : 0;
    el.audioFill.style.width = `${percent}%`;
    el.audioKnob.style.left = `${percent}%`;
    el.audioBar.setAttribute('aria-valuenow', String(Math.round(percent)));
    el.curTime.textContent = formatTime(safeCurrent);
    el.durTime.textContent = formatTime(safeDuration);
    if (
      safeDuration > 0 &&
      lockChunks.chunks.length > 1 &&
      lockChunks.key === `${state.surah}:${state.ayah}`
    ) {
      const index = Math.min(
        lockChunks.chunks.length - 1,
        Math.floor((safeCurrent / safeDuration) * lockChunks.chunks.length)
      );
      if (index !== state.lockChunk) {
        state.lockChunk = index;
        updateMediaSession();
      }
    }
    sendOverlayProgress();
    if ('mediaSession' in navigator && safeDuration > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: safeDuration,
          playbackRate: state.rate || 1,
          position: Math.min(safeCurrent, safeDuration),
        });
      } catch (error) {
        return;
      }
    }
  }

  function updateProgress() {
    if (GAPLESS && gaplessPlayer && gaplessPlayer.isPrepared()) {
      const info = gaplessPlayer.getCurrentInfo();
      if (info) {
        updateProgressUI(info.currentTime, info.duration);
        return;
      }
    }
    const duration = Number.isFinite(el.audio.duration) ? el.audio.duration : 0;
    const current = Number.isFinite(el.audio.currentTime) ? el.audio.currentTime : 0;
    updateProgressUI(current, duration);
  }

  function resetAudio() {
    if (state.nativeActive) endNativeSession();
    if (GAPLESS && gaplessPlayer) gaplessPlayer.reset();
    state.loadToken += 1;
    state.preloadToken += 1;
    state.preloaded = null;
    for (const element of AUDIO_ELEMENTS) {
      element.onended = null;
      element.onerror = null;
      element.onloadedmetadata = null;
      element.oncanplay = null;
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
    el.audio = AUDIO_ELEMENTS[0];
    state.currentUrl = '';
    state.playing = false;
    state.buffering = false;
    state.audioOffline = false;
    updateSourceUI();
    document.body.classList.remove('is-playing');
    sendOverlayCaption(false);
    resetProgressUI();
    updatePlayButton();
    updateMediaSession();
    updateWakeLock();
  }

  function clearPreload() {
    state.preloadToken += 1;
    const preloaded = state.preloaded;
    state.preloaded = null;
    if (!preloaded || !preloaded.element) return;
    const element = preloaded.element;
    element.onended = null;
    element.onerror = null;
    element.onloadedmetadata = null;
    element.oncanplay = null;
    try {
      element.pause();
    } catch (error) {
      /* ignore */
    }
  }

  async function preloadNextAyah() {
    if (!state.ayahs.length) return;
    const nextIndex = state.ayah + 1;
    if (nextIndex > state.ayahs.length) return;
    const token = ++state.preloadToken;
    const source = await resolveAudioSourceFor(state.surah, nextIndex);
    if (token !== state.preloadToken) return;
    if (state.ayah + 1 !== nextIndex) return;
    const url = source && source.url ? source.url : '';
    if (!url) return;

    const inactive = el.audio === AUDIO_ELEMENTS[0] ? AUDIO_ELEMENTS[1] : AUDIO_ELEMENTS[0];
    state.preloaded = {
      index: nextIndex,
      url,
      offline: Boolean(source.offline),
      element: inactive,
      ready: false,
    };

    inactive.onended = () => {
      if (inactive === el.audio) handleEnded();
    };
    inactive.onerror = () => {
      if (inactive === el.audio) {
        handleAudioError();
      } else if (state.preloaded && state.preloaded.element === inactive) {
        state.preloaded = null;
      }
    };
    inactive.onloadedmetadata = () => {
      if (inactive === el.audio) updateProgress();
    };
    inactive.oncanplay = () => {
      if (inactive === el.audio) {
        state.buffering = false;
        updatePlayButton();
        setCCState('');
      } else if (state.preloaded && state.preloaded.element === inactive) {
        state.preloaded.ready = true;
      }
    };

    try {
      inactive.pause();
    } catch (error) {
      /* ignore */
    }
    inactive.src = url;
    inactive.dataset.url = url;
    inactive.dataset.ayah = String(nextIndex);
    inactive.load();
    inactive.playbackRate = state.rate;
    inactive.muted = state.muted;
  }

  async function loadAudioForCurrent({ autoplay = false, force = false } = {}) {
    if (!state.ayahs.length) return;

    if (NATIVE_AUDIO) {
      clearPreload();
      state.currentUrl = 'native';
      state.audioOffline = false;
      state.buffering = false;
      state.playing = false;
      updatePlayButton();
      setCCState('');
      updateSourceUI();
      if (autoplay) startNativeFromCurrent(0);
      return;
    }

    if (GAPLESS && gaplessPlayer) {
      const token = ++state.loadToken;
      const requestedSurah = state.surah;
      const requestedAyah = state.ayah;
      state.playing = false;
      state.buffering = true;
      state.audioOffline = false;
      clearPreload();
      updatePlayButton();
      setCCState('جارٍ تحميل الصوت…');
      const pending = state.pendingResume;
      state.pendingResume = null;
      try {
        await gaplessPlayer.prepare(requestedAyah, pending ? pending.time : 0);
        if (
          token !== state.loadToken ||
          state.surah !== requestedSurah ||
          state.ayah !== requestedAyah
        ) {
          return;
        }
        state.currentUrl = 'webaudio';
        state.buffering = false;
        gaplessPlayer.setRate(state.rate);
        updatePlayButton();
        setCCState('');
        updateSourceUI();
        if (pending && pending.play) {
          await gaplessPlayer.play();
        } else if (pending) {
          state.playing = false;
          updatePlayButton();
          updateMediaSession();
        } else if (autoplay) {
          await gaplessPlayer.play();
        }
      } catch (error) {
        if (token !== state.loadToken) return;
        state.buffering = false;
        updatePlayButton();
        handleAudioError();
      }
      return;
    }

    const token = ++state.loadToken;
    const requestedSurah = state.surah;
    const requestedAyah = state.ayah;
    const active = el.audio;

    clearPreload();
    state.playing = false;
    state.buffering = true;
    state.audioOffline = false;
    updatePlayButton();
    setCCState('جارٍ تحميل الصوت…');

    const source = await resolveAudioSourceFor(requestedSurah, requestedAyah);
    if (token !== state.loadToken) return;
    if (state.surah !== requestedSurah || state.ayah !== requestedAyah || el.audio !== active) return;
    const url = source && source.url ? source.url : '';
    if (!url) {
      state.buffering = false;
      updatePlayButton();
      return;
    }
    const previousUrl = state.currentUrl;
    state.currentUrl = url;
    state.audioOffline = Boolean(source.offline);
    updateSourceUI();

    if (!force && previousUrl === url && !state.audioError && active.getAttribute('src')) {
      state.buffering = false;
      updatePlayButton();
      if (autoplay) playAudio();
      preloadNextAyah();
      return;
    }

    active.pause();
    active.onended = () => {
      if (active === el.audio) handleEnded();
    };
    active.onerror = () => {
      if (active === el.audio) handleAudioError();
    };
    active.onloadedmetadata = () => {
      if (active === el.audio) updateProgress();
    };
    active.oncanplay = () => {
      if (active !== el.audio) return;
      state.buffering = false;
      updatePlayButton();
      setCCState('');
      if (state.audioError) {
        state.audioError = false;
        hideToast();
      }
    };
    active.src = url;
    active.dataset.url = url;
    active.dataset.ayah = String(requestedAyah);
    active.load();
    active.playbackRate = state.rate;
    active.muted = state.muted;
    resetProgressUI();
    updatePlayButton();
    setCCState('جارٍ تحميل الصوت…');
    if (autoplay) playAudio();
    preloadNextAyah();
  }


  function playAudio() {
    if (!state.ayahs.length) return;
    if (NATIVE_AUDIO) {
      startNativeFromCurrent(0);
      return;
    }
    if (GAPLESS && gaplessPlayer) {
      gaplessPlayer.play();
      return;
    }
    if (!state.currentUrl || !el.audio.getAttribute('src')) {
      loadAudioForCurrent({ autoplay: true });
      return;
    }
    state.playing = true;
    updatePlayButton();
    el.audio.playbackRate = state.rate;
    el.audio.muted = state.muted;
    const promise = el.audio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch((error) => {
        if (error && error.name === 'AbortError') return;
        state.playing = false;
        state.buffering = false;
        updatePlayButton();
        updateMediaSession();
        showToast('تعذّر تشغيل الصوت. اضغط زر التشغيل مرة أخرى.', [], 5000);
      });
    }
  }

  function handleAudioError() {
    state.playing = false;
    state.buffering = false;
    state.audioError = true;
    updatePlayButton();
    setCCState('تعذّر تحميل الصوت');
    updateMediaSession();
    showToast(
      'تعذّر تحميل صوت هذه الآية. جرّب قارئًا آخر أو أعد المحاولة.',
      [
        {
          label: 'إعادة المحاولة',
          onClick: () => {
            hideToast();
            state.audioError = false;
            loadAudioForCurrent({ autoplay: true, force: true });
          },
        },
        {
          label: 'تخطّي الآية',
          onClick: () => {
            hideToast();
            state.audioError = false;
            nextAyah({ auto: true });
          },
        },
      ],
      0
    );
  }

  function handleEnded() {
    if (!state.ayahs.length) return;
    advanceKhatma(state.surah, state.ayah);
    if (state.repeat === -1 || state.repeatsDone < state.repeat) {
      state.repeatsDone += 1;
      updateRepeatUI();
      el.audio.currentTime = 0;
      const promise = el.audio.play();
      if (promise && typeof promise.catch === 'function') promise.catch(() => {});
      return;
    }

    const range = activeRange();
    if (range && state.ayah === range.to) {
      if (range.times === -1 || range.loop + 1 < range.times) {
        range.loop += 1;
        updateRangeUI();
        setCurrent(range.from, { scroll: state.autoscroll, loadAudio: true, autoplay: true });
        return;
      }
      el.audio.pause();
      finishRange();
      return;
    }

    if (state.ayah < state.ayahs.length) {
      const nextIndex = state.ayah + 1;
      const preloaded = state.preloaded;
      if (preloaded && preloaded.index === nextIndex && preloaded.element && preloaded.url) {
        const element = preloaded.element;
        state.preloaded = null;
        state.preloadToken += 1;
        el.audio = element;
        state.currentUrl = preloaded.url;
        state.audioOffline = Boolean(preloaded.offline);
        state.buffering = !preloaded.ready;
        state.playing = false;
        updateSourceUI();
        setCurrent(nextIndex, {
          scroll: state.autoscroll,
          loadAudio: false,
          autoplay: false,
        });
        resetProgressUI();
        updateProgress();
        playAudio();
        preloadNextAyah();
        return;
      }
    }

    nextAyah({ auto: true });
  }

  function nextAyah(options = {}) {
    const auto = Boolean(options && options.auto);
    if (!state.ayahs.length) return;
    if (state.nativeActive) {
      if (state.ayah < state.ayahs.length) {
        setCurrent(state.ayah + 1, {
          scroll: auto ? state.autoscroll : true,
          loadAudio: false,
          autoplay: false,
        });
        startNativeFromCurrent(0);
      }
      return;
    }
    const shouldPlay = auto || state.playing;

    if (state.ayah < state.ayahs.length) {
      setCurrent(state.ayah + 1, {
        scroll: auto ? state.autoscroll : true,
        loadAudio: true,
        autoplay: shouldPlay,
      });
      return;
    }

    if (auto && state.sleep.value === 'surah') {
      setSleep(0, true);
      state.playing = false;
      state.buffering = false;
      el.audio.pause();
      updatePlayButton();
      setCCState('وقفت التلاوة: آخر السورة');
      updateMediaSession();
      return;
    }

    if (state.continueNext && state.surah < SURAHS.length) {
      loadSurah(state.surah + 1, { startAyah: 1, autoplay: shouldPlay });
      return;
    }

    state.playing = false;
    state.buffering = false;
    el.audio.pause();
    updatePlayButton();
    setCCState('انتهت السورة');
    updateMediaSession();
  }

  function prevAyah() {
    if (!state.ayahs.length) return;
    if (state.nativeActive) {
      if (state.ayah > 1) {
        setCurrent(state.ayah - 1, {
          scroll: true,
          loadAudio: false,
          autoplay: false,
        });
        startNativeFromCurrent(0);
      } else {
        startNativeFromCurrent(0);
      }
      return;
    }
    const shouldPlay = state.playing;
    if (state.ayah > 1) {
      setCurrent(state.ayah - 1, {
        scroll: true,
        loadAudio: true,
        autoplay: shouldPlay,
      });
      return;
    }
    if (state.surah > 1) {
      const previous = getSurahMeta(state.surah - 1);
      loadSurah(previous.number, { startAyah: previous.ayahs, autoplay: shouldPlay });
      return;
    }
    el.audio.currentTime = 0;
    if (!el.audio.paused) {
      const promise = el.audio.play();
      if (promise && typeof promise.catch === 'function') promise.catch(() => {});
    }
  }

  function togglePlay() {
    if (state.loading) return;
    if (!state.ayahs.length) {
      loadSurah(state.pendingSurah || state.surah, { startAyah: 1, autoplay: true });
      return;
    }
    if (NATIVE_AUDIO && !state.nativeActive) {
      startNativeFromCurrent(0);
      updatePlayButton();
      return;
    }
    if (state.nativeActive) {
      if (state.playing) {
        window.quranAPI.bgPause().catch(() => {});
        state.playing = false;
      } else {
        window.quranAPI.bgResume().catch(() => {});
        state.playing = true;
      }
      updatePlayButton();
      updateWakeLock();
      updateMediaSession();
      return;
    }
    if (GAPLESS && gaplessPlayer) {
      if (gaplessPlayer.isPlaying()) gaplessPlayer.pause();
      else gaplessPlayer.play();
      return;
    }
    if (!el.audio.paused && !el.audio.ended) {
      el.audio.pause();
      return;
    }
    if (!state.currentUrl || !el.audio.getAttribute('src')) {
      loadAudioForCurrent({ autoplay: true });
      return;
    }
    playAudio();
  }

  function cycleRepeat() {
    const index = REPEAT_STEPS.indexOf(state.repeat);
    state.repeat = REPEAT_STEPS[(index + 1) % REPEAT_STEPS.length];
    state.repeatsDone = 0;
    updateRepeatUI();
    saveSettings();
    if (gaplessPlayer) gaplessPlayer.replan();
    if (state.nativeActive) {
      startNativeFromCurrent(Number.isFinite(state.nativeTime) ? state.nativeTime : 0);
    }
    const label =
      state.repeat === 0
        ? 'بدون تكرار'
        : state.repeat === -1
          ? 'تكرار لا نهائي'
          : `تكرار ${arNum(state.repeat + 1)} مرات`;
    showToast(label, [], 1800);
  }

  function cycleSpeed() {
    const index = SPEED_STEPS.indexOf(state.rate);
    state.rate = SPEED_STEPS[(index + 1) % SPEED_STEPS.length];
    if (gaplessPlayer) gaplessPlayer.setRate(state.rate);
    if (state.nativeActive) window.quranAPI.bgSetRate(state.rate).catch(() => {});
    for (const element of AUDIO_ELEMENTS) element.playbackRate = state.rate;
    updateSpeedUI();
    saveSettings();
    showToast(`سرعة التلاوة: ${formatRate(state.rate)}`, [], 1800);
  }

  function toggleMute() {
    state.muted = !state.muted;
    applyMuted();
  }

  function toggleAutoscroll() {
    state.autoscroll = !state.autoscroll;
    updateAutoUI();
    saveSettings();
    if (state.autoscroll) scrollToAyah(state.ayah, 'smooth');
  }

  function adjustFont(delta) {
    const next = clamp(state.fontSize + delta, 16, 36);
    if (next === state.fontSize) return;
    state.fontSize = next;
    applyFont();
  }


  function renderSkeleton() {
    el.readerInner.innerHTML =
      '<div class="skeleton" aria-label="جارٍ التحميل">' +
      '<div class="sk-line w35"></div>' +
      '<div class="sk-line w55"></div>' +
      '<div class="sk-line"></div>' +
      '<div class="sk-line w92"></div>' +
      '<div class="sk-line w86"></div>' +
      '<div class="sk-line"></div>' +
      '<div class="sk-line w74"></div>' +
      '<div class="sk-line w90"></div>' +
      '<div class="sk-line w45"></div>' +
      '</div>';
    currentAyahEl = null;
    el.reader.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderLoadError(number) {
    el.readerInner.innerHTML =
      '<div class="load-error">' +
      '<div class="big">۞</div>' +
      '<p>تعذّر تحميل نص السورة.<br>تأكد من اتصالك بالإنترنت ثم أعد المحاولة.</p>' +
      '<button type="button" class="btn primary" id="retryLoad">إعادة المحاولة</button>' +
      '</div>';
    const retry = document.getElementById('retryLoad');
    if (retry) {
      retry.addEventListener('click', () => {
        loadSurah(number, { startAyah: 1, autoplay: false });
      });
    }
    currentAyahEl = null;
  }

  function renderSurah() {
    const surahMeta = getSurahMeta(state.surah);
    const firstJuz = juzOf(state.surah, 1);
    const lastJuz = juzOf(state.surah, state.ayahs.length || 1);

    const head = document.createElement('header');
    head.className = 'surah-head';

    const ornament = document.createElement('div');
    ornament.className = 'surah-orn';
    ornament.textContent = '۞';

    const title = document.createElement('h1');
    title.textContent = state.meta && state.meta.name ? state.meta.name : `سُورَةُ ${surahMeta.name}`;

    const meta = document.createElement('div');
    meta.className = 'surah-meta';

    const type = document.createElement('span');
    type.className = 'tag';
    type.textContent = surahMeta.type;

    const dotOne = document.createElement('span');
    dotOne.className = 'dot';

    const count = document.createElement('span');
    count.textContent = ayahCountLabel(state.ayahs.length);

    const dotTwo = document.createElement('span');
    dotTwo.className = 'dot';

    const juz = document.createElement('span');
    juz.textContent =
      firstJuz === lastJuz ? `الجزء ${arNum(firstJuz)}` : `الجزء ${arNum(firstJuz)}–${arNum(lastJuz)}`;

    meta.append(type, dotOne, count, dotTwo, juz);
    head.append(ornament, title, meta);

    const mushaf = document.createElement('div');
    mushaf.className = 'mushaf';
    mushaf.id = 'mushaf';
    mushaf.dir = 'rtl';

    const fragment = document.createDocumentFragment();
    for (const ayah of state.ayahs) {
      const span = document.createElement('span');
      const sajda = ayah.sajda || SAJDAS.has(`${state.surah}:${ayah.n}`);
      span.className = `ayah${sajda ? ' sajda' : ''}`;
      if (isBookmarked(state.surah, ayah.n)) span.classList.add('marked');
      if (inRange(ayah.n)) span.classList.add('in-range');
      span.id = `ayah-${ayah.n}`;
      span.dataset.ayah = String(ayah.n);
      span.setAttribute('aria-label', `الآية ${arNum(ayah.n)}`);
      span.title =
        state.hifz === 'off'
          ? 'اضغط للاستماع من هذه الآية — كليك يمين لباقي الاختيارات'
          : 'اضغط لإظهار الآية، ودبل كليك للاستماع منها';

      const marker = document.createElement('span');
      marker.className = 'am';
      marker.textContent = `﴿${arNum(ayah.n)}﴾`;

      // The ayah words sit in their own element so memorization mode can
      // blur them while the number stays visible.
      const text = document.createElement('span');
      text.className = 'at';
      if (state.hifz !== 'off') {
        const parts = splitForHifz(state.surah, ayah);
        const first = document.createElement('span');
        first.className = 'aw1';
        first.textContent = parts.shown;
        const rest = document.createElement('span');
        rest.className = 'ar';
        rest.textContent = parts.hidden ? ` ${parts.hidden}` : '';
        text.append(first, rest);
      } else if (state.tajweed && ayah.tajweed) {
        text.innerHTML = ayah.tajweed;
      } else {
        text.textContent = ayah.text;
      }
      span.append(text, document.createTextNode(' '), marker);
      fragment.append(span, document.createTextNode(' '));
    }
    mushaf.append(fragment);

    const end = document.createElement('div');
    end.className = 'reader-end';
    const endOrnament = document.createElement('div');
    endOrnament.className = 'orn';
    endOrnament.textContent = '۞';
    const endText = document.createElement('span');
    endText.textContent = 'تمّت السورة';
    end.append(endOrnament, endText);

    currentAyahEl = null;
    el.readerInner.replaceChildren(head, mushaf, end);
    el.reader.scrollTo({ top: 0, behavior: 'instant' });
    updateTajweedUI();
  }

  function getLocalTextData() {
    if (!localTextPromise) {
      localTextPromise = fetch('quran-data/quran-text.json')
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
    }
    return localTextPromise;
  }

  async function fetchSurahText(number) {
    if (surahCache.has(number)) return surahCache.get(number);

    if (DESKTOP && window.quranAPI && window.quranAPI.getSurah) {
      const data = await window.quranAPI.getSurah(number);
      if (!data || !Array.isArray(data.ayahs) || !data.ayahs.length) {
        throw new Error('Empty surah');
      }
      const result = { name: data.name, englishName: data.englishName, ayahs: data.ayahs };
      surahCache.set(number, result);
      return result;
    }

    if (!DESKTOP) {
      const local = await getLocalTextData();
      const surah = local && Array.isArray(local.surahs) ? local.surahs[number - 1] : null;
      if (surah && Array.isArray(surah.ayahs) && surah.ayahs.length) {
        const result = { name: surah.name, englishName: surah.englishName, ayahs: surah.ayahs };
        surahCache.set(number, result);
        return result;
      }
    }

    const response = await fetch(`${TEXT_ENDPOINT}/${number}/quran-uthmani`, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (!payload || payload.status !== 'OK' || !payload.data || !Array.isArray(payload.data.ayahs)) {
      throw new Error('Bad response');
    }
    const data = payload.data;
    const ayahs = data.ayahs.map((ayah) => ({
      n: ayah.numberInSurah,
      text: cleanText(ayah.text),
      tajweed: '',
      juz: ayah.juz,
      page: ayah.page,
      sajda: Boolean(ayah.sajda),
    }));
    if (!ayahs.length) throw new Error('Empty surah');
    const result = { name: data.name, englishName: data.englishName, ayahs };
    surahCache.set(number, result);
    return result;
  }

  async function loadSurah(number, options = {}) {
    const target = clamp(Number(number) || 1, 1, SURAHS.length);
    const startAyah = options.startAyah || 1;
    const autoplay = Boolean(options.autoplay);
    const token = ++state.token;
    if (state.range && state.range.surah !== target) {
      state.range = null;
      updateRangeUI();
    }

    state.pendingSurah = target;
    state.loading = true;
    state.surahDownloaded = false;
    el.downloadBtn.hidden = true;
    if (state.audioError) {
      state.audioError = false;
      hideToast();
    }

    resetAudio();
    el.playBtn.disabled = true;
    updatePlayButton();
    setCCState('جارٍ تحميل السورة…');
    renderSkeleton();

    try {
      const data = await fetchSurahText(target);
      if (token !== state.token) return;

      state.meta = data;
      state.ayahs = data.ayahs;
      state.surah = target;
      state.ayah = clamp(Number(startAyah) || 1, 1, data.ayahs.length);
      state.repeatsDone = 0;
      state.loading = false;

      renderSurah();
      updateActiveSurahItem();
      updateNowMeta();
      setCurrent(state.ayah, { scroll: true, instant: true, loadAudio: true, autoplay: false });
      setCCState('');
      el.playBtn.disabled = false;
      updatePlayButton();
      saveSettings();
      updateDownloadState();
      if (autoplay) playAudio();
    } catch (error) {
      if (token !== state.token) return;
      state.loading = false;
      el.playBtn.disabled = false;

      if (state.ayahs.length) {
        renderSurah();
        setCurrent(state.ayah, {
          scroll: true,
          instant: true,
          loadAudio: false,
          resetRepeats: false,
        });
        updateNowMeta();
        updateDownloadState();
      } else {
        renderLoadError(target);
        updateInitialChrome();
        el.nowAyah.textContent = 'تعذّر التحميل';
        el.ccText.textContent = '';
      }

      setCCState('تعذّر تحميل النص');
      updatePlayButton();
      showToast(
        'تعذّر تحميل السورة. تحقّق من اتصالك بالإنترنت.',
        [
          {
            label: 'إعادة المحاولة',
            onClick: () => {
              hideToast();
              loadSurah(target, { startAyah: 1, autoplay: false });
            },
          },
          { label: 'إغلاق', onClick: hideToast },
        ],
        0
      );
    }
  }

  function updateInitialChrome() {
    const meta = getSurahMeta(state.surah);
    if (!meta) return;
    el.nowSurah.textContent = `سورة ${meta.name}`;
    el.nowAyah.textContent = 'جارٍ التحميل…';
    el.ccSurah.textContent = `سورة ${meta.name}`;
    el.ccAyah.textContent = `الآية ${arNum(state.ayah)} من ${arNum(meta.ayahs)}`;
    document.title = `سورة ${meta.name} — القرآن الكريم`;
  }

  function updateActiveSurahItem() {
    const previous = el.surahList.querySelector('.surah-item.active');
    if (previous) previous.classList.remove('active');
    const item = surahItems.get(state.surah);
    if (item) {
      item.classList.add('active');
      if (!state.compact && (window.innerWidth > 900 || document.body.classList.contains('sidebar-open'))) {
        item.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function filterSurahs() {
    const query = normalizeArabic(el.surahSearch.value);
    el.surahList.scrollTop = 0;
    let shown = 0;
    for (const [number, item] of surahItems) {
      const meta = SURAHS[number - 1];
      const haystack = normalizeArabic(`${meta.name} ${meta.englishName} ${meta.number}`);
      const match = !query || haystack.includes(query);
      item.hidden = !match;
      if (match) shown += 1;
    }
    el.searchClear.hidden = !query;
    state.surahMatches = shown;
    updateSearchSummary();
    scheduleAyahSearch();
  }

  function selectSurah(number) {
    const target = clamp(Number(number) || 1, 1, SURAHS.length);
    closeSidebar();
    if (target === state.surah && state.ayahs.length && !state.loading) {
      scrollToAyah(state.ayah, 'smooth');
      return;
    }
    const wasPlaying = state.playing && !state.loading;
    loadSurah(target, { startAyah: 1, autoplay: wasPlaying });
  }

  function openSidebar() {
    document.body.classList.add('sidebar-open');
    if (el.backdrop) el.backdrop.hidden = false;
    requestAnimationFrame(() => {
      const item = surahItems.get(state.surah);
      if (item) item.scrollIntoView({ block: 'nearest' });
    });
  }

  function closeSidebar() {
    document.body.classList.remove('sidebar-open');
    if (el.backdrop) el.backdrop.hidden = true;
  }

  function toggleSidebar() {
    if (document.body.classList.contains('sidebar-open')) closeSidebar();
    else openSidebar();
  }

  function onSearchKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = [...surahItems.values()].find((item) => !item.hidden);
      if (first) {
        selectSurah(Number(first.dataset.n));
      } else {
        const hit = ayahResults && ayahResults.querySelector('.ayah-hit');
        if (hit) goToAyah(Number(hit.dataset.s), Number(hit.dataset.a));
      }
    } else if (event.key === 'Escape') {
      el.surahSearch.value = '';
      filterSurahs();
      closeSidebar();
    }
  }


  async function togglePip() {
    if (state.pip) {
      try {
        state.pip.close();
      } catch (error) {
        state.pip = null;
      }
      state.pip = null;
      updatePipButton();
      return;
    }

    if (
      !('documentPictureInPicture' in window) ||
      typeof window.documentPictureInPicture.requestWindow !== 'function'
    ) {
      showToast('النافذة العائمة تحتاج Chrome أو Edge حديثًا.', [], 7000);
      return;
    }

    if (!window.isSecureContext) {
      showToast('النافذة العائمة تعمل عند فتح التطبيق عبر run.bat (localhost).', [], 8000);
      return;
    }

    try {
      const pip = await window.documentPictureInPicture.requestWindow({ width: 560, height: 220 });
      state.pip = pip;
      const doc = pip.document;

      doc.head.innerHTML = '<meta charset="utf-8">';
      document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
        const clone = doc.createElement('link');
        clone.rel = 'stylesheet';
        clone.href = link.href;
        doc.head.append(clone);
      });
      doc.title = 'القرآن الكريم';
      doc.documentElement.lang = 'ar';
      doc.documentElement.dir = 'rtl';
      doc.documentElement.dataset.theme = state.theme;
      doc.documentElement.style.setProperty('--cc-size', `${state.ccSize}px`);
      doc.body.className = 'pip-body';
      doc.body.innerHTML =
        '<div class="pip-head">' +
        '<span class="pip-brand"><span class="mark">۞</span> القرآن الكريم</span>' +
        '<span class="pip-meta" id="pipMeta"></span>' +
        '<button type="button" class="pip-close" id="pipClose" aria-label="إغلاق">×</button>' +
        '</div>' +
        '<div class="pip-text" id="pipText" dir="rtl"></div>' +
        '<div class="pip-controls">' +
        '<button type="button" data-pip="prev">السابقة</button>' +
        '<button type="button" class="pip-play" id="pipPlay" data-pip="play">تشغيل</button>' +
        '<button type="button" data-pip="next">التالية</button>' +
        '<span class="pip-state" id="pipState">متوقف</span>' +
        '</div>';

      doc.getElementById('pipClose').addEventListener('click', () => {
        try {
          pip.close();
        } catch (error) {
          state.pip = null;
        }
        state.pip = null;
        updatePipButton();
      });

      doc.addEventListener('click', (event) => {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        const button = target.closest('[data-pip]');
        if (!button) return;
        const action = button.dataset.pip;
        if (action === 'prev') prevAyah();
        else if (action === 'next') nextAyah();
        else if (action === 'play') togglePlay();
      });

      doc.addEventListener('keydown', (event) => {
        if (event.code === 'Space') {
          event.preventDefault();
          togglePlay();
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          nextAyah();
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          prevAyah();
        }
      });

      pip.addEventListener('pagehide', () => {
        state.pip = null;
        updatePipButton();
      });

      updatePipButton();
      syncPip();
    } catch (error) {
      state.pip = null;
      updatePipButton();
      showToast('تعذّر فتح النافذة العائمة في هذا المتصفح.', [], 7000);
    }
  }

  function showToast(message, actions = [], timeout = 6000) {
    if (!el.toast) return;
    clearTimeout(state.toastTimer);
    el.toastMsg.textContent = message;
    el.toastActions.replaceChildren();
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', action.onClick);
      el.toastActions.append(button);
    }
    el.toast.hidden = false;
    if (timeout > 0) state.toastTimer = setTimeout(hideToast, timeout);
  }

  function hideToast() {
    clearTimeout(state.toastTimer);
    if (el.toast) el.toast.hidden = true;
  }

  function seekFromPointer(event) {
    const rect = el.audioBar.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    if (state.nativeActive) {
      if (!state.nativeDuration) return;
      const position = ratio * state.nativeDuration;
      state.nativeTime = position;
      window.quranAPI.bgSeek(position).catch(() => {});
      updateProgressUI(position, state.nativeDuration);
      return;
    }
    if (GAPLESS && gaplessPlayer) {
      const info = gaplessPlayer.getCurrentInfo();
      if (!info) return;
      gaplessPlayer.seekTo(ratio * info.duration);
      return;
    }
    if (!Number.isFinite(el.audio.duration) || el.audio.duration <= 0) return;
    el.audio.currentTime = ratio * el.audio.duration;
    updateProgress();
  }

  function onBarPointerDown(event) {
    if (state.nativeActive) {
      if (!state.nativeDuration) return;
    } else if (GAPLESS && gaplessPlayer) {
      if (!gaplessPlayer.getCurrentInfo()) return;
    } else if (!Number.isFinite(el.audio.duration) || el.audio.duration <= 0) {
      return;
    }
    if (el.audioBar.setPointerCapture) el.audioBar.setPointerCapture(event.pointerId);
    el.audioBar.classList.add('dragging');
    seekFromPointer(event);
  }

  function onBarPointerMove(event) {
    if (!el.audioBar.classList.contains('dragging')) return;
    seekFromPointer(event);
  }

  function onBarPointerUp(event) {
    el.audioBar.classList.remove('dragging');
    if (el.audioBar.hasPointerCapture && el.audioBar.hasPointerCapture(event.pointerId)) {
      el.audioBar.releasePointerCapture(event.pointerId);
    }
  }

  function onAudioBarKeyDown(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    const delta = event.key === 'ArrowLeft' ? -5 : 5;
    if (state.nativeActive) {
      if (!state.nativeDuration) return;
      const position = clamp(state.nativeTime + delta, 0, state.nativeDuration);
      state.nativeTime = position;
      window.quranAPI.bgSeek(position).catch(() => {});
      updateProgressUI(position, state.nativeDuration);
      return;
    }
    if (GAPLESS && gaplessPlayer) {
      const info = gaplessPlayer.getCurrentInfo();
      if (!info) return;
      gaplessPlayer.seekTo(clamp(info.currentTime + delta, 0, info.duration));
      return;
    }
    if (!Number.isFinite(el.audio.duration) || el.audio.duration <= 0) return;
    el.audio.currentTime = clamp(el.audio.currentTime + delta, 0, el.audio.duration);
    updateProgress();
  }

  function onGlobalKeyDown(event) {
    const target = event.target;
    const isField =
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable);
    if (isField) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // While reciting, the keyboard belongs to the recitation page.
    if (reciteMode && reciteMode.onKey(event)) return;
    if (
      target &&
      typeof target.closest === 'function' &&
      target.closest('#audioBar') &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      return;
    }

    if (event.code === 'Space') {
      if (target && target.tagName === 'BUTTON') return;
      event.preventDefault();
      togglePlay();
      return;
    }

    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        nextAyah();
        break;
      case 'ArrowRight':
        event.preventDefault();
        prevAyah();
        break;
      case '+':
      case '=':
        event.preventDefault();
        adjustFont(1);
        break;
      case '-':
      case '_':
        event.preventDefault();
        adjustFont(-1);
        break;
      case 'Escape':
        if (!el.ayahMenu.hidden) {
          closeAyahMenu();
          break;
        }
        if (!el.rangePanel.hidden) {
          closeRangePanel();
          break;
        }
        if (!el.tafsirPanel.hidden) {
          closeTafsir();
          break;
        }
        if (el.ovSettingsPanel && !el.ovSettingsPanel.hidden) {
          closeOverlaySettings();
          break;
        }
        closeSidebar();
        hideToast();
        break;
      case '/':
        event.preventDefault();
        openSidebar();
        el.surahSearch.focus();
        break;
      default: {
        const key = event.key.toLowerCase();
        if (key === 't') {
          event.preventDefault();
          applyTheme(state.theme === 'dark' ? 'light' : 'dark');
        } else if (key === 'm') {
          event.preventDefault();
          toggleMute();
        } else if (key === 'r') {
          event.preventDefault();
          cycleRepeat();
        } else if (key === 'b') {
          event.preventDefault();
          toggleBookmark();
        } else if (key === 'c') {
          event.preventDefault();
          applyCompact(!state.compact);
        } else if (key === 'h' && DESKTOP) {
          event.preventDefault();
          if (window.quranAPI && window.quranAPI.toggleOverlay) window.quranAPI.toggleOverlay();
        }
        break;
      }
    }
  }

  function bindAudioEvents() {
    for (const element of AUDIO_ELEMENTS) {
      element.addEventListener('play', () => {
        if (element !== el.audio) return;
        state.playing = true;
        updatePlayButton();
        updateMediaSession();
        updateWakeLock();
        sendOverlayCaption(false);
      });

      element.addEventListener('playing', () => {
        if (element !== el.audio) return;
        state.playing = true;
        state.buffering = false;
        setCCState('');
        updatePlayButton();
        updateMediaSession();
      });

      element.addEventListener('pause', () => {
        if (element !== el.audio) return;
        if (!el.audio.paused && !el.audio.ended) return;
        state.playing = false;
        updatePlayButton();
        updateMediaSession();
        updateWakeLock();
        sendOverlayCaption(false);
      });

      element.addEventListener('waiting', () => {
        if (element !== el.audio) return;
        state.buffering = true;
        setCCState('جارٍ التحميل…');
        updatePlayButton();
      });

      element.addEventListener('timeupdate', () => {
        if (element === el.audio) updateProgress();
      });

      element.addEventListener('durationchange', () => {
        if (element === el.audio) updateProgress();
      });

      element.addEventListener('loadedmetadata', () => {
        if (element === el.audio) updateProgress();
      });

      element.addEventListener('volumechange', () => {
        if (element !== el.audio) return;
        if (el.audio.muted !== state.muted) {
          state.muted = el.audio.muted;
          applyMuted();
        }
      });
    }
  }

  function bindEvents() {
    el.playBtn.addEventListener('click', togglePlay);
    el.prevBtn.addEventListener('click', () => prevAyah());
    el.nextBtn.addEventListener('click', () => nextAyah());
    el.reciterSelect.addEventListener('change', () => changeReciter(el.reciterSelect.value));
    el.repeatBtn.addEventListener('click', cycleRepeat);
    el.speedBtn.addEventListener('click', cycleSpeed);
    el.muteBtn.addEventListener('click', toggleMute);
    el.autoBtn.addEventListener('click', toggleAutoscroll);
    el.fontMinus.addEventListener('click', () => adjustFont(-1));
    el.fontPlus.addEventListener('click', () => adjustFont(1));
    el.ccToggle.addEventListener('click', () => {
      state.ccVisible = !state.ccVisible;
      if (!state.ccVisible && state.compact) {
        state.compact = false;
        document.body.classList.remove('compact');
      }
      applyCCVisibility();
      if (state.compact && !state.ccVisible) {
        state.ccVisible = true;
        applyCCVisibility(false);
      }
    });
    el.tajweedBtn.addEventListener('click', toggleTajweed);
    const adhkarBtn = document.getElementById('adhkarBtn');
    if (adhkarBtn) {
      adhkarBtn.addEventListener('click', () => {
        if (window.quranAPI && window.quranAPI.openAdhkar) window.quranAPI.openAdhkar();
      });
    }
    const moreBtn = document.getElementById('moreBtn');
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        if (window.quranAPI && window.quranAPI.openMore) window.quranAPI.openMore();
      });
    }
    el.downloadBtn.addEventListener('click', downloadCurrentSurah);
    el.pipBtn.addEventListener('click', () => {
      if (DESKTOP && window.quranAPI && window.quranAPI.toggleOverlay) {
        window.quranAPI.toggleOverlay();
        return;
      }
      togglePip();
    });
    el.compactBtn.addEventListener('click', () => applyCompact(!state.compact));
    el.expandBtn.addEventListener('click', () => applyCompact(false));
    el.themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
    el.menuBtn.addEventListener('click', toggleSidebar);
    el.sidebarClose.addEventListener('click', closeSidebar);
    el.backdrop.addEventListener('click', closeSidebar);

    el.surahSearch.addEventListener('input', filterSurahs);
    el.surahSearch.addEventListener('keydown', onSearchKeyDown);
    el.searchClear.addEventListener('click', () => {
      el.surahSearch.value = '';
      filterSurahs();
      el.surahSearch.focus();
    });

    el.surahList.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const hit = target.closest('.ayah-hit');
      if (hit) {
        goToAyah(Number(hit.dataset.s), Number(hit.dataset.a));
        return;
      }
      const item = target.closest('.surah-item');
      if (item) selectSurah(Number(item.dataset.n));
    });

    el.readerInner.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const ayah = target.closest('.ayah');
      if (!ayah) return;
      if (state.hifz !== 'off') {
        ayah.classList.toggle('revealed');
        return;
      }
      selectAyah(Number(ayah.dataset.ayah));
    });

    el.readerInner.addEventListener('dblclick', (event) => {
      if (state.hifz === 'off') return;
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const ayah = target.closest('.ayah');
      if (ayah) selectAyah(Number(ayah.dataset.ayah));
    });

    el.readerInner.addEventListener('contextmenu', (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const ayah = target.closest('.ayah');
      if (!ayah) return;
      event.preventDefault();
      openAyahMenu(Number(ayah.dataset.ayah), event.clientX, event.clientY);
    });

    bindFeatureEvents();

    el.toastClose.addEventListener('click', hideToast);

    el.audioBar.addEventListener('pointerdown', onBarPointerDown);
    el.audioBar.addEventListener('pointermove', onBarPointerMove);
    el.audioBar.addEventListener('pointerup', onBarPointerUp);
    el.audioBar.addEventListener('pointercancel', onBarPointerUp);
    el.audioBar.addEventListener('keydown', onAudioBarKeyDown);

    document.addEventListener('keydown', onGlobalKeyDown);
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) closeSidebar();
    });
    window.addEventListener('online', () => showToast('عاد الاتصال بالإنترنت.', [], 3000));
    window.addEventListener('offline', () =>
      showToast('أنت غير متصل بالإنترنت. قد يتعذّر تحميل النص أو الصوت.', [], 6000)
    );
    window.addEventListener('pagehide', saveSettingsNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        handoffToNative();
      } else {
        if (state.nativeActive) syncFromNative();
        if (state.playing) updateWakeLock();
      }
    });
    window.addEventListener('pagehide', handoffToNative);

    bindAudioEvents();
    if (NATIVE_AUDIO && window.quranAPI.onBackgroundProgress) {
      window.quranAPI.onBackgroundProgress(handleNativeProgress);
    }
  }

  function changeReciter(id) {
    if (!RECITERS.some((reciter) => reciter.id === id)) return;
    if (id === state.reciter) return;
    const wasPlaying = state.playing;
    if (state.nativeActive) endNativeSession();
    if (GAPLESS && gaplessPlayer) gaplessPlayer.reset();
    state.reciter = id;
    updateReciterQuality();
    updateMediaSession();
    saveSettings();
    if (state.ayahs.length) {
      loadAudioForCurrent({ autoplay: wasPlaying, force: true });
      updateDownloadState();
      sendOverlayCaption(false);
    }
    if (state.pip) syncPip();
  }

  function setDownloadButtonState() {
    if (!el.downloadBtn) return;
    const local = Boolean(state.surahDownloaded);
    el.downloadBtn.classList.toggle('is-local', local);
    el.downloadBtn.disabled = local || state.downloading;
    el.downloadBtn.title = local
      ? 'السورة محفوظة أوفلاين على الجهاز'
      : 'تحميل السورة كاملة للاستماع أوفلاين';
    el.downloadBtn.setAttribute(
      'aria-label',
      local ? 'السورة محفوظة أوفلاين' : 'تحميل السورة أوفلاين'
    );
    const use = el.downloadBtn.querySelector('use');
    if (use) {
      const icon = local ? '#i-check' : '#i-download';
      use.setAttribute('href', icon);
      use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', icon);
    }
  }

  function updateDownloadState() {
    if (!DESKTOP || !window.quranAPI || !window.quranAPI.getAudioStatus) {
      el.downloadBtn.hidden = true;
      return;
    }
    if (!state.ayahs.length) {
      el.downloadBtn.hidden = true;
      return;
    }
    const reciter = getReciter();
    if (!reciter) {
      el.downloadBtn.hidden = true;
      return;
    }
    el.downloadBtn.hidden = false;
    const token = ++downloadStatusToken;
    window.quranAPI
      .getAudioStatus({ folder: reciter.folder, surah: state.surah })
      .then((status) => {
        if (token !== downloadStatusToken) return;
        state.surahDownloaded = Boolean(status && status.available);
        setDownloadButtonState();
      })
      .catch(() => {
        if (token !== downloadStatusToken) return;
        state.surahDownloaded = false;
        setDownloadButtonState();
      });
  }

  function onDesktopDownloadProgress(payload) {
    if (!state.downloading || !payload) return;
    if (Number(payload.surah) !== state.surah) return;
    const reciter = getReciter();
    if (reciter && payload.folder !== reciter.folder) return;
    const meta = getSurahMeta(state.surah);
    const percent = payload.total ? Math.round((payload.done / payload.total) * 100) : 0;
    showToast(
      `جارٍ تحميل سورة ${meta.name}… ${arNum(percent)}% (${arNum(payload.done)} من ${arNum(payload.total)})`,
      [],
      0
    );
  }

  async function downloadCurrentSurah() {
    if (!DESKTOP || !window.quranAPI || !window.quranAPI.downloadSurah) return;
    if (state.downloading || !state.ayahs.length || state.surahDownloaded) return;
    const reciter = getReciter();
    if (!reciter) return;
    const surah = state.surah;
    const meta = getSurahMeta(surah);
    state.downloading = true;
    setDownloadButtonState();
    showToast(`جارٍ تحميل سورة ${meta.name} كاملة أوفلاين…`, [], 0);
    try {
      const result = await window.quranAPI.downloadSurah({ folder: reciter.folder, surah });
      state.downloading = false;
      const errors = result && Array.isArray(result.errors) ? result.errors.length : 0;
      if (errors) {
        showToast(
          `تم تحميل ${arNum((result.done || 0) - errors)} من ${arNum(result.total || 0)} آية. بعض الملفات لم تُحمّل.`,
          [],
          8000
        );
      } else {
        showToast(`تم تحميل سورة ${meta.name} كاملة وأصبحت متاحة أوفلاين.`, [], 5000);
        if (state.surah === surah && state.reciter === reciter.id) {
          loadAudioForCurrent({ autoplay: state.playing, force: true });
        }
      }
      updateDownloadState();
    } catch (error) {
      state.downloading = false;
      setDownloadButtonState();
      showToast('تعذّر تحميل السورة. تحقّق من اتصالك بالإنترنت.', [], 7000);
    }
  }

  function updateOverlayState(payload) {
    if (!payload) return;
    const next = {
      ...state.overlaySettings,
      mode: payload.mode || state.overlayMode || 'off',
      position: ['top', 'center', 'bottom'].includes(payload.position)
        ? payload.position
        : state.overlaySettings.position,
      align: ['right', 'center', 'left'].includes(payload.align)
        ? payload.align
        : state.overlaySettings.align,
      lockMode: ['caption', 'audio', 'pause'].includes(payload.lockMode)
        ? payload.lockMode
        : state.overlaySettings.lockMode,
      fontSize: clamp(Number(payload.fontSize) || state.overlaySettings.fontSize, 20, 48),
      opacity: clamp(Number(payload.opacity) || state.overlaySettings.opacity, 0.5, 1),
      color: /^#[0-9a-f]{6}$/i.test(payload.color || '')
        ? payload.color
        : state.overlaySettings.color,
    };
    state.overlaySettings = next;
    state.overlayMode = next.mode;
    updatePipButton();
    syncOverlaySettingsUI();
    updateMediaSession();
  }

  function syncOverlaySettingsUI() {
    if (!el.ovSettingsPanel) return;
    const settings = state.overlaySettings;
    el.ovColorInput.value = settings.color;
    el.ovSizeInput.value = String(settings.fontSize);
    el.ovSizeVal.textContent = arNum(settings.fontSize);
    el.ovOpacityInput.value = String(Math.round(settings.opacity * 100));
    el.ovOpacityVal.textContent = `${arNum(Math.round(settings.opacity * 100))}٪`;
    el.ovPositionSelect.value = settings.position;
    if (el.ovAlignSelect) el.ovAlignSelect.value = settings.align;
    if (el.ovLockSelect) el.ovLockSelect.value = settings.lockMode;
    el.ovModeSelect.value = settings.mode;
    for (const swatch of el.ovSwatches.querySelectorAll('.ov-swatch')) {
      swatch.classList.toggle(
        'active',
        swatch.dataset.color.toLowerCase() === settings.color.toLowerCase()
      );
    }
    updateOverlayPreview();
  }

  function updateOverlayPreview() {
    if (!el.ovPreview) return;
    const text = (el.ccText.textContent || '').trim();
    el.ovPreview.textContent = text || 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    el.ovPreview.style.color = state.overlaySettings.color;
    el.ovPreview.style.textAlign = state.overlaySettings.align || 'center';
  }

  function applyOverlaySettings(patch) {
    if (!DESKTOP || !window.quranAPI || !window.quranAPI.setOverlaySettings) return;
    state.overlaySettings = { ...state.overlaySettings, ...patch };
    if (patch.mode) state.overlayMode = patch.mode;
    updatePipButton();
    syncOverlaySettingsUI();
    window.quranAPI
      .setOverlaySettings(patch)
      .then((settings) => {
        if (settings) updateOverlayState(settings);
      })
      .catch(() => {});
  }

  function openOverlaySettings() {
    if (!el.ovSettingsPanel) return;
    syncOverlaySettingsUI();
    el.ovSettingsPanel.hidden = false;
    el.ovSettingsBtn.classList.add('active');
    updateOverlayPreview();
  }

  function closeOverlaySettings() {
    if (!el.ovSettingsPanel) return;
    el.ovSettingsPanel.hidden = true;
    el.ovSettingsBtn.classList.remove('active');
  }

  function toggleOverlaySettings() {
    if (!el.ovSettingsPanel) return;
    if (el.ovSettingsPanel.hidden) openOverlaySettings();
    else closeOverlaySettings();
  }

  function handleDesktopCommand(command) {
    if (command === 'toggle-play') togglePlay();
    else if (command === 'next') nextAyah();
    else if (command === 'prev') prevAyah();
  }

  function handleGaplessEnd() {
    state.playing = false;
    state.buffering = false;
    updatePlayButton();
    updateMediaSession();
    updateWakeLock();
    advanceKhatma(state.surah, state.ayah);
    const range = activeRange();
    if (range && state.ayah >= range.from && state.ayah <= range.to) {
      finishRange();
      return;
    }
    if (state.sleep.value === 'surah') {
      setSleep(0, true);
      setCCState('وقفت التلاوة: آخر السورة');
      showToast('وقفت التلاوة في آخر السورة (مؤقت الإيقاف).', [], 5000);
      return;
    }
    if (state.continueNext && state.surah < SURAHS.length) {
      loadSurah(state.surah + 1, { startAyah: 1, autoplay: true });
    } else {
      setCCState('انتهت السورة');
    }
  }

  function initDesktop() {
    document.body.classList.add('desktop');
    if (GAPLESS) {
      gaplessPlayer = new window.GaplessEngine({
        loadData: async (index) => {
          const reciter = getReciter();
          return window.quranAPI.getAudioData({
            folder: reciter.folder,
            surah: state.surah,
            ayah: index,
          });
        },
        getTotal: () => state.ayahs.length,
        getRepeat: () => state.repeat,
        getRange: () => activeRange(),
        onAyah: (index, repeatIndex, loop) => {
          if (!state.ayahs[index - 1]) return;
          const previous = state.ayah;
          state.repeatsDone = repeatIndex || 0;
          // Reaching the next ayah means the previous one was heard in full.
          if (index === previous + 1) advanceKhatma(state.surah, previous);
          if (state.range) state.range.loop = loop || 0;
          setCurrent(index, {
            loadAudio: false,
            scroll: state.autoscroll,
            resetRepeats: false,
          });
          updateRangeUI();
        },
        onPlayState: (playing) => {
          state.playing = Boolean(playing);
          if (!playing) state.buffering = false;
          updatePlayButton();
          updateMediaSession();
          updateWakeLock();
          sendOverlayCaption(false);
        },
        onTick: () => {
          const now = performance.now();
          if (now - lastGaplessTick < 90) return;
          lastGaplessTick = now;
          updateProgress();
        },
        onEnd: () => handleGaplessEnd(),
        onError: () => {
          if (gaplessPlayer) gaplessPlayer.pause();
          handleAudioError();
        },
        onSource: (offline) => {
          state.audioOffline = Boolean(offline);
          if (state.currentUrl) updateSourceUI();
        },
      });
      gaplessPlayer.setMuted(state.muted);
      window.__gaplessPlayer = gaplessPlayer;
    }
    if (window.quranAPI.onCommand) window.quranAPI.onCommand(handleDesktopCommand);
    if (window.quranAPI.onSystemLock) {
      window.quranAPI.onSystemLock((payload) => {
        state.locked = Boolean(payload && payload.locked);
        if (state.locked && state.overlaySettings.lockMode === 'pause' && state.playing) {
          if (GAPLESS && gaplessPlayer) gaplessPlayer.pause();
          else el.audio.pause();
        }
        updateMediaSession();
      });
    }
    buildSwatches();
    if (window.quranAPI.onOverlayState) window.quranAPI.onOverlayState(updateOverlayState);
    if (window.quranAPI.getOverlayState) {
      window.quranAPI
        .getOverlayState()
        .then(updateOverlayState)
        .catch(() => {});
    }
    if (window.quranAPI.onDownloadProgress) {
      window.quranAPI.onDownloadProgress(onDesktopDownloadProgress);
    }
    if (el.ovSettingsBtn) {
      el.ovSettingsBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleOverlaySettings();
      });
    }
    if (el.ovSettingsClose) {
      el.ovSettingsClose.addEventListener('click', closeOverlaySettings);
    }
    if (el.ovColorInput) {
      el.ovColorInput.addEventListener('input', () =>
        applyOverlaySettings({ color: el.ovColorInput.value })
      );
    }
    if (el.ovSwatches) {
      el.ovSwatches.addEventListener('click', (event) => {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        const swatch = target.closest('.ov-swatch');
        if (swatch) applyOverlaySettings({ color: swatch.dataset.color });
      });
    }
    if (el.ovSizeInput) {
      el.ovSizeInput.addEventListener('input', () =>
        applyOverlaySettings({ fontSize: Number(el.ovSizeInput.value) })
      );
    }
    if (el.ovOpacityInput) {
      el.ovOpacityInput.addEventListener('input', () =>
        applyOverlaySettings({ opacity: Number(el.ovOpacityInput.value) / 100 })
      );
    }
    if (el.ovPositionSelect) {
      el.ovPositionSelect.addEventListener('change', () =>
        applyOverlaySettings({ position: el.ovPositionSelect.value })
      );
    }
    if (el.ovModeSelect) {
      el.ovModeSelect.addEventListener('change', () =>
        applyOverlaySettings({ mode: el.ovModeSelect.value })
      );
    }
    if (el.ovAlignSelect) {
      el.ovAlignSelect.addEventListener('change', () =>
        applyOverlaySettings({ align: el.ovAlignSelect.value })
      );
    }
    if (el.ovLockSelect) {
      el.ovLockSelect.addEventListener('change', () =>
        applyOverlaySettings({ lockMode: el.ovLockSelect.value })
      );
    }
    document.addEventListener('click', (event) => {
      if (!el.ovSettingsPanel || el.ovSettingsPanel.hidden) return;
      const target = event.target;
      if (
        target &&
        typeof target.closest === 'function' &&
        (target.closest('#ovSettingsPanel') || target.closest('#ovSettingsBtn'))
      ) {
        return;
      }
      closeOverlaySettings();
    });
    syncOverlaySettingsUI();
    el.downloadBtn.hidden = true;
    updatePipButton();
  }

  /* ------------------------------ أدوات مشتركة ------------------------------ */

  function globalIndex(surah, ayah) {
    const meta = getSurahMeta(surah);
    return meta ? meta.start + ayah - 1 : 0;
  }

  function fromGlobal(index) {
    let low = 0;
    let high = SURAHS.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (SURAHS[mid].start <= index) low = mid;
      else high = mid - 1;
    }
    const surah = SURAHS[low];
    return { surah: surah.number, ayah: clamp(index - surah.start + 1, 1, surah.ayahs) };
  }

  function juzOf(surah, ayah) {
    let juz = 1;
    for (let i = 0; i < JUZ_STARTS.length; i += 1) {
      const [startSurah, startAyah] = JUZ_STARTS[i];
      if (startSurah < surah || (startSurah === surah && startAyah <= ayah)) juz = i + 1;
      else break;
    }
    return juz;
  }

  function refLabel(surah, ayah) {
    const meta = getSurahMeta(surah);
    return `سورة ${meta ? meta.name : ''} ${arNum(ayah)}`;
  }

  // Ayah 1 of most surahs carries the basmala in the text data; it is not part
  // of the ayah itself.
  function stripBasmala(surah, number, text) {
    if (surah !== 1 && number === 1 && text.startsWith(`${BASMALA} `)) {
      return text.slice(BASMALA.length + 1);
    }
    return text;
  }

  function splitForHifz(surah, ayah) {
    const body = stripBasmala(surah, ayah.n, ayah.text);
    const lead = body === ayah.text ? '' : `${BASMALA} `;
    const words = body.split(' ');
    return { shown: lead + (words[0] || ''), hidden: words.slice(1).join(' ') };
  }

  function setIcon(button, icon) {
    const use = button && button.querySelector('use');
    if (!use) return;
    use.setAttribute('href', icon);
    use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', icon);
  }

  function goToAyah(surah, ayah, autoplay = false) {
    closeSidebar();
    const play = autoplay || (state.playing && !state.loading);
    if (surah === state.surah && state.ayahs.length && !state.loading) {
      setCurrent(ayah, { scroll: true, loadAudio: true, autoplay: play });
      return;
    }
    loadSurah(surah, { startAyah: ayah, autoplay: play });
  }

  /* --------------------------- الآية على شاشة القفل -------------------------- */

  // Windows shows the media title on the lock screen. With the "show the ayah"
  // option the title is the ayah itself, one line at a time as it is recited.
  function lockScreenChunks() {
    if (!DESKTOP || state.overlaySettings.lockMode !== 'caption' || state.hifz !== 'off') return [];
    const ayah = state.ayahs[state.ayah - 1];
    if (!ayah) return [];
    const key = `${state.surah}:${ayah.n}`;
    if (lockChunks.key === key) return lockChunks.chunks;
    const chunks = [];
    let line = '';
    for (const word of stripBasmala(state.surah, ayah.n, ayah.text).split(' ')) {
      if (line && line.length + word.length + 1 > 70) {
        chunks.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) chunks.push(line);
    lockChunks = { key, chunks };
    return chunks;
  }

  // Chromium only reports a media session to Windows while a media element is
  // playing; Web Audio alone does not count. A silent looping clip keeps the
  // session (lock screen, media keys) alive while the recitation plays.
  function updateKeepAlive() {
    const audio = el.keepAlive;
    if (!audio || !GAPLESS) return;
    if (state.playing) {
      if (audio.paused) {
        const promise = audio.play();
        if (promise && typeof promise.catch === 'function') promise.catch(() => {});
      }
    } else if (!audio.paused) {
      audio.pause();
    }
  }

  /* ---------------------------------- البحث --------------------------------- */

  function canSearchAyahs() {
    return Boolean(DESKTOP && window.quranAPI && window.quranAPI.searchQuran);
  }

  function updateSearchSummary() {
    const query = normalizeArabic(el.surahSearch.value);
    const ayahTotal = state.ayahSearch ? state.ayahSearch.total : 0;
    if (surahEmpty) {
      surahEmpty.hidden = !query || state.surahMatches !== 0 || ayahTotal > 0 || state.ayahSearchPending;
    }
    if (!query) {
      el.surahCount.textContent = `${arNum(SURAHS.length)} سورة`;
      return;
    }
    if (!canSearchAyahs()) {
      el.surahCount.textContent = `${arNum(state.surahMatches)} نتيجة`;
      return;
    }
    const parts = [];
    if (state.surahMatches) parts.push(`${arNum(state.surahMatches)} سورة`);
    if (ayahTotal) parts.push(`${arNum(ayahTotal)} آية`);
    el.surahCount.textContent = parts.length
      ? parts.join(' • ')
      : state.ayahSearchPending
        ? 'جارٍ البحث…'
        : 'لا توجد نتائج';
  }

  function scheduleAyahSearch() {
    clearTimeout(ayahSearchTimer);
    const raw = el.surahSearch.value.trim();
    state.ayahSearchToken += 1;
    const usable =
      canSearchAyahs() &&
      !/^[0-9٠-٩]+$/.test(raw) &&
      normalizeArabic(raw).replace(/\s/g, '').length >= 2;
    if (!usable) {
      state.ayahSearch = null;
      state.ayahSearchPending = false;
      renderAyahResults();
      updateSearchSummary();
      return;
    }
    state.ayahSearchPending = true;
    const token = state.ayahSearchToken;
    ayahSearchTimer = setTimeout(async () => {
      let result = null;
      try {
        result = await window.quranAPI.searchQuran(raw);
      } catch (error) {
        result = null;
      }
      if (token !== state.ayahSearchToken) return;
      state.ayahSearch = result && Array.isArray(result.results) ? result : null;
      state.ayahSearchPending = false;
      renderAyahResults();
      updateSearchSummary();
    }, 200);
  }

  function renderAyahResults() {
    if (!ayahResults) return;
    const result = state.ayahSearch;
    if (!result || !result.total) {
      ayahResults.hidden = true;
      ayahResults.replaceChildren();
      return;
    }
    const fragment = document.createDocumentFragment();
    const head = document.createElement('div');
    head.className = 'ayah-results-head';
    head.textContent =
      result.total > result.results.length
        ? `في الآيات: ${arNum(result.total)} نتيجة (أول ${arNum(result.results.length)})`
        : `في الآيات: ${arNum(result.total)} نتيجة`;
    fragment.append(head);

    for (const hit of result.results) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ayah-hit';
      button.dataset.s = String(hit.surah);
      button.dataset.a = String(hit.ayah);

      const ref = document.createElement('span');
      ref.className = 'hit-ref';
      ref.textContent = `${refLabel(hit.surah, hit.ayah)} • الجزء ${arNum(juzOf(hit.surah, hit.ayah))}`;

      const text = document.createElement('span');
      text.className = 'hit-text';
      hit.words.forEach(([word, isHit], index) => {
        if (index) text.append(document.createTextNode(' '));
        if (isHit) {
          const mark = document.createElement('mark');
          mark.textContent = word;
          text.append(mark);
        } else {
          text.append(document.createTextNode(word));
        }
      });

      button.append(ref, text);
      fragment.append(button);
    }
    ayahResults.replaceChildren(fragment);
    ayahResults.hidden = false;
  }

  /* ----------------------------- تبويبات القائمة ----------------------------- */

  function setSideTab(tab) {
    state.sideTab = ['surahs', 'juz', 'marks', 'wird', 'recite'].includes(tab) ? tab : 'surahs';
    for (const button of el.sideTabs) {
      const active = button.dataset.tab === state.sideTab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    }
    el.sideSearch.hidden = state.sideTab !== 'surahs';
    el.surahList.hidden = state.sideTab !== 'surahs';
    el.juzPanel.hidden = state.sideTab !== 'juz';
    el.marksPanel.hidden = state.sideTab !== 'marks';
    el.wirdPanel.hidden = state.sideTab !== 'wird';
    if (el.recitePanel) el.recitePanel.hidden = state.sideTab !== 'recite';
    if (state.sideTab === 'juz') markCurrentJuz(true);
    else if (state.sideTab === 'marks') renderBookmarks();
    else if (state.sideTab === 'wird') renderWird();
    else if (state.sideTab === 'recite' && reciteMode) reciteMode.renderSide();
  }

  function buildJuzList() {
    if (!el.juzList) return;
    const fragment = document.createDocumentFragment();
    JUZ_STARTS.forEach(([surah, ayah], index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'surah-item';
      item.dataset.juz = String(index + 1);

      const number = document.createElement('span');
      number.className = 's-num';
      number.textContent = arNum(index + 1);

      const name = document.createElement('span');
      name.className = 's-name';
      name.textContent = `الجزء ${arNum(index + 1)}`;

      const start = document.createElement('span');
      start.className = 's-count';
      start.textContent = refLabel(surah, ayah);

      item.append(number, name, start);
      fragment.append(item);
    });
    el.juzList.replaceChildren(fragment);
  }

  function markCurrentJuz(scroll = false) {
    if (!el.juzList || !el.juzList.children.length) return;
    const current = juzOf(state.surah, state.ayah);
    for (const item of el.juzList.children) {
      item.classList.toggle('active', Number(item.dataset.juz) === current);
    }
    if (scroll) {
      const active = el.juzList.querySelector('.surah-item.active');
      if (active) active.scrollIntoView({ block: 'nearest' });
    }
  }

  /* --------------------------------- العلامات -------------------------------- */

  function loadBookmarks() {
    try {
      const raw = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]');
      state.bookmarks = Array.isArray(raw)
        ? raw
            .map((mark) => ({
              surah: Number(mark && mark.surah),
              ayah: Number(mark && mark.ayah),
              at: Number(mark && mark.at) || Date.now(),
              snippet: String((mark && mark.snippet) || ''),
            }))
            .filter((mark) => {
              const meta = getSurahMeta(mark.surah);
              return Boolean(meta) && mark.ayah >= 1 && mark.ayah <= meta.ayahs;
            })
        : [];
    } catch (error) {
      state.bookmarks = [];
    }
  }

  function saveBookmarks() {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(state.bookmarks));
    } catch (error) {
      /* storage unavailable */
    }
  }

  function isBookmarked(surah, ayah) {
    return state.bookmarks.some((mark) => mark.surah === surah && mark.ayah === ayah);
  }

  function toggleBookmark(surah = state.surah, ayah = state.ayah) {
    const meta = getSurahMeta(surah);
    if (!meta || !state.ayahs.length) return;
    const index = state.bookmarks.findIndex((mark) => mark.surah === surah && mark.ayah === ayah);
    if (index >= 0) {
      state.bookmarks.splice(index, 1);
      showToast(`اتشالت العلامة من سورة ${meta.name} — الآية ${arNum(ayah)}`, [], 2200);
    } else {
      const data = surah === state.surah ? state.ayahs[ayah - 1] : null;
      const snippet = data ? stripBasmala(surah, ayah, data.text).split(' ').slice(0, 8).join(' ') : '';
      state.bookmarks.unshift({ surah, ayah, at: Date.now(), snippet });
      showToast(
        `اتحطت علامة عند سورة ${meta.name} — الآية ${arNum(ayah)}`,
        [
          {
            label: 'العلامات',
            onClick: () => {
              hideToast();
              setSideTab('marks');
              openSidebar();
            },
          },
        ],
        3500
      );
    }
    saveBookmarks();
    updateBookmarkMarks();
    updateBookmarkButton();
    if (state.sideTab === 'marks') renderBookmarks();
  }

  function updateBookmarkMarks() {
    for (const node of el.readerInner.querySelectorAll('.ayah.marked')) node.classList.remove('marked');
    for (const mark of state.bookmarks) {
      if (mark.surah !== state.surah) continue;
      const node = document.getElementById(`ayah-${mark.ayah}`);
      if (node) node.classList.add('marked');
    }
  }

  function updateBookmarkButton() {
    if (!el.markBtn) return;
    const active = state.ayahs.length > 0 && isBookmarked(state.surah, state.ayah);
    el.markBtn.classList.toggle('active', active);
    const label = active ? 'شيل العلامة من الآية (B)' : 'ضع علامة على الآية (B)';
    el.markBtn.title = label;
    el.markBtn.setAttribute('aria-label', label);
    setIcon(el.markBtn, active ? '#i-bookmark-fill' : '#i-bookmark');
  }

  function formatMarkDate(time) {
    const date = new Date(time);
    const now = new Date();
    const clock = date.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
    if (date.toDateString() === now.toDateString()) return `النهارده ${clock}`;
    if (date.toDateString() === new Date(now.getTime() - 86400000).toDateString()) {
      return `امبارح ${clock}`;
    }
    return date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function renderBookmarks() {
    if (!el.marksList) return;
    if (!state.bookmarks.length) {
      const empty = document.createElement('div');
      empty.className = 'side-empty';
      empty.textContent =
        'مفيش علامات لسه. اضغط زرار العلامة جنب الكابشن (أو حرف B)، أو كليك يمين على أي آية واختار "إضافة علامة".';
      el.marksList.replaceChildren(empty);
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const mark of state.bookmarks) {
      const row = document.createElement('div');
      row.className = 'mark-row';

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'mark-item';
      item.dataset.s = String(mark.surah);
      item.dataset.a = String(mark.ayah);

      const ref = document.createElement('span');
      ref.className = 'hit-ref';
      ref.textContent = `${refLabel(mark.surah, mark.ayah)} • الجزء ${arNum(juzOf(mark.surah, mark.ayah))}`;
      item.append(ref);

      if (mark.snippet) {
        const text = document.createElement('span');
        text.className = 'hit-text';
        text.textContent = `${mark.snippet}…`;
        item.append(text);
      }

      const date = document.createElement('span');
      date.className = 'mark-date';
      date.textContent = formatMarkDate(mark.at);
      item.append(date);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'mark-del';
      remove.dataset.s = String(mark.surah);
      remove.dataset.a = String(mark.ayah);
      remove.setAttribute('aria-label', 'حذف العلامة');
      remove.title = 'حذف العلامة';
      remove.textContent = '×';

      row.append(item, remove);
      fragment.append(row);
    }
    el.marksList.replaceChildren(fragment);
  }

  function removeBookmark(surah, ayah) {
    state.bookmarks = state.bookmarks.filter((mark) => !(mark.surah === surah && mark.ayah === ayah));
    saveBookmarks();
    updateBookmarkMarks();
    updateBookmarkButton();
    renderBookmarks();
  }

  /* ------------------------------ نسخ والتفسير ------------------------------ */

  async function copyAyah(surah = state.surah, ayah = state.ayah) {
    const data = surah === state.surah ? state.ayahs[ayah - 1] : null;
    const meta = getSurahMeta(surah);
    if (!data || !meta) return;
    const text = `﴿${stripBasmala(surah, ayah, data.text)}﴾ [${meta.name}: ${arNum(ayah)}]`;
    try {
      if (DESKTOP && window.quranAPI && window.quranAPI.copyText) {
        await window.quranAPI.copyText(text);
      } else {
        await navigator.clipboard.writeText(text);
      }
      showToast(`اتنسخت الآية ${arNum(ayah)} من سورة ${meta.name}`, [], 2000);
    } catch (error) {
      showToast('تعذّر نسخ الآية.', [], 3000);
    }
  }

  async function loadTafsir(surah) {
    if (tafsirCache.has(surah)) return tafsirCache.get(surah);
    let data = null;
    if (DESKTOP && window.quranAPI && window.quranAPI.getTafsir) {
      data = await window.quranAPI.getTafsir(surah);
    } else {
      const response = await fetch(`https://api.alquran.cloud/v1/surah/${surah}/ar.muyassar`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      data = {
        ayahs:
          payload && payload.data && Array.isArray(payload.data.ayahs)
            ? payload.data.ayahs.map((ayah) => String(ayah.text || '').trim())
            : [],
      };
    }
    if (!data || !Array.isArray(data.ayahs) || !data.ayahs.length) throw new Error('Empty tafsir');
    tafsirCache.set(surah, data);
    return data;
  }

  function openTafsir(surah = state.surah, ayah = state.ayah, follow = true) {
    closeRangePanel();
    closeOverlaySettings();
    renderTafsir(surah, ayah, follow);
  }

  async function renderTafsir(surah, ayah, follow) {
    const meta = getSurahMeta(surah);
    if (!meta) return;
    state.tafsir = { surah, ayah, follow };
    el.tafsirPanel.hidden = false;
    el.tafsirBtn.classList.add('active');
    el.tafsirTitle.textContent = `التفسير الميسر — ${meta.name} ${arNum(ayah)}`;
    const data = surah === state.surah ? state.ayahs[ayah - 1] : null;
    el.tafsirAyah.textContent = data ? `${stripBasmala(surah, ayah, data.text)} ﴿${arNum(ayah)}﴾` : '';
    el.tafsirPrev.disabled = ayah <= 1;
    el.tafsirNext.disabled = ayah >= meta.ayahs;
    el.tafsirText.textContent = 'جارٍ تحميل التفسير…';
    const token = ++tafsirToken;
    try {
      const tafsir = await loadTafsir(surah);
      if (token !== tafsirToken) return;
      el.tafsirText.textContent = tafsir.ayahs[ayah - 1] || 'لا يوجد تفسير لهذه الآية.';
      el.tafsirText.scrollTop = 0;
    } catch (error) {
      if (token !== tafsirToken) return;
      el.tafsirText.textContent =
        'تعذّر تحميل التفسير. أول مرة لكل سورة محتاج إنترنت، وبعدها بيشتغل من غير نت.';
    }
  }

  function closeTafsir() {
    tafsirToken += 1;
    el.tafsirPanel.hidden = true;
    el.tafsirBtn.classList.remove('active');
  }

  /* ------------------------------- تكرار مقطع ------------------------------- */

  function activeRange() {
    return state.range && state.range.surah === state.surah ? state.range : null;
  }

  function inRange(number) {
    const range = activeRange();
    return Boolean(range && number >= range.from && number <= range.to);
  }

  function openRangePanel(preset = {}) {
    if (!state.ayahs.length) return;
    const total = state.ayahs.length;
    const range = activeRange();
    let from = Number(el.rangeFrom.value) || state.ayah;
    let to = Number(el.rangeTo.value) || from;
    if (el.rangePanel.hidden) {
      from = range ? range.from : state.ayah;
      to = range ? range.to : Math.min(total, state.ayah + 4);
    }
    if (preset.from) {
      from = preset.from;
      if (to < from) to = Math.min(total, from + 4);
    }
    if (preset.to) {
      to = preset.to;
      if (from > to) from = to;
    }
    el.rangeFrom.max = String(total);
    el.rangeTo.max = String(total);
    el.rangeFrom.value = String(clamp(from, 1, total));
    el.rangeTo.value = String(clamp(to, 1, total));
    if (range) el.rangeTimes.value = String(range.times);
    el.rangeStop.hidden = !range;
    closeOverlaySettings();
    closeAyahMenu();
    el.rangePanel.hidden = false;
    updateRangeHint();
  }

  function closeRangePanel() {
    if (el.rangePanel) el.rangePanel.hidden = true;
  }

  function readRangeInputs() {
    const total = state.ayahs.length || 1;
    const from = clamp(Math.round(Number(el.rangeFrom.value) || 1), 1, total);
    const to = clamp(Math.round(Number(el.rangeTo.value) || from), 1, total);
    return { from: Math.min(from, to), to: Math.max(from, to) };
  }

  function updateRangeHint() {
    const meta = getSurahMeta(state.surah);
    const { from, to } = readRangeInputs();
    el.rangeHint.textContent = `سورة ${meta ? meta.name : ''}: من الآية ${arNum(from)} إلى ${arNum(to)} (${ayahCountLabel(
      to - from + 1
    )}). زرار "تكرار" بيكرر كل آية جوه المقطع كمان.`;
  }

  function startRange() {
    if (!state.ayahs.length) return;
    const { from, to } = readRangeInputs();
    const times = Number(el.rangeTimes.value) || 3;
    state.range = { surah: state.surah, from, to, times, loop: 0 };
    closeRangePanel();
    updateRangeUI();
    setCurrent(from, { scroll: true, loadAudio: true, autoplay: true });
    showToast(
      `تكرار من الآية ${arNum(from)} إلى ${arNum(to)} — ${
        times === -1 ? 'بدون توقف' : `${arNum(times)} مرات`
      }`,
      [],
      2600
    );
  }

  function stopRange() {
    if (!state.range) return;
    state.range = null;
    updateRangeUI();
    closeRangePanel();
    if (gaplessPlayer) gaplessPlayer.replan();
    if (state.nativeActive) {
      startNativeFromCurrent(Number.isFinite(state.nativeTime) ? state.nativeTime : 0);
    }
    showToast('اتلغى تكرار المقطع.', [], 1800);
  }

  function finishRange() {
    state.range = null;
    state.playing = false;
    state.buffering = false;
    updateRangeUI();
    updatePlayButton();
    updateMediaSession();
    updateWakeLock();
    setCCState('خلص تكرار المقطع');
    showToast('خلص تكرار المقطع.', [], 3500);
  }

  function updateRangeUI() {
    if (!el.rangeBtn) return;
    const range = activeRange();
    el.rangeBtn.classList.toggle('active', Boolean(range));
    el.rangeBtn.setAttribute('aria-pressed', String(Boolean(range)));
    el.rangeLabel.textContent = range ? `${arNum(range.from)}–${arNum(range.to)}` : 'مقطع';
    el.rangeBtn.title = range
      ? `تكرار المقطع: من الآية ${arNum(range.from)} إلى ${arNum(range.to)}`
      : 'تكرار مقطع للحفظ';
    if (range) {
      el.ccRange.hidden = false;
      el.ccRange.textContent =
        range.times === -1
          ? `مقطع ${arNum(range.loop + 1)}/∞`
          : `مقطع ${arNum(Math.min(range.loop + 1, range.times))}/${arNum(range.times)}`;
    } else {
      el.ccRange.hidden = true;
    }
    for (const node of el.readerInner.querySelectorAll('.ayah.in-range')) node.classList.remove('in-range');
    if (range) {
      for (let number = range.from; number <= range.to; number += 1) {
        const node = document.getElementById(`ayah-${number}`);
        if (node) node.classList.add('in-range');
      }
    }
  }

  /* ------------------------------- مؤقت الإيقاف ------------------------------ */

  function cycleSleep() {
    const index = SLEEP_STEPS.indexOf(state.sleep.value);
    setSleep(SLEEP_STEPS[(index + 1) % SLEEP_STEPS.length]);
  }

  function setSleep(value, silent = false) {
    clearTimeout(state.sleep.timer);
    clearInterval(state.sleep.ticker);
    state.sleep = { value: SLEEP_STEPS.includes(value) ? value : 0, endsAt: 0, timer: null, ticker: null };
    if (typeof state.sleep.value === 'number' && state.sleep.value > 0) {
      const ms = state.sleep.value * 60000;
      state.sleep.endsAt = Date.now() + ms;
      state.sleep.timer = setTimeout(sleepNow, ms);
      state.sleep.ticker = setInterval(updateSleepUI, 15000);
    }
    updateSleepUI();
    if (NATIVE_AUDIO && window.quranAPI.bgSetSleep) {
      if (typeof state.sleep.value === 'number' && state.sleep.value > 0 && state.sleep.endsAt) {
        const seconds = Math.max(0, (state.sleep.endsAt - Date.now()) / 1000);
        window.quranAPI.bgSetSleep(seconds).catch(() => {});
      } else {
        window.quranAPI.bgSetSleep(0).catch(() => {});
      }
    }
    if (silent) return;
    if (state.sleep.value === 'surah') showToast('التلاوة هتقف في آخر السورة.', [], 2200);
    else if (state.sleep.value) showToast(`التلاوة هتقف بعد ${arNum(state.sleep.value)} دقيقة.`, [], 2200);
    else showToast('اتلغى مؤقت الإيقاف.', [], 1800);
  }

  function sleepNow() {
    setSleep(0, true);
    if (!state.playing) return;
    if (state.nativeActive) {
      window.quranAPI.bgPause().catch(() => {});
      state.playing = false;
      updatePlayButton();
    } else if (GAPLESS && gaplessPlayer) {
      gaplessPlayer.fadeOutAndPause(5);
    } else {
      el.audio.pause();
    }
    showToast('وقفت التلاوة بمؤقت الإيقاف.', [], 6000);
  }

  function updateSleepUI() {
    if (!el.sleepBtn) return;
    const value = state.sleep.value;
    const active = value !== 0;
    el.sleepBtn.classList.toggle('active', active);
    el.sleepBtn.setAttribute('aria-pressed', String(active));
    if (value === 'surah') {
      el.sleepLabel.textContent = 'آخر السورة';
      el.sleepBtn.title = 'مؤقت الإيقاف: هتقف في آخر السورة';
    } else if (active) {
      const minutes = Math.max(1, Math.ceil((state.sleep.endsAt - Date.now()) / 60000));
      el.sleepLabel.textContent = `${arNum(minutes)} د`;
      el.sleepBtn.title = `مؤقت الإيقاف: باقي ${arNum(minutes)} دقيقة`;
    } else {
      el.sleepLabel.textContent = 'مؤقت';
      el.sleepBtn.title = 'مؤقت الإيقاف (اضغط أكتر من مرة لاختيار المدة)';
    }
  }

  /* -------------------------------- وضع الحفظ -------------------------------- */

  function cycleHifz() {
    applyHifz(HIFZ_MODES[(HIFZ_MODES.indexOf(state.hifz) + 1) % HIFZ_MODES.length]);
  }

  function applyHifz(mode, persist = true) {
    state.hifz = HIFZ_MODES.includes(mode) ? mode : 'off';
    document.body.classList.toggle('hifz-hide', state.hifz === 'hide');
    document.body.classList.toggle('hifz-first', state.hifz === 'first');
    const labels = {
      off: 'وضع الحفظ: متوقف',
      hide: 'وضع الحفظ: الآيات مخفية',
      first: 'وضع الحفظ: أول كلمة بس',
    };
    el.hifzBtn.classList.toggle('active', state.hifz !== 'off');
    el.hifzBtn.setAttribute('aria-pressed', String(state.hifz !== 'off'));
    el.hifzBtn.title = labels[state.hifz];
    if (!persist) return;
    if (state.ayahs.length) {
      renderSurah();
      updateCurrentAyahUI();
      updateCC();
      scrollToAyah(state.ayah, 'auto');
    }
    saveSettings();
    if (state.hifz === 'hide') {
      showToast('وضع الحفظ: الآيات مخفية. اضغط على الآية عشان تظهر، ودبل كليك عشان تسمعها.', [], 5000);
    } else if (state.hifz === 'first') {
      showToast('وضع الحفظ: ظاهر أول كلمة بس من كل آية.', [], 3500);
    } else {
      showToast('اتقفل وضع الحفظ.', [], 1800);
    }
  }

  /* ------------------------------ الورد والختمة ------------------------------ */

  function dayKey(time = Date.now()) {
    const date = new Date(time);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`;
  }

  function loadKhatma() {
    try {
      state.khatmaDone = Math.max(0, Math.round(Number(localStorage.getItem(KHATMA_DONE_KEY)) || 0));
      const raw = JSON.parse(localStorage.getItem(KHATMA_KEY) || 'null');
      if (raw && Number(raw.days) > 0) {
        state.khatma = {
          days: clamp(Math.round(Number(raw.days)), 1, 365),
          start: Number(raw.start) || Date.now(),
          position: clamp(Math.round(Number(raw.position) || 0), 0, TOTAL_AYAHS),
          dayKey: String(raw.dayKey || ''),
          dayStart: clamp(Math.round(Number(raw.dayStart) || 0), 0, TOTAL_AYAHS),
          cheered: String(raw.cheered || ''),
        };
      }
    } catch (error) {
      state.khatma = null;
    }
  }

  function saveKhatma() {
    try {
      if (state.khatma) localStorage.setItem(KHATMA_KEY, JSON.stringify(state.khatma));
      else localStorage.removeItem(KHATMA_KEY);
      localStorage.setItem(KHATMA_DONE_KEY, String(state.khatmaDone));
    } catch (error) {
      /* storage unavailable */
    }
  }

  function rollKhatmaDay() {
    const khatma = state.khatma;
    if (!khatma) return;
    const key = dayKey();
    if (khatma.dayKey !== key) {
      khatma.dayKey = key;
      khatma.dayStart = khatma.position;
      saveKhatma();
    }
  }

  // Today's share is what is left at the start of the day spread over the days
  // that remain, so a missed day is caught up gradually.
  function khatmaStats() {
    const khatma = state.khatma;
    rollKhatmaDay();
    const startDay = new Date(khatma.start);
    startDay.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dayIndex = Math.max(1, Math.round((today - startDay) / 86400000) + 1);
    const daysLeft = Math.max(1, khatma.days - dayIndex + 1);
    const daily = Math.max(1, Math.ceil((TOTAL_AYAHS - khatma.dayStart) / daysLeft));
    return {
      dayIndex,
      daily,
      target: Math.min(TOTAL_AYAHS, khatma.dayStart + daily),
      doneToday: Math.max(0, khatma.position - khatma.dayStart),
      late: dayIndex > khatma.days,
    };
  }

  function advanceKhatma(surah, ayah) {
    const khatma = state.khatma;
    if (!khatma || khatma.position >= TOTAL_AYAHS) return;
    if (globalIndex(surah, ayah) !== khatma.position + 1) return;
    rollKhatmaDay();
    const before = khatma.position;
    khatma.position += 1;
    afterKhatmaProgress(before, false);
  }

  function setKhatmaPosition(surah, ayah) {
    const khatma = state.khatma;
    if (!khatma || khatma.position >= TOTAL_AYAHS) {
      showToast(
        'ابدأ ختمة الأول من تبويب "الورد".',
        [
          {
            label: 'الورد',
            onClick: () => {
              hideToast();
              setSideTab('wird');
              openSidebar();
            },
          },
        ],
        4000
      );
      return;
    }
    rollKhatmaDay();
    const before = khatma.position;
    khatma.position = clamp(globalIndex(surah, ayah), 0, TOTAL_AYAHS);
    if (khatma.position < khatma.dayStart) khatma.dayStart = khatma.position;
    afterKhatmaProgress(before, true);
  }

  function afterKhatmaProgress(before, manual) {
    const khatma = state.khatma;
    if (khatma.position >= TOTAL_AYAHS && before < TOTAL_AYAHS) {
      state.khatmaDone += 1;
      saveKhatma();
      showToast('مبارك! ختمت القرآن الكريم. تقبّل الله منك.', [], 0);
    } else {
      const stats = khatmaStats();
      if (khatma.position >= stats.target && khatma.cheered !== khatma.dayKey) {
        khatma.cheered = khatma.dayKey;
        showToast('خلّصت ورد النهارده. ما شاء الله!', [], 5000);
      } else if (manual) {
        const at = fromGlobal(Math.max(1, khatma.position));
        showToast(`اتسجّل وصولك لحد ${refLabel(at.surah, at.ayah)}`, [], 2500);
      }
      saveKhatma();
    }
    if (state.sideTab === 'wird') renderWird();
    notifyKhatmaChanged();
  }

  function startKhatma(days, fromCurrent) {
    const position = fromCurrent && state.ayahs.length ? globalIndex(state.surah, state.ayah) - 1 : 0;
    state.khatma = {
      days: clamp(Math.round(Number(days) || 30), 1, 365),
      start: Date.now(),
      position,
      dayKey: dayKey(),
      dayStart: position,
      cheered: '',
    };
    saveKhatma();
    renderWird();
    const daily = Math.ceil((TOTAL_AYAHS - position) / state.khatma.days);
    showToast(`بدأت الختمة: حوالي ${arNum(daily)} آية في اليوم.`, [], 3500);
    notifyKhatmaChanged();
  }

  function wirdElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function wirdLine(label, value) {
    const line = wirdElement('div', 'wird-line');
    line.append(wirdElement('span', '', label), wirdElement('b', '', value));
    return line;
  }

  function wirdBar(ratio, gold = false) {
    const bar = wirdElement('div', gold ? 'wird-bar gold' : 'wird-bar');
    const fill = document.createElement('i');
    fill.style.width = `${clamp(ratio, 0, 1) * 100}%`;
    bar.append(fill);
    return bar;
  }

  function wirdButton(label, action, primary = false) {
    const button = wirdElement('button', primary ? 'btn primary' : 'btn', label);
    button.type = 'button';
    button.dataset.wird = action;
    return button;
  }

  function daysSelect(selected) {
    const select = document.createElement('select');
    select.id = 'khatmaDays';
    select.setAttribute('aria-label', 'مدة الختمة');
    for (const days of KHATMA_DAYS) {
      const option = document.createElement('option');
      option.value = String(days);
      option.textContent = `ختمة في ${arNum(days)} يوم (حوالي ${arNum(Math.ceil(TOTAL_AYAHS / days))} آية يوميًا)`;
      if (days === selected) option.selected = true;
      select.append(option);
    }
    return select;
  }

  function renderWird() {
    if (!el.wirdBody) return;
    const khatma = state.khatma;
    const fragment = document.createDocumentFragment();

    if (!khatma || khatma.position >= TOTAL_AYAHS) {
      const card = wirdElement('div', 'wird-card');
      card.append(wirdElement('h3', '', 'ختمة جديدة'));
      if (state.khatmaDone) card.append(wirdLine('ختمات خلّصتها', arNum(state.khatmaDone)));
      card.append(
        wirdElement(
          'p',
          'wird-note',
          'اختار هتختم القرآن في كام يوم، والتطبيق يقسّم الورد اليومي ويتابع تقدمك تلقائيًا وأنت بتسمع الآيات بالترتيب.'
        ),
        daysSelect(khatma ? khatma.days : 30)
      );
      const actions = wirdElement('div', 'wird-actions');
      actions.append(
        wirdButton('ابدأ من الفاتحة', 'start', true),
        wirdButton('ابدأ من الآية الحالية', 'start-here')
      );
      card.append(actions);
      fragment.append(card);
      el.wirdBody.replaceChildren(fragment);
      return;
    }

    const stats = khatmaStats();
    const next = fromGlobal(Math.min(TOTAL_AYAHS, khatma.position + 1));
    const from = fromGlobal(Math.min(TOTAL_AYAHS, khatma.dayStart + 1));
    const to = fromGlobal(stats.target);

    const today = wirdElement('div', 'wird-card');
    today.append(
      wirdElement('h3', '', 'ورد النهارده'),
      wirdLine('اللي اتقرأ', `${arNum(Math.min(stats.doneToday, stats.daily))} / ${arNum(stats.daily)} آية`),
      wirdBar(stats.doneToday / stats.daily, true),
      wirdElement(
        'p',
        'wird-note',
        `من ${refLabel(from.surah, from.ayah)} إلى ${refLabel(to.surah, to.ayah)}`
      )
    );
    const todayActions = wirdElement('div', 'wird-actions');
    todayActions.append(
      wirdButton(`كمّل من ${refLabel(next.surah, next.ayah)}`, 'continue', true),
      wirdButton('سجّل وصولي للآية الحالية', 'here')
    );
    today.append(todayActions);

    const overall = wirdElement('div', 'wird-card');
    const reached = khatma.position ? fromGlobal(khatma.position) : null;
    overall.append(
      wirdElement('h3', '', 'الختمة'),
      wirdLine('التقدم', `${arNum(Math.floor((khatma.position / TOTAL_AYAHS) * 100))}٪`),
      wirdBar(khatma.position / TOTAL_AYAHS),
      wirdLine('اليوم', `${arNum(stats.dayIndex)} من ${arNum(khatma.days)}`),
      wirdLine('وصلت لحد', reached ? refLabel(reached.surah, reached.ayah) : 'لسه مابدأتش')
    );
    if (state.khatmaDone) overall.append(wirdLine('ختمات خلّصتها', arNum(state.khatmaDone)));
    if (stats.late) {
      overall.append(
        wirdElement('p', 'wird-note', 'عدّت مدة الختمة اللي حددتها. كمّل عادي، أو غيّر المدة من تحت.')
      );
    }
    overall.append(daysSelect(khatma.days));
    const overallActions = wirdElement('div', 'wird-actions');
    overallActions.append(wirdButton('ختمة جديدة', 'reset'));
    overall.append(overallActions);

    const note = wirdElement(
      'p',
      'wird-note',
      'التقدم بيتسجّل تلقائي لما تسمع الآيات بالترتيب. لو بتقرأ من غير صوت، اضغط "سجّل وصولي" أو كليك يمين على الآية.'
    );
    fragment.append(today, overall, note);
    el.wirdBody.replaceChildren(fragment);
  }

  function onWirdClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const button = target.closest('[data-wird]');
    if (!button) return;
    const select = el.wirdBody.querySelector('#khatmaDays');
    const days = select ? Number(select.value) : 30;
    const action = button.dataset.wird;
    if (action === 'start') {
      startKhatma(days, false);
    } else if (action === 'start-here') {
      startKhatma(days, true);
    } else if (action === 'continue' && state.khatma) {
      const next = fromGlobal(Math.min(TOTAL_AYAHS, state.khatma.position + 1));
      goToAyah(next.surah, next.ayah);
    } else if (action === 'here') {
      if (state.ayahs.length) setKhatmaPosition(state.surah, state.ayah);
    } else if (action === 'reset') {
      if (button.dataset.confirm !== '1') {
        button.dataset.confirm = '1';
        button.textContent = 'اضغط تاني للتأكيد';
        return;
      }
      state.khatma = null;
      saveKhatma();
      renderWird();
    }
  }

  function onWirdChange(event) {
    const target = event.target;
    if (!target || target.id !== 'khatmaDays' || !state.khatma) return;
    if (state.khatma.position >= TOTAL_AYAHS) return;
    state.khatma.days = clamp(Number(target.value) || 30, 1, 365);
    saveKhatma();
    renderWird();
  }

  /* ------------------------------ قائمة الآية ------------------------------ */

  function openAyahMenu(ayah, x, y) {
    const meta = getSurahMeta(state.surah);
    if (!meta) return;
    state.menuAyah = ayah;
    el.ayahMenuTitle.textContent = `سورة ${meta.name} — الآية ${arNum(ayah)}`;
    const mark = el.ayahMenu.querySelector('[data-act="mark"]');
    if (mark) mark.textContent = isBookmarked(state.surah, ayah) ? 'شيل العلامة' : 'إضافة علامة';
    const wird = el.ayahMenu.querySelector('[data-act="wird"]');
    if (wird) wird.hidden = !state.khatma || state.khatma.position >= TOTAL_AYAHS;
    el.ayahMenu.hidden = false;
    const rect = el.ayahMenu.getBoundingClientRect();
    el.ayahMenu.style.left = `${clamp(x - rect.width, 8, window.innerWidth - rect.width - 8)}px`;
    el.ayahMenu.style.top = `${clamp(y, 8, window.innerHeight - rect.height - 8)}px`;
  }

  function closeAyahMenu() {
    if (el.ayahMenu) el.ayahMenu.hidden = true;
  }

  function onAyahMenuClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const button = target.closest('[data-act]');
    if (!button) return;
    const ayah = state.menuAyah;
    closeAyahMenu();
    if (!ayah || !state.ayahs[ayah - 1]) return;
    switch (button.dataset.act) {
      case 'play':
        selectAyah(ayah);
        break;
      case 'mark':
        toggleBookmark(state.surah, ayah);
        break;
      case 'tafsir':
        openTafsir(state.surah, ayah, false);
        break;
      case 'copy':
        copyAyah(state.surah, ayah);
        break;
      case 'recite':
        if (reciteMode) reciteMode.start(state.surah, ayah);
        break;
      case 'range-from':
        openRangePanel({ from: ayah });
        break;
      case 'range-to':
        openRangePanel({ to: ayah });
        break;
      case 'wird':
        setKhatmaPosition(state.surah, ayah);
        break;
      default:
        break;
    }
  }

  /* -------------------------------- التسميع -------------------------------- */

  function initRecite() {
    if (!DESKTOP || !window.ReciteMode) return;
    reciteMode = window.ReciteMode.create({
      arNum,
      getSurahMeta,
      fetchSurahText,
      resolveAudioSourceFor,
      showToast,
      goToAyah,
      getCurrent: () => ({ surah: state.surah, ayah: state.ayah }),
      pausePlayback: () => {
        if (state.playing) togglePlay();
      },
      onActive: (active) => {
        el.app.classList.toggle('reciting', active);
        if (active) {
          closeSidebar();
          closeAyahMenu();
        }
      },
    });
    window.reciteMode = reciteMode;
  }

  /* ------------------------------ ألوان الكابشن ------------------------------ */

  function buildSwatches() {
    if (!el.ovSwatches) return;
    const fragment = document.createDocumentFragment();
    for (const [label, color] of OVERLAY_COLORS) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'ov-swatch';
      swatch.dataset.color = color;
      swatch.style.background = color;
      swatch.title = label;
      swatch.setAttribute('aria-label', label);
      fragment.append(swatch);
    }
    el.ovSwatches.replaceChildren(fragment);
  }

  /* --------------------------------- الأحداث -------------------------------- */

  function bindFeatureEvents() {
    el.hifzBtn.addEventListener('click', cycleHifz);
    el.ccText.addEventListener('click', () => {
      if (state.hifz !== 'off') el.ccText.classList.toggle('revealed');
    });
    el.markBtn.addEventListener('click', () => toggleBookmark());
    el.copyBtn.addEventListener('click', () => copyAyah());
    el.tafsirBtn.addEventListener('click', () => {
      if (el.tafsirPanel.hidden) openTafsir(state.surah, state.ayah, true);
      else closeTafsir();
    });
    el.tafsirClose.addEventListener('click', closeTafsir);
    el.tafsirPrev.addEventListener('click', () =>
      openTafsir(state.tafsir.surah, Math.max(1, state.tafsir.ayah - 1), false)
    );
    el.tafsirNext.addEventListener('click', () => {
      const meta = getSurahMeta(state.tafsir.surah);
      if (meta) openTafsir(state.tafsir.surah, Math.min(meta.ayahs, state.tafsir.ayah + 1), false);
    });

    el.rangeBtn.addEventListener('click', () => {
      if (el.rangePanel.hidden) openRangePanel();
      else closeRangePanel();
    });
    el.rangeClose.addEventListener('click', closeRangePanel);
    el.rangeStart.addEventListener('click', startRange);
    el.rangeStop.addEventListener('click', stopRange);
    el.rangeFrom.addEventListener('input', updateRangeHint);
    el.rangeTo.addEventListener('input', updateRangeHint);
    el.sleepBtn.addEventListener('click', cycleSleep);

    for (const tab of el.sideTabs) {
      tab.addEventListener('click', () => setSideTab(tab.dataset.tab));
    }
    el.juzList.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const item = target.closest('.surah-item');
      if (!item) return;
      const [surah, ayah] = JUZ_STARTS[Number(item.dataset.juz) - 1] || [1, 1];
      goToAyah(surah, ayah);
    });
    el.marksList.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const remove = target.closest('.mark-del');
      if (remove) {
        removeBookmark(Number(remove.dataset.s), Number(remove.dataset.a));
        return;
      }
      const item = target.closest('.mark-item');
      if (item) goToAyah(Number(item.dataset.s), Number(item.dataset.a));
    });
    el.wirdBody.addEventListener('click', onWirdClick);
    el.wirdBody.addEventListener('change', onWirdChange);

    el.ayahMenu.addEventListener('click', onAyahMenuClick);
    // Only the user's own scrolling closes the menu; auto-scroll during
    // playback must not.
    el.reader.addEventListener('wheel', closeAyahMenu, { passive: true });
    window.addEventListener('blur', closeAyahMenu);
    document.addEventListener('click', (event) => {
      const target = event.target;
      const inside = (selector) =>
        target && typeof target.closest === 'function' && Boolean(target.closest(selector));
      if (!el.ayahMenu.hidden && !inside('#ayahMenu')) closeAyahMenu();
      if (!el.rangePanel.hidden && !inside('#rangePanel') && !inside('#rangeBtn') && !inside('#ayahMenu')) {
        closeRangePanel();
      }
    });
  }

  function init() {
    if (!SURAHS.length || !RECITERS.length) {
      el.readerInner.innerHTML =
        '<div class="load-error">' +
        '<div class="big">۞</div>' +
        '<p>تعذّر تحميل بيانات التطبيق.<br>تأكد من وجود ملفي js/surahs.js و js/reciters.js.</p>' +
        '</div>';
      return;
    }

    readSettings();
    loadBookmarks();
    loadKhatma();
    buildSurahList();
    buildJuzList();
    buildReciters();
    applyTheme(state.theme, false);
    applyFont(false);
    applyMuted(false);
    applyCompact(state.compact, false);
    applyCCVisibility(false);
    updateTajweedUI();
    updateRepeatUI();
    updateSpeedUI();
    updateAutoUI();
    updatePlayButton();
    updatePipButton();
    updateInitialChrome();
    updateActiveSurahItem();
    applyHifz(state.hifz, false);
    updateSleepUI();
    updateRangeUI();
    initRecite();
    setSideTab('surahs');
    if (canSearchAyahs()) el.surahSearch.placeholder = 'ابحث في السور أو الآيات';
    bindEvents();
    if (DESKTOP) initDesktop();
    setupMediaSession();
    loadSurah(state.surah, { startAyah: state.ayah, autoplay: false });
  }

  function notifyKhatmaChanged() {
    try {
      if (window.quranAPI && window.quranAPI.syncKhatma) window.quranAPI.syncKhatma().catch(() => {});
    } catch (error) {
      /* ignore */
    }
  }

  window.quranKhatma = {
    status() {
      const doneCount = state.khatmaDone;
      const khatma = state.khatma;
      if (!khatma) {
        return { active: false, doneCount, total: TOTAL_AYAHS };
      }
      const stats = khatmaStats();
      const pos = fromGlobal(Math.max(1, khatma.position));
      const target = fromGlobal(Math.max(1, stats.target));
      const surahName = (number) => {
        const meta = getSurahMeta(number);
        return meta ? meta.name : 'سورة ' + number;
      };
      const fromText = `${surahName(pos.surah)} ${arNum(pos.ayah)}`;
      const targetText = `${surahName(target.surah)} ${arNum(target.ayah)}`;
      const completedToday = stats.doneToday >= stats.daily;
      return {
        active: true,
        doneCount,
        total: TOTAL_AYAHS,
        position: khatma.position,
        days: khatma.days,
        dayIndex: stats.dayIndex,
        daily: stats.daily,
        target: stats.target,
        doneToday: stats.doneToday,
        late: stats.late,
        percent: Math.min(1, khatma.position / TOTAL_AYAHS),
        todayPercent: stats.daily > 0 ? Math.min(1, stats.doneToday / stats.daily) : 0,
        fromText,
        targetText,
        completedToday,
        lines: [
          `الموضع الحالي: ${fromText} — تم قراءة ${arNum(khatma.position)} من ${arNum(TOTAL_AYAHS)} آية`,
          `ورد اليوم: ${arNum(stats.doneToday)} من ${arNum(stats.daily)} آية — لحد ${targetText}`,
          `اليوم ${arNum(stats.dayIndex)} من ${arNum(khatma.days)} يوم`,
        ],
        reminder: completedToday
          ? `خلصت ورد النهارده (${arNum(stats.doneToday)} آية). تقبّل الله! ورد بكرة يبدأ من ${targetText}.`
          : `وردك اليوم ${arNum(stats.daily)} آية — ابدأ من ${fromText} لحد ${targetText} (${arNum(stats.doneToday)}/${arNum(stats.daily)}).`,
      };
    },
    start(days, fromCurrent) {
      startKhatma(Number(days) || 30, Boolean(fromCurrent));
      return this.status();
    },
    openWird() {
      setSideTab('wird');
      if (typeof openSidebar === 'function' && window.matchMedia('(max-width: 900px)').matches) openSidebar();
      return true;
    },
  };

  init();
})();


