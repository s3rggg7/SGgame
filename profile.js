const profileGate = document.querySelector("#profile-gate");
const profileGateMessage = document.querySelector("#profile-gate-message");
const profileOpenAccount = document.querySelector("#profile-open-account");
const profileContent = document.querySelector("#profile-content");
const profileStatus = document.querySelector("#profile-status");
const profileAvatar = document.querySelector("#profile-avatar");
const profileAvatarLetter = document.querySelector("#profile-avatar-letter");
const profileAvatarImage = document.querySelector("#profile-avatar-image");
const profileAvatarInput = document.querySelector("#profile-avatar-input");
const profileAvatarChoose = document.querySelector("#profile-avatar-choose");
const profileAvatarRemove = document.querySelector("#profile-avatar-remove");
const profileAvatarStatus = document.querySelector("#profile-avatar-status");
const profileNickname = document.querySelector("#profile-nickname");
const profilePlayerId = document.querySelector("#profile-player-id");
const profileCoins = document.querySelector("#profile-coins");
const profileCoinsStat = profileCoins.closest(".profile-private-stat");
const profileCardTotal = document.querySelector("#profile-card-total");
const profileCardEmpty = document.querySelector("#profile-card-empty");
const profileCardGrid = document.querySelector("#profile-card-grid");
const profileSignout = document.querySelector("#profile-signout");
const profilePasswordReset = document.querySelector("#profile-password-reset");
const profilePasswordStatus = document.querySelector("#profile-password-status");
const profileDeleteAccount = document.querySelector("#profile-delete-account");
const profileNicknameForm = document.querySelector("#profile-nickname-form");
const profileNicknameInput = document.querySelector("#profile-nickname-input");
const profileNicknameMessage = document.querySelector("#profile-nickname-message");
const profilePrivacy = document.querySelector("#profile-privacy");
const profilePrivacyMode = document.querySelector("#profile-privacy-mode");
const profilePrivacyStatus = document.querySelector("#profile-privacy-status");
const profileSocialActions = document.querySelector("#profile-social-actions");
const profileBioView = document.querySelector("#profile-bio-view");
const profileBioForm = document.querySelector("#profile-bio-form");
const profileBioInput = document.querySelector("#profile-bio-input");
const profileBioStatus = document.querySelector("#profile-bio-status");
const profileConsole = document.querySelector("#profile-console");
const profileConsoleForm = document.querySelector("#profile-console-form");
const profileConsoleInput = document.querySelector("#profile-console-input");
const profileConsoleStatus = document.querySelector("#profile-console-status");
const accountDialog = document.querySelector("#account-dialog");
const deleteAccountDialog = document.querySelector("#delete-account-dialog");
const deleteAccountForm = document.querySelector("#delete-account-form");
const deleteAccountPassword = document.querySelector("#delete-account-password");
const deleteAccountConfirmation = document.querySelector("#delete-account-confirmation");
const deleteAccountSubmit = document.querySelector("#delete-account-submit");
const deleteAccountCancel = document.querySelector("#delete-account-cancel");
const deleteAccountClose = document.querySelector("#delete-account-close");
const deleteAccountMessage = document.querySelector("#delete-account-message");
const supabaseClient = window.supabase && window.SG_SUPABASE_CONFIG
  ? window.supabase.createClient(
    window.SG_SUPABASE_CONFIG.url,
    window.SG_SUPABASE_CONFIG.publishableKey
  )
  : null;

const rarityNames = { common: "Обычная", rare: "Редкая", legendary: "Легендарная" };
const profileCards = GAMES.flatMap(game => (game.collectibleCards ?? []).map(card => ({
  ...card,
  id: `${game.id}-${card.rarity}`,
  game,
  coverMode: card.coverMode ?? game.coverMode ?? "cover"
})));
let session = null;
let profileLoadSequence = 0;
let currentAvatarPath = null;
const avatarBucket = "sg-game-avatars";
const maxAvatarSize = 2 * 1024 * 1024;
const avatarMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const accountAuth = window.SGAccountAuth.initialize(supabaseClient);
const publicNickname = new URLSearchParams(window.location.search).get("nickname")?.trim();
const isPublicProfile = Boolean(publicNickname);

