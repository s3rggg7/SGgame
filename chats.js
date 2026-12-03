const chatListStatus = document.querySelector("#chat-list-status");
const chatList = document.querySelector("#chat-list");
const chatEmpty = document.querySelector("#chat-empty");
const chatActive = document.querySelector("#chat-active");
const chatPeerName = document.querySelector("#chat-peer-name");
const chatPeerId = document.querySelector("#chat-peer-id");
const chatMessageStatus = document.querySelector("#chat-message-status");
const chatMessages = document.querySelector("#chat-messages");
const chatCompose = document.querySelector("#chat-compose");
const chatMessageInput = document.querySelector("#chat-message-input");
const chatSend = document.querySelector("#chat-send");
const peopleSearchForm = document.querySelector("#people-search-form");
const peopleSearchInput = document.querySelector("#people-search-input");
const supabaseClient = window.SG_SUPABASE_CLIENT || (window.supabase && window.SG_SUPABASE_CONFIG
  ? window.supabase.createClient(
    window.SG_SUPABASE_CONFIG.url,
    window.SG_SUPABASE_CONFIG.publishableKey
  )
  : null);
if (supabaseClient) window.SG_SUPABASE_CLIENT = supabaseClient;

let activePlayer = null;
let session = null;
let allPeople = [];
let currentChats = [];
let unreadByPlayer = new Map();
let systemUnreadCount = 0;

function messageError(error) {
  const errorMessage = typeof error?.message === "string" ? error.message : "";
  if (errorMessage === "recipient_private") {
    return "Этот игрок принимает сообщения только от друзей. Сначала добавь его в друзья.";
  }
  if (errorMessage === "authentication_required") {
    return "Войди в аккаунт, чтобы пользоваться чатами.";
  }
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return "Функции чатов не найдены в базе данных. Проверь применение последних миграций Supabase.";
  }
  if (error?.code === "42P01") {
    return "Таблицы чатов не найдены в базе данных. Проверь применение последних миграций Supabase.";
  }
  if (error?.code === "42501") {
    return "У аккаунта нет доступа к функции чатов. Выйди и войди снова; если не поможет, проверь разрешения Supabase.";
  }
  if (["PGRST301", "PGRST302", "PGRST303"].includes(error?.code)) {
    return "Сессия входа недействительна или истекла. Выйди из аккаунта и войди снова.";
  }
  if (/failed to fetch|networkerror|load failed/i.test(errorMessage)) {
    return "Не удалось связаться с Supabase. Проверь подключение и доступность сервиса.";
  }
  if (error?.code) {
    return `Сервис чатов вернул ошибку (${error.code}). Подробности записаны в консоль браузера.`;
  }
  return "Не удалось выполнить действие. Проверь подключение и настройки аккаунта.";
}

async function callChatRpc(functionName, parameters = {}) {
  try {
    const { data, error } = await supabaseClient.rpc(functionName, parameters);
    if (error) throw error;
    return data;
  } catch (error) {
    console.error(`Supabase RPC ${functionName} failed.`, {
      code: error?.code,
      status: error?.status,
      name: error?.name,
      message: error?.message,
      details: error?.details,
      hint: error?.hint
    });
    throw error;
  }
}

function showSignInRequired() {
  chatList.replaceChildren();
  chatListStatus.textContent = "";
  const prompt = document.createElement("p");
  prompt.className = "chat-sign-in";
  prompt.append("Войди в аккаунт, чтобы читать и отправлять сообщения. ");
  const link = document.createElement("a");
  link.href = "profile.html";
  link.textContent = "Открыть профиль";
  prompt.append(link);
  chatList.append(prompt);
}

function renderMessage(message) {
  const item = document.createElement("article");
  item.className = `chat-message${message.mine ? " is-mine" : ""}${message.is_system ? " is-system" : ""}`;
  const body = document.createElement("p");
  body.textContent = message.body;
  const time = document.createElement("time");
  const date = new Date(message.created_at);
  time.dateTime = date.toISOString();
  time.textContent = new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
  item.append(body, time);
  return item;
}

