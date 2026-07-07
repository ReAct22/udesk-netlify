/**
 * Netlify Function: /api/debug-env
 * SEMENTARA — untuk verifikasi env var UDESK_APP_ID terbaca dengan benar di Netlify.
 * ⚠️ HAPUS file ini setelah selesai debugging — jangan biarkan aktif di production.
 */

exports.handler = async () => {
  const appId = process.env.UDESK_APP_ID || '(KOSONG / TIDAK TERSET)';
  const env = process.env.UDESK_ENV || 't1 (default)';

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      UDESK_APP_ID_length: appId.length,
      UDESK_APP_ID_preview: appId.length > 6 ? appId.slice(0, 6) + '...' + appId.slice(-4) : appId,
      UDESK_ENV: env,
      note: 'Bandingkan UDESK_APP_ID_preview dengan appid asli Anda. Kalau length beda dari yang seharusnya (36 karakter untuk UUID), berarti ada karakter ekstra/kepotong.'
    })
  };
};
