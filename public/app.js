const $ = (sel) => document.querySelector(sel);

const state = {
  sessionId: null,
  step: 1,
  micRec: null,
};

const V = () => window.MOTSVoice;

function show(view) {
  const map = {
    landing: "#landing",
    survey: "#survey",
    generating: "#generating",
    letter: "#letter",
    chat: "#chat",
  };
  Object.entries(map).forEach(([name, sel]) => {
    const el = $(sel);
    if (!el) return;
    el.classList.toggle("hidden", name !== view);
  });
}

function fillVoiceSelects() {
  const Vc = V();
  if (!Vc) return;
  Vc.refreshVoices();
  ["voicePresetLetter", "voicePresetChat"].forEach((id) => {
    const sel = $(`#${id}`);
    if (!sel) return;
    sel.innerHTML = "";
    Vc.PRESETS.forEach((p, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = p.label;
      sel.appendChild(opt);
    });
    sel.value = String(Vc.getPresetIndex());
  });
}

function syncVoiceFromSelect(sourceId) {
  const v = $(`#${sourceId}`);
  if (!v) return;
  const i = parseInt(v.value, 10);
  V().setPresetIndex(i);
  ["voicePresetLetter", "voicePresetChat"].forEach((id) => {
    const s = $(`#${id}`);
    if (s && s !== v) s.value = String(V().getPresetIndex());
  });
}

function initVoiceUi() {
  const Vc = V();
  if (!Vc) return;
  fillVoiceSelects();

  $("#voicePresetLetter")?.addEventListener("change", () => {
    syncVoiceFromSelect("voicePresetLetter");
  });
  $("#voicePresetChat")?.addEventListener("change", () => {
    syncVoiceFromSelect("voicePresetChat");
  });

  $("#btnPlayLetter")?.addEventListener("click", () => {
    const text = $("#letterBody")?.textContent?.trim();
    if (text) {
      document.body.classList.add("is-speaking");
      Vc.speak(text).finally(() => document.body.classList.remove("is-speaking"));
    }
  });
  $("#btnStopLetter")?.addEventListener("click", () => {
    Vc.stop();
    document.body.classList.remove("is-speaking");
  });

  const auto = $("#autoSpeak");
  if (auto) {
    auto.checked = Vc.autoSpeak;
    auto.addEventListener("change", () => {
      Vc.autoSpeak = auto.checked;
    });
  }

  const lang = $("#inputLang");
  if (lang) {
    lang.value = Vc.inputLang;
    lang.addEventListener("change", () => {
      Vc.inputLang = lang.value;
      $("#micStatus").textContent = "";
    });
  }

  setTimeout(() => fillVoiceSelects(), 600);

  $("#btnMic")?.addEventListener("click", () => {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) {
      $("#micStatus").textContent = "Speech input not supported in this browser.";
      return;
    }
    if (state.micRec) {
      try {
        state.micRec.stop();
      } catch {
        /* ignore */
      }
      state.micRec = null;
      $("#micStatus").textContent = "";
      return;
    }
    $("#micStatus").textContent = "Listening…";
    const r = Vc.createRecognition(
      (t) => {
        $("#chatInput").value = ($("#chatInput").value ? $("#chatInput").value + " " : "") + t;
        $("#micStatus").textContent = "";
      },
      () => {
        state.micRec = null;
        $("#micStatus").textContent = "";
      },
      Vc.inputLang
    );
    if (!r) {
      $("#micStatus").textContent = "Speech input not available.";
      return;
    }
    state.micRec = r;
    try {
      r.start();
    } catch {
      $("#micStatus").textContent = "Could not start mic.";
      state.micRec = null;
    }
  });
}

async function api(path, opts = {}) {
  const r = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || r.statusText);
  return data;
}

$("#btnBegin").addEventListener("click", async () => {
  const { id } = await api("/api/sessions", { method: "POST" });
  state.sessionId = id;
  sessionStorage.setItem("motsSession", id);
  show("survey");
});

function updateDots() {
  document.querySelectorAll(".step-dot").forEach((d) => {
    d.classList.toggle("active", Number(d.dataset.step) === state.step);
  });
}

