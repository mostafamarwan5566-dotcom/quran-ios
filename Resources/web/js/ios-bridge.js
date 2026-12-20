/* iOS bridge: gives the web UI the same `window.quranAPI` the Windows app's
   preload exposes, backed by the Swift host (webkit.messageHandlers.native)
   and by files served from the app bundle. */
(function () {
  'use strict';

  const handler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.native;
  const native = (cmd, args) =>
    handler ? handler.postMessage({ cmd, ...(args || {}) }) : Promise.reject(new Error('No native host'));

  // Native → web events.
  const listeners = new Map();
  const on = (name, callback) => {
    if (!listeners.has(name)) listeners.set(name, []);
    listeners.get(name).push(callback);
  };
  window.__native = {
    emit(name, payload) {
      for (const callback of listeners.get(name) || []) {
        try {
          callback(payload);
        } catch (error) {
          console.error(error);
        }
      }
    },
  };

  // Errors show up in the Xcode / device console.
  const report = (level, parts) => {
    try {
      native('log', { level, text: parts.map((part) => (part && part.stack) || String(part)).join(' ') }).catch(() => {});
    } catch (error) {
      /* ignore */
    }
  };
  const originalError = console.error.bind(console);
  console.error = (...parts) => {
    originalError(...parts);
    report('error', parts);
  };
  window.addEventListener('error', (event) => report('error', [event.message, event.filename, event.lineno]));
  window.addEventListener('unhandledrejection', (event) => report('error', ['unhandled', event.reason]));

  let TEXT = null;
  let PLAIN = null;
  let searchIndex = null;
  const loadJson = (url) => fetch(url).then((response) => response.json());
  const ready = Promise.all([
    loadJson('quran-data/quran-text.json').then((data) => (TEXT = data)),
    loadJson('quran-data/quran-search.json').then((data) => (PLAIN = data.surahs)),
  ]);
  const loadQuranText = () => TEXT;

  const pad3 = (value) => String(value).padStart(3, '0');
  const audioUrl = (folder, surah, ayah) =>
    new URL(`audio/${folder}/${pad3(surah)}${pad3(ayah)}.mp3`, document.baseURI).href;
  const ayahCount = (surah) => (TEXT && TEXT.surahs[surah - 1] ? TEXT.surahs[surah - 1].ayahs.length : 0);

  const b64ToFloat = (text) => {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const pcm = new Int16Array(bytes.buffer);
    const out = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i += 1) out[i] = pcm[i] / 32768;
    return out;
  };
  const floatToB64 = (audio) => {
    const pcm = new Int16Array(audio.length);
    for (let i = 0; i < audio.length; i += 1) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(audio[i] * 32767)));
    const bytes = new Uint8Array(pcm.buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  };

  const LOCK_KEY = 'quran.reader.ios.lockMode';
  const overlay = () => ({
    mode: 'off',
    position: 'top',
    align: 'center',
    fontSize: 30,
    opacity: 1,
    color: '#ffe066',
    lockMode: localStorage.getItem(LOCK_KEY) || 'caption',
    visible: false,
  });

  function normalizeArabic(value) {
    return String(value || '')
      .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^ء-ي\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // The Uthmani script spells some words differently from everyday writing
  // (الصلوٰة, يـٰٓأيها). Each ayah is matched against the plain (imla'i) text and
  // two readings of the Uthmani text, all with the spaces removed.
  function variantsOf(uthmani) {
    return [normalizeArabic(uthmani), normalizeArabic(String(uthmani).replace(/ٰ/g, 'ا'))];
  }

  function buildSearchIndex() {
    if (searchIndex) return searchIndex;
    const data = loadQuranText();
    let plain = null;
    plain = PLAIN;
    searchIndex = [];
    data.surahs.forEach((surah, s) => {
      surah.ayahs.forEach((ayah, a) => {
        const simple = plain && plain[s] && plain[s][a] ? normalizeArabic(plain[s][a]) : '';
        const keys = [simple, ...variantsOf(ayah.text)]
          .filter(Boolean)
          .map((key) => key.replace(/ /g, ''));
        // When both spellings have the same word count, word i of one is word i
        // of the other, so a hit on the plain word marks the Uthmani word.
        const plainWords = simple.split(' ');
        const words = ayah.text.split(' ');
        searchIndex.push({
          surah: surah.number,
          ayah: ayah.n,
          words,
          plainWords: plainWords.length === words.length ? plainWords : null,
          keys: [...new Set(keys)],
        });
      });
    });
    return searchIndex;
  }

  function searchQuran(query, limit = 150) {
    const words = normalizeArabic(query).split(' ').filter(Boolean);
    const phrase = words.join('');
    if (phrase.length < 2) return { total: 0, results: [] };
    const matches = [];
    for (const entry of buildSearchIndex()) {
      if (!words.every((word) => entry.keys.some((key) => key.includes(word)))) continue;
      const exact = entry.keys.some((key) => key.includes(phrase));
      matches.push({ entry, exact });
    }
    matches.sort((a, b) => Number(b.exact) - Number(a.exact));
    const results = matches.slice(0, limit).map(({ entry }) => ({
      surah: entry.surah,
      ayah: entry.ayah,
      words: entry.words.map((word, index) => {
        const forms = variantsOf(word);
        if (entry.plainWords) forms.push(entry.plainWords[index]);
        const hit = words.some((term) =>
          forms.some((form) => form === term || (term.length >= 3 && form.includes(term)))
        );
        return [word, hit];
      }),
    }));
    return { total: matches.length, results };
  }

  let micCallback = null;
  on('mic', (text) => {
    if (micCallback) micCallback(b64ToFloat(text));
  });

  window.quranAPI = {
    isDesktop: true,
    isIOS: true,
    getSurah: async (number) => {
      await ready;
      const surah = TEXT.surahs[Number(number) - 1];
      if (!surah) throw new Error('Surah not found');
      return surah;
    },
    getPlainSurah: async (number) => {
      await ready;
      return { ayahs: PLAIN[Number(number) - 1] || [], basmala: TEXT.basmala.text };
    },
    searchQuran: async (query) => {
      await ready;
      return searchQuran(query);
    },
    getAudioSource: async ({ folder, surah, ayah }) => {
      const info = await native('audioHas', { folder, name: `${pad3(surah)}${pad3(ayah)}.mp3` }).catch(() => null);
      const offline = Boolean(info && info.cached);
      return { url: audioUrl(folder, surah, ayah), offline, source: offline ? 'download' : 'online' };
    },
    getAudioData: async ({ folder, surah, ayah }) => {
      const response = await fetch(audioUrl(folder, surah, ayah));
      if (!response.ok) throw new Error('Audio unavailable');
      const data = await response.arrayBuffer();
      return { data, offline: response.headers.get('X-Offline') === '1' };
    },
    getAudioStatus: async ({ folder, surah }) => {
      await ready;
      return native('audioStatus', { folder, surah, count: ayahCount(surah) });
    },
    bgPlay: (payload) => native('bgPlay', payload || {}),
    bgStop: () => native('bgStop'),
    bgPause: () => native('bgPause'),
    bgResume: () => native('bgResume'),
    bgSeek: (time) => native('bgSeek', { time }),
    bgNext: () => native('bgNext'),
    bgPrev: () => native('bgPrev'),
    bgSetRate: (rate) => native('bgSetRate', { rate }),
    bgMute: (muted) => native('bgMute', { muted: Boolean(muted) }),
    bgState: () => native('bgState'),
    bgSetSleep: (seconds) => native('bgSetSleep', { seconds }),
    onBackgroundProgress: (callback) => on('bg:progress', callback),
    downloadSurah: async ({ folder, surah }) => {
      await ready;
      return native('downloadSurah', { folder, surah, count: ayahCount(surah) });
    },
    onDownloadProgress: (callback) => on('download:progress', callback),
    onDownloadDone: (callback) => on('download:done', callback),
    getTafsir: (surah) => native('tafsir', { surah }),
    copyText: (text) => native('copy', { text }),
    openAdhkar: () => native('openAdhkar'),
    openMore: () => native('openMore'),
    syncKhatma: () => native('syncKhatma', (window.quranKhatma && typeof window.quranKhatma.status === 'function') ? window.quranKhatma.status() : {}),
    getKhatma: () => Promise.resolve(window.quranKhatma && typeof window.quranKhatma.status === 'function' ? window.quranKhatma.status() : { active: false }),
    startKhatma: (days, fromCurrent) => Promise.resolve(window.quranKhatma && typeof window.quranKhatma.start === 'function' ? window.quranKhatma.start(days, fromCurrent) : { active: false }),
    openWird: () => Promise.resolve(window.quranKhatma && typeof window.quranKhatma.openWird === 'function' ? window.quranKhatma.openWird() : false),
    onSystemLock: (callback) => on('system:lock', callback),

    // The floating caption window doesn't exist on iOS; only the lock-screen
    // choice of those settings is kept.
    sendCaption: () => {},
    sendProgress: () => {},
    onCommand: () => {},
    onOverlayState: () => {},
    toggleOverlay: async () => overlay(),
    getOverlayState: async () => overlay(),
    getOverlaySettings: async () => overlay(),
    setOverlaySettings: async (settings) => {
      if (settings && settings.lockMode) localStorage.setItem(LOCK_KEY, settings.lockMode);
      return overlay();
    },

    // Recitation (تسميع).
    asrStart: () => native('asrStart'),
    asrTranscribe: (audio) => native('asrTranscribe', { audio: floatToB64(audio) }),
    asrStop: () => native('asrStop').catch(() => {}),
    micStart: async (callback) => {
      micCallback = callback;
      const result = await native('micStart');
      if (!result || !result.ok) {
        micCallback = null;
        const error = new Error((result && result.error) || 'mic');
        error.name = result && result.error === 'denied' ? 'NotAllowedError' : 'NotFoundError';
        throw error;
      }
    },
    micStop: () => {
      micCallback = null;
      return native('micStop').catch(() => {});
    },
  };

  // Touch screens have no right click: a long press on an ayah opens its menu.
  let pressTimer = null;
  let pressAt = null;
  const cancelPress = () => {
    clearTimeout(pressTimer);
    pressTimer = null;
  };
  document.addEventListener(
    'touchstart',
    (event) => {
      cancelPress();
      const target = event.target && event.target.closest ? event.target.closest('.ayah') : null;
      if (!target || event.touches.length !== 1) return;
      const touch = event.touches[0];
      pressAt = { x: touch.clientX, y: touch.clientY };
      pressTimer = setTimeout(() => {
        pressTimer = null;
        window.__longPressAt = Date.now();
        target.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: pressAt.x, clientY: pressAt.y })
        );
      }, 480);
    },
    { passive: true }
  );
  document.addEventListener(
    'touchmove',
    (event) => {
      const touch = event.touches[0];
      if (pressAt && touch && Math.hypot(touch.clientX - pressAt.x, touch.clientY - pressAt.y) > 10) cancelPress();
    },
    { passive: true }
  );
  document.addEventListener('touchend', cancelPress, { passive: true });
  document.addEventListener('touchcancel', cancelPress, { passive: true });
  // The tap that ends a long press must not also play the ayah or close the menu.
  document.addEventListener(
    'click',
    (event) => {
      if (window.__longPressAt && Date.now() - window.__longPressAt < 700) {
        event.stopPropagation();
        event.preventDefault();
      }
    },
    true
  );

  const style = document.createElement('style');
  style.textContent = [
    '#ovSettingsBtn, #pipBtn, #compactBtn { display: none !important; }',
    '.mushaf, .rc-body { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }',
    'html, body { overscroll-behavior: none; -webkit-text-size-adjust: 100%; }',
    'button, .ayah { touch-action: manipulation; }',
    '.rc-mics { display: none !important; }',
  ].join('\n');
  document.head.append(style);
  document.documentElement.classList.add('ios');
  setTimeout(() => {
    if (window.quranAPI && window.quranAPI.syncKhatma) {
      try { window.quranAPI.syncKhatma().catch(() => {}); } catch (error) { /* ignore */ }
    }
  }, 1200);
})();
