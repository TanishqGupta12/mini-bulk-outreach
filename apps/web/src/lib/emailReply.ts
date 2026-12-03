/** Split a Gmail-style reply body into the prospect's text vs quoted original. */
export function splitReplyBody(text: string): { reply: string; quoted: string } {
  const raw = (text || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return { reply: '', quoted: '' };

  const patterns = [
    /\nOn .+? wrote:\s*\n/i,
    /\nFrom:\s.+\n/i,
    /\n-{2,}\s*Original Message\s*-{2,}/i,
    /\n_{5,}\n/,
  ];

  let cut = -1;
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match?.index != null && (cut < 0 || match.index < cut)) {
      cut = match.index;
    }
  }

  if (cut < 0) {
    return { reply: raw, quoted: '' };
  }

  return {
    reply: raw.slice(0, cut).trim(),
    quoted: raw.slice(cut).trim(),
  };
}
