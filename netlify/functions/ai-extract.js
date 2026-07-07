/**
 * Netlify Function: /api/ai-extract
 * Auto Data Extraction & Filling — type: business_records_extraction
 */

const { extractBusinessRecords } = require('./lib/udesk-client');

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

  try {
    const result = await extractBusinessRecords({
      source: 'im',
      dialogId: 'demo-chat-' + Date.now(),
      content,
      customFields: [
        { fieldName: 'SelectField_47956', fieldLabel: 'Urgency' },
        { fieldName: 'SelectField_48000', fieldLabel: 'Contact Reason' }
      ]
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