function setPublicProfileMode(enabled) {
  document.body.classList.toggle("public-profile", enabled);
  const subtitle = document.querySelector(".profile-subtitle");
  const avatarActions = document.querySelector(".profile-avatar-actions");
  const summaryActions = document.querySelector(".profile-summary-actions");
  const nicknameForm = document.querySelector("#profile-nickname-form");
  const stats = document.querySelector(".profile-stats");
  const cards = document.querySelector(".profile-cards");
  const profilePasswordStatus = document.querySelector("#profile-password-status");

  if (subtitle) subtitle.textContent = enabled ? "" : "Ник можно менять, если новый свободен.";
  if (subtitle) subtitle.hidden = enabled;
  if (avatarActions) avatarActions.hidden = enabled;
  if (summaryActions) summaryActions.hidden = enabled;
  if (nicknameForm) nicknameForm.hidden = enabled;
  if (stats) stats.hidden = !enabled;
  if (cards) cards.hidden = !enabled;
  if (profilePasswordStatus) profilePasswordStatus.hidden = enabled;
  if (profileBioForm) profileBioForm.hidden = enabled;
  if (profilePrivacy) profilePrivacy.hidden = enabled;
  if (profileCoinsStat) profileCoinsStat.hidden = enabled;

  if (enabled) {
    profileAvatarChoose.disabled = true;
    profileAvatarRemove.disabled = true;
    profileNicknameInput.disabled = true;
    profileSignout.disabled = true;
    profilePasswordReset.disabled = true;
    profileDeleteAccount.disabled = true;
  }
}

async function loadPublicProfile(nickname) {
  session = null;
  setPublicProfileMode(true);
  profileGate.hidden = true;
  profileContent.hidden = false;
  profileStatus.textContent = "Загружаю профиль...";

  try {
    const { data, error } = await supabaseClient.rpc("get_sg_game_public_profile", {
      p_nickname: nickname
    });
    if (error) throw error;
    if (!data) {
      profileContent.hidden = true;
      profileGate.hidden = false;
      profileGateMessage.textContent = "Профиль с таким ником не найден.";
      profileOpenAccount.hidden = true;
      profileStatus.textContent = "";
      return;
    }
    if (
      typeof data.nickname !== "string" ||
      typeof data.player_id !== "string" ||
      !/^\d{4}$/.test(data.player_id) ||
      !["private", "public"].includes(data.privacy_mode)
    ) {
      throw new Error("Публичный профиль содержит некорректные данные.");
    }

    profileNickname.replaceChildren(document.createTextNode(data.nickname));
    const bio = typeof data.bio === "string" ? data.bio : "";
    profileBioView.textContent = bio;
    profileBioView.hidden = !bio;
    profilePlayerId.textContent = data.player_id;
    if (data.creator_verified === true) {
      const creatorBadge = document.createElement("span");
      creatorBadge.className = "creator-badge";
      creatorBadge.tabIndex = 0;
      creatorBadge.setAttribute("role", "img");
      creatorBadge.setAttribute("aria-label", "Этот человек является создателем SG Games");
      creatorBadge.setAttribute("title", "Этот человек является создателем SG Games");
      creatorBadge.setAttribute("data-tooltip", "Этот человек является создателем SG Games");
      creatorBadge.textContent = "✓";
      profileNickname.append(creatorBadge);
    }

    profileAvatarLetter.textContent = Array.from(data.nickname)[0].toLocaleUpperCase("ru");
    profileAvatarLetter.hidden = Boolean(data.avatar_path);
    profileAvatarImage.hidden = true;
    profileAvatarImage.removeAttribute("src");
    profileAvatar.style.setProperty("--avatar-hue", String(data.nickname.codePointAt(0) % 360));
    profileAvatar.setAttribute("aria-label", `Аватар ${data.nickname}`);
    currentAvatarPath = data.avatar_path;

    if (data.avatar_path) {
      const publicUrl = supabaseClient.storage
        .from(avatarBucket)
        .getPublicUrl(data.avatar_path).data.publicUrl;
      profileAvatarImage.src = `${publicUrl}?v=${Date.now()}`;
      try {
        await profileAvatarImage.decode();
        profileAvatarImage.hidden = false;
        profileAvatarLetter.hidden = true;
      } catch (error) {
        profileAvatarLetter.hidden = false;
        profileAvatarStatus.textContent = "Не удалось загрузить аватар.";
      }
    }
    profileCoinsStat.hidden = true;
    renderProfileSocial(data);
    renderOwnedCards(
      data.cards &&
      typeof data.cards === "object" &&
      !Array.isArray(data.cards)
        ? data.cards
        : {}
    );
    const cardsTitle = document.querySelector("#profile-cards-title");
    if (cardsTitle) cardsTitle.textContent = "Собранные карточки";
    const cardsCollectionLink = document.querySelector(".profile-cards .text-link");
    if (cardsCollectionLink) cardsCollectionLink.hidden = true;
    profileStatus.textContent = "";
  } catch (error) {
    console.error("Не удалось загрузить публичный профиль.", error);
    profileContent.hidden = true;
    profileGate.hidden = false;
    profileGateMessage.textContent = "Не удалось загрузить публичный профиль. Проверь подключение и миграции Supabase.";
    profileOpenAccount.hidden = true;
  }
}

