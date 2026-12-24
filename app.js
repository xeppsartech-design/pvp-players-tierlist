const SUPABASE_URL = "https://dzvykwoccbkutgjuugsx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_KLOH-GR1_jSkG0hU9DcrmQ_n9V10Kng";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const TIER_ORDER = {
  HT1: 1, MT1: 2, LT1: 3,
  HT2: 4, MT2: 5, LT2: 6,
  HT3: 7, MT3: 8, LT3: 9,
  HT4: 10, MT4: 11, LT4: 12,
  HT5: 13, MT5: 14, LT5: 15
};

const TIER_COLUMNS = [
  { num: 1, label: "Tier 1", icon: "fa-trophy", cls: "col-tier-1" },
  { num: 2, label: "Tier 2", icon: "fa-medal",  cls: "col-tier-2" },
  { num: 3, label: "Tier 3", icon: "fa-award",  cls: "col-tier-3" },
  { num: 4, label: "Tier 4", icon: "fa-shield", cls: "col-tier-4" },
  { num: 5, label: "Tier 5", icon: "fa-star",   cls: "col-tier-5" }
];

const MODE_NAMES = {
  vanilla: "Crystal",
  sword: "Sword",
  nethpot: "NetherPot",
  uhc: "UHC",
  axe: "Axe",
  pot: "Diamond Pot",
  smp: "SMP",
  mace: "Mace",
  spearmace: "Spear Mace",
  dsmp: "DSMP"
};

const MODE_ORDER = [
  "vanilla", "sword", "nethpot", "uhc", "axe",
  "pot", "smp", "mace", "spearmace", "dsmp"
];

let allPlayers = [];
let currentMode = "overall";
let currentRegion = "ALL";

const mainContainer = document.getElementById("mainContainer");
const statusMsg = document.getElementById("statusMsg");
const leaderboardCard = document.getElementById("leaderboardCard");
const table = document.getElementById("leaderboardTable");
const tbody = document.getElementById("leaderboardBody");
const podiumSection = document.getElementById("podiumSection");
const modeHeaderBar = document.getElementById("modeHeaderBar");
const tierColumnsSection = document.getElementById("tierColumnsSection");
const searchInput = document.getElementById("searchInput");

// --- UTILIDADES ---
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeMcUuid(uuid) {
  return String(uuid || "").replace(/-/g, "").trim().toLowerCase();
}

// --- RESOLUCIÓN DE UUID REAL + CASCADA UNIFICADA DE SKINS (2D Y 3D) ---
const uuidCache = new Map();
const uuidInFlight = new Map();

async function resolveRealUuid(username, existingUuid = "") {
  const clean = normalizeMcUuid(existingUuid);
  if (clean) return clean;

  const key = String(username || "").trim().toLowerCase();
  if (!key) return "";
  if (uuidCache.has(key)) return uuidCache.get(key);
  if (uuidInFlight.has(key)) return uuidInFlight.get(key);

  const promise = (async () => {
    try {
      const res = await fetch(`https://playerdb.co/api/player/minecraft/${encodeURIComponent(username)}`);
      if (res.ok) {
        const json = await res.json();
        const rawId = json?.data?.player?.raw_id || json?.data?.player?.id || "";
        const resolved = normalizeMcUuid(rawId);
        if (resolved) {
          uuidCache.set(key, resolved);
          return resolved;
        }
      }
    } catch (err) {
      console.warn("No se pudo resolver UUID vía playerdb:", err);
    }

    uuidCache.set(key, "");
    return "";
  })();

  uuidInFlight.set(key, promise);
  try {
    return await promise;
  } finally {
    uuidInFlight.delete(key);
  }
}

function buildAvatarSkinCandidates(player, size = 64) {
  const cleanUuid = normalizeMcUuid(player?.mc_uuid);
  const rawName = String(player?.username || "MHF_Steve").trim();
  const nameRef = encodeURIComponent(rawName);
  const urls = [];

  if (cleanUuid) {
    urls.push(`https://visage.surgeplay.com/face/${size}/${cleanUuid}`);
    urls.push(`https://crafatar.com/avatars/${cleanUuid}?size=${size}&overlay`);
    urls.push(`https://mc-heads.net/avatar/${cleanUuid}/${size}`);
  } else {
    urls.push(`https://mc-heads.net/avatar/${nameRef}/${size}`);
  }
  urls.push(`https://mc-heads.net/avatar/MHF_Steve/${size}`);

  return [...new Set(urls)];
}

