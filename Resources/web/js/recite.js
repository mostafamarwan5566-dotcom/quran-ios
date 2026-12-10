/* Recitation mode (التسميع): the page starts empty, the user recites from
   memory into the microphone, and each word appears as it is said — green
   when right, red when wrong or skipped. Depends on ReciteCore for matching
   and on the desktop bridge (window.quranAPI) for speech recognition. */
(function () {
  'use strict';

  const Core = window.ReciteCore;
  const SAMPLE_RATE = 16000;
  const CHUNK = 1600; // 100 ms
  const PAUSE = 0.7 * SAMPLE_RATE; // silence that ends a phrase
  const PASS_EVERY = 0.6 * SAMPLE_RATE;
  const WINDOW = 22 * SAMPLE_RATE; // the model takes at most 30 s
  const HOLD = 12 * SAMPLE_RATE; // unmatched speech is dropped after this long
  const CONTEXT = 8 * SAMPLE_RATE;
  const LOG_KEY = 'quran.reader.recite.v1';
  const MAX_SESSIONS = 30;
  const RECORD_MAX = 15 * 60 * 10; // 15 minutes of 100 ms blocks
  const MARKS = /^.[ً-ٰٟۖ-ۭـ]*/;

  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  function create(host) {
    const api = window.quranAPI;
    const page = document.getElementById('recitePage');
    const results = document.getElementById('reciteResults');
    const side = document.getElementById('reciteSide');
    if (!Core || !api || !api.asrTranscribe || !page) return null;

    const ui = {};
    const S = {
      active: false,
      phase: 'idle', // loading | listening | stopped | playing
      resume: 'listening',
      mode: 'stop',
      units: [],
      status: [],
      heard: [],
      hinted: new Set(),
      provisional: new Set(),
      mistakes: new Map(),
      p: 0,
      hintLevel: 0,
      hints: 0,
      lastSurah: 0,
      loadingNext: false,
      startedAt: 0,
      from: null,
      spans: [],
      painted: 0,
      ayahEls: new Map(),
      token: 0,
    };
    const A = {
      stream: null,
      ctx: null,
      source: null,
      capture: null,
      chunks: [],
      base: 0, // absolute sample index of chunks[0]
      total: 0,
      segStart: 0,
      segPointer: 0,
      ctxStart: 0, // the phrase before the current one rides along as context
      ctxPointer: 0,
      doneSpeech: 0,
      pending: false,
      lastSpeech: -1,
      lastPass: 0,
      noise: 0.003,
      busy: false,
      awaitQuiet: false,
      level: 0,
      record: [], // whole session, kept for the diagnostic recording
      trace: [],
    };
    let log = { mode: 'stop', sessions: [], weak: {} };
    let player = null;

    /* ------------------------------ التخزين ------------------------------ */

    function loadLog() {
      try {
        const saved = JSON.parse(localStorage.getItem(LOG_KEY) || '{}');
        log = {
          mode: saved.mode === 'skip' ? 'skip' : 'stop',
          mic: typeof saved.mic === 'string' ? saved.mic : '',
          strict: Boolean(saved.strict),
          sessions: Array.isArray(saved.sessions) ? saved.sessions : [],
          weak: saved.weak && typeof saved.weak === 'object' ? saved.weak : {},
        };
      } catch (error) {
        log = { mode: 'stop', mic: '', sessions: [], weak: {} };
      }
      S.mode = log.mode;
    }

    function saveLog() {
      try {
        localStorage.setItem(LOG_KEY, JSON.stringify(log));
      } catch (error) {
        /* storage full or blocked */
      }
    }

    /* ------------------------------ الواجهة ------------------------------ */

    function build() {
      const bar = node('div', 'rc-bar');
      const where = node('div', 'rc-where');
      ui.title = node('b', '', 'التسميع');
      ui.place = node('span', '', '');
      where.append(ui.title, ui.place);

      const state = node('div', 'rc-state');
      ui.mic = node('i', 'rc-mic');
      ui.status = node('span', '', '');
      state.append(ui.mic, ui.status);

      const modes = node('div', 'rc-modes');
      modes.setAttribute('role', 'group');
      modes.setAttribute('aria-label', 'عند الغلط');
      ui.modeStop = node('button', '', 'وقّفني عند الغلط');
      ui.modeSkip = node('button', '', 'عدّيها وعلّمها');
      ui.modeStop.type = 'button';
      ui.modeSkip.type = 'button';
      ui.strict = node('button', 'rc-strict', 'تدقيق الحروف');
      ui.strict.type = 'button';
      ui.strict.title =
        'مقفول: بيسامح في حرف واحد جوه الكلمة الطويلة عشان أخطاء السمع. مفتوح: أي حرف مختلف يتحسب غلطة (أدق، بس ممكن يحسب عليك كلمة صح لو الصوت مش واضح).';
      ui.strict.addEventListener('click', () => setStrict(!log.strict));
      ui.modeStop.title = 'يقف عند الكلمة الغلط لحد ما تقولها صح';
      ui.modeSkip.title = 'يكمل معاك ويعلّم الغلط بالأحمر، وتراجعه في الآخر';
      modes.append(ui.modeStop, ui.modeSkip);

      const actions = node('div', 'rc-actions');
      ui.hint = node('button', 'btn', 'لمّحلي');
      ui.listen = node('button', 'btn', 'اسمع الآية');
      ui.skip = node('button', 'btn', 'كمّل');
      ui.end = node('button', 'btn primary', 'إنهاء');
      for (const button of [ui.hint, ui.listen, ui.skip, ui.end]) button.type = 'button';
      ui.hint.title = 'يظهر أول حرف من الكلمة الجاية، والضغطة التانية تظهرها كلها (H)';
      ui.listen.title = 'يشغّل الآية بصوت القارئ (L)';
      ui.skip.title = 'سيب الكلمة دي متعلّمة غلط وكمّل (Enter)';
      actions.append(ui.hint, ui.listen, ui.skip, ui.end);

      ui.micSelect = node('select', 'rc-mics');
      ui.micSelect.title = 'الميكروفون المستخدم في التسميع';
      ui.micSelect.setAttribute('aria-label', 'الميكروفون');
      ui.micSelect.addEventListener('change', changeMic);
      state.append(ui.micSelect);

      bar.append(where, state, modes, ui.strict, actions);

      ui.note = node('div', 'rc-note');
      ui.note.hidden = true;
      ui.scroll = node('div', 'rc-scroll');
      ui.body = node('div', 'rc-body mushaf');
      ui.body.dir = 'rtl';
      ui.scroll.append(ui.body);
      page.replaceChildren(bar, ui.note, ui.scroll);

      ui.modeStop.addEventListener('click', () => setMode('stop'));
      ui.modeSkip.addEventListener('click', () => setMode('skip'));
      ui.hint.addEventListener('click', hint);
      ui.listen.addEventListener('click', () => listen());
      ui.skip.addEventListener('click', skipWord);
      ui.end.addEventListener('click', () => finish());
    }

    function setMode(mode) {
      S.mode = mode === 'skip' ? 'skip' : 'stop';
      log.mode = S.mode;
      saveLog();
      ui.modeStop.classList.toggle('active', S.mode === 'stop');
      ui.modeSkip.classList.toggle('active', S.mode === 'skip');
      ui.modeStop.setAttribute('aria-pressed', String(S.mode === 'stop'));
      ui.modeSkip.setAttribute('aria-pressed', String(S.mode === 'skip'));
      // Leaving "stop" while halted on a word: carry on past it.
      if (S.mode === 'skip' && S.phase === 'stopped') skipWord();
    }

    function setStrict(on) {
      log.strict = Boolean(on);
      saveLog();
      ui.strict.classList.toggle('active', log.strict);
      ui.strict.setAttribute('aria-pressed', String(log.strict));
    }

    function setPhase(phase) {
      S.phase = phase;
      page.dataset.phase = phase;
      ui.skip.hidden = phase !== 'stopped';
      const busy = phase === 'loading';
      ui.hint.disabled = busy || phase === 'playing';
      ui.listen.disabled = busy;
      ui.listen.textContent = phase === 'playing' ? 'إيقاف السماع' : 'اسمع الآية';
      const text = {
        loading: 'جارٍ تجهيز الميكروفون والتعرف على الصوت…',
        listening: 'سامعك — اقرأ',
        stopped: 'غلطة — قولها تاني صح',
        playing: 'اسمع الآية…',
      }[phase];
      ui.status.textContent = text || '';
      if (phase !== 'stopped') showNote('');
    }

    function showNote(text) {
      ui.note.textContent = text;
      ui.note.hidden = !text;
    }

    function currentUnit() {
      let index = Math.min(S.p, S.units.length - 1);
      while (index < S.units.length - 1 && S.units[index].optional) index += 1;
      return S.units[index] || null;
    }

    function updatePlace() {
      const unit = currentUnit();
      if (!unit) return;
      const meta = host.getSurahMeta(unit.surah);
      ui.place.textContent = `سورة ${meta ? meta.name : ''} • الآية ${host.arNum(Math.max(1, unit.ayah))}`;
    }

    function firstLetter(word) {
      const match = MARKS.exec(word);
      return match ? match[0] : word.slice(0, 1);
    }

    function ayahElement(unit) {
      const key = `${unit.surah}:${unit.ayah}`;
      let element = S.ayahEls.get(key);
      if (element) return element;
      if (unit.surah !== S.headSurah) {
        S.headSurah = unit.surah;
        const meta = host.getSurahMeta(unit.surah);
        const head = node('div', 'rc-surah');
        head.append(node('span', '', '۞'), node('b', '', `سورة ${meta ? meta.name : ''}`));
        ui.body.append(head);
      }
      element = node('span', 'rc-ayah');
      element.dataset.ayah = String(unit.ayah);
      ui.body.append(element, document.createTextNode(' '));
      S.ayahEls.set(key, element);
      return element;
    }

    // Makes sure every word up to `index` has its (possibly still empty) span.
    function ensureSpans(index) {
      for (let i = S.painted; i <= index && i < S.units.length; i += 1) {
        const unit = S.units[i];
        if (unit.optional && unit.kind !== 'letters') {
          S.spans[i] = null;
          continue;
        }
        const span = node('span', 'rc-w');
        const parent = ayahElement(unit);
        parent.append(span, document.createTextNode(' '));
        if (unit.last) parent.append(node('span', 'am rc-num', `﴿${host.arNum(unit.ayah)}﴾`));
        S.spans[i] = span;
      }
      S.painted = Math.max(S.painted, Math.min(index + 1, S.units.length));
    }

    function paint(index) {
      if (index < 0 || index >= S.units.length) return;
      ensureSpans(index);
      const span = S.spans[index];
      if (!span) return;
      const unit = S.units[index];
      const status = S.status[index] || '';
      const stoppedHere = S.phase === 'stopped' && index === S.p;
      let text = '';
      let cls = 'rc-w';
      if (stoppedHere) {
        cls += ' rc-stop';
        text = S.hintLevel >= 2 ? unit.text : S.hintLevel === 1 ? `${firstLetter(unit.text)}…` : '؟';
      } else if (status) {
        cls += ` rc-${status}`;
        text = unit.text;
      } else if (S.provisional.has(index)) {
        cls += ' rc-soft';
        text = unit.text;
      } else if (index === S.p && S.hintLevel) {
        cls += ' rc-ghost';
        text = S.hintLevel >= 2 ? unit.text : `${firstLetter(unit.text)}…`;
      } else if (index === S.p) {
        cls += ' rc-caret';
      }
      span.className = cls;
      span.textContent = text;
      const mistake = S.mistakes.get(index);
      span.title = mistake && mistake.heard ? `قلت: ${mistake.heard}` : '';
      if (unit.last) {
        const number = span.parentNode.querySelector('.rc-num');
        if (number) number.hidden = !status;
      }
    }

    function repaint(from, to) {
      for (let i = Math.max(0, from); i <= to && i < S.units.length; i += 1) paint(i);
    }

    function follow() {
      const span = S.spans[Math.min(S.p, S.spans.length - 1)] || S.spans[S.p - 1];
      if (span && typeof span.scrollIntoView === 'function') span.scrollIntoView({ block: 'nearest' });
    }

    /* --------------------------- بيانات السور --------------------------- */

    async function loadUnits(surah, options) {
      const [text, plain] = await Promise.all([host.fetchSurahText(surah), api.getPlainSurah(surah)]);
      return Core.buildSurahUnits(surah, text.ayahs, plain.ayahs, { basmala: plain.basmala, ...options });
    }

    function extendIfNeeded() {
      if (S.loadingNext || S.lastSurah >= 114 || S.units.length - S.p > 80) return;
      S.loadingNext = true;
      const token = S.token;
      const next = S.lastSurah + 1;
      loadUnits(next, {})
        .then((units) => {
          if (token !== S.token) return;
          S.units.push(...units);
          S.lastSurah = next;
        })
        .catch(() => {})
        .finally(() => {
          if (token === S.token) S.loadingNext = false;
        });
    }

    /* ---------------------------- الميكروفون ---------------------------- */

    async function startMic() {
      // iOS host: the web microphone when WebKit offers it, else the app's own.
      A.native = false;
      if (api.micStart && !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
        await api.micStart(onChunk);
        A.native = true;
        ui.micSelect.hidden = true;
        return;
      }
      try {
        await startWebMic();
      } catch (error) {
        if (!api.micStart || error.name === 'NotAllowedError') throw error;
        stopMic();
        await api.micStart(onChunk);
        A.native = true;
        ui.micSelect.hidden = true;
      }
    }

    async function startWebMic() {
      // Raw microphone: the browser's noise suppression and echo cancelling
      // strip the high frequencies that tell ل/د/م/ن and س/ص apart, and the
      // speech model then mishears clean recitation.
      const audio = { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      if (log.mic) audio.deviceId = { ideal: log.mic };
      A.stream = await navigator.mediaDevices.getUserMedia({ audio });
      fillMics();
      A.ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      await A.ctx.audioWorklet.addModule('js/recite-worklet.js');
      A.source = A.ctx.createMediaStreamSource(A.stream);
      A.capture = new AudioWorkletNode(A.ctx, 'recite-capture');
      A.capture.port.onmessage = (event) => onChunk(event.data);
      // The graph only runs when it reaches the output; keep it silent.
      const mute = A.ctx.createGain();
      mute.gain.value = 0;
      A.source.connect(A.capture).connect(mute).connect(A.ctx.destination);
    }

    async function fillMics() {
      try {
        const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
          (device) => device.kind === 'audioinput' && device.deviceId !== 'communications'
        );
        const track = A.stream && A.stream.getAudioTracks()[0];
        const current = track ? track.getSettings().deviceId : '';
        ui.micSelect.replaceChildren(
          ...devices.map((device) => {
            const option = node('option', '', device.label.replace(/^Default - /, 'الافتراضي: ') || 'ميكروفون');
            option.value = device.deviceId;
            option.selected = log.mic ? device.deviceId === log.mic : device.deviceId === current;
            return option;
          })
        );
        ui.micSelect.hidden = devices.length < 2;
      } catch (error) {
        ui.micSelect.hidden = true;
      }
    }

    async function changeMic() {
      log.mic = ui.micSelect.value === 'default' ? '' : ui.micSelect.value;
      saveLog();
      if (!S.active || S.phase === 'loading') return;
      const resume = S.phase === 'playing' ? S.resume : S.phase;
      stopListening();
      const keep = { record: A.record, trace: A.trace };
      stopMic();
      try {
        await startMic();
      } catch (error) {
        host.showToast('تعذر فتح الميكروفون ده.');
        log.mic = '';
        saveLog();
        try {
          await startMic();
        } catch (again) {
          abort();
          return;
        }
      }
      Object.assign(A, keep);
      resetSegment(false);
      setPhase(resume);
    }

    function stopMic() {
      if (A.native && api.micStop) api.micStop();
      A.native = false;
      if (A.capture) A.capture.port.onmessage = null;
      if (A.stream) for (const track of A.stream.getTracks()) track.stop();
      if (A.ctx) A.ctx.close().catch(() => {});
      A.stream = null;
      A.ctx = null;
      A.source = null;
      A.capture = null;
      A.chunks = [];
      A.base = 0;
      A.total = 0;
      A.busy = false;
    }

    function resetSegment(awaitQuiet) {
      S.token += 1;
      A.segStart = A.total;
      A.segPointer = S.p;
      A.ctxStart = A.total;
      A.ctxPointer = S.p;
      A.doneSpeech = A.total;
      A.pending = false;
      A.lastSpeech = -1;
      A.lastPass = A.total;
      A.awaitQuiet = Boolean(awaitQuiet);
      A.busy = false;
      S.provisional.clear();
    }

    function slice(from, to) {
      const out = new Float32Array(Math.max(0, to - from));
      for (let i = 0; i < A.chunks.length; i += 1) {
        const start = A.base + i * CHUNK;
        const end = start + CHUNK;
        if (end <= from || start >= to) continue;
        const a = Math.max(from, start);
        const b = Math.min(to, end);
        out.set(A.chunks[i].subarray(a - start, b - start), a - from);
      }
      return out;
    }

    function onChunk(data) {
      if (!S.active) return;
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      A.level = Math.max(rms, A.level * 0.7);
      ui.mic.style.setProperty('--level', String(Math.min(1, A.level * 12)));

      A.chunks.push(data);
      A.total += data.length;
      if (A.record.length < RECORD_MAX) A.record.push(data);
      // Nothing before the current phrase is ever needed again.
      while (A.chunks.length && A.base + CHUNK <= Math.min(A.ctxStart, A.total - WINDOW) - CHUNK) {
        A.chunks.shift();
        A.base += CHUNK;
      }

      // Slow-moving noise floor; speech is anything well above it.
      if (rms < A.noise) A.noise = A.noise * 0.7 + rms * 0.3;
      else A.noise += (Math.min(rms, A.noise * 4) - A.noise) * 0.01;
      const speech = rms > Math.max(0.006, A.noise * 3);
      ui.mic.classList.toggle('on', speech);

      if (S.phase !== 'listening' && S.phase !== 'stopped') {
        A.segStart = A.total;
        A.ctxStart = A.total;
        A.doneSpeech = A.total;
        A.pending = false;
        A.lastSpeech = -1;
        return;
      }
      if (A.awaitQuiet) {
        if (speech) A.lastSpeech = A.total;
        if (A.lastSpeech < 0 || A.total - A.lastSpeech >= 0.4 * SAMPLE_RATE) {
          A.awaitQuiet = false;
          A.segStart = A.total;
          A.ctxStart = A.total;
          A.doneSpeech = A.total;
          A.lastSpeech = -1;
        }
        return;
      }
      if (speech) A.lastSpeech = A.total;
      if (A.lastSpeech <= A.doneSpeech) {
        // Nothing new said. With no words waiting for more context, keep a
        // little lead-in so the next first sound isn't clipped.
        if (!A.pending) {
          const lead = A.total - 0.3 * SAMPLE_RATE;
          if (A.ctxStart === A.segStart) A.ctxStart = Math.max(A.ctxStart, lead);
          A.segStart = Math.max(A.segStart, lead);
        }
        return;
      }
      if (A.busy) return;
      const silence = A.total - A.lastSpeech;
      if (silence >= PAUSE) runPass(true);
      else if (A.total - A.lastPass >= PASS_EVERY && A.total - A.segStart >= SAMPLE_RATE) runPass(false);
    }

    async function runPass(final) {
      const to = final ? Math.min(A.total, A.lastSpeech + 0.3 * SAMPLE_RATE) : A.total;
      const from = Math.max(A.ctxStart, to - WINDOW);
      const audio = slice(from, to);
      const token = S.token;
      A.busy = true;
      A.lastPass = A.total;
      let result = null;
      try {
        result = await api.asrTranscribe(audio);
      } catch (error) {
        result = null;
      }
      if (token !== S.token || !S.active) return;
      A.busy = false;
      const before = S.p;
      const phase = S.phase;
      if (result && result.text) handle(result, final);
      A.trace.push({
        from: +(from / SAMPLE_RATE).toFixed(2),
        to: +(to / SAMPLE_RATE).toFixed(2),
        final,
        mode: S.mode,
        strict: Boolean(log.strict),
        heard: result ? result.text : null,
        confidence: result ? +result.avgLogprob.toFixed(3) : null,
        ms: result ? result.ms : null,
        expected: S.units.slice(before, before + 10).map((unit) => unit.text).join(' '),
        pointer: [before, S.p],
        phase: [phase, S.phase],
        noise: +A.noise.toFixed(4),
      });
      if (final && token === S.token) {
        A.doneSpeech = Math.max(A.doneSpeech, to);
        // A phrase that moved the recitation on is finished: the next one
        // starts after it and keeps it as context, because a word or two on
        // their own are easy to mishear. A phrase that matched nothing stays
        // in the buffer so whatever is said next is heard together with it.
        if (S.p > before || to - A.segStart > HOLD) {
          A.ctxStart = Math.max(A.segStart, to - CONTEXT);
          A.ctxPointer = A.segPointer;
          A.segStart = to;
          A.segPointer = S.p;
          A.pending = false;
        } else {
          A.pending = true;
        }
        S.provisional.clear();
      }
    }

    /* --------------------------- تفسير ما سُمع --------------------------- */

    function ayahStart(index) {
      let i = Math.min(index, S.units.length - 1);
      const unit = S.units[i];
      while (i > 0 && S.units[i - 1].surah === unit.surah && S.units[i - 1].ayah === unit.ayah) i -= 1;
      return i;
    }

    function recordMistake(index, type, heard) {
      const unit = S.units[index];
      const known = S.mistakes.get(index);
      if (known) {
        if (heard) known.heard = heard;
        known.tries += 1;
        return;
      }
      S.mistakes.set(index, {
        surah: unit.surah,
        ayah: unit.ayah,
        word: unit.word,
        text: unit.text,
        heard: heard || '',
        type,
        fixed: false,
        tries: 1,
      });
    }

    function stopAt(index, type, heard) {
      recordMistake(index, type, heard);
      S.status[index] = '';
      S.p = index;
      S.hintLevel = 0;
      setPhase('stopped');
      showNote(
        type === 'missed'
          ? 'فيه كلمة اتنسيت هنا. قول من عندها تاني، أو اسمع الآية، أو اضغط «كمّل».'
          : `الكلمة دي مش مظبوطة${heard ? ` (سمعت: ${heard})` : ''}. قولها تاني صح، أو اسمع الآية، أو اضغط «كمّل».`
      );
      beep();
      resetSegment(true);
      repaint(index - 1, index + 1);
      updatePlace();
      follow();
    }

    function settle(index, heard) {
      const mistake = S.mistakes.get(index);
      if (mistake) {
        mistake.fixed = true;
        S.status[index] = 'fixed';
      } else {
        S.status[index] = S.hinted.has(index) ? 'hint' : 'ok';
      }
      S.heard[index] = heard;
    }

    function handle(result, final) {
      const words = result.text.split(/\s+/).filter(Boolean);
      if (!words.length) return;
      const stopped = S.phase === 'stopped';
      // How far back the reciter may have restarted: the context phrase, or
      // the beginning of this ayah (people often retake an ayah from the top).
      const back = Math.min(120, S.p - Math.min(ayahStart(S.p), stopped ? S.p : A.ctxPointer) + 8);
      const before = S.p;
      const strict = log.strict;
      let aligned = Core.align(S.units, S.p, words, { back, strict });
      const forward = Core.forwardMatches(aligned, S.p);
      const repeating = aligned.ops.some((op) => op.type === 'match' && op.unit < S.p);

      // Nothing fits here — or, when mistakes are only being marked, too much
      // doesn't fit: did the reciter jump ahead (or back)?
      const lost = !forward && !repeating && words.length >= 3;
      const bad = aligned.ops.filter(
        (op) => op.unit >= S.p && (op.type === 'sub' || op.type === 'del') && !S.units[op.unit].optional
      ).length;
      if (lost || (final && S.mode === 'skip' && bad >= 2 && words.length >= 4)) {
        const wide = Core.align(S.units, S.p, words, { back: 150, ahead: 400 });
        const hits = wide.ops.filter((op) => op.type === 'match');
        const found = hits.length >= 3 && hits.length >= words.length * 0.6;
        if (found && (lost || (hits.length >= forward + 2 && hits[0].unit > S.p))) {
          const target = hits[0].unit;
          if (target > S.p) {
            let first = S.p;
            while (first < target && S.units[first].optional) first += 1;
            if (first < target) {
              if (S.mode === 'stop') {
                if (final || hits.length >= 5) stopAt(first, 'missed', '');
                return;
              }
              for (let i = first; i < target; i += 1) {
                if (S.units[i].optional) continue;
                recordMistake(i, 'missed', '');
                S.status[i] = 'missed';
              }
            }
            S.p = target;
            aligned = Core.align(S.units, S.p, words, { back: 0, strict });
          } else {
            if (final) showNote('رجعت لآيات اتسمّعت قبل كده — كمّل من مكان ما وقفت.');
            return;
          }
        } else if (lost) {
          // Heard something that fits nowhere. That is as likely the model
          // mishearing a short fragment as a real slip, so no mistake is
          // recorded; the audio stays and is heard again with what follows.
          if (final && stopped) flash();
          return;
        }
      }

      // While the reciter is still mid-phrase the model keeps revising what
      // it heard, so a mistake is only believed at a pause, or once plenty of
      // correct words have followed it.
      const outcome = Core.interpret(S.units, S.p, aligned, { final, settle: 6 });
      let halted = false;
      for (const commit of outcome.commits) {
        const unit = S.units[commit.unit];
        if (commit.status === 'ok') {
          settle(commit.unit, commit.heard);
          S.p = Math.max(S.p, commit.unit + 1);
          if (stopped && S.phase === 'stopped') setPhase('listening');
          continue;
        }
        if (unit.optional) continue;
        if (S.mode === 'stop') {
          stopAt(commit.unit, commit.status, commit.heard);
          halted = true;
          break;
        }
        recordMistake(commit.unit, commit.status, commit.heard);
        S.status[commit.unit] = commit.status;
        S.p = Math.max(S.p, commit.unit + 1);
      }
      if (halted) return;
      if (stopped && S.phase === 'stopped' && final) flash();

      // Saying an earlier wrong word again, correctly, repairs it.
      for (const index of outcome.repeats) {
        const mistake = S.mistakes.get(index);
        if (mistake && !mistake.fixed && S.status[index] !== 'fixed') {
          mistake.fixed = true;
          S.status[index] = 'fixed';
          paint(index);
        }
      }

      const soft = new Set(outcome.provisional.filter((index) => index >= S.p));
      const touched = new Set([...S.provisional, ...soft]);
      S.provisional = soft;
      if (S.p !== before) S.hintLevel = 0;
      for (let i = before; i < S.p; i += 1) {
        if (S.units[i].kind === 'letters' && !S.status[i]) S.status[i] = 'ok';
      }
      repaint(before - 1, S.p);
      for (const index of touched) paint(index);
      updatePlace();
      follow();
      extendIfNeeded();
      if (S.p >= S.units.length && S.lastSurah >= 114) finish();
    }

    function flash() {
      const span = S.spans[S.p];
      if (!span) return;
      span.classList.remove('rc-shake');
      void span.offsetWidth;
      span.classList.add('rc-shake');
    }

    function beep() {
      try {
        const ctx = A.ctx;
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 330;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      } catch (error) {
        /* sound is optional */
      }
    }

    /* ------------------------------ الأزرار ------------------------------ */

    function hint() {
      if (!S.active || (S.phase !== 'listening' && S.phase !== 'stopped')) return;
      while (S.p < S.units.length - 1 && S.units[S.p].optional) S.p += 1;
      if (S.hintLevel >= 2) return;
      S.hintLevel += 1;
      if (!S.hinted.has(S.p)) {
        S.hinted.add(S.p);
        S.hints += 1;
      }
      paint(S.p);
      follow();
    }

    function skipWord() {
      if (S.phase !== 'stopped') return;
      const index = S.p;
      const mistake = S.mistakes.get(index);
      S.status[index] = mistake ? mistake.type : 'wrong';
      S.p = index + 1;
      S.hintLevel = 0;
      setPhase('listening');
      resetSegment(false);
      repaint(index, S.p);
      updatePlace();
      extendIfNeeded();
    }

    function stopListening() {
      if (!player) return;
      player.pause();
      player = null;
      if (S.active && S.phase === 'playing') {
        setPhase(S.resume);
        if (S.resume === 'stopped') showNote('قول الكلمة صح وكمّل، أو اضغط «كمّل».');
        resetSegment(true);
        paint(S.p);
      }
    }

    async function listen(target) {
      if (player) {
        stopListening();
        if (!target) return;
      }
      const unit = target || currentUnit();
      if (!unit) return;
      const inSession = S.active && (S.phase === 'listening' || S.phase === 'stopped');
      if (inSession) {
        S.resume = S.phase;
        setPhase('playing');
      }
      try {
        const info = await host.resolveAudioSourceFor(unit.surah, Math.max(1, unit.ayah));
        const audio = new Audio(info.url);
        player = audio;
        audio.addEventListener('ended', () => {
          if (player === audio) stopListening();
        });
        audio.addEventListener('error', () => {
          if (player !== audio) return;
          stopListening();
          host.showToast('تعذر تشغيل الآية — اتأكد من النت أو حمّل السورة.');
        });
        await audio.play();
      } catch (error) {
        stopListening();
      }
    }

    /* --------------------------- البداية والنهاية --------------------------- */

    async function start(surah, ayah) {
      if (S.active) await finish({ silent: true });
      closeResults();
      host.pausePlayback();
      S.active = true;
      S.token += 1;
      const token = S.token;
      S.units = [];
      S.status = [];
      S.heard = [];
      S.spans = [];
      S.painted = 0;
      S.ayahEls = new Map();
      S.headSurah = 0;
      S.hinted = new Set();
      S.provisional = new Set();
      S.mistakes = new Map();
      S.hints = 0;
      S.hintLevel = 0;
      S.p = 0;
      S.loadingNext = false;
      S.from = { surah, ayah };
      S.lastSurah = surah;
      ui.body.replaceChildren();
      setMode(S.mode);
      setPhase('loading');
      ui.place.textContent = '';
      page.hidden = false;
      host.onActive(true);

      try {
        const [units] = await Promise.all([
          loadUnits(surah, { istiadha: true, fromAyah: ayah }),
          api.asrStart(),
          startMic(),
        ]);
        if (token !== S.token) return;
        S.units = units;
      } catch (error) {
        if (token !== S.token) return;
        const name = error && error.name;
        const message =
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'التطبيق مش مسموح له يستخدم الميكروفون. افتح إعدادات ويندوز ← الخصوصية ← الميكروفون، وفعّل «السماح لتطبيقات سطح المكتب».'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'مفيش ميكروفون متوصّل بالجهاز.'
              : 'تعذر بدء التسميع — جرّب تاني.';
        abort();
        host.showToast(message, [], 9000);
        return;
      }
      S.startedAt = Date.now();
      resetSegment(false);
      setPhase('listening');
      ensureSpans(S.units.findIndex((unit) => !unit.optional));
      paint(S.p);
      paint(S.units.findIndex((unit) => !unit.optional));
      updatePlace();
      extendIfNeeded();
    }

    // Diagnostic recording: what the microphone gave us and what the model
    // made of it, so wrong "mistakes" can be investigated afterwards.
    function saveRecording() {
      if (!api.saveReciteDebug || !A.record.length) return;
      const pcm = new Int16Array(A.record.length * CHUNK);
      A.record.forEach((block, index) => {
        for (let i = 0; i < block.length; i += 1) {
          pcm[index * CHUNK + i] = Math.max(-32768, Math.min(32767, Math.round(block[i] * 32767)));
        }
      });
      const info = {
        startedAt: S.startedAt,
        from: S.from,
        mode: S.mode,
        device: A.stream && A.stream.getAudioTracks()[0] ? A.stream.getAudioTracks()[0].label : '',
        settings: A.stream && A.stream.getAudioTracks()[0] ? A.stream.getAudioTracks()[0].getSettings() : null,
        mistakes: [...S.mistakes.values()],
        passes: A.trace,
      };
      api.saveReciteDebug({ pcm, info }).catch(() => {});
      A.record = [];
      A.trace = [];
    }

    function abort() {
      saveRecording();
      S.active = false;
      S.token += 1;
      stopListening();
      stopMic();
      api.asrStop();
      page.hidden = true;
      setPhase('idle');
      host.onActive(false);
    }

    function summarize() {
      let words = 0;
      let ok = 0;
      let hinted = 0;
      let last = null;
      const clean = new Map();
      S.units.forEach((unit, index) => {
        const status = S.status[index];
        if (unit.optional || !status) return;
        words += 1;
        if (status === 'ok') ok += 1;
        if (status === 'hint') hinted += 1;
        last = unit;
        const key = `${unit.surah}:${unit.ayah}`;
        if (!clean.has(key)) clean.set(key, { good: true, done: false });
        if (status !== 'ok') clean.get(key).good = false;
        if (unit.last) clean.get(key).done = true;
      });
      const mistakes = [...S.mistakes.entries()]
        .filter(([index]) => S.status[index])
        .map(([, mistake]) => ({ ...mistake }));
      return {
        at: Date.now(),
        from: S.from,
        to: last ? { surah: last.surah, ayah: last.ayah } : S.from,
        words,
        ok,
        hinted,
        hints: S.hints,
        seconds: Math.round((Date.now() - S.startedAt) / 1000),
        mistakes,
        clean,
      };
    }

    async function finish(options = {}) {
      if (!S.active) return;
      const started = S.phase !== 'loading' && S.startedAt;
      const summary = started ? summarize() : null;
      abort();
      if (!summary || !summary.words) {
        if (!options.silent) host.showToast('التسميع اتقفل من غير ما يتسجل كلام.');
        return;
      }
      const clean = summary.clean;
      delete summary.clean;
      for (const mistake of summary.mistakes) {
        const key = `${mistake.surah}:${mistake.ayah}`;
        const entry = log.weak[key] || { n: 0, at: 0 };
        entry.n += 1;
        entry.at = summary.at;
        log.weak[key] = entry;
      }
      // An ayah recited start to finish without a slip is no longer "weak".
      for (const [key, value] of clean) {
        if (value.good && value.done) delete log.weak[key];
      }
      log.sessions.unshift(summary);
      log.sessions = log.sessions.slice(0, MAX_SESSIONS);
      saveLog();
      renderSide();
      if (!options.silent) showResults(summary);
    }

    /* ------------------------------ النتيجة ------------------------------ */

    function refText(ref) {
      const meta = host.getSurahMeta(ref.surah);
      return `${meta ? meta.name : ''} ${host.arNum(ref.ayah)}`;
    }

    function duration(seconds) {
      const m = Math.floor(seconds / 60);
      const s = seconds % 60;
      return m ? `${host.arNum(m)} د ${host.arNum(s)} ث` : `${host.arNum(s)} ث`;
    }

    function percent(summary) {
      return summary.words ? Math.round((summary.ok / summary.words) * 100) : 0;
    }

    function closeResults() {
      if (results) results.hidden = true;
      if (!S.active) stopListening();
    }

    async function mistakeCard(group) {
      const card = node('div', 'rr-item');
      const head = node('div', 'rr-ref', `سورة ${refText(group)}`);
      const line = node('div', 'rr-ayah mushaf');
      line.dir = 'rtl';
      card.append(head, line);
      try {
        const units = await loadUnits(group.surah, { fromAyah: group.ayah });
        const words = units.filter((unit) => !unit.optional && unit.ayah === group.ayah);
        for (const unit of words) {
          const mistake = group.items.find((item) => item.word === unit.word);
          const span = node('span', mistake ? (mistake.fixed ? 'rc-w rc-fixed' : `rc-w rc-${mistake.type}`) : 'rc-w', unit.text);
          line.append(span, document.createTextNode(' '));
        }
      } catch (error) {
        line.textContent = group.items.map((item) => item.text).join(' … ');
      }
      const missed = group.items.filter((item) => item.type === 'missed' && !item.fixed);
      if (missed.length > 1) {
        card.append(node('div', 'rr-what', `نسيت: ${missed.map((item) => item.text).join(' ')}`));
      }
      for (const item of group.items) {
        if (missed.length > 1 && missed.includes(item)) continue;
        const what =
          item.type === 'missed'
            ? `نسيت «${item.text}»`
            : item.heard
              ? `قلت «${item.heard}» بدل «${item.text}»`
              : `غلط في «${item.text}»`;
        card.append(node('div', 'rr-what', item.fixed ? `${what} — وصلّحتها` : what));
      }
      const actions = node('div', 'pop-actions');
      const hear = node('button', 'btn', 'اسمع الآية');
      const again = node('button', 'btn', 'سمّعها تاني');
      const open = node('button', 'btn', 'افتحها في المصحف');
      for (const button of [hear, again, open]) button.type = 'button';
      hear.addEventListener('click', () => listen({ surah: group.surah, ayah: group.ayah }));
      again.addEventListener('click', () => start(group.surah, group.ayah));
      open.addEventListener('click', () => {
        closeResults();
        host.goToAyah(group.surah, group.ayah);
      });
      actions.append(hear, again, open);
      card.append(actions);
      return card;
    }

    function showResults(summary) {
      if (!results) return;
      const box = node('div', 'rr-box');
      const head = node('div', 'ov-settings-head');
      const close = node('button', 'ov-settings-close', '×');
      close.type = 'button';
      close.setAttribute('aria-label', 'إغلاق');
      close.addEventListener('click', closeResults);
      head.append(node('strong', '', 'نتيجة التسميع'), close);

      const score = node('div', 'rr-score');
      score.append(node('b', '', `${host.arNum(percent(summary))}٪`), node('span', '', 'صح من أول مرة'));
      const range = node('div', 'rr-range', `من ${refText(summary.from)} إلى ${refText(summary.to)} • ${duration(summary.seconds)}`);
      const stats = node('div', 'rr-stats');
      const wrong = summary.mistakes.length;
      for (const [label, value] of [
        ['كلمة', summary.words],
        ['صح', summary.ok],
        ['غلط', wrong],
        ['تلميح', summary.hints],
      ]) {
        const cell = node('div', '');
        cell.append(node('b', '', host.arNum(value)), node('span', '', label));
        stats.append(cell);
      }

      const list = node('div', 'rr-list');
      if (!wrong) {
        list.append(node('div', 'rr-clean', 'ما شاء الله — من غير ولا غلطة.'));
      } else {
        list.append(node('h3', '', 'راجع الغلطات'));
        const groups = new Map();
        for (const item of summary.mistakes) {
          const key = `${item.surah}:${item.ayah}`;
          if (!groups.has(key)) groups.set(key, { surah: item.surah, ayah: item.ayah, items: [] });
          groups.get(key).items.push(item);
        }
        for (const group of groups.values()) {
          const slot = node('div', '');
          list.append(slot);
          mistakeCard(group).then((card) => slot.replaceWith(card));
        }
      }

      const foot = node('div', 'pop-actions');
      const more = node('button', 'btn primary', 'كمّل تسميع من مكان ما وقفت');
      more.type = 'button';
      more.addEventListener('click', () => start(summary.to.surah, summary.to.ayah));
      const done = node('button', 'btn', 'تمام');
      done.type = 'button';
      done.addEventListener('click', closeResults);
      foot.append(more, done);

      box.append(head, score, range, stats, list, foot);
      results.replaceChildren(box);
      results.hidden = false;
    }

    /* ---------------------------- تبويب التسميع ---------------------------- */

    function formatDate(time) {
      try {
        return new Date(time).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
      } catch (error) {
        return '';
      }
    }

    function renderSide() {
      if (!side) return;
      const fragment = document.createDocumentFragment();
      const card = node('div', 'wird-card');
      card.append(node('h3', '', 'التسميع'));
      card.append(
        node(
          'p',
          'wird-note',
          'الصفحة بتبقى فاضية وأنت بتقرأ من حفظك في الميكروفون: الكلمة الصح بتتكتب بالأخضر والغلط بالأحمر. ابدأ من هنا، أو كليك يمين على أي آية ← «سمّع من هنا».'
        )
      );
      const begin = node('button', 'btn primary', 'ابدأ من الآية الحالية');
      begin.type = 'button';
      begin.addEventListener('click', () => {
        const current = host.getCurrent();
        start(current.surah, current.ayah);
      });
      const actions = node('div', 'pop-actions');
      actions.append(begin);
      card.append(actions);
      fragment.append(card);

      const weak = Object.entries(log.weak)
        .map(([key, value]) => ({ surah: Number(key.split(':')[0]), ayah: Number(key.split(':')[1]), ...value }))
        .sort((a, b) => b.n - a.n || b.at - a.at);
      if (weak.length) {
        const box = node('div', 'wird-card');
        box.append(node('h3', '', 'آيات محتاجة مراجعة'));
        for (const item of weak.slice(0, 40)) {
          const row = node('div', 'mark-row');
          const button = node('button', 'mark-item');
          button.type = 'button';
          button.append(
            node('span', 'hit-ref', `سورة ${refText(item)}`),
            node('span', 'mark-date', `غلطت فيها ${host.arNum(item.n)} مرة • ${formatDate(item.at)}`)
          );
          button.title = 'سمّع من الآية دي';
          button.addEventListener('click', () => start(item.surah, item.ayah));
          const remove = node('button', 'mark-del', '×');
          remove.type = 'button';
          remove.title = 'شيلها من القائمة';
          remove.addEventListener('click', () => {
            delete log.weak[`${item.surah}:${item.ayah}`];
            saveLog();
            renderSide();
          });
          row.append(button, remove);
          box.append(row);
        }
        fragment.append(box);
      }

      if (log.sessions.length) {
        const box = node('div', 'wird-card');
        box.append(node('h3', '', 'آخر التسميعات'));
        log.sessions.forEach((session) => {
          const button = node('button', 'mark-item');
          button.type = 'button';
          button.append(
            node('span', 'hit-ref', `${refText(session.from)} ← ${refText(session.to)}`),
            node(
              'span',
              'mark-date',
              `${host.arNum(percent(session))}٪ • ${host.arNum(session.mistakes.length)} غلطة • ${formatDate(session.at)}`
            )
          );
          button.addEventListener('click', () => showResults(session));
          box.append(button);
        });
        const clear = node('button', 'btn', 'امسح السجل');
        clear.type = 'button';
        clear.addEventListener('click', () => {
          log.sessions = [];
          log.weak = {};
          saveLog();
          renderSide();
        });
        const row = node('div', 'pop-actions');
        row.append(clear);
        box.append(row);
        fragment.append(box);
      }
      side.replaceChildren(fragment);
    }

    function onKey(event) {
      if (!S.active) {
        if (results && !results.hidden && event.key === 'Escape') {
          closeResults();
          return true;
        }
        return false;
      }
      const key = event.key.toLowerCase();
      if (key === 'h' || key === 'ا') hint();
      else if (key === 'l' || key === 'م') listen();
      else if (event.key === 'Enter' && S.phase === 'stopped') skipWord();
      event.preventDefault();
      return true;
    }

    loadLog();
    build();
    setMode(S.mode);
    setStrict(log.strict);
    renderSide();
    if (results) {
      results.addEventListener('click', (event) => {
        if (event.target === results) closeResults();
      });
    }

    return {
      start,
      finish,
      onKey,
      renderSide,
      isActive: () => S.active,
      // For automated tests.
      snapshot: () => ({
        phase: S.phase,
        mode: S.mode,
        pointer: S.p,
        units: S.units.length,
        words: S.units.map((unit, index) => [unit.surah, unit.ayah, unit.text, S.status[index] || '', unit.optional]),
        mistakes: [...S.mistakes.values()],
        sessions: log.sessions.length,
        weak: Object.keys(log.weak),
      }),
    };
  }

  window.ReciteMode = { create };
})();