function openAccountDialog() {
  accountAuth.open("signin");
}

function renderOwnedCards(cards) {
  const ownedCards = profileCards.filter(card => (cards[card.id] ?? 0) > 0);
  const totalCards = Object.values(cards).reduce((sum, count) => (
    Number.isSafeInteger(count) && count > 0 ? sum + count : sum
  ), 0);
  profileCardTotal.textContent = String(totalCards);
  profileCardEmpty.hidden = ownedCards.length > 0;
  profileCardGrid.innerHTML = ownedCards.map(card => `
    <article class="collectible-card collected rarity-${card.rarity}">
      <span class="collectible-art">
        ${card.cover
          ? `<img class="${card.coverMode === "contain" ? "contain" : ""}" src="${card.cover}" alt="${card.name}" loading="lazy">`
          : `<span class="card-art-placeholder"><small>${rarityNames[card.rarity] ?? "Карточка"}</small><strong>${card.name}</strong></span>`}
      </span>
      <span class="collectible-info">
        <span class="collectible-text">
          <span class="collectible-name">${card.name}</span>
          <span class="collectible-game">${card.game.title}</span>
          <span class="rarity-tag">${rarityNames[card.rarity] ?? "Карточка"}</span>
        </span>
        <span class="collectible-count">×${cards[card.id]}</span>
      </span>
    </article>
  `).join("");
}

async function prepareAvatar(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const size = 256;
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("avatar_canvas_unavailable");

    const scale = Math.max(size / bitmap.width, size / bitmap.height);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    context.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height);

    const optimizedAvatar = await new Promise(resolve => {
      canvas.toBlob(resolve, "image/webp", 0.82);
    });
    if (!optimizedAvatar) throw new Error("avatar_processing_failed");
    return optimizedAvatar;
  } finally {
    bitmap.close();
  }
}