function buildBodySkinCandidates(player, size = 160) {
  const cleanUuid = normalizeMcUuid(player?.mc_uuid);
  const rawName = String(player?.username || "MHF_Steve").trim();
  const primaryRef = encodeURIComponent(cleanUuid || rawName);
  const nameRef = encodeURIComponent(rawName);
  const urls = [];

  if (cleanUuid) {
    urls.push(`https://visage.surgeplay.com/full/${size}/${cleanUuid}`);
    urls.push(`https://crafatar.com/renders/body/${cleanUuid}?scale=6&overlay`);
  }
  urls.push(`https://visage.surgeplay.com/full/${size}/${nameRef}`);
  urls.push(`https://mc-heads.net/body/${primaryRef}/${size}`);
  urls.push(`https://mc-heads.net/body/MHF_Steve/${size}`);

  return [...new Set(urls)];
}

async function mountProfileSkin(imgEl, player, size = 160) {
  if (!imgEl) return;

  const realUuid = await resolveRealUuid(player?.username, player?.mc_uuid);
  if (realUuid && player && !normalizeMcUuid(player.mc_uuid)) {
    player.mc_uuid = realUuid;
  }

  const enrichedPlayer = { ...player, mc_uuid: realUuid || player?.mc_uuid };
  const candidates = buildBodySkinCandidates(enrichedPlayer, size);
  let index = 0;

  const tryNext = () => {
    if (!imgEl.isConnected || index >= candidates.length) {
      imgEl.onerror = null;
      imgEl.onload = null;
      return;
    }
    imgEl.src = candidates[index++];
  };

  imgEl.onerror = tryNext;
  imgEl.onload = () => {
    if (imgEl.naturalWidth <= 1 || imgEl.naturalHeight <= 1) {
      tryNext();
    }
  };

  tryNext();
}

function getAvatarUrl(player) {
  return buildAvatarSkinCandidates(player, 64)[0];
}

window.handleAvatarError = function (img) {
  const step = Number(img.dataset.errStep || 0) + 1;
  const candidates = buildAvatarSkinCandidates(
    { username: img.dataset.user || "MHF_Steve", mc_uuid: img.dataset.uuid || "" },
    64
  );

  if (step < candidates.length) {
    img.dataset.errStep = String(step);
    img.src = candidates[step];
  } else {
    img.onerror = null;
  }
};

async function hydrateVisibleAvatars(containerEl) {
  if (!containerEl) return;
  const imgs = Array.from(containerEl.querySelectorAll("img[data-user]"))
    .filter(img => !normalizeMcUuid(img.dataset.uuid));

  if (imgs.length === 0) return;

  const batchSize = 4;
  for (let i = 0; i < imgs.length; i += batchSize) {
    const batch = imgs.slice(i, i + batchSize);
    await Promise.all(batch.map(async (img) => {
      if (!img.isConnected) return;
      const username = img.dataset.user;
      const realUuid = await resolveRealUuid(username, "");
      if (!realUuid || !img.isConnected) return;

      const player = allPlayers.find(p => p.username.toLowerCase() === username.toLowerCase());
      if (player) player.mc_uuid = realUuid;

      img.dataset.uuid = realUuid;
      img.dataset.errStep = "0";
      img.onerror = function () { window.handleAvatarError(this); };
      img.src = `https://visage.surgeplay.com/face/64/${realUuid}`;
    }));
  }
}

function getTierNumber(tierCode) {
  const m = String(tierCode || "").toUpperCase().match(/[HML]T([1-5])/);
  return m ? Number(m[1]) : null;
}

function getSubTierClass(tierCode) {
  const c = String(tierCode || "").toUpperCase();
  if (c.startsWith("HT")) return "sub-ht";
  if (c.startsWith("MT")) return "sub-mt";
  return "sub-lt";
}

