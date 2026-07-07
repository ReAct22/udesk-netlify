/**
 * Transcosmos -> Udesk AI Assist API client
 *
 * Sumber:
 *  - "External System Integration Assistant - API Technical Reference" (dokumen utama, lebih detail)
 *  - "Transcosmos x Udesk Integration Summary" (untuk Custom Field Sync API)
 *
 * Mencakup:
 *  - Signature generation (Section 2)
 *  - Synchronous API        (Section 4)
 *  - Streaming API          (Section 5)
 *  - Asynchronous API       (Section 6)
 *  - Batch API              (Section 7)
 *  - Custom Field Sync API  (dari Integration Summary, Section 4.1)
 */

const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { URL } = require('url');

// ---------------------------------------------------------------------------
// Konfigurasi environment
// ---------------------------------------------------------------------------

// Host per environment (Section 1.1)
const HOSTS = {
  t1: 'http://ia.t1.in.tryudesk.com',           // Test — pakai ini untuk development
  s1: 'https://ia.udesk.cn',                     // Production
  s2: 'https://ia.s2.udesk.cn',                  // Production
  s4: 'https://ia.s4.udesk.cn',                  // Production
  s9: 'https://ia.s9.udeskglobal.com'            // Global Production
};

const ENV = process.env.UDESK_ENV || 't1'; // default ke test environment
const UDESK_BASE_URL = HOSTS[ENV];

if (!UDESK_BASE_URL) {
  throw new Error(`Environment tidak dikenal: "${ENV}". Pilih salah satu: ${Object.keys(HOSTS).join(', ')}`);
}

const UDESK_APP_ID = process.env.UDESK_APP_ID; // WAJIB diisi — belum ada nilai default resmi

// secretKey resmi untuk test environment (t1), langsung dari dokumen.
// Untuk production (s1/s2/s4/s9), secretKey BERBEDA dan harus diminta terpisah ke Udesk.
const DEFAULT_T1_SECRET_KEY = 'xYoyJPKC6nuUo1VJhNSKxrtQDn1Ao7hbKxKqlGN';
const UDESK_SECRET_KEY =
  process.env.UDESK_SECRET_KEY || (ENV === 't1' ? DEFAULT_T1_SECRET_KEY : undefined);

if (!UDESK_SECRET_KEY) {
  throw new Error(
    `UDESK_SECRET_KEY belum di-set untuk environment "${ENV}". ` +
    `secretKey production harus diminta ke Udesk secara terpisah dari secretKey test.`
  );
}

// ---------------------------------------------------------------------------
// Signature generation (Section 2.2)
// ---------------------------------------------------------------------------

function generateSign() {
  const timestamp = Math.floor(Date.now() / 1000).toString(); // detik, harus dalam 5 menit dari jam server
  const nonce = crypto.randomBytes(16).toString('hex');       // unik tiap request

  const raw = `${timestamp}&${UDESK_SECRET_KEY}&${nonce}`;
  const sign = crypto.createHash('sha1').update(raw).digest('hex');

  return { timestamp, nonce, sign };
}

function buildAuthQuery(extraParams = {}) {
  const { timestamp, nonce, sign } = generateSign();
  return new URLSearchParams({
    appid: UDESK_APP_ID,
    timestamp,
    nonce,
    sign,
    ...extraParams
  }).toString();
}

// ---------------------------------------------------------------------------
// HTTP helper — otomatis pilih http/https sesuai environment (t1 pakai http://)
// ---------------------------------------------------------------------------

