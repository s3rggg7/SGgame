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
const supabaseClient = window.supabase && window.SG_SUPABASE_CONFIG
  ? window.supabase.createClient(
    window.SG_SUPABASE_CONFIG.url,
    window.SG_SUPABASE_CONFIG.publishableKey
  )
  : null;

let activePlayer = null;
let session = null;

function messageError(error) {
  if (error.message === "recipient_private") {
    return "Этот игрок принимает сообщения только от друзей. Сначала добавь его в друзья.";
  }
  if (error.message === "authentication_required") {
    return "Войди в аккаунт, чтобы пользоваться чатами.";
  }
  return "Не удалось выполнить действие. Проверь подключение и настройки аккаунта.";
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
  item.className = `chat-message${message.mine ? " is-mine" : ""}`;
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
  const { data, error } = await supabaseClient.rpc("get_sg_game_messages", {
    p_player_id: player.player_id
  });
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error("invalid_messages_response");
  data.forEach(message => chatMessages.append(renderMessage(message)));
  chatMessages.scrollTop = chatMessages.scrollHeight;
  chatMessageStatus.textContent = data.length ? "" : "Пока нет сообщений. Напиши первым.";
}

async function loadChatList() {
  const { data, error } = await supabaseClient.rpc("get_sg_game_chats");
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error("invalid_chats_response");
  chatList.replaceChildren();
  if (!data.length) {
    chatListStatus.textContent = "Здесь появятся твои переписки.";
    return;
  }
  chatListStatus.textContent = `${data.length} ${data.length === 1 ? "чат" : "чатов"}`;
  data.forEach(chat => {
    const button = document.createElement("button");
    button.className = `chat-list-item${activePlayer?.player_id === chat.player_id ? " is-active" : ""}`;
    button.type = "button";
    const name = document.createElement("strong");
    name.textContent = chat.nickname;
    const id = document.createElement("small");
    id.textContent = `ID ${chat.player_id}`;
    const preview = document.createElement("span");
    preview.textContent = chat.last_message;
    const time = document.createElement("time");
    time.dateTime = chat.last_message_at;
    time.textContent = new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "short"
    }).format(new Date(chat.last_message_at));
    button.append(name, id, preview, time);
    button.addEventListener("click", () => {
      openConversation(chat).catch(error => {
        console.error("Не удалось открыть переписку.", error);
        chatMessageStatus.textContent = messageError(error);
      });
    });
    chatList.append(button);
  });
}

async function openConversation(player) {
  if (activePlayer?.player_id !== player.player_id) chatMessageInput.value = "";
  activePlayer = player;
  chatEmpty.hidden = true;
  chatActive.hidden = false;
  chatPeerName.textContent = player.nickname;
  chatPeerName.href = `profile.html?nickname=${encodeURIComponent(player.nickname)}`;
  chatPeerId.textContent = `ID ${player.player_id}`;
  const canWrite = player.privacy_mode !== "private" || player.friendship_status === "accepted";
  chatCompose.hidden = !canWrite;
  chatMessageInput.disabled = !canWrite;
  chatSend.disabled = !canWrite;
  if (!canWrite) {
    chatMessageStatus.textContent = "Этот игрок принимает сообщения только от друзей. Отправь заявку в друзья из его профиля.";
  }
  await loadMessages(player);
  if (!canWrite) {
    chatMessageStatus.textContent = "Этот игрок принимает сообщения только от друзей. Отправь заявку в друзья из его профиля.";
  }
  await loadChatList();
}

async function findPlayer(playerId) {
  const { data, error } = await supabaseClient.rpc("search_sg_game_players", {
    p_query: playerId
  });
  if (error) throw error;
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
    const { error } = await supabaseClient.rpc("send_sg_game_message", {
      p_player_id: activePlayer.player_id,
      p_body: body
    });
    if (error) throw error;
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

    const firstChat = chatList.querySelector(".chat-list-item");
    if (firstChat) firstChat.click();
  } catch (error) {
    console.error("Не удалось загрузить чаты.", error);
    chatListStatus.textContent = error.message === "player_not_found"
      ? "Игрок не найден. Проверь его ID."
      : messageError(error);
  }
}

initializeChats();