function getSubTierArrows(tierCode) {
  const c = String(tierCode || "").toUpperCase();
  if (c.startsWith("HT")) return '<i class="fa-solid fa-angles-up sub-arrow-ht" title="High Tier"></i>';
  if (c.startsWith("MT")) return '<i class="fa-solid fa-angle-up sub-arrow-mt" title="Mid Tier"></i>';
  return '<i class="fa-solid fa-minus sub-arrow-lt" title="Low Tier"></i>';
}

function isTierRetired(info) {
  return Boolean(info && (info.is_retired || info.retired));
}

// --- NAVEGACIÓN SUPERIOR ---
const viewRanking = document.getElementById("view-ranking");
const viewTiersInfo = document.getElementById("view-tiers-info");
const viewAbout = document.getElementById("view-about");

function switchView(viewName) {
  document.querySelectorAll(".nav-link").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  viewRanking.classList.toggle("hidden", viewName !== "home" && viewName !== "ranking");
  viewTiersInfo.classList.toggle("hidden", viewName !== "tiers-info");
  viewAbout.classList.toggle("hidden", viewName !== "about");

  if (viewName === "ranking") {
    viewRanking.scrollIntoView({ behavior: "smooth" });
  }
}

document.getElementById("mainNav").addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-link");
  if (!btn) return;
  switchView(btn.dataset.view);
});

document.querySelector(".logo").addEventListener("click", (e) => {
  e.preventDefault();
  switchView("home");
});

// --- CARGAR RANKING DESDE SUPABASE ---
async function loadLeaderboard() {
  statusMsg.textContent = "Cargando ranking...";
  statusMsg.classList.remove("hidden");
  leaderboardCard.classList.remove("hidden");
  table.classList.add("hidden");
  tierColumnsSection.classList.add("hidden");
  modeHeaderBar.classList.add("hidden");

  const [lbRes, playersRes] = await Promise.all([
    db.from("leaderboard_overall").select("*"),
    db.from("players").select("username, mc_uuid")
  ]);

  if (lbRes.error) {
    statusMsg.textContent = "Error al conectar con Supabase: " + lbRes.error.message;
    return;
  }

  const uuidByUser = new Map();
  if (!playersRes.error && Array.isArray(playersRes.data)) {
    for (const row of playersRes.data) {
      const clean = normalizeMcUuid(row.mc_uuid);
      if (row.username && clean) {
        uuidByUser.set(row.username.toLowerCase(), clean);
      }
    }
  }

  allPlayers = (lbRes.data || [])
    .slice()
    .sort((a, b) => Number(b.total_points) - Number(a.total_points))
    .map((p, idx) => {
      const cleanUuid =
        normalizeMcUuid(p.mc_uuid) ||
        uuidByUser.get(String(p.username || "").toLowerCase()) ||
        "";
      return { ...p, mc_uuid: cleanUuid, overallRank: idx + 1 };
    });

  renderCurrentView();
}

function getCombatTitle(points) {
  if (points >= 400) return { label: "Combat Grandmaster", cls: "title-gm" };
  if (points >= 250) return { label: "Combat Master", cls: "title-master" };
  if (points >= 100) return { label: "Combat Ace", cls: "title-ace" };
  if (points >= 50)  return { label: "Combat Specialist", cls: "title-spec" };
  if (points >= 20)  return { label: "Combat Cadet", cls: "title-cadet" };
  return { label: "Combat Rookie", cls: "title-rookie" };
}

function buildTiersHtml(tiersObj) {
  return Object.entries(tiersObj || {})
    .filter(([mode]) => currentMode === "overall" || mode === currentMode)
    .sort(([modeA], [modeB]) => {
      const indexA = MODE_ORDER.indexOf(modeA);
      const indexB = MODE_ORDER.indexOf(modeB);
      return (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB);
    })
    .map(([mode, info]) => {
      const modeLabel = MODE_NAMES[mode] || mode;
      const retired = isTierRetired(info);
      const tooltip = retired
        ? `${modeLabel} • ${info.tier} (Retirado)`
        : `${modeLabel} • ${info.tier}`;
      return `
        <div class="tier-pill tier-${info.tier} ${retired ? "tier-retired" : ""}" data-tooltip="${escapeHtml(tooltip)}">
          <div class="tier-icon-wrap">
            <img src="icons/${mode}.png" alt="${escapeHtml(modeLabel)}" class="tier-mode-icon" />
          </div>
          <span class="tier-code">${escapeHtml(info.tier)}</span>
        </div>
      `;
    }).join("");
}