async function loadMessages(player) {
  chatMessageStatus.textContent = "Загружаю сообщения...";
  chatMessages.replaceChildren();
  const data = await callChatRpc("get_sg_game_messages", {
    p_player_id: player.player_id
  });
  if (!Array.isArray(data)) throw new Error("invalid_messages_response");
  data.forEach(message => chatMessages.append(renderMessage(message)));
  chatMessages.scrollTop = chatMessages.scrollHeight;
  chatMessageStatus.textContent = data.length ? "" : "Пока нет сообщений. Напиши первым.";
}

async function loadChatList() {
  const [people, chats, summary] = await Promise.all([
    callChatRpc("search_sg_game_players", { p_query: "" }),
    callChatRpc("get_sg_game_chats"),
    callChatRpc("get_sg_game_people_summary")
  ]);
  if (!Array.isArray(people) || !Array.isArray(chats) || !summary) throw new Error("invalid_people_response");
  allPeople = people;
  currentChats = chats;
  systemUnreadCount = Number(summary.unread_system_messages) || 0;
  unreadByPlayer = new Map();
  chats.forEach(chat => unreadByPlayer.set(chat.player_id, Number(chat.unread_count) || 0));
  updatePeopleBadge(Number(summary.incoming_friend_requests) + Number(summary.unread_messages) + systemUnreadCount);
  chatList.replaceChildren();
  renderPeopleGroups(allPeople, chats);
}

function filterPeople(query) {
  const normalized = query.trim().toLocaleLowerCase("ru");
  if (!normalized) {
    renderPeopleGroups(allPeople, currentChats);
    return;
  }
  const matches = allPeople.filter(player =>
    player.nickname.toLocaleLowerCase("ru").includes(normalized) ||
    player.player_id.includes(normalized)
  );
  chatList.replaceChildren();
  renderPeopleGroups(matches, []);
  chatListStatus.textContent = matches.length
    ? `Найдено: ${matches.length}`
    : "Игроки не найдены.";
}

function createAvatar(player) {
  const letter = Array.from(player.nickname)[0]?.toLocaleUpperCase("ru") || "?";
  const fallback = document.createElement("span");
  fallback.className = "people-avatar-letter";
  fallback.textContent = letter;
  if (!player.avatar_path) return fallback;
  const image = document.createElement("img");
  image.alt = "";
  image.src = `${supabaseClient.storage.from("sg-game-avatars").getPublicUrl(player.avatar_path).data.publicUrl}?v=${Date.now()}`;
  image.addEventListener("error", () => image.replaceWith(fallback), { once: true });
  return image;
}

function updatePeopleBadge(count) {
  document.querySelectorAll("#people-nav-badge").forEach(badge => {
    badge.hidden = !count;
    badge.textContent = String(count);
  });
}

