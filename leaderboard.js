const podiumGrid = document.querySelector("#podium-grid");
const leaderboardList = document.querySelector("#leaderboard-list");
const leaderboardStatus = document.querySelector("#leaderboard-status");
const leaderboardMyPlace = document.querySelector("#leaderboard-my-place");

const supabaseClient = window.supabase && window.SG_SUPABASE_CONFIG
  ? window.supabase.createClient(
    window.SG_SUPABASE_CONFIG.url,
    window.SG_SUPABASE_CONFIG.publishableKey
  )
  : null;

document.querySelector("#year").textContent = new Date().getFullYear();

function avatarUrl(player) {
  if (!player.avatar_path) return "";
  const url = supabaseClient.storage
    .from("sg-game-avatars")
    .getPublicUrl(player.avatar_path).data.publicUrl;
  return `${url}?v=${player.card_count}`;
}

function creatorBadge() {
  return '<span class="creator-badge leaderboard-creator-badge" tabindex="0" role="img" aria-label="Этот человек является создателем SG Games" title="Этот человек является создателем SG Games" data-tooltip="Этот человек является создателем SG Games">✓</span>';
}

function playerAvatar(player, sizeClass = "") {
  const letter = Array.from(player.nickname)[0]?.toLocaleUpperCase("ru") || "?";
  const url = avatarUrl(player);
  return `
    <span class="leaderboard-avatar ${sizeClass}" aria-hidden="true">
      ${url ? `<img src="${url}" data-letter="${escapeHtml(letter)}" alt="">` : `<span>${letter}</span>`}
    </span>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function bindAvatarFallbacks(container) {
  container.querySelectorAll(".leaderboard-avatar img").forEach(image => {
    image.addEventListener("error", () => {
      const letter = document.createElement("span");
      letter.textContent = image.dataset.letter || "?";
      image.replaceWith(letter);
    }, { once: true });
  });
}

function playerProfileLink(player, content) {
  return `<a class="leaderboard-player-link" href="profile.html?nickname=${encodeURIComponent(player.nickname)}">${content}</a>`;
}

function renderPodium(top) {
  const visible = top.slice(0, 3);
  const order = visible.length >= 3
    ? [visible[1], visible[0], visible[2]]
    : visible.length === 2
      ? [null, visible[0], visible[1]]
      : [null, visible[0], null];
  podiumGrid.innerHTML = order.map((player, visualIndex) => {
    if (!player) return '<div></div>';
    const place = player.position;
    return `
      <article class="podium-player place-${place} podium-slot-${visualIndex}">
        <span class="podium-place">${place}</span>
        ${playerProfileLink(player, `
          ${playerAvatar(player, "podium-avatar")}
          <span class="podium-name">${player.nickname}${player.creator_verified ? creatorBadge() : ""}<small>ID ${player.player_id}</small></span>
        `)}
        <strong>${player.card_count} <small>карточек</small></strong>
      </article>`;
  }).join("");
  bindAvatarFallbacks(podiumGrid);
}

function renderList(top) {
  leaderboardList.innerHTML = top.map(player => `
    <article class="leaderboard-row">
      <span class="leaderboard-position">${player.position}</span>
      ${playerProfileLink(player, `
        ${playerAvatar(player)}
        <span class="leaderboard-name">${player.nickname}${player.creator_verified ? creatorBadge() : ""}<small>ID ${player.player_id}</small></span>
      `)}
      <strong class="leaderboard-card-count">${player.card_count}<small>карточек</small></strong>
    </article>
  `).join("");
  bindAvatarFallbacks(leaderboardList);
}

async function loadLeaderboard() {
  if (!supabaseClient) {
    leaderboardStatus.textContent = "Сервис рейтинга недоступен.";
    return;
  }

  try {
    const { data, error } = await supabaseClient.rpc("get_sg_game_leaderboard");
    if (error) throw error;

    if (!data || !Array.isArray(data.top)) {
      throw new Error("Сервис рейтинга вернул некорректный ответ.");
    }

    const top = data.top;
    renderPodium(top);
    renderList(top);
    leaderboardStatus.textContent = top.length
      ? `${top.length} ${top.length === 100 ? "лучших" : "игроков"}`
      : "Пока нет игроков";

    if (data?.mine) {
      leaderboardMyPlace.hidden = false;
      leaderboardMyPlace.innerHTML = `
        <span>Твоё место</span>
        ${playerProfileLink(data.mine, `
          ${playerAvatar(data.mine)}
          <strong>${data.mine.nickname}</strong>
        `)}
        <b>#${data.mine.position}</b>
        <span>${data.mine.card_count} карточек</span>`;
    } else {
      leaderboardMyPlace.hidden = true;
    }
  } catch (error) {
    console.error("Не удалось загрузить топ лидеров.", error);
    leaderboardStatus.textContent = "Не удалось загрузить рейтинг.";
  }
}

loadLeaderboard();
