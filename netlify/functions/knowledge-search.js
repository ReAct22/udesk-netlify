/**
 * Netlify Function: /api/knowledge-search
 * Knowledge Recommendation — simulasi lokal (bukan panggil API Udesk, lihat catatan di chat-demo-server.js versi Node)
 */

const MOCK_KNOWLEDGE_BASE = [
  { id: 501, title: 'Cara memproses refund', category: 'Refunds', snippet: 'Refund diproses dalam 3-5 hari kerja setelah barang diterima kembali oleh gudang.' },
  { id: 502, title: 'Kebijakan pembatalan pesanan', category: 'Refunds', snippet: 'Pesanan dapat dibatalkan sebelum status "Dikirim". Setelah itu berlaku kebijakan refund.' },
  { id: 503, title: 'Melacak status pengiriman', category: 'Shipping', snippet: 'Gunakan nomor resi di halaman "Lacak Paket" untuk melihat status real-time.' },
  { id: 504, title: 'Mengganti alamat pengiriman', category: 'Shipping', snippet: 'Alamat dapat diubah selama status pesanan masih "Diproses".' },
  { id: 505, title: 'Cara komplain barang rusak', category: 'Complaints', snippet: 'Sertakan foto barang rusak dan nomor pesanan saat mengajukan komplain.' }
];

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

  const { query } = body;
  if (!query || !query.trim()) {
    return { statusCode: 400, body: JSON.stringify({ error: 'query kosong' }) };
  }

  const q = query.toLowerCase();
  const matches = MOCK_KNOWLEDGE_BASE
    .map((article) => {
      const text = (article.title + ' ' + article.snippet).toLowerCase();
      const score = q.split(' ').filter((word) => word.length > 2 && text.includes(word)).length;
      return { ...article, relevanceScore: score };
    })
    .filter((a) => a.relevanceScore > 0)
    .sort((a, b) => b.relevanceScore - a.relevanceScore);

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: '0',
      message: 'success (simulasi lokal, bukan panggilan Udesk)',
      data: matches.length > 0 ? matches : [{ title: 'Tidak ada artikel yang cocok', snippet: '-' }]
    })
  };
};
