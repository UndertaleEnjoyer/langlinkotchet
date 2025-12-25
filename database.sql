-- LangLink Database Schema
-- This file contains the database structure for the LangLink video translation platform

-- Create database (run this separately if using MySQL/PostgreSQL)
-- CREATE DATABASE langlink;
-- USE langlink;

-- Users table
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    avatar_url VARCHAR(500),
    phone VARCHAR(20),
    country VARCHAR(2) DEFAULT 'ru',
    bio TEXT,
    native_language VARCHAR(5) DEFAULT 'ru',
    learning_languages JSON, -- Array of language codes ["en", "de", "es"]
    translation_speed VARCHAR(20) DEFAULT 'balanced', -- fast, balanced, accurate
    privacy_profile_visibility VARCHAR(20) DEFAULT 'contacts', -- everyone, contacts, nobody
    privacy_save_recordings BOOLEAN DEFAULT true,
    privacy_email_notifications BOOLEAN DEFAULT true,
    privacy_show_online_status BOOLEAN DEFAULT true,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_active DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Rooms table
CREATE TABLE rooms (
    id VARCHAR(36) PRIMARY KEY, -- UUID
    title VARCHAR(255) NOT NULL,
    creator_id INTEGER NOT NULL,
    is_active BOOLEAN DEFAULT true,
    max_participants INTEGER DEFAULT 10,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    ended_at DATETIME,
    FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Room participants table
CREATE TABLE room_participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id VARCHAR(36) NOT NULL,
    user_id INTEGER NOT NULL,
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    left_at DATETIME,
    duration_seconds INTEGER DEFAULT 0,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(room_id, user_id)
);

-- Chat messages table
CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id VARCHAR(36) NOT NULL,
    user_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    original_language VARCHAR(5),
    translated_message TEXT,
    target_language VARCHAR(5),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- User contacts/friends table
CREATE TABLE user_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    contact_user_id INTEGER NOT NULL,
    status VARCHAR(20) DEFAULT 'pending', -- pending, accepted, blocked
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, contact_user_id)
);

-- Call recordings table
CREATE TABLE call_recordings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id VARCHAR(36) NOT NULL,
    user_id INTEGER NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_size_bytes INTEGER,
    duration_seconds INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Translation history table
CREATE TABLE translation_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    original_text TEXT NOT NULL,
    translated_text TEXT NOT NULL,
    source_language VARCHAR(5) NOT NULL,
    target_language VARCHAR(5) NOT NULL,
    translation_type VARCHAR(20) DEFAULT 'text', -- text, speech, chat
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- User sessions table (for authentication)
CREATE TABLE user_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    session_token VARCHAR(255) UNIQUE NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- User statistics table
CREATE TABLE user_statistics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL,
    total_calls INTEGER DEFAULT 0,
    total_call_duration_seconds INTEGER DEFAULT 0,
    total_messages_sent INTEGER DEFAULT 0,
    total_translations INTEGER DEFAULT 0,
    favorite_target_language VARCHAR(5),
    last_calculated DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Room history for users (recently visited rooms)
CREATE TABLE user_room_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    room_id VARCHAR(36) NOT NULL,
    room_title VARCHAR(255) NOT NULL,
    last_visited DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- System settings table
CREATE TABLE system_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT,
    description TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for better performance
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_rooms_creator ON rooms(creator_id);
CREATE INDEX idx_room_participants_room ON room_participants(room_id);
CREATE INDEX idx_room_participants_user ON room_participants(user_id);
CREATE INDEX idx_chat_messages_room ON chat_messages(room_id);
CREATE INDEX idx_chat_messages_user ON chat_messages(user_id);
CREATE INDEX idx_chat_messages_created ON chat_messages(created_at);
CREATE INDEX idx_user_contacts_user ON user_contacts(user_id);
CREATE INDEX idx_user_contacts_contact ON user_contacts(contact_user_id);
CREATE INDEX idx_translation_history_user ON translation_history(user_id);
CREATE INDEX idx_translation_history_created ON translation_history(created_at);
CREATE INDEX idx_user_sessions_token ON user_sessions(session_token);
CREATE INDEX idx_user_sessions_expires ON user_sessions(expires_at);
CREATE INDEX idx_user_room_history_user ON user_room_history(user_id);
CREATE INDEX idx_user_room_history_visited ON user_room_history(last_visited);

-- Insert default system settings
INSERT INTO system_settings (setting_key, setting_value, description) VALUES
('max_room_participants', '10', 'Maximum number of participants per room'),
('max_message_length', '500', 'Maximum length of chat messages'),
('session_duration_hours', '24', 'User session duration in hours'),
('translation_api_provider', 'internal', 'Translation service provider'),
('max_recording_duration_minutes', '120', 'Maximum recording duration in minutes'),
('supported_languages', '["ru", "en", "de", "es", "fr", "zh", "ja"]', 'List of supported language codes'),
('default_translation_speed', 'balanced', 'Default translation speed setting'),
('enable_chat_translation', 'true', 'Enable automatic chat translation'),
('enable_speech_recognition', 'true', 'Enable speech recognition features'),
('max_file_upload_size_mb', '10', 'Maximum file upload size in megabytes');

-- Sample data for development (remove in production)
INSERT INTO users (email, password_hash, name, native_language, learning_languages) VALUES
('ivan@example.com', '$2b$10$hash_placeholder', 'Иван Петров', 'ru', '["en", "de"]'),
('john@example.com', '$2b$10$hash_placeholder', 'John Smith', 'en', '["ru", "es"]'),
('marie@example.com', '$2b$10$hash_placeholder', 'Marie Dubois', 'fr', '["en", "ru"]');

-- Create trigger to update updated_at timestamp
CREATE TRIGGER update_users_timestamp 
AFTER UPDATE ON users
BEGIN
    UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Create trigger to update user statistics
CREATE TRIGGER update_user_stats_on_room_join
AFTER INSERT ON room_participants
BEGIN
    INSERT OR IGNORE INTO user_statistics (user_id) VALUES (NEW.user_id);
    UPDATE user_statistics 
    SET total_calls = total_calls + 1 
    WHERE user_id = NEW.user_id;
END;

CREATE TRIGGER update_user_stats_on_message
AFTER INSERT ON chat_messages
BEGIN
    INSERT OR IGNORE INTO user_statistics (user_id) VALUES (NEW.user_id);
    UPDATE user_statistics 
    SET total_messages_sent = total_messages_sent + 1 
    WHERE user_id = NEW.user_id;
END;

CREATE TRIGGER update_user_stats_on_translation
AFTER INSERT ON translation_history
BEGIN
    INSERT OR IGNORE INTO user_statistics (user_id) VALUES (NEW.user_id);
    UPDATE user_statistics 
    SET total_translations = total_translations + 1 
    WHERE user_id = NEW.user_id;
END;
