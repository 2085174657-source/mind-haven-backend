const express = require('express');
const router = express.Router();
const axios = require('axios');
const { db } = require('../db');

const rateLimitState = new Map();
const getRateLimitKey = (req) => String(req.user?.id ?? req.ip ?? 'anonymous');

const checkRateLimit = (req, limit, windowMs) => {
  const now = Date.now();
  const key = getRateLimitKey(req);
  const record = rateLimitState.get(key);
  if (!record || now - record.windowStart >= windowMs) {
    rateLimitState.set(key, { windowStart: now, count: 1 });
    return { allowed: true };
  }
  if (record.count >= limit) {
    const retryAfterMs = windowMs - (now - record.windowStart);
    return { allowed: false, retryAfterMs };
  }
  record.count += 1;
  rateLimitState.set(key, record);
  return { allowed: true };
};

const isCrisisMessage = (text) => {
  const s = String(text || '');
  const patterns = [
    /自杀/,
    /自残/,
    /想死/,
    /不想活/,
    /结束生命/,
    /轻生/,
    /割腕/,
    /跳楼/,
    /上吊/,
    /服药/,
    /杀了我/,
    /活着没意义/,
    /不如死了/,
    /我撑不住了/,
    /我控制不住想伤害自己/
  ];
  return patterns.some(p => p.test(s));
};

// 获取对话历史
router.get('/history', (req, res) => {
  const { category } = req.query;
  let sql = `SELECT * FROM chat_history WHERE user_id = ?`;
  const params = [req.user.id];

  if (category) {
    sql += ` AND category = ?`;
    params.push(category);
  }

  sql += ` ORDER BY create_time ASC`;

  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ code: 500, msg: '获取对话历史失败' });
    }
    res.json({ code: 200, msg: '获取对话历史成功', data: rows });
  });
});

// 发送消息 (对接 LongCat API)
router.post('/send', async (req, res) => {
  const { content, category, session_id } = req.body;

  const limitResult = checkRateLimit(req, 20, 60 * 1000);
  if (!limitResult.allowed) {
    res.set('Retry-After', String(Math.ceil(limitResult.retryAfterMs / 1000)));
    return res.status(429).json({ code: 429, msg: '请求过于频繁，请稍后再试' });
  }

  if (!content || !String(content).trim()) {
    return res.status(400).json({ code: 400, msg: '消息内容不能为空' });
  }
  if (String(content).length > 1000) {
    return res.status(400).json({ code: 400, msg: '消息内容过长，请控制在 1000 字以内' });
  }

  const user_id = req.user.id;
  const current_category = String(category || '情绪管理').slice(0, 50);
  const current_session_id = String(session_id || Date.now().toString()).slice(0, 64);

  try {
    // 1. 保存用户消息到数据库
    await new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO chat_history (user_id, session_id, role, content, category) VALUES (?, ?, ?, ?, ?)`,
        [user_id, current_session_id, 'user', content, current_category],
        (err) => err ? reject(err) : resolve()
      );
    });

    if (isCrisisMessage(content)) {
      const crisisContent = '我注意到你可能正在经历非常痛苦或危险的时刻。为了你的安全，请优先寻求现实中的支持：\n\n1）如果你有立即伤害自己的风险，请立刻拨打当地紧急电话（如 110/120）或前往最近的医院急诊。\n2）你也可以联系心理危机干预热线（如 12320）。\n\n如果你愿意，你可以告诉我：你现在在哪里？身边有没有可以立刻联系的亲友或同学？';

      const lastId = await new Promise((resolve, reject) => {
        db.run(
          `INSERT INTO chat_history (user_id, session_id, role, content, category) VALUES (?, ?, ?, ?, ?)`,
          [user_id, current_session_id, 'ai', crisisContent, current_category],
          function (err) { err ? reject(err) : resolve(this.lastID) }
        );
      });

      return res.json({
        code: 200,
        msg: '成功',
        data: {
          id: lastId,
          role: 'ai',
          content: crisisContent,
          category: current_category,
          session_id: current_session_id
        }
      });
    }

    if (!process.env.LONGCAT_API_KEY) {
      return res.status(500).json({ code: 500, msg: 'AI 功能未配置，请联系管理员' });
    }

    // 2. 获取该会话的上下文记录 (取最近10条，让AI有记忆)
    const history = await new Promise((resolve, reject) => {
      db.all(
        `SELECT role, content FROM chat_history WHERE session_id = ? AND user_id = ? ORDER BY create_time DESC LIMIT 10`,
        [current_session_id, user_id],
        (err, rows) => err ? reject(err) : resolve(rows.reverse())
      );
    });

    // 3. 构建大模型消息列表
    const messages = [
      {
        role: 'system',
        content: '你是一位专业、温柔、有同理心的心理咨询师，你的名字叫“心灵港湾助手”。你的任务是倾听用户的烦恼，提供情感支持和专业的心理建议。请保持语气平和，多使用鼓励性的语言，避免生硬的指令。如果用户表现出严重的自杀或自残倾向，请务必引导他们寻求专业的线下医疗帮助。'
      },
      ...history.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content
      }))
    ];

    // 4. 调用 LongCat API
    const response = await axios.post('https://api.longcat.chat/openai/v1/chat/completions', {
      model: 'LongCat-Flash-Chat',
      messages: messages,
      temperature: 0.7
    }, {
      headers: {
        'Authorization': `Bearer ${process.env.LONGCAT_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    const aiContent = response.data.choices[0].message.content;

    // 5. 保存 AI 回复到数据库
    const lastId = await new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO chat_history (user_id, session_id, role, content, category) VALUES (?, ?, ?, ?, ?)`,
        [user_id, current_session_id, 'ai', aiContent, current_category],
        function (err) { err ? reject(err) : resolve(this.lastID) }
      );
    });

    res.json({
      code: 200,
      msg: '成功',
      data: {
        id: lastId,
        role: 'ai',
        content: aiContent,
        category: current_category,
        session_id: current_session_id
      }
    });

  } catch (error) {
    const isProd = process.env.NODE_ENV === 'production';
    console.error('AI API Error:', error?.message || error);
    res.status(500).json(isProd ? {
      code: 500,
      msg: 'AI 助手暂时走神了，请稍后再试'
    } : {
      code: 500,
      msg: 'AI 助手暂时走神了，请稍后再试',
      error: error?.message || String(error)
    });
  }
});

// 删除对话历史 (按消息ID)
router.delete('/history/:id', (req, res) => {
  const id = req.params.id;
  db.run(`DELETE FROM chat_history WHERE id = ? AND user_id = ?`, [id, req.user.id], function (err) {
    if (err) {
      return res.status(500).json({ code: 500, msg: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ code: 404, msg: '记录未找到或无权操作' });
    }
    res.json({ code: 200, msg: '删除成功' });
  });
});

// 删除整个对话会话 (按 session_id)
router.delete('/session/:session_id', (req, res) => {
  const session_id = req.params.session_id;
  db.run(`DELETE FROM chat_history WHERE session_id = ? AND user_id = ?`, [session_id, req.user.id], function (err) {
    if (err) {
      return res.status(500).json({ code: 500, msg: '删除会话失败' });
    }
    res.json({ code: 200, msg: '对话已成功删除' });
  });
});

module.exports = router;
