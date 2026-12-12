function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uniformFromHexSlice(hexSlice: string): number {
  const padded = hexSlice.padEnd(13, '0').slice(0, 13);
  return parseInt(padded, 16) / 0x10000000000000;
}

export async function verifyProvablyFairRound(params: {
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  gameType: string;
}) {
  const enc = new TextEncoder();
  const digest = await window.crypto.subtle.digest('SHA-256', enc.encode(params.serverSeed));
  const computedHash = toHex(digest);
  const hashMatches = computedHash.toLowerCase() === params.serverSeedHash.toLowerCase();

  const key = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(params.serverSeed),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await window.crypto.subtle.sign('HMAC', key, enc.encode(`${params.clientSeed}:${params.nonce}`));
  const hmacHex = toHex(sig);

  let derivedSummary = '';
  if (params.gameType === 'color') {
    const digit = Math.floor(uniformFromHexSlice(hmacHex.slice(0, 13)) * 10);
    const col =
      digit === 0 ? 'Red + Violet' : digit === 5 ? 'Green + Violet' : digit % 2 === 0 ? 'Red' : 'Green';
    derivedSummary = `Digit ${digit} (${col})`;
  } else if (params.gameType === 'aviator') {
    const u = uniformFromHexSlice(hmacHex.slice(0, 13));
    const crash = u >= 0.9999 ? 100 : Math.min(100, Math.max(1.0, Math.floor((0.97 / (1 - u)) * 100) / 100));
    derivedSummary = `Crash Point ${crash.toFixed(2)}x`;
  } else if (params.gameType === '777') {
    const stops = ['7', '7', 'CROWN', 'CROWN', 'DIAMOND', 'DIAMOND', 'DIAMOND', 'BELL', 'BELL', 'BELL', 'BAR', 'BAR', 'BAR', 'CHERRY', 'CHERRY', 'CHERRY'];
    const r1 = stops[Math.floor(uniformFromHexSlice(hmacHex.slice(0, 13)) * stops.length)];
    const r2 = stops[Math.floor(uniformFromHexSlice(hmacHex.slice(13, 26)) * stops.length)];
    const r3 = stops[Math.floor(uniformFromHexSlice(hmacHex.slice(26, 39)) * stops.length)];
    derivedSummary = `Reels: ${r1} | ${r2} | ${r3}`;
  } else {
    const d1 = Math.floor(uniformFromHexSlice(hmacHex.slice(0, 13)) * 6) + 1;
    const d2 = Math.floor(uniformFromHexSlice(hmacHex.slice(13, 26)) * 6) + 1;
    const d3 = Math.floor(uniformFromHexSlice(hmacHex.slice(26, 39)) * 6) + 1;
    derivedSummary = `Dice: [${d1}-${d2}-${d3}] (Sum ${d1 + d2 + d3})`;
  }

  return {
    hashMatches,
    computedHash,
    hmacHex,
    derivedSummary,
  };
}
