/**
 * Netlify Function: /api/ai-analysis
 * AI Analysis & Summary — type: session_summary + emotion_tags
 */

const { callAiFunctionSync } = require('./lib/udesk-client');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Body bukan JSON valid' }) };
  }

  const { content } = body;
  if (!content || !content.trim()) {
    return { statusCode: 400, body: JSON.stringify({ error: 'content kosong' }) };
  }

  const dialogId = 'demo-chat-' + Date.now();

  try {
    const [summaryResult, emotionResult] = await Promise.all([
      callAiFunctionSync({ type: 'session_summary', source: 'im', dialogId, content }),
      callAiFunctionSync({ type: 'emotion_tags', source: 'im', dialogId, content })
    ]);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: summaryResult, emotion: emotionResult })
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
