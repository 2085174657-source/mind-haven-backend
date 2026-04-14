const express = require('express');
const router = express.Router();
const { db } = require('../db');

const achievementDefinitions = {
  'first_record': {
    name: '初次记录',
    icon: '🌟',
    description: '完成第一次情绪记录',
    check: (stats) => stats.total_records >= 1
  },
  'week_streak': {
    name: '一周坚持',
    icon: '🔥',
    description: '连续记录7天',
    check: (stats) => stats.continuous_days >= 7
  },
  'month_streak': {
    name: '情绪大师',
    icon: '🏆',
    description: '连续记录30天',
    check: (stats) => stats.continuous_days >= 30
  },
  'fifty_records': {
    name: '记录达人',
    icon: '📚',
    description: '完成50次记录',
    check: (stats) => stats.total_records >= 50
  },
  'hundred_records': {
    name: '情绪专家',
    icon: '🎓',
    description: '完成100次记录',
    check: (stats) => stats.total_records >= 100
  },
  'all_emotions': {
    name: '情绪探索者',
    icon: '🌈',
    description: '记录过所有8种情绪',
    check: (stats) => stats.unique_emotions >= 8
  }
};

const getAchievementsList = () => {
  return Object.entries(achievementDefinitions).map(([id, def]) => ({
    id,
    name: def.name,
    icon: def.icon,
    description: def.description
  }));
};

const getStats = async (user_id) => {
  return new Promise((resolve, reject) => {
    db.all(`SELECT * FROM mood_records WHERE user_id = ? ORDER BY timestamp DESC`, [user_id], (err, records) => {
      if (err) {
        reject(err);
        return;
      }

      const total_records = records.length;
      const unique_emotions = new Set(records.map(r => r.mood_type)).size;
      
      let continuous_days = 0;
      if (records.length > 0) {
        const dates = [...new Set(records.map(r => r.date))].sort().reverse();
        if (dates.length > 0) {
          const today = new Date().toISOString().split('T')[0];
          const lastDate = dates[0];
          const oneDay = 24 * 60 * 60 * 1000;
          const diff = (new Date(today) - new Date(lastDate)) / oneDay;
          
          if (diff <= 1) {
            continuous_days = 1;
            for (let i = 0; i < dates.length - 1; i++) {
              const d1 = new Date(dates[i]);
              const d2 = new Date(dates[i + 1]);
              if ((d1 - d2) / oneDay === 1) {
                continuous_days++;
              } else {
                break;
              }
            }
          }
        }
      }

      resolve({ total_records, continuous_days, unique_emotions });
    });
  });
};

const getUserBadges = async (user_id) => {
  return new Promise((resolve, reject) => {
    db.all(`SELECT badge_name FROM user_badges WHERE user_id = ?`, [user_id], (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows ? rows.map(r => r.badge_name) : []);
    });
  });
};

const unlockAchievement = async (user_id, achievement_id) => {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT OR IGNORE INTO user_badges (user_id, badge_name) VALUES (?, ?)`,
      [user_id, achievement_id],
      function (err) {
        if (err) {
          reject(err);
          return;
        }
        resolve(this.changes > 0);
      }
    );
  });
};

router.get('/', async (req, res) => {
  try {
    const user_id = req.user.id;
    const [stats, userBadges] = await Promise.all([
      getStats(user_id),
      getUserBadges(user_id)
    ]);

    const achievements = getAchievementsList().map(ach => ({
      ...ach,
      unlocked: userBadges.includes(ach.id)
    }));

    res.json({
      code: 200,
      msg: '获取成就列表成功',
      data: {
        achievements,
        stats
      }
    });
  } catch (err) {
    console.error('获取成就失败:', err);
    res.status(500).json({ code: 500, msg: '获取成就失败' });
  }
});

router.post('/check', async (req, res) => {
  try {
    const user_id = req.user.id;
    const [stats, userBadges] = await Promise.all([
      getStats(user_id),
      getUserBadges(user_id)
    ]);

    const newlyUnlocked = [];

    for (const [id, def] of Object.entries(achievementDefinitions)) {
      if (!userBadges.includes(id) && def.check(stats)) {
        const unlocked = await unlockAchievement(user_id, id);
        if (unlocked) {
          newlyUnlocked.push({
            id,
            name: def.name,
            icon: def.icon
          });
        }
      }
    }

    res.json({
      code: 200,
      msg: '检查成就成功',
      data: {
        newly_unlocked: newlyUnlocked
      }
    });
  } catch (err) {
    console.error('检查成就失败:', err);
    res.status(500).json({ code: 500, msg: '检查成就失败' });
  }
});

module.exports = router;