async function loadProfile(nextSession) {
  const requestId = ++profileLoadSequence;
  session = nextSession;
  profileConsole.hidden = true;
  if (!nextSession) {
    profileContent.hidden = true;
    profileGate.hidden = false;
    profileGateMessage.textContent = "Войди или создай аккаунт, чтобы увидеть ник, баланс и собранные карточки.";
    profileOpenAccount.hidden = false;
    currentAvatarPath = null;
    profileAvatarImage.removeAttribute("src");
    profileAvatarStatus.textContent = "";
    return;
  }

  profileGate.hidden = true;
  profileContent.hidden = false;
  profileStatus.textContent = "Загружаю профиль...";
  profileSignout.disabled = true;

  try {
    const { data, error } = await supabaseClient
      .from("sg_game_profiles")
      .select("nickname,player_id,privacy_mode,coins,cards,avatar_path,creator_verified,avatar_moderation_status,bio")
      .eq("id", nextSession.user.id)
      .single();
    if (error) throw error;
    if (requestId !== profileLoadSequence || session?.user.id !== nextSession.user.id) return;

    if (
      typeof data.nickname !== "string" ||
      !data.nickname ||
      typeof data.player_id !== "string" ||
      !/^\d{4}$/.test(data.player_id) ||
      !["private", "public"].includes(data.privacy_mode) ||
      !Number.isSafeInteger(data.coins) ||
      data.coins < 0 ||
      !data.cards ||
      typeof data.cards !== "object" ||
      Array.isArray(data.cards) ||
      !Object.values(data.cards).every(count => Number.isSafeInteger(count) && count >= 0) ||
      (data.avatar_path !== null && data.avatar_path !== `${nextSession.user.id}/avatar`)
    ) {
      throw new Error("Профиль содержит некорректные данные. Проверь миграции базы аккаунтов.");
    }

    profileNickname.replaceChildren(document.createTextNode(data.nickname));
    profileBioInput.value = typeof data.bio === "string" ? data.bio : "";
    profileBioView.textContent = profileBioInput.value;
    profileBioView.hidden = true;
    profilePlayerId.textContent = data.player_id;
    profilePrivacyMode.value = data.privacy_mode;
    profileCoinsStat.hidden = false;
    if (data.creator_verified === true) {
      const creatorBadge = document.createElement("span");
      creatorBadge.className = "creator-badge";
      creatorBadge.tabIndex = 0;
      creatorBadge.setAttribute("role", "img");
      creatorBadge.setAttribute("aria-label", "Этот человек является создателем SG Games");
      creatorBadge.setAttribute("title", "Этот человек является создателем SG Games");
      creatorBadge.setAttribute("data-tooltip", "Этот человек является создателем SG Games");
      creatorBadge.textContent = "✓";
      profileNickname.append(creatorBadge);
    }
    profileNicknameInput.value = data.nickname;
    profileAvatarLetter.textContent = Array.from(data.nickname)[0].toLocaleUpperCase("ru");
    profileAvatarLetter.hidden = Boolean(data.avatar_path);
    profileAvatarImage.hidden = true;
    profileAvatarImage.removeAttribute("src");
    profileAvatar.style.setProperty("--avatar-hue", String(data.nickname.codePointAt(0) % 360));
    profileAvatar.setAttribute("aria-label", `Аватар ${data.nickname}`);
    profileCoins.textContent = data.coins.toLocaleString("ru-RU");
    currentAvatarPath = data.avatar_path;
    if (data.avatar_moderation_status === "pending") {
      profileAvatarStatus.textContent = "Аватар отправлен на модерацию.";
    } else if (data.avatar_moderation_status === "rejected") {
      profileAvatarStatus.textContent = "Аватар отклонён модерацией.";
    } else {
      profileAvatarStatus.textContent = "";
    }
    profileAvatarChoose.textContent = currentAvatarPath ? "Изменить аватар" : "Добавить аватар";
    profileAvatarRemove.hidden = !currentAvatarPath;
    if (currentAvatarPath) {
      profileAvatarStatus.textContent = "";
      try {
        const publicUrl = supabaseClient.storage
          .from(avatarBucket)
          .getPublicUrl(currentAvatarPath).data.publicUrl;
        if (requestId !== profileLoadSequence || session?.user.id !== nextSession.user.id) return;
        profileAvatarImage.src = `${publicUrl}?v=${Date.now()}`;
        await profileAvatarImage.decode();
        if (requestId !== profileLoadSequence || session?.user.id !== nextSession.user.id) return;
        profileAvatarImage.hidden = false;
        profileAvatarLetter.hidden = true;
      } catch (avatarError) {
        console.error("Не удалось загрузить аватар профиля.", avatarError);
        profileAvatarLetter.hidden = false;
        profileAvatarStatus.textContent = "Не удалось загрузить аватар.";
      }
    } else {
      window.SGAvatarCache?.clear(nextSession.user.id);
    }
    renderOwnedCards(data.cards);
    await loadCreatorConsole();
    if (requestId !== profileLoadSequence) return;
    profileStatus.textContent = "";
    profileSignout.disabled = false;
    if (accountDialog.open) accountDialog.close();
    return true;
  } catch (error) {
    if (requestId !== profileLoadSequence) return false;
    console.error("Не удалось загрузить профиль.", error);
    profileStatus.textContent = "Не удалось загрузить профиль. Проверь подключение и выполни миграции базы аккаунтов.";
    profileSignout.disabled = false;
    return false;
  }
}

async function loadCreatorConsole() {
  profileConsole.hidden = true;
  try {
    const { data, error } = await supabaseClient.rpc("is_sg_game_admin");
    if (error) throw error;
    profileConsole.hidden = data !== true;
  } catch (error) {
    console.error("Не удалось проверить доступ к консоли.", error);
    profileConsoleStatus.textContent = "Не удалось проверить доступ к консоли.";
  }
}

profileBioForm.addEventListener("submit", async event => {
  event.preventDefault();
  const bio = profileBioInput.value.trim();
  const wordCount = bio ? bio.split(/\s+/u).length : 0;
  if (wordCount > 20) {
    profileBioStatus.textContent = "Описание должно содержать не больше 20 слов.";
    return;
  }
  profileBioForm.querySelector("button[type=submit]").disabled = true;
  profileBioStatus.textContent = "Сохраняю...";
  try {
    const { data, error } = await supabaseClient.rpc("set_sg_game_profile_bio", { p_bio: bio });
    if (error) throw error;
    profileBioInput.value = data.bio;
    profileBioView.textContent = data.bio;
    profileBioView.hidden = true;
    profileBioStatus.textContent = "Описание сохранено.";
  } catch (error) {
    console.error("Не удалось сохранить описание профиля.", error);
    profileBioStatus.textContent = "Не удалось сохранить описание. Проверь подключение и миграции.";
  } finally {
    profileBioForm.querySelector("button[type=submit]").disabled = false;
  }
});

profileConsoleForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (profileConsole.hidden) return;
  const command = profileConsoleInput.value.trim();
  if (/^\/ban\s+everyone$/i.test(command) && !window.confirm("Заблокировать всех игроков? Их аккаунты сохранятся, но вход будет запрещён.")) {
    return;
  }
  profileConsoleForm.querySelector("button[type=submit]").disabled = true;
  profileConsoleStatus.textContent = "Выполняю команду...";
  try {
    const { data, error } = await supabaseClient.rpc("run_sg_game_console_command", {
      p_command: command
    });
    if (error) throw error;
    profileConsoleStatus.textContent = `Готово. Затронуто аккаунтов: ${data.affected}.`;
    profileConsoleInput.value = "";
  } catch (error) {
    console.error("Не удалось выполнить команду консоли.", error);
    profileConsoleStatus.textContent = error.message === "invalid_console_command"
      ? "Неизвестная команда. Проверь формат."
      : error.message === "player_not_found"
        ? "Игрок с таким ID не найден."
        : "Команду выполнить не удалось.";
  } finally {
    profileConsoleForm.querySelector("button[type=submit]").disabled = false;
  }
});

function makeActionButton(label, action, callback) {
  const button = document.createElement("button");
  button.className = "account-button";
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", callback);
  action.append(button);
  return button;
}

function renderFriendControls(container, player, status, signedIn) {
  const actions = document.createElement("div");
  actions.className = "player-actions";
  container.append(actions);
  if (!signedIn) {
    const signIn = document.createElement("a");
    signIn.className = "account-button";
    signIn.href = "profile.html";
    signIn.textContent = "Войди, чтобы добавить в друзья";
    actions.append(signIn);
    return;
  }

  if (player.privacy_mode === "public" && status !== "accepted") {
    const chat = document.createElement("a");
    chat.className = "account-button account-button-secondary";
    chat.href = `chats.html?with=${encodeURIComponent(player.player_id)}`;
    chat.textContent = "Написать";
    actions.append(chat);
  }

  if (status === "accepted") {
    const chat = document.createElement("a");
    chat.className = "account-button";
    chat.href = `chats.html?with=${encodeURIComponent(player.player_id)}`;
    chat.textContent = "Написать";
    actions.append(chat);
    makeActionButton("Убрать из друзей", actions, () => updateFriendship(player, "remove", actions));
    return;
  }

  if (status === "received") {
    makeActionButton("Принять заявку", actions, () => updateFriendship(player, "accept", actions));
    makeActionButton("Отклонить", actions, () => updateFriendship(player, "decline", actions));
    return;
  }

  if (status === "sent") {
    const pending = document.createElement("span");
    pending.className = "player-friend-status";
    pending.textContent = "Заявка отправлена";
    actions.append(pending);
    return;
  }

  makeActionButton("Добавить в друзья", actions, () => updateFriendship(player, "request", actions));
}

async function updateFriendship(player, action, container) {
  const method = {
    request: ["request_sg_game_friend", { p_player_id: player.player_id }],
    accept: ["respond_sg_game_friend", { p_player_id: player.player_id, p_accept: true }],
    decline: ["respond_sg_game_friend", { p_player_id: player.player_id, p_accept: false }],
    remove: ["remove_sg_game_friend", { p_player_id: player.player_id }]
  }[action];
  if (!method) return;

  const actionButtons = container.querySelectorAll("button");
  actionButtons.forEach(button => { button.disabled = true; });
  try {
    const { error } = await supabaseClient.rpc(method[0], method[1]);
    if (error) throw error;
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    const { data, error: searchError } = await supabaseClient.rpc("search_sg_game_players", {
      p_query: player.player_id
    });
    if (searchError) throw searchError;
    if (!data?.[0]) throw new Error("Игрок не найден после изменения дружбы.");
    const updatedPlayer = data[0];
    const parent = container.parentElement;
    container.remove();
    renderFriendControls(parent, updatedPlayer, updatedPlayer.friendship_status, Boolean(sessionData.session));
  } catch (error) {
    console.error("Не удалось обновить список друзей.", error);
    actionButtons.forEach(button => { button.disabled = false; });
    const feedback = document.createElement("p");
    feedback.className = "player-action-error";
    feedback.textContent = "Не удалось обновить список друзей. Попробуй ещё раз.";
    container.append(feedback);
  }
}

function renderProfileSocial(data) {
  profileSocialActions.hidden = true;
  profileSocialActions.replaceChildren();
  if (data.is_self) return;
  profileSocialActions.hidden = false;
  const heading = document.createElement("div");
  const title = document.createElement("h2");
  title.textContent = "Связаться с игроком";
  const description = document.createElement("p");
  description.textContent = data.privacy_mode === "private"
    ? "Профиль принимает сообщения только от друзей."
    : "Этому игроку можно написать напрямую.";
  heading.append(title, description);
  profileSocialActions.append(heading);
  supabaseClient.auth.getSession().then(async ({ data: sessionData, error }) => {
    if (error) throw error;
    if (!sessionData.session) {
      renderFriendControls(profileSocialActions, data, "none", false);
      return;
    }

    const { data: results, error: searchError } = await supabaseClient.rpc("search_sg_game_players", {
      p_query: data.player_id
    });
    if (searchError) throw searchError;
    if (!results?.[0]) throw new Error("Игрок не найден при загрузке статуса дружбы.");
    const player = results[0];
    renderFriendControls(profileSocialActions, player, player.friendship_status || "none", true);
  }).catch(error => {
    console.error("Не удалось загрузить действия профиля.", error);
    const status = document.createElement("p");
    status.className = "player-action-error";
    status.textContent = "Не удалось загрузить действия профиля.";
    profileSocialActions.append(status);
  });
}


