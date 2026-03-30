/**
 * Voice layer: Web Speech API (TTS + optional STT).
 * Inspired by multi-voice "AI speaks" UIs — no extra API keys; works offline-capable in-browser.
 */
(function (global) {
  const STORAGE_KEY = "motsVoicePreset";
  const STORAGE_AUTO = "motsAutoSpeak";
  const STORAGE_INPUT_LANG = "motsInputLang";

  /** Five presets: label + rate/pitch tweaks (voice picked from OS list) */
  const PRESETS = [
    { id: "dawn", label: "Warm · Dawn", rate: 0.96, pitch: 1.06 },
    { id: "midnight", label: "Quiet · Midnight", rate: 0.85, pitch: 0.94 },
    { id: "breeze", label: "Clear · Breeze", rate: 1.0, pitch: 1.0 },
    { id: "ember", label: "Low · Ember", rate: 0.9, pitch: 0.88 },
    { id: "silk", label: "Soft · Silk", rate: 0.92, pitch: 1.02 },
  ];

  let voices = [];
  let currentUtterance = null;

  function getVoices() {
    return typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
  }

  function pickVoicesForPresets() {
    const all = getVoices();
    const en = all.filter((v) => /^en/i.test(v.lang));
    const pool = en.length >= 2 ? en : all.length ? all : [];
    const out = [];
    for (let i = 0; i < 5; i++) {
      out.push(pool[i % Math.max(pool.length, 1)] || null);
    }
    return out;
  }

  function refreshVoices() {
    voices = pickVoicesForPresets();
  }

  if (typeof speechSynthesis !== "undefined") {
    speechSynthesis.addEventListener("voiceschanged", refreshVoices);
    refreshVoices();
  }

  function getPresetIndex() {
    const n = parseInt(localStorage.getItem(STORAGE_KEY) || "2", 10);
    return Math.min(4, Math.max(0, Number.isFinite(n) ? n : 2));
  }

  function setPresetIndex(i) {
    localStorage.setItem(STORAGE_KEY, String(Math.min(4, Math.max(0, i))));
  }

  function speak(text, opts = {}) {
    if (!text || typeof speechSynthesis === "undefined") return Promise.resolve();
    stop();
    const preset = PRESETS[getPresetIndex()];
    const v = voices[getPresetIndex()] || null;

    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      if (v) u.voice = v;
      u.rate = opts.rate != null ? opts.rate : preset.rate;
      u.pitch = opts.pitch != null ? opts.pitch : preset.pitch;
      u.lang = opts.lang || (v && v.lang) || "en-US";
      u.onend = () => {
        currentUtterance = null;
        resolve();
      };
      u.onerror = () => {
        currentUtterance = null;
        resolve();
      };
      currentUtterance = u;
      speechSynthesis.speak(u);
    });
  }

  function stop() {
    if (typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    currentUtterance = null;
  }

  function isSpeaking() {
    return typeof speechSynthesis !== "undefined" && speechSynthesis.speaking;
  }

  /** ---- Speech recognition (mic) — understands mixed / imperfect English when lang en-US ---- */
  function getRecognitionCtor() {
    return global.SpeechRecognition || global.webkitSpeechRecognition || null;
  }

  function createRecognition(onText, onEnd, lang) {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return null;
    const r = new Ctor();
    r.continuous = false;
    r.interimResults = false;
    r.lang = lang || localStorage.getItem(STORAGE_INPUT_LANG) || "en-US";
    r.onresult = (ev) => {
      const t = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
      if (t) onText(t.trim());
    };
    r.onerror = () => onEnd && onEnd();
    r.onend = () => onEnd && onEnd();
    return r;
  }

  global.MOTSVoice = {
    PRESETS,
    getPresetIndex,
    setPresetIndex,
    refreshVoices,
    speak,
    stop,
    isSpeaking,
    getVoices,
    createRecognition,
    get autoSpeak() {
      return localStorage.getItem(STORAGE_AUTO) === "1";
    },
    set autoSpeak(v) {
      localStorage.setItem(STORAGE_AUTO, v ? "1" : "0");
    },
    get inputLang() {
      return localStorage.getItem(STORAGE_INPUT_LANG) || "en-US";
    },
    set inputLang(v) {
      localStorage.setItem(STORAGE_INPUT_LANG, v);
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