function renderPeopleGroups(people, chats) {
  const systemChat = chats.find(chat => chat.is_system);
  const chatById = new Map(chats.filter(chat => !chat.is_system).map(chat => [chat.player_id, chat]));
  const friends = people.filter(player => player.friendship_status === "accepted");
  const requests = people.filter(player => player.friendship_status === "received");
  const others = people.filter(player => player.friendship_status !== "accepted");
  const sortedFriends = [...friends].sort((a, b) => {
    const aChat = chatById.get(a.player_id);
    const bChat = chatById.get(b.player_id);
    if (!aChat && bChat) return 1;
    if (aChat && !bChat) return -1;
    return (bChat?.last_message_at ? Date.parse(bChat.last_message_at) : 0) - (aChat?.last_message_at ? Date.parse(aChat.last_message_at) : 0);
  });

  const renderSection = (title, items, received = false) => {
    if (!items.length) return;
    const section = document.createElement("section");
    section.className = "people-list-section";
    const heading = document.createElement("h3");
    heading.textContent = received ? `${title} (${items.length})` : title;
    section.append(heading);
    items.forEach(player => {
      const chat = chatById.get(player.player_id);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `people-list-item${activePlayer?.player_id === player.player_id ? " is-active" : ""}${received ? " is-request" : ""}`;
      const avatar = document.createElement("span");
      avatar.className = "people-avatar";
      avatar.append(createAvatar(player));
      const identity = document.createElement("span");
      identity.className = "people-person";
      const name = document.createElement("strong");
      name.textContent = player.nickname;
      const id = document.createElement("small");
      id.textContent = `ID ${player.player_id}`;
      const preview = document.createElement("span");
      preview.textContent = received
        ? "Отправил(а) заявку"
        : chat?.last_message || (player.friendship_status === "accepted" ? "Друг" : "Можно написать");
      identity.append(name, id, preview);
      button.append(avatar, identity);
      if (chat?.last_message_at) {
        const time = document.createElement("time");
        time.textContent = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(new Date(chat.last_message_at));
        button.append(time);
      }
      const unreadCount = unreadByPlayer.get(player.player_id);
      if (unreadCount) {
        const unread = document.createElement("b");
        unread.className = "people-unread-mark";
        unread.textContent = String(unreadCount);
        button.append(unread);
      }
      if (received) {
        const requestMark = document.createElement("b");
        requestMark.className = "people-request-mark";
        requestMark.textContent = "Заявка";
        button.append(requestMark);
      }
      button.addEventListener("click", () => openConversation({...player, ...chat, player_id: player.player_id}).catch(error => {
        chatMessageStatus.textContent = messageError(error);
      }));
      section.append(button);
    });
    chatList.append(section);
  };

  if (systemChat && peopleSearchInput.value.trim() === "") {
    const systemSection = document.createElement("section");
    systemSection.className = "people-list-section";
    const systemHeading = document.createElement("h3");
    systemHeading.textContent = "Уведомления";
    const button = document.createElement("button");
    button.type = "button";
    button.className = `people-list-item is-system${activePlayer?.player_id === "SYSTEM" ? " is-active" : ""}`;
    const avatar = document.createElement("span");
    avatar.className = "people-avatar people-system-avatar";
    avatar.textContent = "SG";
    const person = document.createElement("span");
    person.className = "people-person";
    const name = document.createElement("strong");
    name.textContent = "SG Games";
    const preview = document.createElement("span");
    preview.textContent = systemChat.last_message || "Сообщения от сайта";
    person.append(name, preview);
    button.append(avatar, person);
    if (systemUnreadCount) {
      const unread = document.createElement("b");
      unread.className = "people-unread-mark";
      unread.textContent = String(systemUnreadCount);
      button.append(unread);
    }
    button.addEventListener("click", () => openConversation(systemChat).catch(error => {
      chatMessageStatus.textContent = messageError(error);
    }));
    systemSection.append(systemHeading, button);
    chatList.append(systemSection);
  }

  if (sortedFriends.length) renderSection("Друзья", sortedFriends);
  if (requests.length) renderSection("Заявки в друзья", requests, true);
  if (others.length) renderSection("Другие игроки", others.filter(player => player.friendship_status !== "received"));
  chatListStatus.textContent = `${people.length} ${people.length === 1 ? "игрок" : "игроков"}`;
}

if (peopleSearchForm) {
  peopleSearchForm.addEventListener("submit", event => event.preventDefault());
  peopleSearchInput.addEventListener("input", () => filterPeople(peopleSearchInput.value));
}

