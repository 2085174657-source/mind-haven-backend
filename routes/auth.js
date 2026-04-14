const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../db');

// 注册
router.post('/register', (req, res) => {
  const { username, password, nickname } = req.body;

  if (!username || !password) {
    return res.status(400).json({ code: 400, msg: '用户名和密码不能为空' });
  }
  if (String(username).length > 50 || String(password).length > 200) {
    return res.status(400).json({ code: 400, msg: '用户名或密码长度不合法' });
  }

  bcrypt.hash(password, 10, (err, hash) => {
    if (err) return res.status(500).json({ code: 500, msg: '注册失败' });

    db.run(
      `INSERT INTO users (username, password_hash, nickname) VALUES (?, ?, ?)`,
      [username, hash, nickname || username],
      function (err) {
        if (err) {
          if (err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ code: 400, msg: '用户名已存在' });
          }
          return res.status(500).json({ code: 500, msg: '注册失败' });
        }
        res.json({ code: 200, msg: '注册成功' });
      }
    );
  });
});

// 登录
router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ code: 500, msg: '服务未配置，请联系管理员' });
  }

  db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
    if (err || !user) {
      return res.status(400).json({ code: 400, msg: '用户名或密码错误' });
    }

    bcrypt.compare(password, user.password_hash, (err, result) => {
      if (err || !result) {
        return res.status(400).json({ code: 400, msg: '用户名或密码错误' });
      }

      const token = jwt.sign(
        { id: user.id, username: user.username },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      res.json({
        code: 200,
        msg: '登录成功',
        data: {
          token,
          user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname,
            avatar: user.avatar,
            bio: user.bio
          }
        }
      });
    });
  });
});

// 获取个人信息
router.get('/profile', (req, res) => {
  db.get(`SELECT id, username, nickname, avatar, bio FROM users WHERE id = ?`, [req.user.id], (err, user) => {
    if (err || !user) {
      return res.status(404).json({ code: 404, msg: '用户未找到' });
    }
    res.json({ code: 200, msg: '成功', data: user });
  });
});

module.exports = router;