profilePrivacyMode.addEventListener("change", async () => {
  const previousMode = profilePrivacyMode.value === "private" ? "public" : "private";
  profilePrivacyMode.disabled = true;
  profilePrivacyStatus.textContent = "Сохраняю настройку...";
  try {
    const { error } = await supabaseClient.rpc("set_sg_game_privacy_mode", {
      p_privacy_mode: profilePrivacyMode.value
    });
    if (error) throw error;
    profilePrivacyStatus.textContent = "Настройка сохранена.";
  } catch (error) {
    console.error("Не удалось изменить приватность профиля.", error);
    profilePrivacyMode.value = previousMode;
    profilePrivacyStatus.textContent = "Не удалось сохранить настройку. Проверь подключение и миграции.";
  } finally {
    profilePrivacyMode.disabled = false;
  }
});

profileOpenAccount.addEventListener("click", () => {
  if (isPublicProfile) return;
  openAccountDialog();
});
profileSignout.addEventListener("click", async () => {
  if (isPublicProfile) return;
  profileSignout.disabled = true;
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
  } catch (error) {
    console.error("Не удалось выйти из аккаунта.", error);
    profileStatus.textContent = "Не удалось выйти. Попробуй ещё раз.";
    profileSignout.disabled = false;
  }
});

profilePasswordReset.addEventListener("click", async () => {
  if (isPublicProfile) return;
  if (!session?.user.email) {
    profilePasswordStatus.textContent = "Не удалось определить почту аккаунта. Выйди и войди снова.";
    return;
  }

  profilePasswordReset.disabled = true;
  profilePasswordStatus.textContent = "Отправляю ссылку для смены пароля...";
  try {
    await accountAuth.sendPasswordReset(session.user.email);
    profilePasswordStatus.textContent = "Письмо отправлено. Перейди по ссылке, чтобы задать новый пароль.";
  } catch (error) {
    console.error("Не удалось отправить ссылку для смены пароля.", error);
    profilePasswordStatus.textContent = "Не удалось отправить письмо. Проверь подключение и попробуй снова.";
  } finally {
    profilePasswordReset.disabled = false;
  }
});

function closeDeleteAccountDialog() {
  deleteAccountDialog.close();
  deleteAccountForm.reset();
  deleteAccountMessage.textContent = "";
  deleteAccountMessage.classList.remove("is-error");
}

