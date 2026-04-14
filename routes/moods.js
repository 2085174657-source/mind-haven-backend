const express = require('express');
const router = express.Router();
const { db } = require('../db');

const allowedMoodTypes = new Set(['happy', 'sad', 'angry', 'anxious', 'calm', 'tired', 'excited', 'neutral']);

const normalizeTags = (tags) => {
  if (!Array.isArray(tags)) return [];
  const normalized = tags
    .map(t => String(t).trim())
    .filter(Boolean)
    .slice(0, 10);
  return Array.from(new Set(normalized));
};

// 获取情绪历史
router.get('/', (req, res) => {
  const { mood_type, date } = req.query;
  let sql = `SELECT * FROM mood_records WHERE user_id = ?`;
  const params = [req.user.id];

  if (mood_type) {
    sql += ` AND mood_type = ?`;
    params.push(mood_type);
  }

  if (date) {
    sql += ` AND date = ?`;
    params.push(date);
  }

  sql += ` ORDER BY timestamp DESC`;

  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ code: 500, msg: '获取情绪历史失败' });
    }
    res.json({ code: 200, msg: '获取情绪历史成功', data: rows });
  });
});

// 提交情绪记录
router.post('/', (req, res) => {
  const { mood_type, intensity, content, date, tags } = req.body;

  if (!mood_type || intensity === undefined || intensity === null) {
    return res.status(400).json({ code: 400, msg: '情绪类型和强度不能为空' });
  }
  if (!allowedMoodTypes.has(String(mood_type))) {
    return res.status(400).json({ code: 400, msg: '无效的情绪类型' });
  }
  const parsedIntensity = Number(intensity);
  if (!Number.isFinite(parsedIntensity) || parsedIntensity < 1 || parsedIntensity > 10) {
    return res.status(400).json({ code: 400, msg: '强度必须为 1-10 的数字' });
  }
  const normalizedTags = normalizeTags(tags);

  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  const localISOTime = new Date(now.getTime() - offset).toISOString();
  const localTimestamp = localISOTime.replace('T', ' ').slice(0, 19);
  const localDate = localISOTime.split('T')[0];

  db.run(
    `INSERT INTO mood_records (user_id, mood_type, intensity, content, tags_json, date, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, mood_type, parsedIntensity, content || '', JSON.stringify(normalizedTags), date || localDate, localTimestamp],
    function (err) {
      if (err) {
        return res.status(500).json({ code: 500, msg: '提交情绪记录失败' });
      }
      res.json({ code: 200, msg: '提交情绪记录成功', data: { id: this.lastID } });
    }
  );
});

// 更新情绪记录
router.put('/:id', (req, res) => {
  const id = req.params.id;
  const { mood_type, intensity, content, date, tags } = req.body;

  if (!mood_type || intensity === undefined || intensity === null) {
    return res.status(400).json({ code: 400, msg: '情绪类型和强度不能为空' });
  }
  if (!allowedMoodTypes.has(String(mood_type))) {
    return res.status(400).json({ code: 400, msg: '无效的情绪类型' });
  }
  const parsedIntensity = Number(intensity);
  if (!Number.isFinite(parsedIntensity) || parsedIntensity < 1 || parsedIntensity > 10) {
    return res.status(400).json({ code: 400, msg: '强度必须为 1-10 的数字' });
  }
  const normalizedTags = normalizeTags(tags);
  const targetDate = date || new Date().toISOString().split('T')[0];

  db.run(
    `UPDATE mood_records SET mood_type = ?, intensity = ?, content = ?, tags_json = ?, date = ? WHERE id = ? AND user_id = ?`,
    [mood_type, parsedIntensity, content || '', JSON.stringify(normalizedTags), targetDate, id, req.user.id],
    function (err) {
      if (err) {
        return res.status(500).json({ code: 500, msg: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ code: 404, msg: '记录未找到或无权操作' });
      }
      res.json({ code: 200, msg: '更新成功' });
    }
  );
});

// 删除情绪记录
router.delete('/:id', (req, res) => {
  const id = req.params.id;
  db.run(`DELETE FROM mood_records WHERE id = ? AND user_id = ?`, [id, req.user.id], function (err) {
    if (err) {
      return res.status(500).json({ code: 500, msg: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ code: 404, msg: '记录未找到或无权操作' });
    }
    res.json({ code: 200, msg: '删除成功' });
  });
});

module.exports = router;
