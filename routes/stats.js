const express = require('express');
const router = express.Router();
const { db } = require('../db');

router.get('/', (req, res) => {
  const user_id = req.user.id;

  // 总记录数、平均强度、情绪分布
  const sql = `
    SELECT 
      COUNT(*) as total_records,
      AVG(intensity) as avg_intensity,
      mood_type,
      COUNT(mood_type) as mood_count
    FROM mood_records 
    WHERE user_id = ?
    GROUP BY mood_type
  `;

  db.all(sql, [user_id], (err, rows) => {
    if (err) {
      return res.status(500).json({ code: 500, msg: '统计失败' });
    }

    let totalRecords = 0;
    let sumIntensity = 0;
    let moodDistribution = [];
    let moodCounts = {};

    rows.forEach(row => {
      totalRecords += row.mood_count;
      sumIntensity += (row.avg_intensity * row.mood_count);
      moodDistribution.push({
        type: row.mood_type,
        count: row.mood_count
      });
      moodCounts[row.mood_type] = row.mood_count;
    });

    const avgIntensity = totalRecords > 0 ? (sumIntensity / totalRecords).toFixed(1) : 0;
    
    // 主要情绪
    let mainMood = '无数据';
    if (moodDistribution.length > 0) {
      mainMood = moodDistribution.reduce((a, b) => a.count > b.count ? a : b).type;
    }

    // 计算连续天数 (简单逻辑)
    db.all(`SELECT DISTINCT date FROM mood_records WHERE user_id = ? ORDER BY date DESC`, [user_id], (err, dates) => {
      let continuousDays = 0;
      if (dates && dates.length > 0) {
        let today = new Date().toISOString().split('T')[0];
        let current = dates[0].date;
        
        // 如果今天没记录，从昨天算起，否则连续天数为0
        const oneDay = 24 * 60 * 60 * 1000;
        const diff = (new Date(today) - new Date(current)) / oneDay;
        
        if (diff <= 1) {
          continuousDays = 1;
          for (let i = 0; i < dates.length - 1; i++) {
            const d1 = new Date(dates[i].date);
            const d2 = new Date(dates[i+1].date);
            if ((d1 - d2) / oneDay === 1) {
              continuousDays++;
            } else {
              break;
            }
          }
        }
      }

      // 获取成就徽章
      db.all(`SELECT badge_name FROM user_badges WHERE user_id = ?`, [user_id], (err, badges) => {
        const badgeList = badges ? badges.map(b => b.badge_name) : [];

        res.json({
          code: 200,
          msg: '统计成功',
          data: {
            total_records: totalRecords,
            continuous_days: continuousDays,
            avg_intensity: parseFloat(avgIntensity),
            main_mood: mainMood,
            mood_distribution: moodDistribution,
            badges: badgeList
          }
        });
      });
    });
  });
});

module.exports = router;
