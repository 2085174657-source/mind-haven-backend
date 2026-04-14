const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const dbPath = path.resolve(__dirname, process.env.DB_PATH || './database.sqlite');
const db = new sqlite3.Database(dbPath);

const run = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function (err) {
    if (err) reject(err);
    else resolve(this);
  });
});

const get = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (err, row) => {
    if (err) reject(err);
    else resolve(row);
  });
});

const all = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (err, rows) => {
    if (err) reject(err);
    else resolve(rows);
  });
});

const initDb = async () => {
  db.serialize();

  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password_hash TEXT,
    nickname TEXT,
    avatar TEXT,
    bio TEXT,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS mood_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    mood_type TEXT,
    intensity INTEGER,
    content TEXT,
    tags_json TEXT DEFAULT '[]',
    date TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS chat_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    session_id TEXT,
    role TEXT,
    content TEXT,
    category TEXT,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS assessment_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_text TEXT,
    option_a TEXT,
    option_b TEXT,
    option_c TEXT,
    option_d TEXT,
    score_a INTEGER,
    score_b INTEGER,
    score_c INTEGER,
    score_d INTEGER,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS assessment_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    answers_json TEXT,
    total_score INTEGER,
    result_text TEXT,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS user_badges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    badge_name TEXT,
    unlock_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )`);

  await run(`CREATE INDEX IF NOT EXISTS idx_mood_records_user_date ON mood_records(user_id, date)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_mood_records_user_ts ON mood_records(user_id, timestamp)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_chat_history_user_time ON chat_history(user_id, create_time)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_chat_history_session_time ON chat_history(session_id, create_time)`);

  const moodColumns = await all(`PRAGMA table_info(mood_records)`);
  const hasTagsColumn = moodColumns.some(c => c && c.name === 'tags_json');
  if (!hasTagsColumn) {
    await run(`ALTER TABLE mood_records ADD COLUMN tags_json TEXT DEFAULT '[]'`);
  }

  if (process.env.NODE_ENV !== 'production') {
    const testUsername = 'test';
    const testPassword = '123456';
    const hash = await bcrypt.hash(testPassword, 10);
    await run(
      `INSERT OR IGNORE INTO users (username, password_hash, nickname) VALUES (?, ?, ?)`,
      [testUsername, hash, '测试用户']
    );
  }

  const questions = [
    ['做事提不起劲，或没有兴趣', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['感到心情低落、沮丧或绝望', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['入睡困难、睡不安稳或睡得太多', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['感到疲倦或没有活力', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['胃口不好或吃得太多', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['觉得自己很糟，或觉得自己很失败，让自己或家人失望', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['对事物专注有困难，例如读报纸或看电视', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['动作或说话速度缓慢到别人可以察觉？或正好相反，烦躁不安，动来动去的情况远比平常多', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3],
    ['有不如死掉或想伤害自己的念头', '完全没有', '有几天', '一半以上时间', '几乎天天', 0, 1, 2, 3]
  ];

  const row = await get(`SELECT COUNT(*) as count FROM assessment_questions`);
  if (row && row.count === 0) {
    for (const q of questions) {
      await run(
        `INSERT INTO assessment_questions 
        (question_text, option_a, option_b, option_c, option_d, score_a, score_b, score_c, score_d) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        q
      );
    }
  }

  console.log('Database initialized successfully.');
};

module.exports = { db, initDb };
