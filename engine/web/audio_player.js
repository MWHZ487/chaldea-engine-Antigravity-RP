/**
 * Chaldea Engine · 标签驱动双轨音频播放器
 * 支持：Autoplay 首次交互解锁、Track A/B 平滑交叉淡入淡出、同曲不重播、SFX 叠加、独立音量/静音记忆、加载失败静默兜底
 */

const AUDIO_PREFS_KEY = "chaldea_audio_prefs_v1";

function clamp01(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(1, num));
}

function loadAudioPrefs() {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        bgmVolume: clamp01(parsed.bgmVolume ?? 0.7),
        sfxVolume: clamp01(parsed.sfxVolume ?? 0.85),
        muted: Boolean(parsed.muted)
      };
    }
  } catch { /* ignore */ }
  return { bgmVolume: 0.7, sfxVolume: 0.85, muted: false };
}

function saveAudioPrefs(prefs) {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch { /* ignore */ }
}

function createAudioElement(AudioCtor) {
  const el = new AudioCtor();
  el.preload = "auto";
  return el;
}

export function createAudioPlayer({ AudioCtor = globalThis.Audio } = {}) {
  const prefs = loadAudioPrefs();

  const slots = [createAudioElement(AudioCtor), createAudioElement(AudioCtor)];
  let activeSlotIdx = 0;
  let currentBgmId = null;
  let currentTrackBaseVol = 0.5;
  let unlocked = false;
  let pendingBgm = null;
  let fadeTimer = null;
  let activePool = [];
  let recentPlayedIds = [];
  const listeners = new Set();

  function recordRecentPlayed(bgmId) {
    if (!bgmId) return;
    recentPlayedIds = recentPlayedIds.filter(x => x !== bgmId);
    recentPlayedIds.push(bgmId);
    if (recentPlayedIds.length > 5) recentPlayedIds.shift();
  }

  function playNextRandomFromPool() {
    if (!Array.isArray(activePool) || activePool.length <= 1) return { status: "no_pool" };
    const candidates = activePool.filter(t => t && t.url && (t.bgm_id || t.url) !== currentBgmId);
    if (!candidates.length) return { status: "no_candidate" };
    const recentSet = new Set(recentPlayedIds);
    const weights = candidates.map(t => (recentSet.has(t.bgm_id || t.url) ? 0.2 : 1.0));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let chosen = candidates[candidates.length - 1];
    for (let i = 0; i < candidates.length; i += 1) {
      r -= weights[i];
      if (r <= 0) {
        chosen = candidates[i];
        break;
      }
    }
    return crossfadeBgm({
      ...chosen,
      fade_ms: 900,
      pool: activePool
    });
  }

  function updatePool(pool) {
    if (!Array.isArray(pool) || pool.length === 0) {
      activePool = [];
    } else {
      activePool = pool.filter(t => t && t.url).map(t => ({ ...t }));
    }
    const usePoolCycle = activePool.length > 1;
    const slot = slots[activeSlotIdx];
    if (slot) {
      slot.loop = !usePoolCycle;
      slot.onended = usePoolCycle ? () => { playNextRandomFromPool(); } : null;
    }
    notify();
    return { status: "pool_updated", size: activePool.length };
  }

  function notify() {
    const snapshot = getState();
    listeners.forEach(fn => {
      try { fn(snapshot); } catch { /* ignore */ }
    });
  }

  function effectiveBgmVol(trackVol = currentTrackBaseVol) {
    if (prefs.muted) return 0;
    return clamp01(trackVol * prefs.bgmVolume);
  }

  function effectiveSfxVol(sfxVol = 0.8) {
    if (prefs.muted) return 0;
    return clamp01(sfxVol * prefs.sfxVolume);
  }

  function clearFade() {
    if (fadeTimer) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }

  function stopSlot(slot) {
    try {
      slot.pause();
      slot.currentTime = 0;
      slot.volume = 0;
    } catch { /* ignore */ }
  }

  function attachErrorGuard(el, label) {
    el.onerror = () => {
      console.warn(`[AudioPlayer] 加载失败，已静默忽略：${label}`);
    };
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    // 尝试唤醒 Web AudioContext（如环境支持）
    try {
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
      }
    } catch { /* ignore */ }

    if (pendingBgm) {
      const queued = pendingBgm;
      pendingBgm = null;
      crossfadeBgm(queued);
    }
    notify();
  }

  // 监听用户首次任意交互解锁 Autoplay
  function bindAutoUnlock() {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const onFirstGesture = () => {
      unlock();
      window.removeEventListener("pointerdown", onFirstGesture, true);
      window.removeEventListener("keydown", onFirstGesture, true);
    };
    window.addEventListener("pointerdown", onFirstGesture, true);
    window.addEventListener("keydown", onFirstGesture, true);
  }
  bindAutoUnlock();

  /**
   * 交叉淡入淡出切换 BGM
   * @param {{ bgm_id: string, url: string, volume?: number, loop?: boolean, fade_ms?: number }} payload
   */
  function crossfadeBgm(payload) {
    if (!payload || !payload.url) return { status: "ignored" };
    const bgmId = payload.bgm_id || payload.url;
    const targetTrackVol = clamp01(payload.volume ?? 0.5);
    const hasMultiPool = Array.isArray(payload.pool) && payload.pool.length > 1;
    const nextPool = hasMultiPool ? payload.pool.filter(t => t && t.url).map(t => ({ ...t })) : null;
    const loop = hasMultiPool ? false : (payload.loop !== false);
    const fadeMs = Math.max(0, Number(payload.fade_ms ?? 1200));

    // 同曲不重播：保持无缝播放，并同步最新候选池
    if (currentBgmId === bgmId && unlocked) {
      currentTrackBaseVol = targetTrackVol;
      if (Array.isArray(payload.pool) || payload.pool === null) {
        activePool = nextPool || [];
      }
      const curSlot = slots[activeSlotIdx];
      curSlot.loop = !(activePool.length > 1);
      curSlot.onended = activePool.length > 1 ? () => { playNextRandomFromPool(); } : null;
      curSlot.volume = effectiveBgmVol(targetTrackVol);
      return { status: "same_track_kept", bgm_id: bgmId };
    }

    // 未解锁前先排队，等待首次交互
    if (!unlocked) {
      if (Array.isArray(payload.pool) || payload.pool === null) {
        activePool = nextPool || [];
      }
      pendingBgm = {
        bgm_id: bgmId,
        url: payload.url,
        volume: targetTrackVol,
        loop,
        fade_ms: fadeMs,
        pool: hasMultiPool ? nextPool : payload.pool
      };
      notify();
      return { status: "queued_until_unlock", bgm_id: bgmId };
    }

    clearFade();
    activePool = nextPool || [];

    const oldIdx = activeSlotIdx;
    const newIdx = 1 - activeSlotIdx;
    const oldSlot = slots[oldIdx];
    const newSlot = slots[newIdx];

    oldSlot.onended = null;
    attachErrorGuard(newSlot, `${bgmId} (${payload.url})`);
    newSlot.src = payload.url;
    newSlot.loop = loop;
    newSlot.onended = hasMultiPool ? () => { playNextRandomFromPool(); } : null;
    newSlot.currentTime = 0;
    newSlot.volume = 0;

    const finalVol = effectiveBgmVol(targetTrackVol);
    const oldStartVol = clamp01(oldSlot.volume || 0);
    const hasOldPlaying = Boolean(currentBgmId) && !oldSlot.paused;

    currentBgmId = bgmId;
    currentTrackBaseVol = targetTrackVol;
    activeSlotIdx = newIdx;
    recordRecentPlayed(bgmId);

    const playPromise = newSlot.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(err => {
        // 浏览器策略拦截时退回 pending 队列等待下次点击
        console.warn(`[AudioPlayer] BGM 播放被拦截或加载失败（${bgmId}）：`, err?.message || err);
        if (err && err.name === "NotAllowedError") {
          unlocked = false;
          currentBgmId = null;
          pendingBgm = { bgm_id: bgmId, url: payload.url, volume: targetTrackVol, loop, fade_ms: fadeMs };
          notify();
        }
      });
    }

    if (fadeMs <= 0) {
      newSlot.volume = finalVol;
      if (hasOldPlaying) stopSlot(oldSlot);
      notify();
      return { status: "switched", bgm_id: bgmId, slot: newIdx };
    }

    const stepMs = 40;
    const totalSteps = Math.max(1, Math.round(fadeMs / stepMs));
    let step = 0;

    fadeTimer = setInterval(() => {
      step += 1;
      const ratio = Math.min(1, step / totalSteps);
      newSlot.volume = clamp01(effectiveBgmVol(currentTrackBaseVol) * ratio);
      if (hasOldPlaying) {
        oldSlot.volume = clamp01(oldStartVol * (1 - ratio));
      }
      if (ratio >= 1) {
        clearFade();
        if (hasOldPlaying) stopSlot(oldSlot);
      }
    }, stepMs);

    notify();
    return { status: "crossfading", bgm_id: bgmId, slot: newIdx, fade_ms: fadeMs };
  }

  /**
   * 叠加播放一次性短音效，不打断当前 BGM
   * @param {{ sfx_id?: string, url: string, volume?: number }} payload
   */
  function playSfx(payload) {
    if (!payload || !payload.url) return { status: "ignored" };
    if (prefs.muted || prefs.sfxVolume <= 0) return { status: "muted" };

    const sfxEl = createAudioElement(AudioCtor);
    attachErrorGuard(sfxEl, `${payload.sfx_id || "sfx"} (${payload.url})`);
    sfxEl.src = payload.url;
    sfxEl.loop = false;
    sfxEl.volume = effectiveSfxVol(payload.volume ?? 0.8);

    const p = sfxEl.play();
    if (p && typeof p.catch === "function") {
      p.catch(err => {
        console.warn(`[AudioPlayer] SFX 播放失败（${payload.sfx_id || payload.url}）：`, err?.message || err);
      });
    }
    return { status: "playing", sfx_id: payload.sfx_id || payload.url };
  }

  function setBgmVolume(vol) {
    prefs.bgmVolume = clamp01(vol);
    saveAudioPrefs(prefs);
    if (currentBgmId) {
      slots[activeSlotIdx].volume = effectiveBgmVol(currentTrackBaseVol);
    }
    unlock();
    notify();
  }

  function setSfxVolume(vol) {
    prefs.sfxVolume = clamp01(vol);
    saveAudioPrefs(prefs);
    unlock();
    notify();
  }

  function setMuted(muted) {
    prefs.muted = Boolean(muted);
    saveAudioPrefs(prefs);
    if (currentBgmId) {
      slots[activeSlotIdx].volume = effectiveBgmVol(currentTrackBaseVol);
    }
    unlock();
    notify();
  }

  function pauseBgm() {
    clearFade();
    slots.forEach(s => {
      try { s.pause(); } catch { /* ignore */ }
    });
    notify();
  }

  function resumeBgm() {
    if (!currentBgmId) return;
    unlock();
    const slot = slots[activeSlotIdx];
    slot.volume = effectiveBgmVol(currentTrackBaseVol);
    const p = slot.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
    notify();
  }

  function getState() {
    return {
      unlocked,
      currentBgmId,
      isPlaying: Boolean(currentBgmId && slots[activeSlotIdx] && !slots[activeSlotIdx].paused),
      pendingBgmId: pendingBgm ? pendingBgm.bgm_id : null,
      activeSlotIdx,
      bgmVolume: prefs.bgmVolume,
      sfxVolume: prefs.sfxVolume,
      muted: prefs.muted
    };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    unlock,
    crossfadeBgm,
    updatePool,
    playNextRandomFromPool,
    pauseBgm,
    resumeBgm,
    playSfx,
    setBgmVolume,
    setSfxVolume,
    setMuted,
    getState,
    subscribe
  };
}
