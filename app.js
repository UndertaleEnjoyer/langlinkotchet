(() => {
  const API_KEY = process.env.OPENAI_API_KEY;
  const API_URL = "https://api.openai.com/v1/chat/completions";
  const $ = (s) => document.querySelector(s);
  const uid = () => crypto.randomUUID();
  const esc = (t) =>
    t.replace(
      /[&<>"']/g,
      (m) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[m])
    );
  const icons = {
    micOn:
      '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><path d="M12 1a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v4"/><path d="M8 23h8"/></svg>',
    micOff:
      '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><path d="M2 2 22 22"/><path d="M9 9v3a3 3 0 0 0 4.8 2.4"/><path d="M17 13v-2a5 5 0 0 0-5-5"/><path d="M12 19v4"/><path d="M8 23h8"/></svg>',
    camOn:
      '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><rect x="3" y="5" width="15" height="14" rx="2"/><polygon points="19 7 23 5 23 19 19 17 19 7"/></svg>',
    camOff:
      '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><path d="M2 2 22 22"/><rect x="3" y="5" width="15" height="14" rx="2"/><polygon points="19 7 23 5 23 19 19 17 19 7"/></svg>',
    screen:
      '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4"/><path d="M8 21h8"/></svg>',
  };

  const grid = $("#video-grid");
  const subs = $("#subtitle-box");

  // Инициализация карусели
  let carouselEnabled = false;
  let currentPage = 0;
  let itemsPerPage = 3;

  function initCarousel() {
    const tiles = grid.querySelectorAll(".tile");

    if (tiles.length > itemsPerPage) {
      if (!carouselEnabled) {
        enableCarousel();
      }
      updateCarouselControls();
    } else {
      if (carouselEnabled) {
        disableCarousel();
      }
    }
  }

  function enableCarousel() {
    carouselEnabled = true;

    // Создаем контролы карусели если их еще нет
    if (!document.querySelector(".carousel-controls")) {
      const roomWrap = document.querySelector(".room-wrap");

      const controls = document.createElement("div");
      controls.className = "carousel-controls";
      controls.innerHTML = `
        <button class="carousel-btn" id="carousel-prev">‹</button>
        <button class="carousel-btn" id="carousel-next">›</button>
      `;

      const indicator = document.createElement("div");
      indicator.className = "carousel-indicator";
      indicator.id = "carousel-indicator";

      roomWrap.appendChild(controls);
      roomWrap.appendChild(indicator);

      // Обработчики событий
      document.getElementById("carousel-prev").onclick = () => {
        if (currentPage > 0) {
          currentPage--;
          scrollToPage(currentPage);
        }
      };

      document.getElementById("carousel-next").onclick = () => {
        const tiles = grid.querySelectorAll(".tile");
        const maxPage = Math.ceil(tiles.length / itemsPerPage) - 1;
        if (currentPage < maxPage) {
          currentPage++;
          scrollToPage(currentPage);
        }
      };
    }
  }

  function disableCarousel() {
    carouselEnabled = false;
    currentPage = 0;

    // Удаляем контролы
    const controls = document.querySelector(".carousel-controls");
    const indicator = document.querySelector(".carousel-indicator");
    if (controls) controls.remove();
    if (indicator) indicator.remove();
  }

  function scrollToPage(page) {
    const tiles = grid.querySelectorAll(".tile");
    if (tiles.length === 0) return;

    const tileWidth = tiles[0].offsetWidth + 16; // включаем gap
    const scrollLeft = page * tileWidth * itemsPerPage;

    grid.scrollTo({
      left: scrollLeft,
      behavior: "smooth",
    });

    updateCarouselControls();
  }

  function updateCarouselControls() {
    if (!carouselEnabled) return;

    const tiles = grid.querySelectorAll(".tile");
    const maxPage = Math.ceil(tiles.length / itemsPerPage) - 1;

    const prevBtn = document.getElementById("carousel-prev");
    const nextBtn = document.getElementById("carousel-next");
    const indicator = document.getElementById("carousel-indicator");

    if (prevBtn) prevBtn.disabled = currentPage === 0;
    if (nextBtn) nextBtn.disabled = currentPage === maxPage;
    if (indicator)
      indicator.textContent = `${currentPage + 1} / ${maxPage + 1}`;
  }

  let socket, myStream, subTimer;
  const peers = {};
  let user = JSON.parse(localStorage.getItem("ll-user") || "null");
  const chatMessages = [];
  let lastMessageNotification = 0;
  let joinSoundEnabled = true;

  $("#to-register").onclick = (e) => {
    e.preventDefault();
    toggleForms("register");
  };
  $("#to-login").onclick = (e) => {
    e.preventDefault();
    toggleForms("login");
  };
  function toggleForms(m) {
    $("#login-form").classList.toggle("active", m === "login");
    $("#register-form").classList.toggle("active", m === "register");
    $("#switch-login").classList.toggle("hidden", m === "register");
    $("#switch-register").classList.toggle("hidden", m === "login");
  }

  $("#login-form").onsubmit = (e) => {
    e.preventDefault();
    const email = $("#login-email").value.trim();
    if (!email) return;
    user = user || { name: email.split("@")[0], nativeLang: "ru", avatar: "" };
    user.email = email;
    localStorage.setItem("ll-user", JSON.stringify(user));
    afterLogin();
  };

  $("#register-form").onsubmit = (e) => {
    e.preventDefault();
    const f = $("#reg-avatar").files[0];
    const done = (av) => {
      user = {
        name: $("#reg-name").value.trim(),
        email: $("#reg-email").value.trim(),
        nativeLang: $("#reg-lang").value,
        avatar: av,
      };
      localStorage.setItem("ll-user", JSON.stringify(user));
      afterLogin();
    };
    if (f) {
      const r = new FileReader();
      r.onload = () => done(r.result);
      r.readAsDataURL(f);
    } else done("");
  };

  $("#logout-btn").onclick = () => {
    localStorage.removeItem("ll-user");
    location.href = "/";
  };

  if (user) afterLogin();
  else $("#auth-page").classList.remove("hidden");

  function afterLogin() {
    $("#auth-page").classList.add("hidden");
    $("#user-panel").classList.remove("hidden");
    $("#user-email").textContent = user.email;

    // Добавляем обработчик клика на email для открытия профиля
    const emailElement = $("#user-email");
    emailElement.style.cursor = "pointer";
    emailElement.title = "Перейти в профиль";
    emailElement.onclick = () => {
      window.location.href = "profile.html";
    };

    populateLang($("#sub-lang"), user.nativeLang);
    loadRoomHistory();
    const p = location.pathname.split("/").filter(Boolean);
    if (p[0] === "room" && p[1]) joinRoom(p[1], "Комната");
    else $("#lobby").classList.remove("hidden");
  }

  $("#create-room-form").onsubmit = (e) => {
    e.preventDefault();
    const id = uid();
    window.history.pushState({}, "", `/room/${id}`);
    joinRoom(id, "Комната");
  };

  async function joinRoom(id, title) {
    $("#lobby").classList.add("hidden");
    $("#room-view").classList.remove("hidden");

    myStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    addTile("self", myStream, true, user.name, user.avatar, true);

    startCallStats(id, title || "Комната");

    socket = io();
    socket.emit("join-room", {
      roomId: id,
      name: user.name,
      avatar: user.avatar,
      lang: user.nativeLang,
    });

    socket.on("user-joined", ({ id: pid, name, avatar, isMuted }) => {
      createPeer(pid, false);
      addTile(pid, null, false, name, avatar);
      if (isMuted) updateMuteStatus(pid, true);
      playJoinSound();
      showNotification(`${name || "Пользователь"} присоединился к комнате`);
    });
    socket.on("existing-users", (users) =>
      users.forEach((u) => {
        if (!peers[u.id]) {
          createPeer(u.id, true);
          addTile(u.id, null, false, u.name, u.avatar);
          if (u.isMuted) updateMuteStatus(u.id, true);
        }
      })
    );
    socket.on("signal", ({ from, data }) => {
      if (!peers[from]) createPeer(from, false);
      peers[from].pc.signal(data);
    });
    socket.on("translated-text", showSub);
    socket.on("user-left", ({ id }) => removeTile(id));

    // Получение состояния мута от других участников
    socket.on("mute-status", ({ userId, isMuted }) => {
      updateMuteStatus(userId, isMuted);
    });
    socket.on("chat-message", (data) => {
      const own = data.userId === (user.id || null);
      const msg = {
        ...data,
        own,
        timestamp: data.timestamp || Date.now(),
      };
      chatMessages.push(msg);
      addChatMessage(msg);

      // Показываем уведомление если чат закрыт или сообщение не наше
      if (
        !own &&
        ($("#chat-sidebar").classList.contains("hidden") ||
          Date.now() - lastMessageNotification > 3000)
      ) {
        showNotification(`Новое сообщение от ${data.sender || "Пользователь"}`);
        lastMessageNotification = Date.now();
        playMessageSound();
      }
    });
    initializeUIElements();
  }

  $("#leave-btn").onclick = () => {
    finalizeCallStats();
    Object.values(peers).forEach((p) => p.pc.destroy());
    socket?.disconnect();
    myStream?.getTracks().forEach((t) => t.stop());
    socket = null;
    myStream = null;
    grid.innerHTML = "";
    subs.innerHTML = "";
    window.history.pushState({}, "", "/");
    $("#room-view").classList.add("hidden");
    $("#lobby").classList.remove("hidden");
  };

  function createPeer(id, start) {
    const pc = new SimplePeer({
      initiator: start,
      trickle: false,
      stream: myStream,
    });
    pc.on("signal", (d) => socket.emit("signal", { to: id, data: d }));
    pc.on("stream", (s) => {
      if (!grid.querySelector(`.tile[data-id="${id}"]`))
        addTile(id, s, false, "", "");
      else updateStream(id, s);
    });
    pc.on("close", () => removeTile(id));
    peers[id] = { pc };
  }

  const pendingMute = {};

  function addTile(id, stream, muted, name, avatar, isSelf) {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.dataset.id = id;
    tile.dataset.name = name || "Пользователь";
    tile.dataset.muted = "false";

    // Убираем клик по плитке - переход на профиль только через email

    const video = document.createElement("video");
    video.playsInline = true;
    video.autoplay = true;
    video.muted = muted;
    if (stream) video.srcObject = stream;

    const av = document.createElement("div");
    av.className = "avatar";
    av.innerHTML = avatar
      ? `<img src="${avatar}">`
      : `<span>${(name || "U")[0]}</span>`;

    const muteIndicator = document.createElement("div");
    muteIndicator.className = "mute-indicator hidden";
    muteIndicator.innerHTML = `
      <svg viewBox="0 0 24 24" stroke="currentColor" fill="none">
        <path d="M2 2 22 22"/>
        <path d="M9 9v3a3 3 0 0 0 4.8 2.4"/>
        <path d="M17 13v-2a5 5 0 0 0-5-5"/>
        <path d="M12 19v4"/>
        <path d="M8 23h8"/>
      </svg>
    `;

    av.appendChild(muteIndicator);

    const nick = document.createElement("div");
    nick.className = "nick";
    nick.textContent = name || "Пользователь";

    const ctr = document.createElement("div");
    ctr.className = "controls hidden";

    if (isSelf) {
      ctr.classList.remove("hidden");
      const mic = btn(icons.micOn),
        cam = btn(icons.camOff, true),
        scr = btn(icons.screen);
      mic.onclick = () => {
        const t = myStream.getAudioTracks()[0];
        t.enabled = !t.enabled;
        mic.classList.toggle("off", !t.enabled);
        mic.innerHTML = t.enabled ? icons.micOn : icons.micOff;
        updateOwnMicStatus();

        // Отправляем состояние мута всем участникам
        socket.emit("mute-status", {
          userId: "self",
          isMuted: !t.enabled,
        });
      };
      let camTrack = null;
      cam.onclick = async () => {
        if (camTrack) {
          camTrack.stop();
          myStream.removeTrack(camTrack);
          repl(camTrack, null);
          camTrack = null;
          cam.classList.add("off");
          cam.innerHTML = icons.camOff;
          upd();
        } else {
          try {
            const s = await navigator.mediaDevices.getUserMedia({
              video: true,
            });
            camTrack = s.getVideoTracks()[0];
            myStream.addTrack(camTrack);
            repl(null, camTrack);
            video.srcObject = myStream;
            cam.classList.remove("off");
            cam.innerHTML = icons.camOn;
            upd();
          } catch {}
        }
      };
      let sharing = false;
      scr.onclick = async () => {
        if (sharing) {
          stopShare();
          return;
        }
        try {
          const s = await navigator.mediaDevices.getDisplayMedia({
            video: true,
          });
          const tr = s.getVideoTracks()[0];
          if (camTrack) {
            myStream.removeTrack(camTrack);
            camTrack.stop();
            camTrack = null;
            cam.classList.add("off");
            cam.innerHTML = icons.camOff;
          }
          myStream.addTrack(tr);
          repl(null, tr);
          video.srcObject = myStream;
          tr.onended = stopShare;
          scr.classList.add("sharing");
          sharing = true;
          upd();
        } catch {}
        function stopShare() {
          const tr = myStream.getVideoTracks()[0];
          if (tr) {
            myStream.removeTrack(tr);
            tr.stop();
            repl(tr, null);
          }
          scr.classList.remove("sharing");
          sharing = false;
          upd();
        }
      };
      ctr.append(mic, cam, scr);
    }

    tile.append(video, av, nick, ctr);
    grid.append(tile);

    // Настройка детекции речи
    if (stream && !isSelf) {
      setupSpeechDetection(tile, stream);
    }

    upd();
    layout();
    updateParticipantCount();

    if (pendingMute[id] !== undefined) {
      updateMuteStatus(id, pendingMute[id]);
      delete pendingMute[id];
    }

    function upd() {
      const show = video.srcObject?.getVideoTracks()[0]?.enabled;
      video.style.display = show ? "block" : "none";
      av.style.display = show ? "none" : "flex";
    }
  }

  function btn(svg, off) {
    const b = document.createElement("button");
    b.innerHTML = svg;
    if (off) b.classList.add("off");
    return b;
  }

  function repl(o, n) {
    Object.values(peers).forEach((p) => p.pc.replaceTrack(o, n, myStream));
  }

  function updateStream(id, s) {
    grid.querySelector(`.tile[data-id="${id}"] video`).srcObject = s;
  }

  function removeTile(id) {
    grid.querySelector(`.tile[data-id="${id}"]`)?.remove();
    layout();
    updateParticipantCount();
  }

  let currentSwiperIndex = 0;
  let showAllMode = false;
  const CAROUSEL_THRESHOLD = 5;
  let snapTimeoutId = null;
  let programmaticScroll = false;

  function layout() {
    const count = grid.children.length;
    grid.classList.remove("layout-1", "layout-2", "layout-3", "layout-many");

    if (count > CAROUSEL_THRESHOLD) {
      grid.classList.add("swiper-enabled");
      setupSwipeGestures();
      updateSwiperDisplay();
      grid.removeEventListener("scroll", updateSwiperControls);
      grid.addEventListener("scroll", updateSwiperControls);
      grid.removeEventListener("scroll", onGridScroll);
      grid.addEventListener("scroll", onGridScroll);
    } else {
      grid.classList.remove("swiper-enabled");
      showAllMode = false;
      grid.removeEventListener("scroll", onGridScroll);

      // Всегда в одну строку, фиксированный размер карточек
      grid.style.display = "flex";
      grid.style.flexWrap = "nowrap";
      grid.style.overflowX = "auto";
      grid.style.overflowY = "visible";

      const tiles = Array.from(grid.children);
      tiles.forEach((tile) => {
        tile.style.display = "flex";
        tile.style.flex = "0 0 380px";
        tile.style.width = "380px";
      });

      // Обновляем кнопки свайпера (скроются при <= threshold)
      updateSwiperControls();
    }

    updateParticipantCount();
  }

  function updateSwiperDisplay() {
    // Карточки всегда видны, фиксированная ширина; скролл управляется стрелками и жестами
    grid.style.display = "flex";
    grid.style.flexWrap = "nowrap";
    grid.style.overflowX = "auto";
    grid.style.overflowY = "visible";

    const tiles = Array.from(grid.children);
    tiles.forEach((tile) => {
      tile.style.display = "flex";
      tile.style.flex = "0 0 380px";
      tile.style.width = "380px";
    });

    updateSwiperControls();
  }

  $("#sub-lang").onchange = () => (subs.innerHTML = "");
  function showSub(p) {
    const lang = $("#sub-lang").value || user.nativeLang;
    const t = p.translations?.[lang] || (p.langOrig === lang ? p.original : "");
    if (!t) return;
    subs.innerHTML = `<span>${esc(t)}</span>`;
    clearTimeout(subTimer);
    subTimer = setTimeout(() => (subs.innerHTML = ""), 4500);
  }

  // Статистика звонков
  let currentCall = null;
  function getStats() {
    try {
      return JSON.parse(
        localStorage.getItem("ll-stats") || '{"totalCalls":0,"totalSeconds":0}'
      );
    } catch {
      return { totalCalls: 0, totalSeconds: 0 };
    }
  }
  function saveStats(st) {
    localStorage.setItem("ll-stats", JSON.stringify(st));
  }
  function getCallLog() {
    try {
      return JSON.parse(localStorage.getItem("ll-call-log") || "[]");
    } catch {
      return [];
    }
  }
  function saveCallLog(list) {
    localStorage.setItem("ll-call-log", JSON.stringify(list));
  }
  function startCallStats(roomId, roomTitle) {
    currentCall = { roomId, roomTitle, startedAt: Date.now() };
    window.addEventListener("beforeunload", finalizeCallStats);
  }
  function finalizeCallStats() {
    if (!currentCall) return;
    currentCall.endedAt = Date.now();
    currentCall.durationSeconds = Math.max(
      1,
      Math.floor((currentCall.endedAt - currentCall.startedAt) / 1000)
    );
    const st = getStats();
    st.totalCalls += 1;
    st.totalSeconds += currentCall.durationSeconds;
    saveStats(st);
    const log = getCallLog();
    log.unshift(currentCall);
    saveCallLog(log.slice(0, 100));
    currentCall = null;
    window.removeEventListener("beforeunload", finalizeCallStats);
  }

  function populateLang(sel, cur) {
    ["ru", "en", "de", "es", "fr"].forEach((l) =>
      sel.insertAdjacentHTML(
        "beforeend",
        `<option value="${l}" ${
          l === cur ? "selected" : ""
        }>${l.toUpperCase()}</option>`
      )
    );
  }
  function toggleChat() {
    const chatSidebar = $("#chat-sidebar");
    const chatBtn = $("#chat-btn");

    if (chatSidebar.classList.contains("hidden")) {
      chatSidebar.classList.remove("hidden");
      chatBtn.classList.add("active");
      updateTranslationIndicator();
      setTimeout(() => $("#chat-input")?.focus(), 100);
    } else {
      chatSidebar.classList.add("hidden");
      chatBtn.classList.remove("active");
    }
  }

  function updateTranslationIndicator() {
    const indicator = document.querySelector(".translation-indicator");
    const autoTranslateEnabled = $("#auto-translate-chat")?.checked !== false;

    if (indicator) {
      indicator.style.opacity = autoTranslateEnabled ? "1" : "0.5";
      indicator.title = autoTranslateEnabled
        ? "Автоперевод включен"
        : "Автоперевод отключен";
    }
  }

  function closeChat() {
    const chatSidebar = $("#chat-sidebar");
    const chatBtn = $("#chat-btn");
    chatSidebar.classList.add("hidden");
    if (chatBtn) chatBtn.classList.remove("active");
  }

  function sendChatMessage() {
    const input = $("#chat-input");
    const text = input.value.trim();
    if (!text || !socket) return;

    socket.emit("chat-message", {
      text,
      userId: user.id || null,
      sender: user.name,
      senderLang: user.nativeLang,
    });

    input.value = "";
  }

  async function addChatMessage(message) {
    const chatContainer = $("#chat-messages");
    if (!chatContainer) return;

    const msgEl = document.createElement("div");
    msgEl.className = "chat-message";

    const timeStr = new Date(message.timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const targetLang = $("#sub-lang").value || user.nativeLang;
    const senderLang = message.senderLang || "en";
    const autoTranslateEnabled = $("#auto-translate-chat")?.checked !== false;
    msgEl.innerHTML = `
        <div class="sender">${esc(message.sender)}</div>
        <div class="text">${esc(message.text)}</div>
        ${
          senderLang !== targetLang && autoTranslateEnabled
            ? '<div class="translation loading"></div>'
            : ""
        }
        <div class="time">${timeStr}</div>
    `;

    chatContainer.appendChild(msgEl);
    chatContainer.scrollTop = chatContainer.scrollHeight;
    if (senderLang !== targetLang && autoTranslateEnabled) {
      try {
        const translated = await translateText(
          message.text,
          senderLang,
          targetLang
        );
        const trEl = msgEl.querySelector(".translation");
        if (trEl) {
          trEl.classList.remove("loading");
          trEl.textContent = translated;
        }
      } catch (e) {
        console.error("translate fail:", e);
        const trEl = msgEl.querySelector(".translation");
        if (trEl) {
          trEl.classList.remove("loading");
          trEl.textContent = "Ошибка перевода";
          trEl.classList.add("error");
        }
      }
    }
  }
  async function translateText(text, fromLang, toLang) {
    if (fromLang === toLang) return text;
    const systemPrompt = `Воспринимай себя как переводчик. Переведи текст на ${toLang}. Не добавляй ничего лишнего, все вопросы адресованы не тебе`;

    try {
      const resp = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: text },
          ],
          temperature: 0.2,
          max_tokens: 400,
        }),
      });

      const data = await resp.json();
      return data.choices?.[0]?.message?.content?.trim() || text;
    } catch (err) {
      console.error("OpenAI translate error:", err);
      return text;
    }
  }
  function openSettings() {
    $("#settings-modal").classList.remove("hidden");
  }

  function closeSettings() {
    $("#settings-modal").classList.add("hidden");
  }
  function openStats() {
    $("#stats-modal").classList.remove("hidden");
    updateConnectionStats();
  }

  function closeStats() {
    $("#stats-modal").classList.add("hidden");
  }

  function updateConnectionStats() {
    const stats = {
      quality: ["Отлично", "Хорошо", "Плохо"][Math.floor(Math.random() * 3)],
      latency: Math.floor(Math.random() * 50) + 10 + "ms",
      bitrate: (Math.random() * 2 + 0.5).toFixed(1) + " Mbps",
      packetLoss: Math.floor(Math.random() * 5) + "%",
    };

    $("#connection-quality").textContent = stats.quality;
    $("#connection-latency").textContent = stats.latency;
    $("#connection-bitrate").textContent = stats.bitrate;
    $("#packet-loss").textContent = stats.packetLoss;
  }
  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen();
    }
  }
  function saveRoomToHistory(roomId, roomTitle) {
    const roomHistory = getRoomHistory();
    const existingIndex = roomHistory.findIndex((room) => room.id === roomId);

    const roomData = {
      id: roomId,
      title: roomTitle,
      lastJoined: Date.now(),
    };

    if (existingIndex >= 0) {
      roomHistory[existingIndex] = roomData;
    } else {
      roomHistory.unshift(roomData);
    }

    if (roomHistory.length > 10) {
      roomHistory.splice(10);
    }

    localStorage.setItem("ll-room-history", JSON.stringify(roomHistory));
  }

  function getRoomHistory() {
    try {
      return JSON.parse(localStorage.getItem("ll-room-history") || "[]");
    } catch {
      return [];
    }
  }

  function clearRoomHistory() {
    localStorage.removeItem("ll-room-history");
    loadRoomHistory();
    showNotification("История комнат очищена");
  }

  function loadRoomHistory() {
    const roomHistory = getRoomHistory();
    const historyCard = $("#room-history-card");
    const historyList = $("#room-history-list");

    if (!historyList) return;

    if (roomHistory.length === 0) {
      historyCard.classList.add("hidden");
      return;
    }

    historyCard.classList.remove("hidden");

    historyList.innerHTML = roomHistory
      .map((room) => {
        const date = new Date(room.lastJoined).toLocaleDateString("ru-RU", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });

        return `
        <div class="room-history-item" data-room-id="${room.id}">
          <div class="room-info">
            <div class="room-name">${esc(room.title)}</div>
            <div class="room-date">${date}</div>
          </div>
        </div>
      `;
      })
      .join("");

    historyList.querySelectorAll(".room-history-item").forEach((item) => {
      const roomId = item.dataset.roomId;
      const roomData = roomHistory.find((r) => r.id === roomId);

      item.onclick = () => {
        saveRoomToHistory(roomId, roomData.title);
        window.history.pushState({}, "", `/room/${roomId}`);
        joinRoom(roomId, roomData.title);
      };
    });

    const clearBtn = $("#clear-history");
    if (clearBtn) {
      clearBtn.onclick = clearRoomHistory;
    }
  }
  function showNotification(message) {
    const notification = document.createElement("div");
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: rgba(26, 26, 46, 0.95);
      color: #fff;
      padding: 12px 20px;
      border-radius: 12px;
      border: 1px solid rgba(131, 98, 255, 0.3);
      z-index: 3000;
      animation: notificationSlide 0.3s ease;
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = "notificationSlide 0.3s ease reverse";
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  function updateParticipantCount() {
    participantCount = grid.children.length;
    const counter = $("#participant-count");
    if (counter) counter.textContent = participantCount;
  }
  let currentSpeech = null;

  function openTTS() {
    $("#tts-modal").classList.remove("hidden");
    const textarea = $("#tts-text");
    if (textarea) textarea.focus();
  }

  function closeTTS() {
    $("#tts-modal").classList.add("hidden");
    if (currentSpeech) {
      window.speechSynthesis.cancel();
      currentSpeech = null;
    }
  }

  function initializeTTS() {
    const playBtn = $("#tts-play");
    const stopBtn = $("#tts-stop");
    const rateSlider = $("#tts-rate");
    const pitchSlider = $("#tts-pitch");
    const rateValue = $("#tts-rate-value");
    const pitchValue = $("#tts-pitch-value");

    if (playBtn) playBtn.onclick = playTTS;
    if (stopBtn) stopBtn.onclick = stopTTS;

    if (rateSlider && rateValue) {
      rateSlider.oninput = (e) => {
        rateValue.textContent = `${parseFloat(e.target.value).toFixed(1)}x`;
      };
    }

    if (pitchSlider && pitchValue) {
      pitchSlider.oninput = (e) => {
        pitchValue.textContent = `${parseFloat(e.target.value).toFixed(1)}x`;
      };
    }
  }

  function playTTS() {
    const text = $("#tts-text").value.trim();
    const language = $("#tts-language").value;
    const rate = parseFloat($("#tts-rate").value);
    const pitch = parseFloat($("#tts-pitch").value);

    if (!text) {
      showNotification("Введите текст для озвучки");
      return;
    }

    if (!window.speechSynthesis) {
      showNotification("Ваш браузер не поддерживает озвучку текста");
      return;
    }
    window.speechSynthesis.cancel();

    currentSpeech = new SpeechSynthesisUtterance(text);
    currentSpeech.lang = language;
    currentSpeech.rate = rate;
    currentSpeech.pitch = pitch;

    currentSpeech.onstart = () => {
      $("#tts-play").disabled = true;
      $("#tts-stop").disabled = false;
    };

    currentSpeech.onend = () => {
      $("#tts-play").disabled = false;
      $("#tts-stop").disabled = true;
      currentSpeech = null;
    };

    currentSpeech.onerror = (e) => {
      showNotification(`Оши��ка озвучки: ${e.error}`);
      $("#tts-play").disabled = false;
      $("#tts-stop").disabled = true;
      currentSpeech = null;
    };

    window.speechSynthesis.speak(currentSpeech);
  }

  function stopTTS() {
    if (window.speechSynthesis && currentSpeech) {
      window.speechSynthesis.cancel();
      currentSpeech = null;
      $("#tts-play").disabled = false;
      $("#tts-stop").disabled = true;
    }
  }
  function initializeUIElements() {
    updateParticipantCount();

    const chatBtn = $("#chat-btn");
    const settingsBtn = $("#settings-btn");
    const statsBtn = $("#stats-btn");
    const fullscreenBtn = $("#fullscreen-btn");
    const ttsBtn = $("#tts-btn");
    const closeChatBtn = $("#close-chat");
    const sendChatBtn = $("#send-chat");
    const closeSettingsBtn = $("#close-settings");
    const closeStatsBtn = $("#close-stats");
    const closeTtsBtn = $("#close-tts");
    const chatInput = $("#chat-input");

    if (chatBtn) chatBtn.onclick = toggleChat;
    if (settingsBtn) settingsBtn.onclick = openSettings;
    if (statsBtn) statsBtn.onclick = openStats;
    if (fullscreenBtn) fullscreenBtn.onclick = toggleFullscreen;
    if (ttsBtn) ttsBtn.onclick = openTTS;
    if (closeChatBtn) closeChatBtn.onclick = closeChat;
    if (sendChatBtn) sendChatBtn.onclick = sendChatMessage;
    if (closeSettingsBtn) closeSettingsBtn.onclick = closeSettings;
    if (closeStatsBtn) closeStatsBtn.onclick = closeStats;
    if (closeTtsBtn) closeTtsBtn.onclick = closeTTS;

    if (chatInput) {
      chatInput.onkeypress = (e) => {
        if (e.key === "Enter") sendChatMessage();
      };
    }
    const autoTranslateCheckbox = $("#auto-translate-chat");
    if (autoTranslateCheckbox) {
      const saved = localStorage.getItem("ll-auto-translate-chat");
      if (saved !== null) {
        autoTranslateCheckbox.checked = saved === "true";
      }

      autoTranslateCheckbox.onchange = (e) => {
        localStorage.setItem("ll-auto-translate-chat", e.target.checked);
        updateTranslationIndicator();
        showNotification(
          `Автоперевод чата ${e.target.checked ? "включен" : "отключен"}`
        );
      };
    }
    initializeTTS();
  }
  // Функции для воспроизведения звуков
  function playJoinSound() {
    if (!joinSoundEnabled) return;

    const audioContext = new (window.AudioContext ||
      window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
    oscillator.frequency.setValueAtTime(1000, audioContext.currentTime + 0.1);

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(
      0.01,
      audioContext.currentTime + 0.3
    );

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.3);
  }

  function playMessageSound() {
    const audioContext = new (window.AudioContext ||
      window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.setValueAtTime(600, audioContext.currentTime);

    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(
      0.01,
      audioContext.currentTime + 0.15
    );

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.15);
  }

  function onGridScroll() {
    if (programmaticScroll) return;
    clearTimeout(snapTimeoutId);
    snapTimeoutId = setTimeout(() => {
      if (!document.body.contains(grid)) return;
      snapToNearest();
    }, 120);
  }

  function snapToNearest() {
    const tiles = Array.from(grid.children);
    if (!tiles.length) return;
    const tileWidth = tiles[0].offsetWidth;
    const gap =
      parseInt(
        getComputedStyle(grid).columnGap || getComputedStyle(grid).gap || "16",
        10
      ) || 16;
    const step = tileWidth + gap;
    const target = Math.round(grid.scrollLeft / step) * step;
    programmaticScroll = true;
    grid.scrollTo({ left: target, behavior: "smooth" });
    setTimeout(() => {
      programmaticScroll = false;
      updateSwiperControls();
    }, 180);
  }

  function setupSwipeGestures() {
    if (grid.swipeSetup) return;
    grid.swipeSetup = true;

    let startX = 0;
    let isDragging = false;

    grid.addEventListener("touchstart", (e) => {
      startX = e.touches[0].clientX;
      isDragging = true;
    });

    grid.addEventListener("touchend", (e) => {
      if (!isDragging) return;
      const currentX = e.changedTouches[0].clientX;
      const diffX = startX - currentX;
      if (Math.abs(diffX) > 50) navigateSwiper(diffX > 0 ? "next" : "prev");
      isDragging = false;
    });

    updateSwiperControls();
  }

  function navigateSwiper(direction) {
    const tiles = Array.from(grid.children);
    if (!tiles.length) return;

    const first = tiles[0];
    const tileWidth = first.offsetWidth;
    const gap =
      parseInt(
        getComputedStyle(grid).columnGap || getComputedStyle(grid).gap || "16",
        10
      ) || 16;
    const delta = direction === "next" ? tileWidth + gap : -(tileWidth + gap);

    programmaticScroll = true;
    grid.scrollBy({ left: delta, behavior: "smooth" });
    setTimeout(() => {
      programmaticScroll = false;
      updateSwiperControls();
      snapToNearest();
    }, 220);
  }

  function toggleShowAll() {
    showAllMode = !showAllMode;
    if (!showAllMode) {
      currentSwiperIndex = 0;
    }
    updateSwiperDisplay();
  }

  function updateSwiperControls() {
    const existingNav = document.querySelector(".swipe-nav");
    const count = grid.children.length;

    // Порог включения карусели
    if (count <= CAROUSEL_THRESHOLD) {
      if (existingNav) existingNav.remove();
      return;
    }

    // Создаем/обновляем элементы
    let navContainer = existingNav;
    if (!navContainer) {
      navContainer = document.createElement("div");
      navContainer.className = "swipe-nav";
      navContainer.innerHTML = `
        <button class="swipe-btn swipe-left" title="Предыдущий">
          <svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <button class="swipe-btn swipe-right" title="Следующий">
          <svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><path d="M9 18l6-6-6-6"/></svg>
        </button>`;
      document.querySelector(".room-wrap").appendChild(navContainer);

      // Назначаем слушатели
      const leftBtn = navContainer.querySelector(".swipe-left");
      const rightBtn = navContainer.querySelector(".swipe-right");
      leftBtn.onclick = () => navigateSwiper("prev");
      rightBtn.onclick = () => navigateSwiper("next");
    }

    // Обновить disabled в зависимости от прокрутки
    const leftBtn = navContainer.querySelector(".swipe-left");
    const rightBtn = navContainer.querySelector(".swipe-right");
    const atStart = grid.scrollLeft <= 0;
    const atEnd =
      Math.ceil(grid.scrollLeft + grid.clientWidth) >= grid.scrollWidth;
    leftBtn.disabled = atStart;
    rightBtn.disabled = atEnd;
  }

  if (!document.querySelector("#notification-styles")) {
    const style = document.createElement("style");
    style.id = "notification-styles";
    style.textContent = `
      @keyframes notificationSlide {
        from {
          transform: translateX(100%);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }

      .swipe-nav {
        position: absolute;
        bottom: 40px;
        left: 0;
        right: 0;
        transform: none;
        display: flex;
        justify-content: space-between;
        pointer-events: none;
        z-index: 10;
        padding: 0 2.5rem;
      }

      .swipe-btn {
        width: 40px;
        height: 40px;
        background: rgba(0, 0, 0, 0.8);
        border: 1px solid rgba(131, 98, 255, 0.5);
        border-radius: 50%;
        color: #fff;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.3s ease;
        pointer-events: auto;
        backdrop-filter: blur(10px);
      }

      .swipe-btn:hover {
        background: rgba(131, 98, 255, 0.8);
        transform: scale(1.1);
      }

      .swipe-btn svg {
        width: 20px;
        height: 20px;
      }

      .grid.swiper-enabled {
        scroll-behavior: smooth;
      }

      .grid.swiper-enabled .tile {
        flex: 0 0 calc(33.333% - 1rem);
        min-width: 300px;
        scroll-snap-align: start;
      }

      @media (max-width: 768px) {
        .swipe-nav {
          display: none;
        }

        .grid.swiper-enabled .tile {
          flex: 0 0 calc(90% - 1rem);
          min-width: 250px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // Детекция речи
  function setupSpeechDetection(tile, stream) {
    const audioContext = new (window.AudioContext ||
      window.webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);

    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    function detectSpeech() {
      analyser.getByteFrequencyData(dataArray);

      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }

      const average = sum / dataArray.length;
      const threshold = 30; // Порог для определения речи

      if (average > threshold) {
        tile.classList.add("speaking");
        setTimeout(() => {
          tile.classList.remove("speaking");
        }, 500);
      }

      requestAnimationFrame(detectSpeech);
    }

    detectSpeech();
  }

  // Управление статусом мута
  function updateMuteStatus(userId, isMuted) {
    const tile = grid.querySelector(`[data-id="${userId}"]`);
    if (!tile) {
      pendingMute[userId] = isMuted;
      return;
    }

    const muteIndicator = tile.querySelector(".mute-indicator");
    tile.dataset.muted = isMuted.toString();

    if (isMuted) {
      muteIndicator.classList.remove("hidden");
      tile.classList.add("muted");
    } else {
      muteIndicator.classList.add("hidden");
      tile.classList.remove("muted");
    }
  }

  // Обновляем собственные кнопки микрофона
  function updateOwnMicStatus() {
    const selfTile = grid.querySelector('[data-id="self"]');
    if (!selfTile || !myStream) return;

    const audioTrack = myStream.getAudioTracks()[0];
    if (audioTrack) {
      updateMuteStatus("self", !audioTrack.enabled);
    }
  }

  window.addEventListener("beforeunload", () =>
    myStream?.getTracks().forEach((t) => t.stop())
  );
})();
