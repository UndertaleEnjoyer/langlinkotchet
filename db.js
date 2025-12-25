const bcrypt   = require('bcryptjs');
const { v4: id } = require('uuid');

const users       = new Map();      // email → user
const sessions    = new Map();      // token → { uid, exp }
const rooms       = new Map();      // roomId → { title, participants:Set }
const messages    = new Map();      // roomId → array

module.exports = {
  /* инициализация */
  async init() {},

  /* пользователи */
  async createUser(u) {
    if (users.has(u.email)) throw Error('User exists');
    const row = { id: id(), ...u, password_hash: await bcrypt.hash(u.password, 10) };
    users.set(u.email, row);
    return { id: row.id };
  },
  async getUserByEmail(e) { return users.get(e) || null; },
  async getUserById(uid)  { return [...users.values()].find(u => u.id === uid) || null; },
  async verifyPassword(email, pass) {
    const u = await module.exports.getUserByEmail(email);
    return u && await bcrypt.compare(pass, u.password_hash) ? u : null;
  },

  /* сессии */
  async createSession(uid, token, exp) { sessions.set(token, { uid, exp }); },
  async getSessionByToken(t) {
    const s = sessions.get(t);
    return s && Date.now() < s.exp ? { ...s, user_id: s.uid } : null;
  },
  async deleteSession(t) { sessions.delete(t); },
  async cleanupExpiredSessions() { for (const [k, v] of sessions) if (Date.now() > v.exp) sessions.delete(k); },

  /* комнаты */
  async createRoom({ id: rid, title, creator_id }) {
    rooms.set(rid, { title, participants: new Set([creator_id]) });
    return { id: rid };
  },
  async getRoomById(rid) { return rooms.get(rid) || null; },
  async addParticipantToRoom(rid, uid) { rooms.get(rid)?.participants.add(uid); },
  async removeParticipantFromRoom(rid, uid) { rooms.get(rid)?.participants.delete(uid); },

  /* чат */
  async saveMessage(m) {
    const list = messages.get(m.room_id) || [];
    const rec  = { ...m, id: id(), created_at: Date.now() };
    messages.set(m.room_id, [...list, rec]);
    return { id: rec.id };
  },
  async getRoomMessages(rid, limit = 50) {
    const list = messages.get(rid) || [];
    return list.slice(-limit);
  },

  /* заглушки статистики/истории, если нужны */
  async getUserStatistics() { return {}; },
  async saveUserRoomHistory() {},
  async getUserRoomHistory() { return []; },
  async saveTranslation() {}
};
