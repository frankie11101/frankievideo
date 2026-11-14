(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FPS = 30;
  const TIMELINE_LENGTH = 10; // seconds shown on the timeline; the reel loops at this point
  const SIM_DURATION = TIMELINE_LENGTH; // used only when the reel file can't load

  /* ---------- Seeded random so the timeline looks the same every visit ---------- */
  const rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ---------- Timeline parts ---------- */
  const reel = $("#reel");
  const monitor = $("#monitor");
  const timeline = $("#timeline");
  const lanes = $("#lanes");
  const playhead = $("#playhead");
  const flag = $("#flag");
  const timecode = $("#timecode");
  const ruler = $("#ruler");
  const waveLit = $("#waveLit");
  const playBtn = $("#playBtn");
  const muteBtn = $("#muteBtn");

  const ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
    muted: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9H3zm13.6 3 2.4-2.4-1.4-1.4-2.4 2.4-2.4-2.4-1.4 1.4 2.4 2.4-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4z"/></svg>',
    sound: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>'
  };

  const buildClips = () => {
    const laneV1 = $("#laneV1");
    const laneV2 = $("#laneV2");
    const rand = rng(7);
    let i = 0;

    // V1: a run of cuts
    let left = 100;
    const cuts = [];
    while (left > 4) { const w = Math.min(left, 5 + rand() * 11); cuts.push(w); left -= w; }
    cuts.forEach((w) => {
      const c = document.createElement("div");
      c.className = "clip"; c.style.flex = `${w} 0 0`; c.style.setProperty("--i", i++);
      laneV1.appendChild(c);
    });

    // V2: graphics on top of the cuts
    [["Intro", 20], ["Motion Graphics", 70], ["End of Hook", 10]]
      .forEach(([label, w]) => {
        const c = document.createElement("div");
        c.className = "clip" + (label ? "" : " is-gap");
        c.style.flex = `${w} 0 0`; c.style.setProperty("--i", i++);
        c.textContent = label;
        laneV2.appendChild(c);
      });

    // A1: waveform, drawn twice (dim under, bright clipped over = "played")
    const rand2 = rng(21);
    const bars = 150;
    const heights = Array.from({ length: bars }, (_, n) => {
      const env = 0.35 + 0.65 * Math.abs(Math.sin(n / 9) * Math.cos(n / 23 + 1));
      return Math.max(8, Math.min(96, (env * 70 + rand2() * 30)));
    });
    [$("#waveDim"), waveLit].forEach((w) => {
      heights.forEach((h, n) => {
        const b = document.createElement("i");
        b.style.height = h + "%"; b.style.setProperty("--i", n);
        w.appendChild(b);
      });
    });
  };

  /* ---------- Time source: the video, or a simulated clock if it can't load ---------- */
  let hasVideo = false;
  const sim = { t: 0, playing: !reduceMotion };
  const duration = () => (hasVideo && isFinite(reel.duration) ? Math.min(reel.duration, TIMELINE_LENGTH) : SIM_DURATION);
  const now = () => (hasVideo ? reel.currentTime : sim.t);
  const isPlaying = () => (hasVideo ? !reel.paused : sim.playing);
  const seek = (t) => {
    t = Math.max(0, Math.min(duration() - 0.001, t));
    if (hasVideo) reel.currentTime = t; else sim.t = t;
  };

  const fmtFlag = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const fmtTC = (t) => {
    const f = Math.floor((t % 1) * FPS);
    const s = Math.floor(t) % 60, m = Math.floor(t / 60) % 60, h = Math.floor(t / 3600);
    return [h, m, s, f].map((n) => String(n).padStart(2, "0")).join(":");
  };

  const buildRuler = () => {
    ruler.innerHTML = "";
    const d = duration();
    const step = d > 120 ? 10 : d > 60 ? 5 : d > 30 ? 4 : d > 12 ? 2 : 1;
    for (let s = 0; s <= d + 0.001; s += step / 2) {
      const major = s % step === 0;
      const t = document.createElement("span");
      t.className = "tick" + (major ? " tick--major" : "");
      t.style.left = (s / d) * 100 + "%";
      ruler.appendChild(t);
      if (major && s > 0 && s < d - 0.01) {
        const n = document.createElement("span");
        n.className = "tick__n"; n.style.left = (s / d) * 100 + "%"; n.textContent = fmtFlag(s);
        ruler.appendChild(n);
      }
    }
  };

  /* ---------- Controls ---------- */
  const setPlayUI = () => {
    const p = isPlaying();
    playBtn.innerHTML = p ? ICON.pause : ICON.play;
    playBtn.setAttribute("aria-label", p ? "Pause reel" : "Play reel");
  };
  const setMuteUI = () => {
    muteBtn.innerHTML = reel.muted ? ICON.muted : ICON.sound;
    muteBtn.setAttribute("aria-label", reel.muted ? "Turn sound on" : "Turn sound off");
  };
  const togglePlay = () => {
    if (hasVideo) { reel.paused ? reel.play().catch(() => {}) : reel.pause(); }
    else sim.playing = !sim.playing;
    setPlayUI();
  };
  playBtn.addEventListener("click", togglePlay);
  muteBtn.addEventListener("click", () => { reel.muted = !reel.muted; setMuteUI(); });
  reel.addEventListener("play", setPlayUI);
  reel.addEventListener("pause", setPlayUI);

  reel.addEventListener("loadedmetadata", () => {
    hasVideo = true; monitor.classList.remove("is-empty");
    sim.t = 0; buildRuler(); setPlayUI();
  });
  reel.addEventListener("error", () => { hasVideo = false; monitor.classList.add("is-empty"); setPlayUI(); });
  if (reduceMotion) reel.removeAttribute("autoplay");

  // Scrubbing
  let scrubbing = false, wasPlaying = false;
  const timeFromEvent = (e) => {
    const r = lanes.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(lanes).paddingLeft) || 0;
    const x = Math.max(0, Math.min(r.width - pad, e.clientX - r.left - pad));
    return (x / (r.width - pad)) * duration();
  };
  lanes.addEventListener("pointerdown", (e) => {
    scrubbing = true; wasPlaying = isPlaying();
    if (hasVideo) reel.pause(); else sim.playing = false;
    lanes.setPointerCapture(e.pointerId);
    seek(timeFromEvent(e)); render(true);
  });
  lanes.addEventListener("pointermove", (e) => { if (scrubbing) { seek(timeFromEvent(e)); render(true); } });
  const endScrub = () => {
    if (!scrubbing) return;
    scrubbing = false;
    if (wasPlaying) { hasVideo ? reel.play().catch(() => {}) : (sim.playing = true); }
    setPlayUI();
  };
  lanes.addEventListener("pointerup", endScrub);
  lanes.addEventListener("pointercancel", endScrub);

  // Keyboard on the playhead
  playhead.addEventListener("keydown", (e) => {
    const big = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowRight") { seek(now() + big); }
    else if (e.key === "ArrowLeft") { seek(now() - big); }
    else if (e.key === "Home") { seek(0); }
    else if (e.key === "End") { seek(duration() - 0.1); }
    else if (e.key === " " || e.key === "Enter") { togglePlay(); }
    else return;
    e.preventDefault(); render(true);
  });

  /* ---------- Render loop ---------- */
  let last = performance.now(), lastShown = -1;
  function render(force) {
    const t = now(), d = duration();
    if (!force && Math.abs(t - lastShown) < 0.001) return;
    lastShown = t;
    const pct = (t / d) * 100;
    const pad = parseFloat(getComputedStyle(lanes).paddingLeft) || 0;
    playhead.style.left = `calc(${pad}px + (100% - ${pad}px) * ${pct / 100})`;
    waveLit.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    flag.textContent = fmtFlag(t);
    timecode.textContent = fmtTC(t);
    playhead.setAttribute("aria-valuenow", Math.round(pct));
    playhead.setAttribute("aria-valuetext", `${Math.floor(t)} seconds of ${Math.floor(d)}`);
  }
  function loop(ts) {
    const dt = (ts - last) / 1000; last = ts;
    if (hasVideo && !scrubbing && reel.currentTime >= duration()) reel.currentTime = 0; // loop at the timeline length
    if (!hasVideo && sim.playing && !scrubbing) sim.t = (sim.t + dt) % SIM_DURATION;
    render();
    requestAnimationFrame(loop);
  }

  /* ---------- Init timeline ---------- */
  buildClips(); buildRuler(); setPlayUI(); setMuteUI(); render(true);
  if (reel.readyState >= 1) reel.dispatchEvent(new Event("loadedmetadata"));
  requestAnimationFrame((ts) => { last = ts; if (!reduceMotion) timeline.classList.add("is-ready"); loop(ts); });
  addEventListener("resize", () => render(true));

  // Pause the hero reel while it's off screen
  new IntersectionObserver(([en]) => {
    if (!hasVideo || reduceMotion) return;
    en.isIntersecting ? (reel.paused && !scrubbing && reel.play().catch(() => {})) : reel.pause();
  }, { threshold: 0.05 }).observe(monitor);

  /* ---------- Scroll progress in the nav ---------- */
  const progress = $("#progress");
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    progress.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + "%";
  };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* ---------- Sample videos: play when visible, flag missing files ---------- */
  document.querySelectorAll("video[data-autoplay]").forEach((v) => {
    const frame = v.closest(".frame");
    v.addEventListener("error", () => frame.classList.add("is-empty"));
    if (reduceMotion) return;
    new IntersectionObserver(([en]) => {
      en.isIntersecting ? v.play().catch(() => {}) : v.pause();
    }, { threshold: 0.4 }).observe(v);
  });

  /* ---------- Motion studies: fallback tile for missing gifs ---------- */
  document.querySelectorAll("#strip img").forEach((img) => {
    img.addEventListener("error", () => {
      const tile = document.createElement("div");
      tile.className = "is-missing";
      tile.textContent = img.alt.replace("Motion study: ", "");
      img.replaceWith(tile);
    });
  });

  /* ---------- Copy email ---------- */
  const copyBtn = $("#copyBtn"), status = $("#copyStatus");
  copyBtn.addEventListener("click", async () => {
    const email = "frankieomts@gmail.com";
    try { await navigator.clipboard.writeText(email); } catch {
      const ta = document.createElement("textarea"); ta.value = email; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch {} ta.remove();
    }
    copyBtn.textContent = "Copied"; status.textContent = "Email copied";
    setTimeout(() => { copyBtn.textContent = "Copy email"; status.textContent = ""; }, 2000);
  });

  $("#year").textContent = new Date().getFullYear();
})();
