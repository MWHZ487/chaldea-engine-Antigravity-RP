/**
 * Chaldea Engine · 三段式仪式幕间结算界面（interlude.js）
 *
 * 严格遵循月姬 R 深海苍蓝魔术回路视觉体系（#050c19 / #4cc9fa / #7dd3fc / #e0f7ff）；
 * 当结局为 BAD_END / PRUNED_END 时自动切换猩红警报色（#e11d48 / #fb7185 / #ffe4e6）。
 *
 * 仅在 phase === "INTERLUDE" 时挂载，正篇阶段绝不渲染或暴露任何成就内容。
 */

const ENDING_LABELS = {
  TRUE_END: { en: "TRUE END", zh: "真结局 · 宿命收束" },
  GOOD_END: { en: "GOOD END", zh: "良结局 · 余韵未绝" },
  NORMAL_END: { en: "NORMAL END", zh: "普通结局 · 尘埃落定" },
  SPECIAL_END: { en: "SPECIAL END", zh: "特异结局 · 命运之外" },
  BAD_END: { en: "BAD END", zh: "终末败北 · 因果断绝" },
  PRUNED_END: { en: "PRUNED END", zh: "人理剪定 · 事象抹除" },
  RETIRED_END: { en: "WORLD CLOSED", zh: "世界闭合 · 观测终止" }
};

const RARITY_LABELS = {
  bronze: "铜",
  silver: "银",
  gold: "金",
  prismatic: "彩"
};

const BAND_LABELS = {
  CONVERGENCE: "收束",
  DRIFT: "偏离",
  SINGULARITY: "特异化",
  PRUNING_ALERT: "剪定警戒"
};

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return String(iso);
  }
}

