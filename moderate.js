// Vercel serverless function: AI chat moderation for 고아산 빌리지 (Groq)
// Needs the GROQ_API_KEY environment variable (Vercel → Settings → Environment Variables).
// Optional: GROQ_MODEL (default openai/gpt-oss-20b)
const SYSTEM = [
  '너는 13세 이상이 하는 한국어 3D 마을 게임의 채팅 검열관이야.',
  '메시지 한 줄을 읽고 JSON만 출력해: {"verdict":"ok|warn|jail","minutes":0~3,"reason":"짧은 한국어 사유"}',
  'jail: 실제 사람·장소에 대한 폭력/테러/폭탄 협박, 특정인 괴롭힘·스토킹, 성적인 내용, 자해 부추김, 개인정보 유출. minutes는 심각도에 따라 1~3 (최대 3분).',
  'warn: 욕설, 모욕, 도배, 광고, 낚시성 링크.',
  'ok: 일반 대화. 게임 안의 사냥, 총, 배틀, SLBM, TNT, 폭발 이야기는 정상이야.',
  '다른 설명 없이 JSON만 출력해.'
].join('\n');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ok = { verdict: 'ok' };
  if (req.method !== 'POST') return res.status(405).json(ok);
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const text = String((body && body.text) || '').slice(0, 120);
  const key = process.env.GROQ_API_KEY;
  if (!key || !text) return res.status(200).json(ok);
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
        temperature: 0,
        max_completion_tokens: 400,
        reasoning_effort: 'low',
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: '채팅 메시지: ' + JSON.stringify(text) }
        ]
      })
    });
    if (!r.ok) return res.status(200).json(ok);
    const j = await r.json();
    const raw = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return res.status(200).json(ok);
    const v = JSON.parse(m[0]);
    const verdict = ['ok', 'warn', 'jail'].includes(v.verdict) ? v.verdict : 'ok';
    const minutes = Math.max(0, Math.min(3, Math.round(+v.minutes || 0)));
    return res.status(200).json({ verdict, minutes, reason: String(v.reason || '').slice(0, 40) });
  } catch (e) {
    return res.status(200).json(ok);
  }
};