// --- RENDER PRINCIPAL: OVERALL O TABLAS POR MODALIDAD ---
function renderCurrentView() {
  const isModeBoard = currentMode !== "overall";
  mainContainer?.classList.toggle("wide-mode", isModeBoard);

  if (isModeBoard) {
    renderModeTierColumns();
  } else {
    renderOverallLeaderboard();
  }
}

// --- VISTA 1: OVERALL (TABLA COMPLETA ESTILO PVPTIERS) ---
function renderOverallLeaderboard() {
  modeHeaderBar.classList.add("hidden");
  tierColumnsSection.classList.add("hidden");
  podiumSection.classList.add("hidden");
  podiumSection.innerHTML = "";
  leaderboardCard.classList.remove("hidden");

  const query = searchInput.value.trim().toLowerCase();

  const list = allPlayers.filter(p =>
    p.username.toLowerCase().includes(query) &&
    (currentRegion === "ALL" || p.region === currentRegion)
  );

  const countEl = document.getElementById("playerCount");
  if (countEl) {
    countEl.textContent = `${list.length} ${list.length === 1 ? "jugador" : "jugadores"}`;
  }

  if (list.length === 0) {
    statusMsg.textContent = "Aún no hay jugadores registrados en esta vista.";
    statusMsg.classList.remove("hidden");
    table.classList.add("hidden");
    return;
  }

  statusMsg.classList.add("hidden");
  table.classList.remove("hidden");

  tbody.innerHTML = list.map((p, index) => {
    const rank = (query !== "" && currentRegion === "ALL") ? p.overallRank : index + 1;
    const rankClass = rank <= 3 ? `rank-${rank}` : "";
    const pts = Number(p.total_points);
    const title = getCombatTitle(pts);
    const tiersHtml = buildTiersHtml(p.tiers);
    const safeName = escapeHtml(p.username);
    const safeUuid = escapeHtml(normalizeMcUuid(p.mc_uuid));
    const crownIcon = rank === 1 ? '<i class="fa-solid fa-crown rank-crown"></i>' : "";

    return `
      <tr class="player-row ${rankClass} clickable-player" data-player="${safeName}">
        <td class="rank-cell">
          <span class="rank-badge">${crownIcon}${rank}.</span>
        </td>
        <td>
          <div class="player-info">
            <img class="skin-head"
                 src="${getAvatarUrl(p)}"
                 data-user="${safeName}"
                 data-uuid="${safeUuid}"
                 onerror="handleAvatarError(this)"
                 alt="${safeName}" />
            <div class="player-meta">
              <span class="player-name">${safeName}</span>
              <span class="player-title ${title.cls}">
                <i class="fa-solid fa-diamond"></i> ${title.label}
              </span>
            </div>
          </div>
        </td>
        <td>
          <span class="region-badge region-${escapeHtml(p.region)}">${escapeHtml(p.region)}</span>
        </td>
        <td class="points-cell">
          <span class="pts-num">${pts}</span>
          <span class="pts-label">pts</span>
        </td>
        <td>
          <div class="tiers-list">${tiersHtml || '<span class="no-tiers">—</span>'}</div>
        </td>
      </tr>
    `;
  }).join("");

  hydrateVisibleAvatars(tbody);
}