profileDeleteAccount.addEventListener("click", () => {
  if (isPublicProfile) return;
  deleteAccountForm.reset();
  deleteAccountMessage.textContent = "";
  deleteAccountMessage.classList.remove("is-error");
  deleteAccountDialog.showModal();
  deleteAccountPassword.focus();
});
deleteAccountCancel.addEventListener("click", closeDeleteAccountDialog);
deleteAccountClose.addEventListener("click", closeDeleteAccountDialog);
deleteAccountDialog.addEventListener("click", event => {
  if (event.target === deleteAccountDialog && !deleteAccountSubmit.disabled) closeDeleteAccountDialog();
});
deleteAccountDialog.addEventListener("cancel", event => {
  if (deleteAccountSubmit.disabled) event.preventDefault();
});
deleteAccountDialog.addEventListener("close", () => {
  deleteAccountForm.reset();
  deleteAccountMessage.textContent = "";
  deleteAccountMessage.classList.remove("is-error");
});
deleteAccountForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (isPublicProfile) return;
  if (!session?.user.email) {
    deleteAccountMessage.textContent = "Не удалось определить почту аккаунта. Выйди и войди снова.";
    deleteAccountMessage.classList.add("is-error");
    return;
  }
  if (deleteAccountConfirmation.value.trim().toLocaleUpperCase("ru") !== "УДАЛИТЬ") {
    deleteAccountMessage.textContent = "Для подтверждения напиши УДАЛИТЬ.";
    deleteAccountMessage.classList.add("is-error");
    return;
  }

  const userId = session.user.id;
  deleteAccountSubmit.disabled = true;
  deleteAccountCancel.disabled = true;
  deleteAccountClose.disabled = true;
  deleteAccountMessage.classList.remove("is-error");
  deleteAccountMessage.textContent = "Проверяю пароль и удаляю аккаунт...";
  try {
    const { data: authData, error: authError } = await supabaseClient.auth.signInWithPassword({
      email: session.user.email,
      password: deleteAccountPassword.value
    });
    if (authError) throw authError;
    if (authData.user.id !== userId) throw new Error("account_identity_mismatch");

    const { data: canDelete, error: preflightError } = await supabaseClient.rpc("can_delete_sg_game_account");
    if (preflightError) throw preflightError;
    if (!canDelete) throw new Error("account_not_found");

    if (currentAvatarPath) {
      const { error: avatarError } = await supabaseClient.storage
        .from(avatarBucket)
        .remove([currentAvatarPath]);
      if (avatarError) {
        console.error("Не удалось удалить аватар перед удалением аккаунта.", avatarError);
        throw new Error("avatar_cleanup_failed");
      }
    }

    const { error: deleteError } = await supabaseClient.rpc("delete_sg_game_account");
    if (deleteError) throw deleteError;

    window.SGAvatarCache?.clear(userId);
    const { error: signOutError } = await supabaseClient.auth.signOut({ scope: "local" });
    if (signOutError) console.error("Аккаунт удалён, но локальный выход завершился ошибкой.", signOutError);
    closeDeleteAccountDialog();
    await loadProfile(null);
    window.setTimeout(() => {
      profileGateMessage.textContent = "Аккаунт удалён. Теперь можно создать новый аккаунт.";
    }, 0);
  } catch (error) {
    console.error("Не удалось удалить аккаунт.", error);
    let message = "Не удалось удалить аккаунт. Проверь подключение и попробуй снова.";
    if (/invalid login credentials/i.test(error.message || "")) {
      message = "Пароль неверный. Проверь его и попробуй снова.";
    } else if (error.message === "avatar_cleanup_failed") {
      message = "Не удалось удалить аватар. Аккаунт пока не удалён, попробуй ещё раз.";
    } else if (error.message === "account_identity_mismatch") {
      message = "Введённые данные относятся к другому аккаунту.";
    } else if (/can_delete_sg_game_account|delete_sg_game_account|schema cache/i.test(error.message || "")) {
      message = "Сначала выполни новую миграцию удаления аккаунта в Supabase.";
    } else if (error.message === "account_not_found") {
      message = "Аккаунт уже не найден. Попробуй выйти и войти снова.";
    }
    deleteAccountMessage.textContent = message;
    deleteAccountMessage.classList.add("is-error");
  } finally {
    deleteAccountSubmit.disabled = false;
    deleteAccountCancel.disabled = false;
    deleteAccountClose.disabled = false;
  }
});

profileAvatarChoose.addEventListener("click", () => {
  if (!isPublicProfile) profileAvatarInput.click();
});
profileAvatarInput.addEventListener("change", async () => {
  if (isPublicProfile) {
    profileAvatarInput.value = "";
    return;
  }
  const file = profileAvatarInput.files?.[0];
  if (!file) return;
  if (!avatarMimeTypes.has(file.type)) {
    profileAvatarStatus.textContent = "Выбери изображение PNG, JPG или WebP.";
    profileAvatarInput.value = "";
    return;
  }
  if (file.size > maxAvatarSize) {
    profileAvatarStatus.textContent = "Размер аватара не должен превышать 2 МБ.";
    profileAvatarInput.value = "";
    return;
  }
  if (!session) {
    profileAvatarInput.value = "";
    return;
  }

  const avatarPath = `${session.user.id}/avatar`;
  profileAvatarChoose.disabled = true;
  profileAvatarRemove.disabled = true;
  profileAvatarStatus.textContent = "Загружаю аватар...";
  let uploaded = false;
  try {
    const optimizedAvatar = await prepareAvatar(file);
    const { error: uploadError } = await supabaseClient.storage
      .from(avatarBucket)
      .upload(avatarPath, optimizedAvatar, {
        cacheControl: "3600",
        contentType: optimizedAvatar.type,
        upsert: true
      });
    if (uploadError) throw uploadError;
    uploaded = true;

    const { error: profileError } = await supabaseClient.rpc("set_sg_game_avatar", {
      p_avatar_path: avatarPath
    });
    if (profileError) throw profileError;

    window.SGAvatarCache?.clear(session.user.id);
    currentAvatarPath = avatarPath;
    const profileLoaded = await loadProfile(session);
    window.dispatchEvent(new Event("sg-game-avatar-updated"));
    profileAvatarStatus.textContent = profileLoaded
      ? "Аватар обновлён."
      : "Аватар сохранён, но профиль не обновился. Обнови страницу.";
  } catch (error) {
    console.error("Не удалось сохранить аватар.", error);
    if (uploaded && !currentAvatarPath) {
      try {
        const { error: cleanupError } = await supabaseClient.storage
          .from(avatarBucket)
          .remove([avatarPath]);
        if (cleanupError) console.error("Не удалось удалить несохранённый аватар.", cleanupError);
      } catch (cleanupError) {
        console.error("Не удалось удалить несохранённый аватар.", cleanupError);
      }
    }
    profileAvatarStatus.textContent = error.message === "avatar_canvas_unavailable" || error.message === "avatar_processing_failed"
      ? "Не удалось обработать изображение. Попробуй выбрать другую картинку."
      : /bucket|row.level security|policy|set_sg_game_avatar/i.test(error.message || "")
        ? "Хранилище аватаров ещё не настроено. Выполни новую SQL-миграцию."
        : "Не удалось сохранить аватар. Проверь подключение и попробуй снова.";
  } finally {
    profileAvatarInput.value = "";
    profileAvatarChoose.disabled = false;
    profileAvatarRemove.disabled = false;
  }
});

