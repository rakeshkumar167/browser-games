// The looping music, decoded by the browser, must join without a click: smoke.mjs seam --game=emberwing
export default async ({ page, assert }) => {
  const r = await page.eval(async () => { const out = {}; for (const [n, L] of [['chase', 24 * 4 * 60 / 112], ['fight', 108]]) { const b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await (await fetch(`/emberwing/audio/${n}.m4a`)).arrayBuffer()), d = b.getChannelData(0), A = Math.round(4 * 44100), B = Math.round((4 + L) * 44100); let diff = 0, all = 0; for (let i = 1; i <= 4000; i++) { diff += (d[A - i] - d[B - i]) ** 2; all += d[A - i] ** 2; } out[n] = { secs: b.duration, need: 4 + L, jump: Math.abs(d[B - 1] - d[A - 1]), unlike: Math.sqrt(diff / all) }; } return out; });
  console.log(JSON.stringify(r)); for (const q of Object.values(r)) { assert.ok(q.secs >= q.need - .001, 'long enough'); assert.ok(q.jump < .03 && q.unlike < .2, 'the same sound on both sides'); }
};
