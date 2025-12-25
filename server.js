/*********************************
 *  server.js (chat + перевод)   *
 *********************************/

const express = require("express");
const session = require("express-session");
const rateLimit = require("express-rate-limit");
const path = require("path");
const database = require("./db");

const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http);

const PORT = process.env.PORT || 3000;
const staticDir = __dirname;

/* ────── базовые мидлвары ────── */
database.init().catch(console.error);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: "langlink‑secret",
    resave: false,
    saveUninitialized: false,
  }),
);
app.use("/api/", rateLimit({ windowMs: 15e6, max: 100 }));
app.use(express.static(staticDir));

/* SPA‑роуты */
app.get(["/room/:id", "/login", "/app"], (_, res) =>
  res.sendFile(path.join(staticDir, "index.html")),
);
app.get("/profile", (_, res) =>
  res.sendFile(path.join(staticDir, "profile.html")),
);
app.get(["/homepage", "/"], (_, res) =>
  res.sendFile(path.join(staticDir, "homepage.html")),
);

/* ────── Socket.IO ────── */
io.on("connection", (socket) => {
  /* вход в комнату */
  socket.on("join-room", async ({ roomId, name, avatar, userId, lang }) => {
    try {
      socket.data = { name, avatar, userId, roomId, lang };
      socket.join(roomId);

      if (userId) await database.addParticipantToRoom(roomId, userId);

      /* сообщаем остальным о новичке */
      socket.to(roomId).emit("user-joined", { id: socket.id, name, avatar, isMuted: !!socket.data?.isMuted });

      /* отдаём новичку список уже сидящих */
      const ids = await io.in(roomId).allSockets(); // Set<string>
      const list = [];
      ids.forEach((id) => {
        if (id === socket.id) return;
        const s = io.sockets.sockets.get(id);
        list.push({
          id,
          name: s?.data?.name || "User",
          avatar: s?.data?.avatar || "",
          isMuted: !!(s?.data?.isMuted),
        });
      });
      if (list.length) socket.emit("existing-users", list);
    } catch (e) {
      console.error("join‑room err:", e);
    }

    /* WebRTC сигналинг */
    socket.on("signal", (d) =>
      io.to(d.to).emit("signal", { from: socket.id, data: d.data }),
    );

    /* субтитры */
    socket.on("translated-text", (p) =>
      socket.to(roomId).emit("translated-text", p),
    );

    /* состояние мута */
    socket.on("mute-status", (data) => {
      socket.data.isMuted = !!data?.isMuted;
      socket.to(roomId).emit("mute-status", { userId: socket.id, isMuted: socket.data.isMuted });
    });

    /* чат */
    socket.on("chat-message", async (m) => {
      try {
        /* сохраняем оригинал (по желанию) */
        if (m.userId) {
          await database.saveMessage({
            room_id: roomId,
            user_id: m.userId,
            message: m.text,
            original_language: socket.data.lang,
            translated_message: "",
            target_language: "",
          });
        }

        /* рассылаем ВСЕМ с языком автора */
        io.to(roomId).emit("chat-message", {
          sender: socket.data.name,
          text: m.text,
          timestamp: Date.now(),
          senderLang: socket.data.lang, // ← ключевое
        });
      } catch (e) {
        console.error("chat‑msg err:", e);
      }
    });

    /* выход */
    socket.on("disconnect", async () => {
      if (socket.data?.userId)
        await database.removeParticipantFromRoom(roomId, socket.data.userId);
      socket.to(roomId).emit("user-left", { id: socket.id });
    });
  });
});

/* запуск */
http.listen(PORT, () => console.log(`LangLink → http://localhost:${PORT}`));