function request(method, url, body) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const lib = parsed.protocol === 'https:' ? https : http;
    const data = body ? JSON.stringify(body) : null;

    const options = {
      method,
      headers: { 'Content-Type': 'application/json' }
    };
    if (data) options.headers['Content-Length'] = Buffer.byteLength(data);

    const req = lib.request(url, options, (res) => {
      let chunks = '';
      res.on('data', (c) => (chunks += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(chunks));
        } catch (e) {
          reject(new Error(`Invalid JSON response (${res.statusCode}): ${chunks}`));
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function postJson(url, body) {
  return request('POST', url, body);
}
function getJson(url) {
  return request('GET', url);
}

// ---------------------------------------------------------------------------
// Section 4 — Synchronous API
// ---------------------------------------------------------------------------

// type: salah satu dari 13 function type di Section 3
// source: 'ticket' | 'im' | 'cc'
async function callAiFunctionSync(payload) {
  const url = `${UDESK_BASE_URL}/as/api/v1/assistants/aiFunctionCommon?${buildAuthQuery()}`;
  return postJson(url, payload);
}

// Shortcut khusus business_records_extraction (dipakai untuk custom field extraction)
async function extractBusinessRecords({ source = 'im', content, customFields, dialogId, callId, ticketId }) {
  return callAiFunctionSync({
    type: 'business_records_extraction',
    source,
    content,
    customFields,
    dialogId,
    callId,
    ticketId
  });
}

// ---------------------------------------------------------------------------
// Section 5 — Streaming API (SSE)
// Hanya mendukung 4 type: script_polishing, email_polishing,
// scripts_recommended_reply, email_recommended_reply
// ---------------------------------------------------------------------------

const STREAMING_SUPPORTED_TYPES = [
  'script_polishing',
  'email_polishing',
  'scripts_recommended_reply',
  'email_recommended_reply'
];

// onChunk(text) dipanggil tiap ada potongan teks baru
// Promise resolve dengan teks lengkap setelah stream selesai
function callAiFunctionStream(payload, onChunk) {
  if (!STREAMING_SUPPORTED_TYPES.includes(payload.type)) {
    return Promise.reject(
      new Error(`type "${payload.type}" tidak didukung streaming. Pilih: ${STREAMING_SUPPORTED_TYPES.join(', ')}`)
    );
  }

  return new Promise((resolve, reject) => {
    const url = `${UDESK_BASE_URL}/as/api/v1/assistants/stream/aiFunctionCommon?${buildAuthQuery()}`;
    const parsed = new URL(url);
    const lib = parsed.protocol === 'https:' ? https : http;
    const data = JSON.stringify(payload);

    const req = lib.request(
      url,
      { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
      (res) => {
        let fullText = '';
        let buffer = '';

        res.on('data', (chunk) => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop(); // sisa baris belum lengkap, simpan untuk chunk berikutnya

          for (const line of lines) {
            if (line.startsWith('data:')) {
              try {
                const evt = JSON.parse(line.slice(5).trim());
                if (evt.message) {
                  fullText += evt.message;
                  if (onChunk) onChunk(evt.message);
                }
                if (evt.finished === 1) {
                  resolve(fullText);
                }
              } catch (e) {
                // baris SSE kosong/parsial, abaikan
              }
            }
          }
        });

        res.on('end', () => resolve(fullText));
      }
    );

    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Section 6 — Asynchronous API (submit + poll)
// ---------------------------------------------------------------------------

async function submitAsyncTask(payload) {
  const url = `${UDESK_BASE_URL}/as/api/v1/assistants/async/aiFunctionCommon?${buildAuthQuery()}`;
  const result = await postJson(url, payload);
  const taskId = result?.data?.find((d) => d.key === 'taskId')?.value;
  return { raw: result, taskId };
}

async function pollAsyncTask(taskId) {
  const url = `${UDESK_BASE_URL}/as/api/v1/assistants/async/aiFunctionCommon?${buildAuthQuery({ taskId })}`;
  return getJson(url);
}

// Helper: submit lalu poll otomatis sampai selesai (SUCCESS/FAILED)
async function runAsyncTaskAndWait(payload, { intervalMs = 3000, timeoutMs = 60000 } = {}) {
  const { taskId } = await submitAsyncTask(payload);
  if (!taskId) throw new Error('Gagal mendapatkan taskId dari submit async task');

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await pollAsyncTask(taskId);
    const status = result?.data?.taskStatus;
    if (status === 'SUCCESS' || status === 'FAILED') {
      return result;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timeout menunggu task ${taskId} selesai setelah ${timeoutMs}ms`);
}

// ---------------------------------------------------------------------------
// Section 7 — Batch API
// ---------------------------------------------------------------------------

async function submitBatchTasks(items) {
  // items: array of { type, source, content, callId/dialogId/ticketId, ... }
  const url = `${UDESK_BASE_URL}/v1/assistants/async/batch/aiFunctionCommon?${buildAuthQuery()}`;
  return postJson(url, items);
}

async function pollBatchTasks(taskId) {
  const url = `${UDESK_BASE_URL}/v1/assistants/async/batch/aiFunctionCommon?${buildAuthQuery({ taskId })}`;
  return getJson(url);
}

// ---------------------------------------------------------------------------
// Custom Field Sync API (dari Integration Summary, bukan dari dokumen teknis ini)
// ⚠️ Base path di sini ("/assistants/external/...") beda dari aiFunctionCommon di atas.
//    Belum ada konfirmasi apakah base path-nya sama persis dengan HOSTS di atas.
// ---------------------------------------------------------------------------

async function saveAllCustomFields(fields) {
  const url = `${UDESK_BASE_URL}/assistants/external/custom-fields/saveAll?${buildAuthQuery()}`;
  const body = { source: 'transcosmos', fields };
  return postJson(url, body);
}

async function updateCustomField({ field_name, field_label, options, delete_flag }) {
  const url = `${UDESK_BASE_URL}/assistants/external/custom-field?${buildAuthQuery()}`;
  const body = { source: 'transcosmos', field_name, field_label, options, delete_flag };
  return postJson(url, body);
}

// ---------------------------------------------------------------------------
module.exports = {
  generateSign,
  callAiFunctionSync,
  extractBusinessRecords,
  callAiFunctionStream,
  submitAsyncTask,
  pollAsyncTask,
  runAsyncTaskAndWait,
  submitBatchTasks,
  pollBatchTasks,
  saveAllCustomFields,
  updateCustomField
};

// ---------------------------------------------------------------------------
// Contoh pemakaian (jalankan langsung: node udesk-client.js)
// ---------------------------------------------------------------------------
if (require.main === module) {
  (async () => {
    console.log(`Environment: ${ENV} (${UDESK_BASE_URL})`);

    if (!UDESK_APP_ID) {
      console.log('\n⚠️  UDESK_APP_ID belum di-set. Set dulu, contoh (PowerShell):');
      console.log('   $env:UDESK_APP_ID="appid_dari_udesk"');
      console.log('   node udesk-client.js\n');
      return;
    }

    console.log('\n=== Test: Synchronous API - Business Records Extraction ===');
    try {
      const result = await extractBusinessRecords({
        source: 'im',
        content: 'Customer: I want a refund\nAgent: Sure, which order?',
        customFields: [
          { fieldName: 'SelectField_47956', fieldLabel: 'Urgency' }
        ]
      });
      console.log(JSON.stringify(result, null, 2));
    } catch (err) {
      console.error('Error:', err.message);
    }
  })();
}
