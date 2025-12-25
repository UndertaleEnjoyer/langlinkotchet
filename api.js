const express = require("express");
const { v4: uuidv4 } = require("uuid");
const database = require("./db");
const router = express.Router();

// Middleware for authentication
const requireAuth = async (req, res, next) => {
  const sessionToken = req.session?.token;

  if (!sessionToken) {
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    const session = await database.getSessionByToken(sessionToken);
    if (!session) {
      return res.status(401).json({ error: "Invalid session" });
    }

    req.user = session;
    next();
  } catch (error) {
    console.error("Auth middleware error:", error);
    res.status(500).json({ error: "Authentication error" });
  }
};

// Auth routes
router.post("/auth/register", async (req, res) => {
  try {
    const {
      email,
      password,
      name,
      phone,
      country,
      bio,
      native_language,
      learning_languages,
    } = req.body;

    if (!email || !password || !name) {
      return res
        .status(400)
        .json({ error: "Email, password, and name are required" });
    }

    // Check if user already exists
    const existingUser = await database.getUserByEmail(email);
    if (existingUser) {
      return res.status(409).json({ error: "User already exists" });
    }

    // Create user
    const user = await database.createUser({
      email,
      password,
      name,
      phone,
      country: country || "ru",
      bio,
      native_language: native_language || "ru",
      learning_languages: learning_languages || [],
    });

    // Create session
    const sessionToken = uuidv4();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    await database.createSession(user.id, sessionToken, expiresAt);

    req.session.token = sessionToken;

    res.json({
      success: true,
      user: {
        id: user.id,
        email,
        name,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ error: "Registration failed" });
  }
});

router.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Verify user credentials
    const user = await database.verifyPassword(email, password);
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Create session
    const sessionToken = uuidv4();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    await database.createSession(user.id, sessionToken, expiresAt);

    req.session.token = sessionToken;

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar_url: user.avatar_url,
        native_language: user.native_language,
        learning_languages: user.learning_languages,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Login failed" });
  }
});

router.post("/auth/logout", requireAuth, async (req, res) => {
  try {
    const sessionToken = req.session.token;
    await database.deleteSession(sessionToken);
    req.session.destroy();

    res.json({ success: true });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({ error: "Logout failed" });
  }
});

// User profile routes
router.get("/user/profile", requireAuth, async (req, res) => {
  try {
    const user = await database.getUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Get user statistics
    const stats = await database.getUserStatistics(req.user.id);

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar_url: user.avatar_url,
        phone: user.phone,
        country: user.country,
        bio: user.bio,
        native_language: user.native_language,
        learning_languages: user.learning_languages,
        translation_speed: user.translation_speed,
        privacy_profile_visibility: user.privacy_profile_visibility,
        privacy_save_recordings: user.privacy_save_recordings,
        privacy_email_notifications: user.privacy_email_notifications,
        privacy_show_online_status: user.privacy_show_online_status,
        created_at: user.created_at,
      },
      statistics: stats,
    });
  } catch (error) {
    console.error("Profile fetch error:", error);
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

router.put("/user/profile", requireAuth, async (req, res) => {
  try {
    const updateData = req.body;
    delete updateData.id; // Don't allow ID updates
    delete updateData.email; // Don't allow email updates through this endpoint
    delete updateData.password_hash; // Don't allow direct password hash updates

    await database.updateUser(req.user.id, updateData);

    res.json({ success: true });
  } catch (error) {
    console.error("Profile update error:", error);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

// Room routes
router.post("/rooms", requireAuth, async (req, res) => {
  try {
    const { title, max_participants } = req.body;

    if (!title) {
      return res.status(400).json({ error: "Room title is required" });
    }

    const roomId = uuidv4();
    const room = await database.createRoom({
      id: roomId,
      title,
      creator_id: req.user.id,
      max_participants: max_participants || 10,
    });

    // Add creator as participant
    await database.addParticipantToRoom(roomId, req.user.id);

    // Save to user's room history
    await database.saveUserRoomHistory(req.user.id, roomId, title);

    res.json({
      success: true,
      room: {
        id: roomId,
        title,
        creator_id: req.user.id,
      },
    });
  } catch (error) {
    console.error("Room creation error:", error);
    res.status(500).json({ error: "Failed to create room" });
  }
});

router.get("/rooms/:id", requireAuth, async (req, res) => {
  try {
    const room = await database.getRoomById(req.params.id);

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    res.json({ room });
  } catch (error) {
    console.error("Room fetch error:", error);
    res.status(500).json({ error: "Failed to fetch room" });
  }
});

// Room history
router.get("/user/room-history", requireAuth, async (req, res) => {
  try {
    const history = await database.getUserRoomHistory(req.user.id, 10);
    res.json({ history });
  } catch (error) {
    console.error("Room history fetch error:", error);
    res.status(500).json({ error: "Failed to fetch room history" });
  }
});

// Chat routes
router.get("/rooms/:id/messages", requireAuth, async (req, res) => {
  try {
    const messages = await database.getRoomMessages(req.params.id, 50);
    res.json({ messages });
  } catch (error) {
    console.error("Messages fetch error:", error);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

router.post("/rooms/:id/messages", requireAuth, async (req, res) => {
  try {
    const { message, original_language, translated_message, target_language } =
      req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    const messageData = {
      room_id: req.params.id,
      user_id: req.user.id,
      message,
      original_language,
      translated_message,
      target_language,
    };

    const result = await database.saveMessage(messageData);

    res.json({
      success: true,
      message_id: result.id,
    });
  } catch (error) {
    console.error("Message save error:", error);
    res.status(500).json({ error: "Failed to save message" });
  }
});

// Translation history
router.post("/translations", requireAuth, async (req, res) => {
  try {
    const {
      original_text,
      translated_text,
      source_language,
      target_language,
      translation_type,
    } = req.body;

    if (
      !original_text ||
      !translated_text ||
      !source_language ||
      !target_language
    ) {
      return res
        .status(400)
        .json({ error: "All translation fields are required" });
    }

    await database.saveTranslation(
      req.user.id,
      original_text,
      translated_text,
      source_language,
      target_language,
      translation_type || "text",
    );

    res.json({ success: true });
  } catch (error) {
    console.error("Translation save error:", error);
    res.status(500).json({ error: "Failed to save translation" });
  }
});

// Statistics
router.get("/user/statistics", requireAuth, async (req, res) => {
  try {
    const stats = await database.getUserStatistics(req.user.id);
    res.json({ statistics: stats });
  } catch (error) {
    console.error("Statistics fetch error:", error);
    res.status(500).json({ error: "Failed to fetch statistics" });
  }
});

// Health check
router.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    database: "connected",
  });
});

module.exports = router;
