const GRAPH = 'https://graph.facebook.com/v20.0';

const env = (k, d) => process.env[k] ?? d;
const BOT_NAME = () => env('BOT_NAME', 'Fams$');

const MENU = () => `📋 *MENU ${BOT_NAME()}*

1. .jawab <soal> — jawab soal
2. .jelaskan <topik> — beri penjelasan
3. .ping — cek bot aktif
4. .menu — tampilkan menu ini`;

async function sendText(to, body) {
  const r = await fetch(`${GRAPH}/${env('WA_PHONE_ID')}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('WA_TOKEN')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: body.slice(0, 4000) },
    }),
  });
    console.log('KIRIM STATUS:', r.status, (await r.text()).slice(0, 300));
}

async function gemini(prompt) {
  const model = env('GEMINI_MODEL', 'gemini-2.5-flash');
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env('GEMINI_API_KEY'),
      },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    },
  );
  const j = await r.json();
  if (!r.ok) console.error('Gemini error:', JSON.stringify(j));
  return (
    j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ||
    'Maaf, belum ada jawaban.'
  );
}

async function handle(msg) {
  if (msg.type !== 'text') return;
  const from = msg.from;
  const text = (msg.text?.body || '').trim();
  const lower = text.toLowerCase();
  if (!lower.startsWith('.')) return;

  try {
    if (lower === '.menu') return await sendText(from, MENU());
    if (lower === '.ping') return await sendText(from, `Pong! ${BOT_NAME()} aktif ✅`);

    if (lower.startsWith('.jawab')) {
      const q = text.slice(6).trim();
      if (!q) return await sendText(from, 'Format: .jawab <soal>');
      const a = await gemini(
        `Jawab soal berikut dengan jelas dan singkat, dalam bahasa Indonesia:\n${q}`,
      );
      return await sendText(from, a);
    }

    if (lower.startsWith('.jelaskan')) {
      const q = text.slice(9).trim();
      if (!q) return await sendText(from, 'Format: .jelaskan <topik>');
      const a = await gemini(
        `Jelaskan topik berikut secara runtut dan mudah dipahami, dalam bahasa Indonesia:\n${q}`,
      );
      return await sendText(from, a);
    }

    return await sendText(from, 'Perintah tidak dikenal. Ketik .menu');
  } catch (e) {
    console.error(e);
    return sendText(from, 'Terjadi kesalahan saat memproses. Coba lagi ya.');
  }
}

export default async function handler(req, res) {
  // Verifikasi webhook dari Meta
  if (req.method === 'GET') {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (mode === 'subscribe' && token && token === env('VERIFY_TOKEN')) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Forbidden');
  }

  if (req.method === 'POST') {
    // Di Vercel, proses harus selesai SEBELUM membalas,
    // karena fungsi dihentikan setelah respons dikirim.
        console.log('WEBHOOK MASUK:', JSON.stringify(req.body).slice(0, 800));
    const msgs = req.body?.entry?.[0]?.changes?.[0]?.value?.messages;
    if (msgs?.length) await Promise.all(msgs.map(handle));
    return res.status(200).send('OK');
  }

  return res.status(405).send('Method Not Allowed');
}