// --- VISTA 2: TABLAS DE 5 TIERS POR MODALIDAD (ESTILO PVPTIERS) ---
function renderModeTierColumns() {
  podiumSection.classList.add("hidden");
  leaderboardCard.classList.add("hidden");
  table.classList.add("hidden");

  const query = searchInput.value.trim().toLowerCase();
  const modeLabel = MODE_NAMES[currentMode] || currentMode;

  const playersInMode = allPlayers.filter(p =>
    p.tiers &&
    p.tiers[currentMode] &&
    p.username.toLowerCase().includes(query) &&
    (currentRegion === "ALL" || p.region === currentRegion)
  );

  const countEl = document.getElementById("playerCount");
  if (countEl) {
    countEl.textContent = `${playersInMode.length} ${playersInMode.length === 1 ? "jugador" : "jugadores"} en ${modeLabel}`;
  }

  modeHeaderBar.classList.remove("hidden");
  modeHeaderBar.innerHTML = `
    <div class="mode-header-title">
      <img src="icons/${currentMode}.png" alt="${escapeHtml(modeLabel)}" class="mode-header-icon" />
      <h2>${escapeHtml(modeLabel)} Tierlist</h2>
    </div>
    <div class="subtier-legend">
      <span class="legend-item"><i class="fa-solid fa-angles-up sub-arrow-ht"></i> High Tier (HT)</span>
      <span class="legend-item"><i class="fa-solid fa-angle-up sub-arrow-mt"></i> Mid Tier (MT)</span>
      <span class="legend-item"><i class="fa-solid fa-minus sub-arrow-lt"></i> Low Tier (LT)</span>
    </div>
  `;

  const buckets = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  for (const p of playersInMode) {
    const info = p.tiers[currentMode];
    const tNum = getTierNumber(info.tier);
    if (tNum && buckets[tNum]) {
      buckets[tNum].push(p);
    }
  }

  for (const num of [1, 2, 3, 4, 5]) {
    buckets[num].sort((a, b) => {
      const infoA = a.tiers[currentMode];
      const infoB = b.tiers[currentMode];
      const orderDiff = (TIER_ORDER[infoA.tier] || 99) - (TIER_ORDER[infoB.tier] || 99);
      if (orderDiff !== 0) return orderDiff;
      const retDiff = Number(isTierRetired(infoA)) - Number(isTierRetired(infoB));
      if (retDiff !== 0) return retDiff;
      const ptsDiff = Number(b.total_points) - Number(a.total_points);
      if (ptsDiff !== 0) return ptsDiff;
      return a.username.localeCompare(b.username);
    });
  }

  tierColumnsSection.classList.remove("hidden");
  tierColumnsSection.innerHTML = TIER_COLUMNS.map(col => {
    const list = buckets[col.num];
    const rowsHtml = list.length
      ? list.map(p => {
          const info = p.tiers[currentMode];
          const tierCode = info.tier;
          const subCls = getSubTierClass(tierCode);
          const arrowHtml = getSubTierArrows(tierCode);
          const retired = isTierRetired(info);
          const safeName = escapeHtml(p.username);
          const safeUuid = escapeHtml(normalizeMcUuid(p.mc_uuid));

          return `
            <div class="tier-player-card ${subCls} ${retired ? "is-retired" : ""} clickable-player" data-player="${safeName}">
              <div class="tier-player-left">
                <span class="tier-sub-indicator">${arrowHtml}</span>
                <img class="tier-player-head"
                     src="${getAvatarUrl(p)}"
                     data-user="${safeName}"
                     data-uuid="${safeUuid}"
                     onerror="handleAvatarError(this)"
                     alt="${safeName}" />
                <div class="tier-player-name-wrap">
                  <span class="tier-player-name">${safeName}</span>
                  ${retired ? '<span class="retired-tag">Retirado</span>' : ""}
                </div>
              </div>
              <div class="tier-player-right">
                <span class="mini-tier-code tier-${escapeHtml(tierCode)}">${escapeHtml(tierCode)}</span>
                <span class="mini-region region-${escapeHtml(p.region)}">${escapeHtml(p.region)}</span>
              </div>
            </div>
          `;
        }).join("")
      : `<div class="tier-col-empty">Sin jugadores</div>`;

    return `
      <div class="tier-col ${col.cls}">
        <div class="tier-col-header">
          <div class="tier-col-title">
            <i class="fa-solid ${col.icon}"></i>
            <span>${col.label}</span>
          </div>
          <span class="tier-col-count">${list.length}</span>
        </div>
        <div class="tier-col-body">
          ${rowsHtml}
        </div>
      </div>
    `;
  }).join("");

  hydrateVisibleAvatars(tierColumnsSection);
}