function showStep(n) {
  state.step = n;
  document.querySelectorAll("#formSurvey .step").forEach((el) => {
    el.classList.toggle("hidden", Number(el.dataset.step) !== n);
  });
  $("#btnBack").disabled = n === 1;
  $("#btnNext").textContent = n === 5 ? "Generate letter" : "Next";
  updateDots();
}

$("#btnNext").addEventListener("click", async () => {
  const form = $("#formSurvey");
  if (state.step < 5) {
    if (!form.reportValidity()) return;
    showStep(state.step + 1);
    return;
  }
  if (!form.reportValidity()) return;

  const fd = new FormData(form);
  const namesJson = JSON.stringify({
    whoTheyWere: fd.get("whoTheyWere"),
    nicknames: fd.get("nicknames") || "",
  });

  await api(`/api/sessions/${state.sessionId}/survey`, {
    method: "PUT",
    body: JSON.stringify({
      namesJson,
      coreValue: fd.get("coreValue"),
      soulWeather: fd.get("soulWeather"),
      chatSample: fd.get("chatSample"),
      unsaidWords: fd.get("unsaidWords"),
    }),
  });

  await api(`/api/sessions/${state.sessionId}/generate`, { method: "POST" });
  show("generating");
  pollGeneration();
});

$("#btnBack").addEventListener("click", () => {
  if (state.step > 1) showStep(state.step - 1);
});

async function pollGeneration() {
  const id = state.sessionId;
  const tick = async () => {
    const s = await api(`/api/sessions/${id}`);
    $("#genStatus").textContent = s.status === "generating" ? "Still writing…" : "";
    if (s.status === "ready") {
      $("#letterBody").textContent = s.letterText || "";
      fillVoiceSelects();
      show("letter");
      return;
    }
    if (s.status === "error") {
      $("#genStatus").textContent = s.errorMessage || "Something went wrong.";
      return;
    }
    setTimeout(tick, 2000);
  };
  tick();
}

$("#btnToChat").addEventListener("click", async () => {
  show("chat");
  fillVoiceSelects();
  const lang = $("#inputLang");
  if (lang && V()) lang.value = V().inputLang;
  const auto = $("#autoSpeak");
  if (auto && V()) auto.checked = V().autoSpeak;
  await loadChat();
});

async function loadChat() {
  const id = state.sessionId;
  const { messages } = await api(`/api/sessions/${id}/messages`);
  renderChat(messages || [], false);
}

function renderChat(messages, speakLatestModel) {
  const log = $("#chatLog");
  log.innerHTML = "";
  const skip = (t) =>
    typeof t === "string" && t.startsWith("[The user has just entered");

  let lastModelText = null;
  (messages || []).forEach((m) => {
    if (m.role === "user" && skip(m.text)) return;
    if (m.role === "model") lastModelText = m.text;

    const div = document.createElement("div");
    div.className = `bubble ${m.role === "model" ? "them" : "you"}`;
    const row = document.createElement("div");
    row.className = "bubble-row";

    const textWrap = document.createElement("div");
    textWrap.className = "bubble-text";
    textWrap.innerHTML = `<div class="who">${m.role === "model" ? "Them" : "You"}</div><div>${escapeHtml(m.text)}</div>`;

    row.appendChild(textWrap);

    if (m.role === "model") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-play";
      btn.setAttribute("aria-label", "Listen to this message");
      btn.textContent = "Listen";
      btn.addEventListener("click", () => {
        document.body.classList.add("is-speaking");
        V()
          .speak(m.text)
          .finally(() => document.body.classList.remove("is-speaking"));
      });
      row.appendChild(btn);
    }

    div.appendChild(row);
    log.appendChild(div);
  });
  log.scrollTop = log.scrollHeight;

  if (speakLatestModel && V()?.autoSpeak && lastModelText) {
    document.body.classList.add("is-speaking");
    V()
      .speak(lastModelText)
      .finally(() => document.body.classList.remove("is-speaking"));
  }
}

function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

$("#formChat").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  const id = state.sessionId;
  const { messages } = await api(`/api/sessions/${id}/messages`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
  renderChat(messages, true);
});

showStep(1);
show("landing");
initVoiceUi();