profileAvatarRemove.addEventListener("click", async () => {
  if (isPublicProfile) return;
  if (!session || !currentAvatarPath) return;

  const avatarPath = currentAvatarPath;
  profileAvatarChoose.disabled = true;
  profileAvatarRemove.disabled = true;
  profileAvatarStatus.textContent = "Удаляю аватар...";
  try {
    const { error: profileError } = await supabaseClient.rpc("set_sg_game_avatar", {
      p_avatar_path: null
    });
    if (profileError) throw profileError;

    window.SGAvatarCache?.clear(session.user.id);
    currentAvatarPath = null;
    await loadProfile(session);
    window.dispatchEvent(new Event("sg-game-avatar-updated"));
    const { error: removeError } = await supabaseClient.storage
      .from(avatarBucket)
      .remove([avatarPath]);
    if (removeError) {
      console.error("Аватар отвязан, но файл не удалось удалить.", removeError);
      profileAvatarStatus.textContent = "Аватар удалён из профиля, но файл не удалось удалить из хранилища.";
      return;
    }
    profileAvatarStatus.textContent = "Аватар удалён.";
  } catch (error) {
    console.error("Не удалось удалить аватар.", error);
    profileAvatarStatus.textContent = "Не удалось удалить аватар. Проверь подключение и попробуй снова.";
  } finally {
    profileAvatarChoose.disabled = false;
    profileAvatarRemove.disabled = false;
  }
});

profileNicknameForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (isPublicProfile) return;
  const nickname = window.SGAccountRules.normalizeNickname(profileNicknameInput.value);
  const validationMessage = window.SGAccountRules.validateNickname(nickname);
  if (validationMessage) {
    profileNicknameMessage.textContent = validationMessage;
    profileNicknameMessage.classList.add("is-error");
    return;
  }

  const submitButton = profileNicknameForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  profileNicknameMessage.classList.remove("is-error");
  profileNicknameMessage.textContent = "Сохраняю ник...";
  try {
    const { error } = await supabaseClient.rpc("set_sg_game_nickname", { p_nickname: nickname });
    if (error) throw error;
    const profileLoaded = await loadProfile(session);
    if (profileLoaded && profileNickname.textContent === nickname) {
      profileNicknameMessage.textContent = "Ник сохранён.";
    }
  } catch (error) {
    console.error("Не удалось сохранить ник.", error);
    const messages = {
      nickname_taken: "Этот ник уже занят. Попробуй другой.",
      nickname_invalid: "Этот ник не подходит. Выбери другой.",
      profile_not_found: "Профиль не найден. Попробуй выйти и войти снова."
    };
    profileNicknameMessage.textContent = messages[error.message] || "Не удалось сохранить ник. Проверь подключение и попробуй снова.";
    profileNicknameMessage.classList.add("is-error");
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#account-dialog-close").addEventListener("click", () => accountDialog.close());
accountDialog.addEventListener("click", event => {
  if (event.target === accountDialog) accountDialog.close();
});

if (!supabaseClient) {
  profileGateMessage.textContent = "Сервис аккаунтов ещё не настроен.";
  profileOpenAccount.disabled = true;
} else if (publicNickname) {
  loadPublicProfile(publicNickname);
} else {
  supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
    window.setTimeout(() => loadProfile(nextSession), 0);
  });
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error) throw error;
    return loadProfile(data.session);
  }).catch(error => {
    console.error("Не удалось проверить вход.", error);
    profileGateMessage.textContent = "Не удалось проверить вход. Обнови страницу.";
  });
}