// --- MODAL DE PERFIL DE JUGADOR (ESTILO PVPTIERS) ---
const profileModal = document.getElementById("playerProfileModal");
const profileModalBody = document.getElementById("profileModalBody");

function openPlayerProfile(username) {
  const player = allPlayers.find(p => p.username.toLowerCase() === username.toLowerCase());
  if (!player) return;

  const pts = Number(player.total_points);
  const title = getCombatTitle(pts);
  const safeName = escapeHtml(player.username);
  const tiersObj = player.tiers || {};

  const activeModes = [];
  const retiredModes = [];

  for (const mode of MODE_ORDER) {
    const info = tiersObj[mode];
    if (!info) continue;
    if (isTierRetired(info)) {
      retiredModes.push({ mode, info });
    } else {
      activeModes.push({ mode, info });
    }
  }

  const renderSlot = ({ mode, info }) => {
    const modeLabel = MODE_NAMES[mode] || mode;
    const retired = isTierRetired(info);
    return `
      <div class="p-tier-slot ${retired ? "is-retired" : ""}" title="${escapeHtml(modeLabel)} • ${escapeHtml(info.tier)}">
        <div class="p-tier-hex tier-${escapeHtml(info.tier)}">
          <img src="icons/${mode}.png" alt="${escapeHtml(modeLabel)}" class="p-tier-icon" />
        </div>
        <span class="p-tier-badge tier-${escapeHtml(info.tier)}">${escapeHtml(info.tier)}</span>
      </div>
    `;
  };

  const activeHtml = activeModes.length
    ? activeModes.map(renderSlot).join("")
    : MODE_ORDER.slice(0, 6).map(() => `
        <div class="p-tier-slot is-empty" title="Sin tier">
          <div class="p-tier-hex"><span>?</span></div>
          <span class="p-tier-badge">—</span>
        </div>
      `).join("");

  const retiredSectionHtml = retiredModes.length
    ? `
      <div class="p-section-label">Retirados</div>
      <div class="p-tiers-row">
        ${retiredModes.map(renderSlot).join("")}
      </div>
    `
    : "";

  const rankMedalClass = player.overallRank <= 3 ? `medal-${player.overallRank}` : "medal-default";

  profileModalBody.innerHTML = `
    <div class="p-card">
      <div class="p-header">
        <h2 class="p-username">${safeName}</h2>
        <div class="p-meta-bar">
          <span class="region-badge region-${escapeHtml(player.region)}">${escapeHtml(player.region)}</span>
          <span class="p-title-pill ${title.cls}">
            <i class="fa-solid fa-diamond"></i> ${title.label}
          </span>
          <div class="p-overall-pill">
            <img src="icons/overall.png" alt="Overall" class="p-overall-icon" />
            <span class="p-overall-label">OVERALL</span>
            <span class="p-overall-pts">${pts}</span>
            <span class="p-overall-unit">pts</span>
          </div>
        </div>
      </div>

      <div class="p-skin-stage">
        <img class="p-skin-3d" id="profileSkinImg" alt="${safeName}" />
        <div class="p-rank-medal ${rankMedalClass}">
          <i class="fa-solid fa-star"></i>
          <span>#${player.overallRank}</span>
        </div>
      </div>

      <div class="p-actions">
        <a href="https://namemc.com/profile/${encodeURIComponent(player.username)}"
           target="_blank" rel="noopener noreferrer" class="p-namemc-btn">
          <i class="fa-solid fa-cube"></i> NameMC
        </a>
      </div>

      <div class="p-section-label">Tiers</div>
      <div class="p-tiers-row">
        ${activeHtml}
      </div>

      ${retiredSectionHtml}
    </div>
  `;

  profileModal.classList.remove("hidden");

  const skinImg = document.getElementById("profileSkinImg");
  mountProfileSkin(skinImg, player, 160);
}

document.getElementById("closeProfileBtn").addEventListener("click", () => {
  profileModal.classList.add("hidden");
});

profileModal.addEventListener("click", (e) => {
  if (e.target === profileModal) profileModal.classList.add("hidden");
});

viewRanking.addEventListener("click", (e) => {
  const target = e.target.closest(".clickable-player");
  if (!target) return;
  const username = target.dataset.player;
  if (username) openPlayerProfile(username);
});

