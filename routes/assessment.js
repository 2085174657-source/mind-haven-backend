const express = require('express');
const router = express.Router();
const { db } = require('../db');

// 获取测评题目
router.get('/questions', (req, res) => {
  db.all(`SELECT * FROM assessment_questions`, (err, rows) => {
    if (err) {
      return res.status(500).json({ code: 500, msg: '获取题目失败' });
    }
    const data = rows.map(r => ({
      id: r.id,
      text: r.question_text,
      options: [
        { label: r.option_a, score: r.score_a },
        { label: r.option_b, score: r.score_b },
        { label: r.option_c, score: r.score_c },
        { label: r.option_d, score: r.score_d }
      ]
    }));
    res.json({ code: 200, msg: '获取题目成功', data });
  });
});

// 提交测评结果
router.post('/submit', (req, res) => {
  const { answers } = req.body;
  if (!answers || !Array.isArray(answers)) {
    return res.status(400).json({ code: 400, msg: '无效的答案' });
  }

  const totalScore = answers.reduce((sum, a) => sum + (a.score || 0), 0);
  let resultText = '';

  if (totalScore <= 4) resultText = '无抑郁症状';
  else if (totalScore <= 9) resultText = '轻度抑郁';
  else if (totalScore <= 14) resultText = '中度抑郁';
  else if (totalScore <= 19) resultText = '中重度抑郁';
  else resultText = '重度抑郁';

  db.run(
    `INSERT INTO assessment_records (user_id, answers_json, total_score, result_text) VALUES (?, ?, ?, ?)`,
    [req.user.id, JSON.stringify(answers), totalScore, resultText],
    function (err) {
      if (err) {
        return res.status(500).json({ code: 500, msg: '提交测评失败' });
      }
      res.json({
        code: 200,
        msg: '测评完成',
        data: {
          id: this.lastID,
          totalScore,
          result: resultText
        }
      });
    }
  );
});

// 获取本人测评历史
router.get('/history', (req, res) => {
  db.all(`SELECT * FROM assessment_records WHERE user_id = ? ORDER BY create_time DESC`, [req.user.id], (err, rows) => {
    if (err) {
      return res.status(500).json({ code: 500, msg: '获取历史失败' });
    }
    res.json({ code: 200, msg: '成功', data: rows });
  });
});

module.exports = router;