export function createInterludeController({
  onJumpNextWorldline,
  onReturnTitle,
  onOpenLoadModal
} = {}) {
  const rootEl = document.getElementById("interlude-overlay");
  if (!rootEl) {
    return {
      open() {},
      close() {},
      isOpen: () => false
    };
  }

  let isOpenFlag = false;
  let currentStep = 1; // 1 | 2 | 3
  let achTab = "session"; // "session" | "codex"
  let codexFilter = "all"; // "all" | "serious" | "meme" | "unlocked"
  let flippedIds = new Set();
  let payloadData = null;

  function isBadEnding(archive) {
    const et = String(archive?.ending_type || "NORMAL_END").toUpperCase();
    return Boolean(archive?.is_bad_ending || et === "BAD_END" || et === "PRUNED_END");
  }

  function renderStep1(archive) {
    const et = String(archive?.ending_type || "NORMAL_END").toUpperCase();
    const label = ENDING_LABELS[et] || ENDING_LABELS.NORMAL_END;
    const stats = archive?.campaign_stats || {};
    const sealsUsed = Number.isFinite(Number(stats.command_seals_used))
      ? Number(stats.command_seals_used)
      : "—";
    const aliveMasters = Array.isArray(stats.alive_masters) ? stats.alive_masters.length : "—";
    const deadMasters = Array.isArray(stats.dead_masters) ? stats.dead_masters.length : 0;
    const aliveServants = Array.isArray(stats.alive_servants) ? stats.alive_servants.length : "—";
    const deadServants = Array.isArray(stats.dead_servants) ? stats.dead_servants.length : 0;
    const bandKey = String(archive?.divergence_band || stats.divergence_band || "CONVERGENCE").toUpperCase();
    const bandText = BAND_LABELS[bandKey] || bandKey;
    const arcs = Array.isArray(archive?.arc_summaries) ? archive.arc_summaries : [];
    const tags = Array.isArray(archive?.fgo_tags) ? archive.fgo_tags : [];
    const keepsakes = Array.isArray(archive?.keepsake_assets) ? archive.keepsake_assets : [];

    const badgeText = String(archive?.ending_badge || "").trim() || label.en;
    const subText = String(archive?.ending_subtitle || "").trim() || label.zh;

    return `
      <section class="il-panel">
        <div class="il-hero">
          <div class="il-ending-badge">${esc(badgeText)}</div>
          <div class="il-ending-sub">${esc(subText)}</div>
          <h1 class="il-ending-title">${esc(archive?.ending_title || "世界线终幕归档")}</h1>
          <div class="il-meta-line">
            <span>世界线：${esc(archive?.latest_worldline || "—")}</span>
            <span>·</span>
            <span>难度：${esc(archive?.difficulty || "STANDARD")}</span>
            <span>·</span>
            <span>观测时间：${esc(formatDate(archive?.created_at))}</span>
          </div>
        </div>

        <div class="il-stats-grid">
          <div class="il-stat-card">
            <span class="il-stat-label">历经日数</span>
            <strong class="il-stat-val">${esc(archive?.total_days ?? 1)} 日</strong>
          </div>
          <div class="il-stat-card">
            <span class="il-stat-label">记录幕数</span>
            <strong class="il-stat-val">${esc(archive?.total_turns ?? 0)} 幕</strong>
          </div>
          <div class="il-stat-card">
            <span class="il-stat-label">偏移档位</span>
            <strong class="il-stat-val">${esc(bandText)}</strong>
          </div>
          <div class="il-stat-card">
            <span class="il-stat-label">令咒消耗</span>
            <strong class="il-stat-val">${esc(sealsUsed)}</strong>
          </div>
          <div class="il-stat-card">
            <span class="il-stat-label">御主存/亡</span>
            <strong class="il-stat-val">${esc(aliveMasters)} / ${esc(deadMasters)}</strong>
          </div>
          <div class="il-stat-card">
            <span class="il-stat-label">从者存/亡</span>
            <strong class="il-stat-val">${esc(aliveServants)} / ${esc(deadServants)}</strong>
          </div>
        </div>

        <div class="il-card">
          <div class="il-card-title">CAMPAIGN EPILOGUE // 战役总评</div>
          <p class="il-summary-text">${esc(archive?.final_summary || "这段世界线的余烬已静静沉入阿卡夏记录。")}</p>
          ${tags.length ? `
            <div class="il-tag-row">
              ${tags.map(t => `<span class="il-tag">${esc(t)}</span>`).join("")}
            </div>
          ` : ""}
        </div>

        ${arcs.length ? `
          <details class="il-details">
            <summary>阶段大总结回顾（共 ${arcs.length} 卷）</summary>
            <div class="il-arc-list">
              ${arcs.map(a => `
                <article class="il-arc-item">
                  <div class="il-arc-head">
                    <strong>${esc(a.title || "未命名阶段")}</strong>
                    <span>${esc(a.day_span || "")}</span>
                  </div>
                  <p>${esc(a.summary || "")}</p>
                </article>
              `).join("")}
            </div>
          </details>
        ` : ""}

        ${keepsakes.length ? `
          <div class="il-card">
            <div class="il-card-title">KEEPSAKES // 遗留礼装与持有物</div>
            <div class="il-keepsake-list">
              ${keepsakes.map(k => `
                <div class="il-keepsake-item">
                  <span class="il-keepsake-name">${esc(k.name)}</span>
                  <span class="il-keepsake-kind">${esc(k.kind || "持有物")}</span>
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}
      </section>
    `;
  }

  function renderFlipCard(item) {
    const flipped = flippedIds.has(item.id);
    const catLabel = item.category === "meme" ? "玩梗" : "正经";
    const rarity = String(item.rarity || "bronze").toLowerCase();
    const rarityText = RARITY_LABELS[rarity] || "铜";
    return `
      <div class="ach-card ${flipped ? "is-flipped" : ""} ach-rarity-${esc(rarity)}" data-ach-id="${esc(item.id)}" role="button" tabindex="0" aria-label="${flipped ? esc(item.title) : "点击翻开因果成就"}">
        <div class="ach-card-inner">
          <div class="ach-face ach-face-back">
            <span class="ach-new-pill">NEW</span>
            <div class="ach-crest" aria-hidden="true">❖</div>
            <div class="ach-back-label">${esc(rarityText)} · ${esc(catLabel)}</div>
            <div class="ach-back-hint">点击翻开</div>
          </div>
          <div class="ach-face ach-face-front">
            <div class="ach-front-meta">
              <span class="ach-cat-tag ach-cat-${esc(item.category || "serious")}">${esc(catLabel)}</span>
              <span class="ach-rar-tag">${esc(rarityText)}</span>
            </div>
            <h4 class="ach-title">${esc(item.title)}</h4>
            <p class="ach-cond">${esc(item.condition_hint || "")}</p>
            ${item.unlock_note ? `<div class="ach-ai-note">${esc(item.unlock_note)}</div>` : ""}
          </div>
        </div>
      </div>
    `;
  }

  function renderCodexItem(item) {
    const rarity = String(item.rarity || "bronze").toLowerCase();
    const rarityText = RARITY_LABELS[rarity] || "铜";
    const catLabel = item.category === "meme" ? "玩梗" : "正经";
    const stateCls = item.unlocked ? "is-unlocked" : (item.hidden ? "is-hidden-locked" : "is-locked");
    return `
      <article class="codex-card ${stateCls} ach-rarity-${esc(rarity)}">
        <div class="ach-front-meta">
          <span class="ach-cat-tag ach-cat-${esc(item.category || "serious")}">${esc(catLabel)}</span>
          <span class="ach-rar-tag">${esc(rarityText)}</span>
          ${item.unlocked ? `<span class="codex-done-mark">已刻录</span>` : `<span class="codex-lock-mark">${item.hidden ? "隐藏" : "未达成"}</span>`}
        </div>
        <h4 class="codex-title">${esc(item.title)}</h4>
        <p class="codex-cond">${esc(item.condition_hint || "")}</p>
        ${item.unlocked && item.unlock_note ? `<div class="ach-ai-note">${esc(item.unlock_note)}</div>` : ""}
        ${item.unlocked ? `<div class="codex-foot">${esc(item.worldline || "")} · ${esc(formatDate(item.unlocked_at))}</div>` : ""}
      </article>
    `;
  }

  function renderStep2() {
    const newly = Array.isArray(payloadData?.newly_unlocked) ? payloadData.newly_unlocked : [];
    const epitaph = payloadData?.custom_epitaph || payloadData?.archive?.custom_epitaph || null;
    const codex = payloadData?.codex || { unlocked_count: 0, total_count: 0, items: [] };
    const allItems = Array.isArray(codex.items) ? codex.items : [];

    const filteredCodex = allItems.filter(it => {
      if (codexFilter === "serious") return it.category === "serious";
      if (codexFilter === "meme") return it.category === "meme";
      if (codexFilter === "unlocked") return Boolean(it.unlocked);
      return true;
    });

    const unflippedCount = newly.filter(x => !flippedIds.has(x.id)).length;

    return `
      <section class="il-panel">
        ${epitaph && epitaph.title ? `
          <div class="il-epitaph-card">
            <div class="il-epitaph-kicker">SAINT GRAPH EPITAPH // 本局专属灵基铭牌</div>
            <h2 class="il-epitaph-title">「${esc(epitaph.title)}」</h2>
            ${epitaph.desc ? `<p class="il-epitaph-desc">${esc(epitaph.desc)}</p>` : ""}
          </div>
        ` : ""}

        <div class="il-subtabs">
          <button type="button" class="il-subtab ${achTab === "session" ? "active" : ""}" data-ach-tab="session">
            本局新解锁（${newly.length}）
          </button>
          <button type="button" class="il-subtab ${achTab === "codex" ? "active" : ""}" data-ach-tab="codex">
            历代全成就图鉴（${esc(codex.unlocked_count ?? 0)} / ${esc(codex.total_count ?? 0)}）
          </button>
          ${achTab === "session" && newly.length > 0 && unflippedCount > 0 ? `
            <button type="button" class="il-btn-inline" id="il-flip-all-btn">全部翻开</button>
          ` : ""}
        </div>

        ${achTab === "session" ? (
          newly.length > 0
            ? `<div class="ach-flip-grid">${newly.map(renderFlipCard).join("")}</div>`
            : `<div class="il-empty-card">
                <div class="ach-crest" aria-hidden="true">◇</div>
                <p>本局未解锁新的预设成就（或使用了离线基础结案）。</p>
                <p class="il-muted">你可以切换至「历代全成就图鉴」查阅已刻录的因果记录。</p>
              </div>`
        ) : `
          <div class="il-filter-row">
            ${[
              ["all", "全部"],
              ["serious", "正经"],
              ["meme", "玩梗"],
              ["unlocked", "已解锁"]
            ].map(([k, lbl]) => `
              <button type="button" class="il-filter-chip ${codexFilter === k ? "active" : ""}" data-codex-filter="${k}">${lbl}</button>
            `).join("")}
          </div>
          <div class="codex-grid">
            ${filteredCodex.length
              ? filteredCodex.map(renderCodexItem).join("")
              : `<div class="il-empty-card"><p>当前筛选下暂无记录。</p></div>`
            }
          </div>
        `}
      </section>
    `;
  }

  function renderStep3(archive) {
    const bad = isBadEnding(archive);
    const talents = Array.isArray(archive?.inherited_talents) ? archive.inherited_talents : [];
    const keepsakes = Array.isArray(archive?.keepsake_assets) ? archive.keepsake_assets : [];
    const eligible = Boolean(archive?.heroic_spirit_eligible);

    return `
      <section class="il-panel il-panel-narrow">
        <div class="il-card il-inherit-preview">
          <div class="il-card-title">LEGACY TRANSFER // 跨周目继承预览</div>
          <div class="il-inherit-head">
            <h3>${esc(archive?.master_name || archive?.master_id || "未知御主")}</h3>
            <span class="il-elig-pill ${eligible ? "ok" : "warn"}">
              ${eligible ? "英灵座资格已开启" : "失败终局 · 仍保留成就与御主记录"}
            </span>
          </div>
          <div class="il-stats-grid il-stats-compact">
            <div class="il-stat-card">
              <span class="il-stat-label">属性 / 阵营</span>
              <strong class="il-stat-val">${esc(archive?.attribute || "人")} · ${esc(archive?.alignment || "中立·中庸")}</strong>
            </div>
            <div class="il-stat-card">
              <span class="il-stat-label">继承技能预算</span>
              <strong class="il-stat-val">${esc(archive?.coc_skill_points ?? 30)} pt</strong>
            </div>
            <div class="il-stat-card">
              <span class="il-stat-label">保留特质 / 礼装</span>
              <strong class="il-stat-val">${talents.length} / ${keepsakes.length}</strong>
            </div>
          </div>
        </div>

        <div class="il-exit-actions">
          ${bad ? `
            <button type="button" class="il-btn-primary" id="il-action-load">回溯存档 · 读档重来</button>
            <button type="button" class="il-btn-secondary" id="il-action-next">携此档案跃迁下一世界线</button>
            <button type="button" class="il-btn-ghost" id="il-action-title">封存档案 · 返回标题</button>
          ` : `
            <button type="button" class="il-btn-primary" id="il-action-next">携此档案跃迁下一世界线</button>
            <button type="button" class="il-btn-secondary" id="il-action-title">封存档案 · 返回标题</button>
            <button type="button" class="il-btn-ghost" id="il-action-load">回溯存档 · 读档重来</button>
          `}
        </div>
      </section>
    `;
  }

  function render() {
    if (!isOpenFlag || !payloadData) return;
    const archive = payloadData.archive || {};
    const bad = isBadEnding(archive);
    const isSpecial = String(archive?.ending_type || "").toUpperCase() === "SPECIAL_END";
    rootEl.dataset.endingTheme = bad ? "crimson" : (isSpecial ? "special" : "azure");

    const steps = [
      [1, "终幕铭牌与纪要"],
      [2, "因果翻牌与成就馆"],
      [3, "跃迁出口"]
    ];

    rootEl.innerHTML = `
      <div class="il-backdrop-grid" aria-hidden="true"></div>
      <div class="il-shell">
        <header class="il-topbar">
          <div class="il-brand">INTERLUDE // 幕间</div>
          <nav class="il-stepper" aria-label="幕间流程">
            ${steps.map(([num, label]) => `
              <button type="button" class="il-step-btn ${currentStep === num ? "active" : ""}" data-il-step="${num}">
                <span class="il-step-num">0${num}</span>
                <span class="il-step-lbl">${label}</span>
              </button>
            `).join("")}
          </nav>
          <div class="il-top-spacer">${esc(archive.archive_id || "")}</div>
        </header>

        <main class="il-body">
          ${currentStep === 1 ? renderStep1(archive) : currentStep === 2 ? renderStep2() : renderStep3(archive)}
        </main>

        <footer class="il-footer">
          <button type="button" class="il-nav-btn" id="il-prev-btn" ${currentStep === 1 ? "disabled" : ""}>← 上一步</button>
          <span class="il-footer-dots">
            ${steps.map(([num]) => `<i class="${currentStep === num ? "active" : ""}"></i>`).join("")}
          </span>
          <button type="button" class="il-nav-btn il-nav-next" id="il-next-btn" ${currentStep === 3 ? "disabled" : ""}>下一步 →</button>
        </footer>
      </div>
    `;

    bindEvents(archive);
  }

  function bindEvents(archive) {
    rootEl.querySelectorAll("[data-il-step]").forEach(btn => {
      btn.addEventListener("click", () => {
        currentStep = Number(btn.dataset.ilStep) || 1;
        render();
      });
    });

    const prevBtn = rootEl.querySelector("#il-prev-btn");
    const nextBtn = rootEl.querySelector("#il-next-btn");
    if (prevBtn) prevBtn.addEventListener("click", () => {
      if (currentStep > 1) {
        currentStep -= 1;
        render();
      }
    });
    if (nextBtn) nextBtn.addEventListener("click", () => {
      if (currentStep < 3) {
        currentStep += 1;
        render();
      }
    });

    rootEl.querySelectorAll("[data-ach-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        achTab = btn.dataset.achTab || "session";
        render();
      });
    });

    rootEl.querySelectorAll("[data-codex-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        codexFilter = btn.dataset.codexFilter || "all";
        render();
      });
    });

    rootEl.querySelectorAll(".ach-card[data-ach-id]").forEach(card => {
      const flip = () => {
        const aid = card.dataset.achId;
        if (!aid || flippedIds.has(aid)) return;
        flippedIds.add(aid);
        card.classList.add("is-flipped");
        const flipAll = rootEl.querySelector("#il-flip-all-btn");
        const newly = Array.isArray(payloadData?.newly_unlocked) ? payloadData.newly_unlocked : [];
        if (flipAll && newly.every(x => flippedIds.has(x.id))) flipAll.remove();
      };
      card.addEventListener("click", flip);
      card.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          flip();
        }
      });
    });

    const flipAllBtn = rootEl.querySelector("#il-flip-all-btn");
    if (flipAllBtn) {
      flipAllBtn.addEventListener("click", () => {
        const cards = Array.from(rootEl.querySelectorAll(".ach-card[data-ach-id]"));
        cards.forEach((card, idx) => {
          const aid = card.dataset.achId;
          if (!aid || flippedIds.has(aid)) return;
          setTimeout(() => {
            flippedIds.add(aid);
            card.classList.add("is-flipped");
          }, idx * 140);
        });
        flipAllBtn.remove();
      });
    }

    const actNext = rootEl.querySelector("#il-action-next");
    const actTitle = rootEl.querySelector("#il-action-title");
    const actLoad = rootEl.querySelector("#il-action-load");
    if (actNext) actNext.addEventListener("click", () => {
      if (typeof onJumpNextWorldline === "function") onJumpNextWorldline(archive.archive_id || null);
    });
    if (actTitle) actTitle.addEventListener("click", () => {
      if (typeof onReturnTitle === "function") onReturnTitle();
    });
    if (actLoad) actLoad.addEventListener("click", () => {
      if (typeof onOpenLoadModal === "function") onOpenLoadModal();
    });
  }

  function open(data) {
    payloadData = data || {};
    currentStep = 1;
    achTab = (Array.isArray(payloadData.newly_unlocked) && payloadData.newly_unlocked.length > 0) ? "session" : "codex";
    codexFilter = "all";
    flippedIds = new Set();
    isOpenFlag = true;
    rootEl.hidden = false;
    render();
  }

  function close() {
    isOpenFlag = false;
    rootEl.hidden = true;
    rootEl.innerHTML = "";
    payloadData = null;
  }

  return {
    open,
    close,
    isOpen: () => isOpenFlag
  };
}
