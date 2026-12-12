import crypto from 'node:crypto';

export function generateServerSeed(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSeed(serverSeed: string): string {
  return crypto.createHash('sha256').update(serverSeed).digest('hex');
}

export function computeHmac(serverSeed: string, clientSeed: string, nonce: number): string {
  return crypto.createHmac('sha256', serverSeed).update(`${clientSeed}:${nonce}`).digest('hex');
}

export function uniformFromHexSlice(hexSlice: string): number {
  const padded = hexSlice.padEnd(13, '0').slice(0, 13);
  return parseInt(padded, 16) / 0x10000000000000;
}

export interface ColorOutcome {
  digit: number;
  colors: ('red' | 'green' | 'violet')[];
  multiplier: number;
  payout: number;
  won: boolean;
}

export function evaluateColorRound(hmacHex: string, selection: string, betAmount: number): ColorOutcome {
  const u = uniformFromHexSlice(hmacHex.slice(0, 13));
  const digit = Math.floor(u * 10);
  const colors: ('red' | 'green' | 'violet')[] = [];

  if (digit === 0) {
    colors.push('red', 'violet');
  } else if (digit === 5) {
    colors.push('green', 'violet');
  } else if (digit % 2 === 0) {
    colors.push('red');
  } else {
    colors.push('green');
  }

  let multiplier = 0;
  if (selection === 'red') {
    if (digit === 0) multiplier = 1.5;
    else if (colors.includes('red')) multiplier = 2;
  } else if (selection === 'green') {
    if (digit === 5) multiplier = 1.5;
    else if (colors.includes('green')) multiplier = 2;
  } else if (selection === 'violet') {
    if (colors.includes('violet')) multiplier = 4.5;
  } else if (selection.startsWith('num:')) {
    const picked = Number(selection.slice(4));
    if (Number.isInteger(picked) && picked === digit) {
      multiplier = 9;
    }
  }

  const payout = Math.round(betAmount * multiplier * 100) / 100;
  return {
    digit,
    colors,
    multiplier,
    payout,
    won: payout > 0,
  };
}

export function computeAviatorCrash(hmacHex: string): number {
  const u = uniformFromHexSlice(hmacHex.slice(0, 13));
  if (u >= 0.9999) return 100;
  const raw = 0.97 / (1 - u);
  const floored = Math.floor(raw * 100) / 100;
  return Math.min(100, Math.max(1.0, floored));
}

export function aviatorMultiplierAtMs(elapsedMs: number): number {
  if (elapsedMs <= 0) return 1.0;
  const seconds = elapsedMs / 1000;
  const mult = Math.exp(0.085 * seconds);
  return Math.floor(mult * 100) / 100;
}

export type SlotSymbol = '7' | 'CROWN' | 'DIAMOND' | 'BELL' | 'BAR' | 'CHERRY';

const REEL_STOPS: SlotSymbol[] = [
  '7', '7',
  'CROWN', 'CROWN',
  'DIAMOND', 'DIAMOND', 'DIAMOND',
  'BELL', 'BELL', 'BELL',
  'BAR', 'BAR', 'BAR',
  'CHERRY', 'CHERRY', 'CHERRY',
];

export interface Slot777Outcome {
  reels: [SlotSymbol, SlotSymbol, SlotSymbol];
  multiplier: number;
  payout: number;
  won: boolean;
  label: string;
}

export function evaluate777Round(hmacHex: string, betAmount: number): Slot777Outcome {
  const r1 = REEL_STOPS[Math.floor(uniformFromHexSlice(hmacHex.slice(0, 13)) * REEL_STOPS.length)];
  const r2 = REEL_STOPS[Math.floor(uniformFromHexSlice(hmacHex.slice(13, 26)) * REEL_STOPS.length)];
  const r3 = REEL_STOPS[Math.floor(uniformFromHexSlice(hmacHex.slice(26, 39)) * REEL_STOPS.length)];
  const reels: [SlotSymbol, SlotSymbol, SlotSymbol] = [r1, r2, r3];

  let multiplier = 0;
  let label = 'No Match';

  if (r1 === r2 && r2 === r3) {
    if (r1 === '7') {
      multiplier = 25;
      label = 'Jackpot 777';
    } else if (r1 === 'CROWN') {
      multiplier = 12;
      label = 'Royal Crown Trio';
    } else if (r1 === 'DIAMOND') {
      multiplier = 8;
      label = 'Diamond Trio';
    } else {
      multiplier = 5;
      label = `Triple ${r1}`;
    }
  } else {
    const sevens = reels.filter((s) => s === '7').length;
    const crowns = reels.filter((s) => s === 'CROWN').length;
    const diamonds = reels.filter((s) => s === 'DIAMOND').length;
    if (sevens === 2) {
      multiplier = 2.5;
      label = 'Double 77';
    } else if (crowns === 2 || diamonds === 2) {
      multiplier = 1.5;
      label = crowns === 2 ? 'Double Crown' : 'Double Diamond';
    }
  }

  const payout = Math.round(betAmount * multiplier * 100) / 100;
  return {
    reels,
    multiplier,
    payout,
    won: payout > 0,
    label,
  };
}

export interface DiceOutcome {
  dice: [number, number, number];
  sum: number;
  isTriple: boolean;
  multiplier: number;
  payout: number;
  won: boolean;
}

function rollThreeDice(hmacHex: string): [number, number, number] {
  const d1 = Math.floor(uniformFromHexSlice(hmacHex.slice(0, 13)) * 6) + 1;
  const d2 = Math.floor(uniformFromHexSlice(hmacHex.slice(13, 26)) * 6) + 1;
  const d3 = Math.floor(uniformFromHexSlice(hmacHex.slice(26, 39)) * 6) + 1;
  return [d1, d2, d3];
}

export function evaluate555Round(hmacHex: string, selection: string, betAmount: number): DiceOutcome {
  const dice = rollThreeDice(hmacHex);
  const sum = dice[0] + dice[1] + dice[2];
  const isTriple = dice[0] === dice[1] && dice[1] === dice[2];
  const fivesCount = dice.filter((d) => d === 5).length;

  let multiplier = 0;
  if (selection === 'triple_5' && fivesCount === 3) multiplier = 50;
  else if (selection === 'any_triple' && isTriple) multiplier = 15;
  else if (selection === 'double_5' && fivesCount >= 2) multiplier = 10;
  else if (selection === 'sum_15' && sum === 15) multiplier = 8;
  else if (selection === 'contains_5' && fivesCount >= 1) multiplier = 2.2;

  const payout = Math.round(betAmount * multiplier * 100) / 100;
  return {
    dice,
    sum,
    isTriple,
    multiplier,
    payout,
    won: payout > 0,
  };
}

export function evaluateBigSmallRound(hmacHex: string, selection: string, betAmount: number): DiceOutcome {
  const dice = rollThreeDice(hmacHex);
  const sum = dice[0] + dice[1] + dice[2];
  const isTriple = dice[0] === dice[1] && dice[1] === dice[2];

  let multiplier = 0;
  if (selection === 'big' && !isTriple && sum >= 11 && sum <= 17) multiplier = 1.95;
  else if (selection === 'small' && !isTriple && sum >= 4 && sum <= 10) multiplier = 1.95;
  else if (selection === 'odd' && !isTriple && sum % 2 === 1) multiplier = 1.95;
  else if (selection === 'even' && !isTriple && sum % 2 === 0) multiplier = 1.95;
  else if (selection === 'any_triple' && isTriple) multiplier = 24;

  const payout = Math.round(betAmount * multiplier * 100) / 100;
  return {
    dice,
    sum,
    isTriple,
    multiplier,
    payout,
    won: payout > 0,
  };
}
