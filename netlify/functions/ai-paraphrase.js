/**
 * Netlify Function: /api/ai-paraphrase
 * Re-paraphrase Reply — type: script_polishing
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

  const { draftReply } = body;
  if (!draftReply || !draftReply.trim()) {
    return { statusCode: 400, body: JSON.stringify({ error: 'draftReply kosong' }) };
  }

  try {
    const result = await callAiFunctionSync({
      type: 'script_polishing',
      source: 'im',
      content: draftReply,
      config: JSON.stringify({ tone: 'professional', length: 'medium', language: 'id' })
    });

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result)
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