// --- FILTROS DE MODALIDAD, REGIÓN Y BÚSQUEDA ---
document.getElementById("modeTabs").addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (!btn) return;
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  btn.classList.add("active");
  currentMode = btn.dataset.mode;
  renderCurrentView();
});

document.getElementById("regionFilters")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".region-pill");
  if (!btn) return;
  document.querySelectorAll(".region-pill").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  currentRegion = btn.dataset.region;
  renderCurrentView();
});

searchInput.addEventListener("input", () => {
  if (viewRanking.classList.contains("hidden")) switchView("home");
  renderCurrentView();
});

// --- PANEL DE TESTERS ---
const modal = document.getElementById("adminModal");
const loginForm = document.getElementById("loginForm");
const tierForm = document.getElementById("tierForm");
const renameForm = document.getElementById("renameForm");
const feedback = document.getElementById("adminFeedback");

document.getElementById("openAdminBtn").addEventListener("click", async () => {
  modal.classList.remove("hidden");
  feedback.textContent = "";
  const { data: { session } } = await db.auth.getSession();
  toggleAdminForms(!!session);
});

document.getElementById("closeAdminBtn").addEventListener("click", () => {
  modal.classList.add("hidden");
});

modal.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.add("hidden");
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    profileModal.classList.add("hidden");
    modal.classList.add("hidden");
  }
});

function toggleAdminForms(isLoggedIn) {
  loginForm.classList.toggle("hidden", isLoggedIn);
  tierForm.classList.toggle("hidden", !isLoggedIn);
  renameForm.classList.toggle("hidden", !isLoggedIn);
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  feedback.style.color = "#c084fc";
  feedback.textContent = "Iniciando sesión...";
  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;

  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Error: " + error.message;
  } else {
    feedback.style.color = "#4ade80";
    feedback.textContent = "Sesión iniciada.";
    toggleAdminForms(true);
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await db.auth.signOut();
  toggleAdminForms(false);
  feedback.textContent = "Sesión cerrada.";
});

// Guardar Tier (vinculando UUID si es cuenta Premium)
tierForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  feedback.style.color = "#c084fc";
  feedback.textContent = "Guardando...";

  const username = document.getElementById("playerName").value.trim();
  const region = document.getElementById("playerRegion").value;
  const gamemode_id = document.getElementById("gamemodeSelect").value;
  const tier_code = document.getElementById("tierSelect").value;

  const realUuid = await resolveRealUuid(username);
  const playerPayload = realUuid
    ? { username, region, mc_uuid: realUuid, is_premium: true }
    : { username, region };

  const { data: player, error: pErr } = await db
    .from("players")
    .upsert(playerPayload, { onConflict: "username" })
    .select()
    .single();

  if (pErr) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Error jugador: " + pErr.message;
    return;
  }

  const { error: tErr } = await db
    .from("player_tiers")
    .upsert({
      player_id: player.id,
      gamemode_id,
      tier_code,
      tested_at: new Date().toISOString()
    }, { onConflict: "player_id,gamemode_id" });

  if (tErr) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Error tier: " + tErr.message;
    return;
  }

  feedback.style.color = "#4ade80";
  feedback.textContent = `¡Guardado! ${username} ahora es ${tier_code} en ${MODE_NAMES[gamemode_id]}.`;
  tierForm.reset();
  loadLeaderboard();
});

// Cambiar solo la región
document.getElementById("updateRegionBtn").addEventListener("click", async () => {
  const username = document.getElementById("playerName").value.trim();
  const region = document.getElementById("playerRegion").value;

  if (!username) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Escribe el nick del jugador para cambiar su región.";
    return;
  }

  feedback.style.color = "#c084fc";
  feedback.textContent = "Actualizando región...";

  const { data, error } = await db
    .from("players")
    .update({ region })
    .eq("username", username)
    .select();

  if (error) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Error al cambiar región: " + error.message;
    return;
  }

  if (!data || data.length === 0) {
    feedback.style.color = "#f87171";
    feedback.textContent = `No se encontró ningún jugador con el nick "${username}".`;
    return;
  }

  feedback.style.color = "#4ade80";
  feedback.textContent = `Región de ${username} actualizada a ${region}.`;
  loadLeaderboard();
});

