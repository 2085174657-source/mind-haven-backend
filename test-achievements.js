const axios = require('axios');

// 先登录获取token
async function login() {
  try {
    const response = await axios.post('http://localhost:5000/api/auth/login', {
      username: '2403050523',
      password: '123456'
    });
    console.log('Login response:', response.data);
    return response.data.data.token;
  } catch (error) {
    console.error('Error logging in:', error.message);
    throw error;
  }
}

// 测试成就检查API
async function testAchievementCheck() {
  try {
    const token = await login();
    const response = await axios.post('http://localhost:5000/api/achievements/check', {}, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    console.log('Achievement check response:', response.data);
  } catch (error) {
    console.error('Error testing achievement check API:', error.message);
  }
}

testAchievementCheck();