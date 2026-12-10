(() => {
  'use strict';

  const MP3_BITRATES = {
    mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  };
  const MP3_SAMPLE_RATES = {
    3: [44100, 48000, 32000],
    2: [22050, 24000, 16000],
    0: [11025, 12000, 8000],
  };

  function readBits(bytes, bitPos, count) {
    let value = 0;
    for (let i = 0; i < count; i += 1) {
      const pos = bitPos + i;
      value = (value << 1) | ((bytes[pos >> 3] >> (7 - (pos & 7))) & 1);
    }
    return value;
  }

  function toBytes(data) {
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    return new Uint8Array(data);
  }

  // Frame map of an MPEG Layer III file. Many everyayah reciters are one long
  // recording cut into verse files at frame boundaries without re-encoding, so
  // the first frames of a verse keep part of their data (the bit reservoir) at
  // the end of the previous verse file. Decoded alone, those frames come out
  // as ~30 ms of digital silence: the "cut" heard between verses.
  function parseMp3(bytes) {
    let pos = 0;
    if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const size =
        ((bytes[6] & 0x7f) << 21) |
        ((bytes[7] & 0x7f) << 14) |
        ((bytes[8] & 0x7f) << 7) |
        (bytes[9] & 0x7f);
      pos = 10 + size + (bytes[5] & 0x10 ? 10 : 0);
    }

    const frames = [];
    let format = null;
    let streamOffset = 0;
    let mainDataEnd = 0;
    while (pos + 4 <= bytes.length) {
      const b1 = bytes[pos + 1];
      const b2 = bytes[pos + 2];
      if (bytes[pos] !== 0xff || (b1 & 0xe0) !== 0xe0) break;
      const version = (b1 >> 3) & 3;
      const layer = (b1 >> 1) & 3;
      const bitrateIndex = b2 >> 4;
      const rateIndex = (b2 >> 2) & 3;
      if (version === 1 || layer !== 1) break;
      if (bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) break;

      const mpeg1 = version === 3;
      const sampleRate = MP3_SAMPLE_RATES[version][rateIndex];
      const bitrate = (mpeg1 ? MP3_BITRATES.mpeg1 : MP3_BITRATES.mpeg2)[bitrateIndex] * 1000;
      const length = Math.floor(((mpeg1 ? 144 : 72) * bitrate) / sampleRate) + ((b2 >> 1) & 1);
      const channels = bytes[pos + 3] >> 6 === 3 ? 1 : 2;
      const headerSize = b1 & 1 ? 4 : 6;
      const sideSize = mpeg1 ? (channels === 1 ? 17 : 32) : channels === 1 ? 9 : 17;
      if (pos + length > bytes.length) break;

      if (!format) {
        format = {
          version,
          sampleRate,
          channels,
          samplesPerFrame: mpeg1 ? 1152 : 576,
          maxBackstep: mpeg1 ? 511 : 255,
          tagged: false,
        };
        const at = pos + headerSize + sideSize;
        const tag = String.fromCharCode(...bytes.subarray(at, at + 4));
        const vbri = String.fromCharCode(...bytes.subarray(pos + 36, pos + 40));
        if (tag === 'Xing' || tag === 'Info' || vbri === 'VBRI') {
          // Encoder info frame: no audio, and a sign the file was encoded alone.
          format.tagged = true;
          pos += length;
          continue;
        }
      } else if (
        format.version !== version ||
        format.sampleRate !== sampleRate ||
        format.channels !== channels
      ) {
        return null;
      }

      let bit = (pos + headerSize) * 8;
      const mainDataBegin = readBits(bytes, bit, mpeg1 ? 9 : 8);
      bit += mpeg1 ? 9 + (channels === 1 ? 5 : 3) + 4 * channels : 8 + (channels === 1 ? 1 : 2);
      let mainBits = 0;
      const granules = (mpeg1 ? 2 : 1) * channels;
      for (let g = 0; g < granules; g += 1) {
        mainBits += readBits(bytes, bit, 12);
        bit += mpeg1 ? 59 : 63;
      }
      const payload = length - headerSize - sideSize;
      mainDataEnd = streamOffset - mainDataBegin + Math.ceil(mainBits / 8);
      frames.push({ start: pos, payload, mainDataBegin });
      streamOffset += payload;
      pos += length;
    }

    if (!format || frames.length < 2) return null;
    return {
      ...format,
      frames,
      firstBackstep: frames[0].mainDataBegin,
      reservoirLeft: streamOffset - mainDataEnd,
      audioStart: frames[0].start,
      audioEnd: pos,
    };
  }

  // True when `cur` was cut from the same MP3 stream right after `prev`: the
  // bytes the first frame of `cur` borrows are exactly the unused bytes left at
  // the end of `prev`.
  function continuesFrom(prev, cur) {
    if (!prev || !cur || prev.tagged || cur.tagged) return false;
    if (
      prev.version !== cur.version ||
      prev.sampleRate !== cur.sampleRate ||
      prev.channels !== cur.channels
    ) {
      return false;
    }
    const slack = prev.reservoirLeft - cur.firstBackstep;
    return cur.firstBackstep > 0 && slack >= 0 && slack <= 2;
  }

  // Enough frames from the end of the previous verse to refill the reservoir
  // and warm up the decoder before the first frame of the next verse.
  function prerollStart(prev) {
    const total = prev.frames.length;
    let index = total;
    let bytes = 0;
    while (index > 0 && total - index < 64 && (total - index < 4 || bytes < prev.maxBackstep * 3)) {
      index -= 1;
      bytes += prev.frames[index].payload;
    }
    return index;
  }

  class GaplessEngine {
    constructor(options = {}) {
      this.loadData = options.loadData;
      this.getTotal = options.getTotal || (() => 0);
      this.getRepeat = options.getRepeat || (() => 0);
      this.getRange = options.getRange || (() => null);
      this.onAyah = options.onAyah || (() => {});
      this.onPlayState = options.onPlayState || (() => {});
      this.onTick = options.onTick || (() => {});
      this.onEnd = options.onEnd || (() => {});
      this.onError = options.onError || (() => {});
      this.onSource = options.onSource || (() => {});

      this.ctx = null;
      this.master = null;
      this.raw = new Map();
      this.loadingRaw = new Map();
      this.buffers = new Map();
      this.loadingBuffers = new Map();
      this.timeline = [];
      this.rate = 1;
      this.muted = false;
      this.playing = false;
      this.preparedIndex = 1;
      this.currentIndex = 1;
      this.currentRepeat = 0;
      this.currentLoop = 0;
      this.lastPlan = null;
      this.scheduledUntil = 0;
      this.scheduledUntilFrame = 0;
      this.filling = false;
      this.finished = false;
      this.endedNotified = false;
      this.timer = null;
      this.fadeTimer = null;
      this.loadToken = 0;
      this.generation = 0;
      this.lookaheadSeconds = 18;
      this.lead = 0.08;
      this.fade = 0.005;
    }

    ensureContext() {
      if (this.ctx) return this.ctx;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error('Web Audio unavailable');
      // The verse files are 44.1 kHz. Running the context at the same rate
      // keeps decodeAudioData from resampling each verse on its own, so verse
      // boundaries stay sample-exact.
      try {
        this.ctx = new AudioCtx({ sampleRate: 44100 });
      } catch (error) {
        this.ctx = new AudioCtx();
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
      return this.ctx;
    }

    async ensureRaw(index) {
      if (this.raw.has(index)) return this.raw.get(index);
      if (this.loadingRaw.has(index)) return this.loadingRaw.get(index);

      const generation = this.generation;
      const task = (async () => {
        const info = await this.loadData(index);
        if (generation !== this.generation) throw new Error('stale audio load');
        if (!info || !info.data) throw new Error('No audio data');
        const bytes = toBytes(info.data);
        let mp3 = null;
        try {
          mp3 = parseMp3(bytes);
        } catch (error) {
          mp3 = null;
        }
        const value = { bytes, offline: Boolean(info.offline), mp3 };
        this.raw.set(index, value);
        return value;
      })();

      this.loadingRaw.set(index, task);
      try {
        return await task;
      } finally {
        if (this.loadingRaw.get(index) === task) this.loadingRaw.delete(index);
      }
    }

    decode(bytes) {
      // decodeAudioData detaches its input, so always hand it a copy.
      const copy = bytes.slice().buffer;
      return new Promise((resolve, reject) => {
        const result = this.ctx.decodeAudioData(copy, resolve, reject);
        if (result && typeof result.then === 'function') {
          result.then(resolve).catch(reject);
        }
      });
    }

    async decodeJoined(prev, cur) {
      const before = prev.mp3;
      const after = cur.mp3;
      const first = prerollStart(before);
      const head = prev.bytes.subarray(before.frames[first].start, before.audioEnd);
      const body = cur.bytes.subarray(after.audioStart, after.audioEnd);
      const joined = new Uint8Array(head.length + body.length);
      joined.set(head, 0);
      joined.set(body, head.length);

      const decoded = await this.decode(joined);
      const ratio = decoded.sampleRate / after.sampleRate;
      const frameSamples = after.samplesPerFrame * ratio;
      const keep = Math.round(after.frames.length * frameSamples);
      const expected = (before.frames.length - first + after.frames.length) * frameSamples;
      // The decoder emits one block per frame. Keep the tail that belongs to
      // this verse; give up if the length is not what the frame count says.
      if (keep < 1 || decoded.length < keep || Math.abs(decoded.length - expected) > frameSamples * 2) {
        return null;
      }
      const buffer = this.ctx.createBuffer(decoded.numberOfChannels, keep, decoded.sampleRate);
      for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
        buffer.copyToChannel(
          decoded.getChannelData(channel).subarray(decoded.length - keep),
          channel
        );
      }
      return buffer;
    }

    async decodeAyah(cur, prev) {
      if (prev && prev.mp3 && cur.mp3 && continuesFrom(prev.mp3, cur.mp3)) {
        try {
          const buffer = await this.decodeJoined(prev, cur);
          if (buffer) return { buffer, offline: cur.offline, stitched: true };
        } catch (error) {
          /* fall back to decoding the verse file on its own */
        }
      }
      const buffer = await this.decode(cur.bytes);
      return { buffer, offline: cur.offline, stitched: false };
    }

    async ensureBuffer(index) {
      if (this.buffers.has(index)) return this.buffers.get(index);
      if (this.loadingBuffers.has(index)) return this.loadingBuffers.get(index);

      const generation = this.generation;
      const task = (async () => {
        const [cur, prev] = await Promise.all([
          this.ensureRaw(index),
          index > 1 ? this.ensureRaw(index - 1).catch(() => null) : null,
        ]);
        if (generation !== this.generation) throw new Error('stale audio load');
        const value = await this.decodeAyah(cur, prev);
        if (generation !== this.generation) throw new Error('stale audio load');
        this.buffers.set(index, value);
        this.onSource(value.offline);
        return value;
      })();

      this.loadingBuffers.set(index, task);
      try {
        return await task;
      } finally {
        if (this.loadingBuffers.get(index) === task) this.loadingBuffers.delete(index);
      }
    }

    pruneCaches(from, to) {
      const inUse = new Set(this.timeline.map((entry) => entry.index));
      for (const map of [this.buffers, this.raw]) {
        for (const key of [...map.keys()]) {
          if ((key < from || key > to) && !inUse.has(key)) map.delete(key);
        }
      }
    }

    async prepare(index, startOffset = 0) {
      this.ensureContext();
      this.loadToken += 1;
      const token = this.loadToken;
      this.stopSources();
      this.playing = false;
      this.finished = false;
      this.endedNotified = false;
      this.preparedIndex = index;
      this.currentIndex = index;
      this.currentRepeat = 0;
      this.currentLoop = 0;
      this.lastPlan = null;
      this.scheduledUntil = 0;
      this.scheduledUntilFrame = 0;
      this.startOffset = Math.max(0, Number(startOffset) || 0);
      this.pruneCaches(index - 1, index + 4);

      const current = await this.ensureBuffer(index);
      if (token !== this.loadToken) return;
      this.onSource(current.offline);

      const total = this.getTotal();
      if (index + 1 <= total) {
        await this.ensureBuffer(index + 1).catch(() => {});
        if (token !== this.loadToken) return;
      }
      for (let offset = 2; offset <= 3; offset += 1) {
        const next = index + offset;
        if (next > total) break;
        this.ensureBuffer(next).catch(() => {});
      }
    }

    async play() {
      this.ensureContext();
      this.cancelFade();
      if (this.playing && this.ctx.state === 'running') return;
      try {
        await this.ctx.resume();
      } catch (error) {
        /* ignore */
      }
      this.playing = true;
      this.onPlayState(true);

      if (!this.timeline.length || this.finished) {
        const offset = this.startOffset || 0;
        this.startOffset = 0;
        await this.startTimeline(this.preparedIndex, offset);
      } else {
        this.startTicker();
      }
    }

    pause() {
      this.playing = false;
      this.stopTicker();
      if (this.ctx) this.ctx.suspend().catch(() => {});
      this.onPlayState(false);
    }

    // Sleep timer: lower the volume over a few seconds, then pause.
    fadeOutAndPause(seconds = 4) {
      if (!this.ctx || !this.playing) {
        this.pause();
        return;
      }
      this.cancelFade();
      const gain = this.master.gain;
      const now = this.ctx.currentTime;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + seconds);
      this.fadeTimer = setTimeout(() => {
        this.fadeTimer = null;
        this.pause();
        this.ctx
          .suspend()
          .catch(() => {})
          .then(() => this.restoreGain());
      }, seconds * 1000 + 60);
    }

    cancelFade() {
      if (!this.fadeTimer) return;
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
      this.restoreGain();
    }

    restoreGain() {
      if (!this.master) return;
      this.master.gain.cancelScheduledValues(0);
      this.master.gain.value = this.muted ? 0 : 1;
    }

    stopSources() {
      for (const entry of this.timeline) {
        try {
          entry.source.stop();
        } catch (error) {
          /* already stopped */
        }
        try {
          entry.source.disconnect();
          entry.gain.disconnect();
        } catch (error) {
          /* ignore */
        }
      }
      this.timeline = [];
      this.lastPlan = null;
      this.scheduledUntil = 0;
      this.scheduledUntilFrame = 0;
    }

    reset() {
      this.loadToken += 1;
      this.generation += 1;
      this.playing = false;
      this.stopSources();
      this.raw.clear();
      this.loadingRaw.clear();
      this.buffers.clear();
      this.loadingBuffers.clear();
      this.finished = false;
      this.endedNotified = false;
      this.startOffset = 0;
      this.preparedIndex = 1;
      this.currentIndex = 1;
      this.currentRepeat = 0;
      this.currentLoop = 0;
      this.stopTicker();
      this.cancelFade();
      if (this.ctx) this.ctx.suspend().catch(() => {});
      this.onPlayState(false);
    }

    planNext(plan) {
      const loop = plan.loop || 0;
      const repeat = Number(this.getRepeat());
      if (repeat === -1 || plan.repeatIndex < repeat) {
        return { index: plan.index, repeatIndex: plan.repeatIndex + 1, loop };
      }
      // Passage repeat: after the last ayah of the passage go back to its
      // first ayah until it has played the requested number of times.
      const range = this.getRange();
      if (range && plan.index >= range.from && plan.index <= range.to) {
        if (plan.index < range.to) return { index: plan.index + 1, repeatIndex: 0, loop };
        if (range.times === -1 || loop + 1 < range.times) {
          return { index: range.from, repeatIndex: 0, loop: loop + 1 };
        }
        return null;
      }
      const total = this.getTotal();
      if (plan.index < total) {
        return { index: plan.index + 1, repeatIndex: 0, loop: 0 };
      }
      return null;
    }

    // Repeat or passage settings changed while playing: keep the ayah that is
    // playing now and plan what follows it again, without a restart.
    replan() {
      if (!this.ctx || !this.timeline.length) return;
      const now = this.ctx.currentTime;
      const keep = this.timeline.findIndex((entry) => entry.end > now);
      if (keep < 0) return;
      const current = this.timeline[keep];
      for (const entry of this.timeline.slice(keep + 1)) {
        try {
          entry.source.stop();
        } catch (error) {
          /* not started */
        }
        try {
          entry.source.disconnect();
          entry.gain.disconnect();
        } catch (error) {
          /* ignore */
        }
      }
      this.timeline = this.timeline.slice(0, keep + 1);
      // Drop a fade-out that was meant for the old successor.
      current.gain.gain.cancelScheduledValues(Math.max(now, current.start + this.fade + 0.001));
      this.loadToken += 1;
      this.lastPlan = { index: current.index, repeatIndex: current.repeatIndex, loop: current.loop };
      this.scheduledUntilFrame = current.endFrame;
      this.scheduledUntil = current.end;
      this.finished = false;
      this.endedNotified = false;
      this.fillMore();
    }

    fadeOut(entry) {
      const at = Math.max(entry.start, entry.end - this.fade);
      if (at <= this.ctx.currentTime) return;
      entry.gain.gain.setValueAtTime(1, at);
      entry.gain.gain.linearRampToValueAtTime(0, entry.end);
    }

    addSource(plan, startFrame, offset, cached, seamless) {
      if (!cached) return false;
      const sampleRate = this.ctx.sampleRate;
      const buffer = cached.buffer;
      const remaining = Math.max(0, buffer.length - offset * buffer.sampleRate);
      const frames = Math.max(Math.round(0.05 * sampleRate), Math.round(remaining / this.rate));
      const endFrame = startFrame + frames;
      const start = startFrame / sampleRate;
      const end = endFrame / sampleRate;

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = this.rate;
      const gain = this.ctx.createGain();
      source.connect(gain);
      gain.connect(this.master);

      // A verse that continues the previous one is joined sample to sample.
      // Anything else (start, seek, repeat, a late buffer) gets a short fade so
      // the hard edge does not click.
      const previous = this.timeline[this.timeline.length - 1];
      if (!seamless) {
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(1, start + Math.min(this.fade, end - start));
        if (previous && previous.endFrame === startFrame) this.fadeOut(previous);
      }

      try {
        source.start(start, offset);
      } catch (error) {
        return false;
      }

      this.timeline.push({
        index: plan.index,
        repeatIndex: plan.repeatIndex,
        loop: plan.loop || 0,
        start,
        end,
        startFrame,
        endFrame,
        duration: buffer.duration,
        offset,
        ctxDuration: end - start,
        source,
        gain,
        offline: cached.offline,
      });
      return true;
    }

    async startTimeline(index, offset) {
      this.stopSources();
      this.finished = false;
      this.endedNotified = false;
      this.currentIndex = index;
      this.currentRepeat = 0;
      this.currentLoop = 0;
      this.preparedIndex = index;
      const first = { index, repeatIndex: 0, loop: 0 };
      const startFrame = Math.ceil((this.ctx.currentTime + this.lead) * this.ctx.sampleRate);
      this.lastPlan = first;
      this.scheduledUntilFrame = startFrame;
      this.scheduledUntil = startFrame / this.ctx.sampleRate;
      const token = this.loadToken;
      this.fillTimeline(first, startFrame, offset, token).catch(() => {});
      this.startTicker();
    }

    async fillTimeline(plan, startFrame, offset, token) {
      if (this.filling) return;
      this.filling = true;
      try {
        const sampleRate = this.ctx.sampleRate;
        let currentPlan = plan;
        let currentFrame = startFrame;
        let currentOffset = offset;
        while (
          currentPlan &&
          (this.ctx.currentTime + this.lookaheadSeconds) * sampleRate > currentFrame &&
          token === this.loadToken
        ) {
          const cached = await this.ensureBuffer(currentPlan.index);
          if (token !== this.loadToken) return;

          // If the buffer arrived after its slot already started playing, move
          // it to the next moment that is still ahead instead of overlapping.
          const earliest = Math.ceil((this.ctx.currentTime + 0.03) * sampleRate);
          if (currentFrame < earliest) {
            currentFrame = Math.ceil((this.ctx.currentTime + this.lead) * sampleRate);
          }

          const previous = this.timeline[this.timeline.length - 1];
          const seamless = Boolean(
            previous &&
              cached.stitched &&
              currentOffset === 0 &&
              previous.index === currentPlan.index - 1 &&
              previous.endFrame === currentFrame
          );
          if (!this.addSource(currentPlan, currentFrame, currentOffset, cached, seamless)) {
            break;
          }
          const added = this.timeline[this.timeline.length - 1];
          this.lastPlan = currentPlan;
          this.scheduledUntilFrame = added.endFrame;
          this.scheduledUntil = added.end;
          currentFrame = added.endFrame;
          currentOffset = 0;
          currentPlan = this.planNext(currentPlan);
          if (!currentPlan) {
            this.finished = true;
            this.fadeOut(added);
            break;
          }
        }
      } catch (error) {
        if (token === this.loadToken) this.onError(error);
      } finally {
        this.filling = false;
      }
    }

    fillMore() {
      if (this.filling || this.finished || !this.lastPlan) return;
      const next = this.planNext(this.lastPlan);
      if (!next) {
        this.finished = true;
        const last = this.timeline[this.timeline.length - 1];
        if (last) this.fadeOut(last);
        return;
      }
      this.fillTimeline(next, this.scheduledUntilFrame, 0, this.loadToken).catch(() => {});
    }

    // A timer instead of requestAnimationFrame: the main window may be hidden
    // in the tray while the caption overlay is showing, and scheduling the
    // next verses must keep going there too.
    startTicker() {
      if (this.timer) return;
      this.timer = setInterval(() => {
        if (!this.ctx || !this.playing) {
          this.stopTicker();
          return;
        }
        this.tick();
      }, 50);
    }

    stopTicker() {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
    }

    tick() {
      const now = this.ctx.currentTime;
      let current = null;
      for (const entry of this.timeline) {
        if (now >= entry.start && now < entry.end) {
          current = entry;
          break;
        }
      }
      if (!current) {
        const first = this.timeline[0];
        if (first && now < first.start) current = first;
        else {
          const last = this.timeline[this.timeline.length - 1];
          if (last) current = last;
        }
      }

      if (current) {
        if (
          current.index !== this.currentIndex ||
          current.repeatIndex !== this.currentRepeat ||
          current.loop !== this.currentLoop
        ) {
          this.currentIndex = current.index;
          this.currentRepeat = current.repeatIndex;
          this.currentLoop = current.loop;
          try {
            this.onAyah(current.index, current.repeatIndex, current.loop);
          } catch (error) {
            /* ignore UI errors */
          }
        }
        const elapsed = Math.min(
          current.duration,
          current.offset + Math.max(0, now - current.start) * this.rate
        );
        try {
          this.onTick({
            index: current.index,
            currentTime: elapsed,
            duration: current.duration,
            progress: current.duration ? elapsed / current.duration : 0,
          });
        } catch (error) {
          /* ignore UI errors */
        }
      }

      if (!this.filling && !this.finished && this.scheduledUntil - now < 7) {
        this.fillMore();
      }

      if (this.finished && this.timeline.length) {
        const last = this.timeline[this.timeline.length - 1];
        if (now >= last.end && !this.endedNotified) {
          this.endedNotified = true;
          this.playing = false;
          this.stopTicker();
          this.onPlayState(false);
          try {
            this.onEnd();
          } catch (error) {
            /* ignore */
          }
          return;
        }
      }

      if (this.timeline.length > 10) {
        while (this.timeline.length > 6 && this.timeline[0].end < now - 2) {
          const old = this.timeline.shift();
          try {
            old.source.disconnect();
            old.gain.disconnect();
          } catch (error) {
            /* ignore */
          }
          if (
            !this.timeline.some((entry) => entry.index === old.index) &&
            old.index !== this.preparedIndex &&
            (!this.lastPlan || old.index !== this.lastPlan.index)
          ) {
            this.buffers.delete(old.index);
          }
        }
        const oldest = this.timeline[0].index;
        for (const key of [...this.raw.keys()]) {
          if (key < oldest - 1) this.raw.delete(key);
        }
      }
    }

    getCurrentInfo() {
      if (!this.ctx) return null;
      const now = this.ctx.currentTime;
      for (const entry of this.timeline) {
        if (now >= entry.start && now < entry.end) {
          return this.infoFor(entry, now);
        }
      }
      const first = this.timeline[0];
      if (first && now < first.start) return this.infoFor(first, now, true);
      const last = this.timeline[this.timeline.length - 1];
      if (last) return this.infoFor(last, Math.min(now, last.end));
      return null;
    }

    infoFor(entry, now, before = false) {
      const elapsed = before
        ? entry.offset
        : Math.min(
            entry.duration,
            entry.offset + Math.max(0, now - entry.start) * this.rate
          );
      return {
        index: entry.index,
        currentTime: elapsed,
        duration: entry.duration,
        progress: entry.duration ? elapsed / entry.duration : 0,
      };
    }

    seekTo(seconds) {
      const info = this.getCurrentInfo();
      if (!info) return;
      const offset = Math.max(0, Math.min(seconds, info.duration - 0.05));
      const wasPlaying = this.playing;
      this.loadToken += 1;
      this.stopSources();
      this.preparedIndex = info.index;
      this.currentIndex = info.index;
      this.currentRepeat = 0;
      this.currentLoop = 0;
      this.finished = false;
      this.endedNotified = false;
      this.startTimeline(info.index, offset)
        .then(() => {
          if (wasPlaying) {
            this.playing = true;
            this.onPlayState(true);
            this.ctx.resume().catch(() => {});
            this.startTicker();
          }
        })
        .catch((error) => this.onError(error));
    }

    setRate(rate) {
      const newRate = Number(rate) || 1;
      if (newRate === this.rate) return;
      const info = this.getCurrentInfo();
      this.rate = newRate;
      if (info) this.seekTo(info.currentTime);
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    }

    isPlaying() {
      return this.playing;
    }

    isPrepared() {
      return Boolean(this.ctx);
    }
  }

  window.GaplessEngine = GaplessEngine;
})();