// Quitar solo 1 tier
document.getElementById("removeTierBtn").addEventListener("click", async () => {
  const username = document.getElementById("playerName").value.trim();
  const gamemode_id = document.getElementById("gamemodeSelect").value;
  const modeLabel = MODE_NAMES[gamemode_id] || gamemode_id;

  if (!username) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Escribe el nick y elige la modalidad del tier que quieres quitar.";
    return;
  }

  if (!confirm(`¿Seguro que quieres quitarle el tier de ${modeLabel} a ${username}?`)) return;

  feedback.style.color = "#c084fc";
  feedback.textContent = "Quitando tier...";

  const { data: player, error: pErr } = await db
    .from("players")
    .select("id")
    .eq("username", username)
    .maybeSingle();

  if (pErr) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Error al buscar jugador: " + pErr.message;
    return;
  }

  if (!player) {
    feedback.style.color = "#f87171";
    feedback.textContent = `No se encontró ningún jugador con el nick "${username}".`;
    return;
  }

  const { data: deleted, error: dErr } = await db
    .from("player_tiers")
    .delete()
    .eq("player_id", player.id)
    .eq("gamemode_id", gamemode_id)
    .select();

  if (dErr) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Error al quitar tier: " + dErr.message;
    return;
  }

  if (!deleted || deleted.length === 0) {
    feedback.style.color = "#f87171";
    feedback.textContent = `${username} no tenía ningún tier registrado en ${modeLabel}.`;
    return;
  }

  feedback.style.color = "#4ade80";
  feedback.textContent = `Se quitó el tier de ${modeLabel} a ${username}.`;
  loadLeaderboard();
});

// Eliminar jugador completo
document.getElementById("deletePlayerBtn").addEventListener("click", async () => {
  const username = document.getElementById("playerName").value.trim();
  if (!username) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Escribe el nick del jugador que quieres eliminar.";
    return;
  }

  if (!confirm(`¿Seguro que quieres eliminar a ${username} y todos sus tiers?`)) return;

  feedback.style.color = "#c084fc";
  feedback.textContent = "Eliminando...";

  const { error } = await db.from("players").delete().eq("username", username);

  if (error) {
    feedback.style.color = "#f87171";
    feedback.textContent = "Error al eliminar: " + error.message;
    return;
  }

  feedback.style.color = "#4ade80";
  feedback.textContent = `Jugador ${username} eliminado del ranking.`;
  tierForm.reset();
  loadLeaderboard();
});

// Cambiar Nick de Jugador (actualizando también UUID si es Premium)
renameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const oldName = document.getElementById("oldPlayerName").value.trim();
  const newName = document.getElementById("newPlayerName").value.trim();

  if (!oldName || !newName) return;
  if (oldName === newName) {
    feedback.style.color = "#f87171";
    feedback.textContent = "El nuevo nick debe ser diferente al actual.";
    return;
  }

  feedback.style.color = "#c084fc";
  feedback.textContent = "Actualizando nick...";

  const realUuid = await resolveRealUuid(newName);
  const updatePayload = realUuid
    ? { username: newName, mc_uuid: realUuid, is_premium: true }
    : { username: newName, mc_uuid: null, is_premium: false };

  const { data, error } = await db
    .from("players")
    .update(updatePayload)
    .eq("username", oldName)
    .select();

  if (error) {
    feedback.style.color = "#f87171";
    feedback.textContent = error.code === "23505"
      ? `Ya existe un jugador registrado con el nick ${newName}.`
      : "Error al cambiar nick: " + error.message;
    return;
  }

  if (!data || data.length === 0) {
    feedback.style.color = "#f87171";
    feedback.textContent = `No se encontró ningún jugador con el nick exacto "${oldName}".`;
    return;
  }

  uuidCache.delete(oldName.toLowerCase());
  uuidCache.delete(newName.toLowerCase());

  feedback.style.color = "#4ade80";
  feedback.textContent = `¡Listo! ${oldName} ahora aparece como ${newName}.`;
  renameForm.reset();
  loadLeaderboard();
});

loadLeaderboard();
