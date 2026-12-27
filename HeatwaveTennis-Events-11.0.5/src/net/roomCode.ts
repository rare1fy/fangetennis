function parseRoom(value: string) {
  const s = String(value).normalize('NFKC').trim();
  const link = s.match(/[?#&]join=(\d{6})(?!\d)/i);
  return link ? link[1] : s.replace(/^房间(?:号)?[：:]?/, '').replace(/[\s\u200b-\u200d\ufeff-]/g, '');
}

export { parseRoom };