async function openConversation(player) {
  if (activePlayer?.player_id !== player.player_id) chatMessageInput.value = "";
  activePlayer = player;
  chatEmpty.hidden = true;
  chatActive.hidden = false;
  chatPeerName.textContent = player.nickname;
  if (player.is_system || player.player_id === "SYSTEM") {
    chatPeerName.removeAttribute("href");
    chatPeerId.textContent = "Сообщения от сайта";
  } else {
    chatPeerName.href = `profile.html?nickname=${encodeURIComponent(player.nickname)}`;
    chatPeerId.textContent = `ID ${player.player_id}`;
  }
  const existingActions = document.querySelector("#chat-peer-actions");
  if (existingActions) existingActions.remove();
  if (player.friendship_status === "received") {
    const actions = document.createElement("div");
    actions.id = "chat-peer-actions";
    actions.className = "chat-peer-actions";
    const accept = document.createElement("button");
    accept.type = "button";
    accept.className = "account-button";
    accept.textContent = "Принять заявку";
    accept.addEventListener("click", async () => {
      accept.disabled = true;
      try {
        await callChatRpc("respond_sg_game_friend", { p_player_id: player.player_id, p_accept: true });
        await loadChatList();
      } catch (error) {
        chatMessageStatus.textContent = messageError(error);
      }
    });
    const decline = document.createElement("button");
    decline.type = "button";
    decline.className = "account-button account-signout";
    decline.textContent = "Отклонить";
    decline.addEventListener("click", async () => {
      decline.disabled = true;
      try {
        await callChatRpc("respond_sg_game_friend", { p_player_id: player.player_id, p_accept: false });
        await loadChatList();
      } catch (error) {
        chatMessageStatus.textContent = messageError(error);
      }
    });
    actions.append(accept, decline);
    document.querySelector(".chat-header").append(actions);
  }
  await callChatRpc("mark_sg_game_messages_read", { p_player_id: player.player_id });
  await loadChatList();
  const canWrite = player.player_id !== "SYSTEM" && (player.privacy_mode !== "private" || player.friendship_status === "accepted");
  chatCompose.hidden = !canWrite;
  chatMessageInput.disabled = !canWrite;
  chatSend.disabled = !canWrite;
  if (!canWrite) {
    chatMessageStatus.textContent = player.player_id === "SYSTEM"
      ? "Это уведомления от сайта. На них нельзя ответить."
      : "Этот игрок принимает сообщения только от друзей. Отправь заявку в друзья из его профиля.";
  }
  await loadMessages(player);
  if (!canWrite) {
    chatMessageStatus.textContent = player.player_id === "SYSTEM"
      ? "Это уведомления от сайта. На них нельзя ответить."
      : "Этот игрок принимает сообщения только от друзей. Отправь заявку в друзья из его профиля.";
  }
  await loadChatList();
}

async function findPlayer(playerId) {
  const data = await callChatRpc("search_sg_game_players", {
    p_query: playerId
  });
  if (!Array.isArray(data) || !data[0]) throw new Error("player_not_found");
  return data[0];
}

chatCompose.addEventListener("submit", async event => {
  event.preventDefault();
  if (!activePlayer || !session) return;
  const body = chatMessageInput.value.trim();
  if (!body) return;
  chatSend.disabled = true;
  chatMessageStatus.textContent = "Отправляю...";
  try {
    await callChatRpc("send_sg_game_message", {
      p_player_id: activePlayer.player_id,
      p_body: body
    });
    chatMessageInput.value = "";
    await loadMessages(activePlayer);
    await loadChatList();
  } catch (error) {
    console.error("Не удалось отправить сообщение.", error);
    chatMessageStatus.textContent = messageError(error);
  } finally {
    chatSend.disabled = false;
  }
});

async function initializeChats() {
  if (!supabaseClient) {
    chatListStatus.textContent = "Сервис аккаунтов ещё не настроен.";
    return;
  }

  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    session = data.session;
    if (!session) {
      showSignInRequired();
      chatEmpty.hidden = false;
      return;
    }

    await loadChatList();
    const requestedPlayerId = new URLSearchParams(window.location.search).get("with");
    if (requestedPlayerId) {
      await openConversation(await findPlayer(requestedPlayerId));
      return;
    }

    const firstChat = chatList.querySelector(".people-list-item");
    if (firstChat) firstChat.click();
  } catch (error) {
    console.error("Не удалось загрузить чаты.", error);
    chatListStatus.textContent = error.message === "player_not_found"
      ? "Игрок не найден. Проверь его ID."
      : messageError(error);
  }
}

initializeChats();
