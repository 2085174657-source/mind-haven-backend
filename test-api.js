const axios = require('axios');

// 测试聊天历史API
async function testChatHistory() {
  try {
    const response = await axios.get('http://localhost:5000/api/chat/history', {
      headers: {
        'Authorization': 'Bearer *****************************************************************************************************************************************************************************************************************************************************************************'
      }
    });
    console.log('Chat history API response:', response.data);
  } catch (error) {
    console.error('Error testing chat history API:', error.message);
  }
}

testChatHistory();