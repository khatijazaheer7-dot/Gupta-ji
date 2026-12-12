import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { db, generateUserId, getSettingsMap, withTransaction } from './server/db.ts';
import {
  aviatorMultiplierAtMs,
  computeAviatorCrash,
  computeHmac,
  evaluate555Round,
  evaluate777Round,
  evaluateBigSmallRound,
  evaluateColorRound,
  generateServerSeed,
  hashSeed,
} from './server/fairness.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashSecretScrypt(secret: string, saltHex?: string): string {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecretScrypt(secret: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(secret, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeCompareText(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

interface UserRow {
  id: string;
  mobile: string;
  display_name: string;
  balance: number;
  status: string;
  age_verified: number;
  daily_bet_limit: number;
  daily_spent: number;
  daily_spent_date: string;
  self_excluded_until: string | null;
  preferred_lang: string;
  created_at: string;
}

interface AuthedRequest extends Request {
  authUser?: UserRow;
  authTokenHash?: string;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 16 ? token : null;
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const tokenHash = hashToken(token);
  const session = db
    .prepare('SELECT user_id, role, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_id: string; role: string; expires_at: number } | undefined;

  if (!session || session.role !== 'user' || session.expires_at < Date.now()) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as unknown as UserRow | undefined;
  if (!user) {
    res.status(401).json({ error: 'User account not found' });
    return;
  }

  req.authUser = user;
  req.authTokenHash = tokenHash;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }
  const tokenHash = hashToken(token);
  const session = db
    .prepare('SELECT user_id, role, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_id: string; role: string; expires_at: number } | undefined;

  if (!session || session.role !== 'admin' || session.expires_at < Date.now()) {
    res.status(401).json({ error: 'Admin session expired or invalid' });
    return;
  }
  req.authTokenHash = tokenHash;
  next();
}

function formatUserClient(user: UserRow) {
  const today = todayDateStr();
  const dailySpent = user.daily_spent_date === today ? user.daily_spent : 0;
  return {
    id: user.id,
    mobile: user.mobile,
    displayName: user.display_name,
    balance: Math.round(user.balance * 100) / 100,
    status: user.status,
    ageVerified: Boolean(user.age_verified),
    dailyBetLimit: user.daily_bet_limit,
    dailySpent,
    selfExcludedUntil: user.self_excluded_until,
    preferredLang: user.preferred_lang,
    createdAt: user.created_at,
  };
}

function validateAndReserveBet(userId: string, betAmount: number): UserRow {
  if (!Number.isFinite(betAmount) || betAmount < 10 || betAmount > 50000) {
    throw new Error('Bet amount must be between ₹10 and ₹50,000');
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow | undefined;
  if (!user) throw new Error('Account not found');
  if (user.status !== 'active') throw new Error('Account is temporarily frozen by admin');
  if (!user.age_verified) throw new Error('18+ age verification is required');
  if (user.self_excluded_until && new Date(user.self_excluded_until).getTime() > Date.now()) {
    throw new Error(`Responsible gaming pause active until ${user.self_excluded_until.slice(0, 10)}`);
  }

  const today = todayDateStr();
  const currentDailySpent = user.daily_spent_date === today ? user.daily_spent : 0;
  if (currentDailySpent + betAmount > user.daily_bet_limit) {
    throw new Error(`Daily responsible play limit of ₹${user.daily_bet_limit} reached`);
  }
  if (user.balance < betAmount) {
    throw new Error('Insufficient demo wallet balance');
  }

  const newBalance = Math.round((user.balance - betAmount) * 100) / 100;
  const newDailySpent = Math.round((currentDailySpent + betAmount) * 100) / 100;
  db.prepare('UPDATE users SET balance = ?, daily_spent = ?, daily_spent_date = ? WHERE id = ?').run(
    newBalance,
    newDailySpent,
    today,
    userId,
  );

  const txId = `TX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  db.prepare(
    'INSERT INTO transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(txId, userId, 'bet', -betAmount, newBalance, txId, 'Game wager placed', new Date().toISOString());

  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
}

function creditWin(userId: string, payout: number, roundId: string, gameName: string): UserRow {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
  if (payout <= 0) return user;
  const newBalance = Math.round((user.balance + payout) * 100) / 100;
  db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBalance, userId);

  const txId = `TX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  db.prepare(
    'INSERT INTO transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(txId, userId, 'win', payout, newBalance, roundId, `${gameName} payout`, new Date().toISOString());

  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
}

// ---------- Public Health & Settings ----------
app.get('/api/health', (_req, res) => {
  const settings = getSettingsMap();
  res.json({
    ok: true,
    app: 'Gupta Ji Game 777',
    mode: 'demo-virtual-coins',
    settings: {
      minDeposit: Number(settings.min_deposit || 200),
      minWithdrawal: Number(settings.min_withdrawal || 200),
      welcomeBonus: Number(settings.welcome_bonus || 200),
      responsibleNotice: settings.responsible_notice,
    },
  });
});

// ---------- User Auth & OTP ----------
app.post('/api/auth/request-otp', (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number starting with 6–9' });
    return;
  }

  const otp = String(crypto.randomInt(100000, 999999));
  const codeHash = hashSecretScrypt(otp);
  const expiresAt = Date.now() + 5 * 60 * 1000;

  db.prepare(
    'INSERT INTO otp_challenges (mobile, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(mobile) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, created_at = excluded.created_at',
  ).run(mobile, codeHash, expiresAt, new Date().toISOString());

  const existing = db.prepare('SELECT id FROM users WHERE mobile = ?').get(mobile) as { id: string } | undefined;

  res.json({
    ok: true,
    isNewUser: !existing,
    expiresInSeconds: 300,
    demoOtp: otp,
  });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  const displayNameRaw = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
  const ageVerified = Boolean(req.body?.ageVerified);
  const lang = req.body?.preferredLang === 'hi' ? 'hi' : 'en';

  if (!/^[6-9]\d{9}$/.test(mobile) || !/^\d{6}$/.test(otp)) {
    res.status(400).json({ error: 'Valid mobile number and 6-digit OTP are required' });
    return;
  }

  const challenge = db.prepare('SELECT * FROM otp_challenges WHERE mobile = ?').get(mobile) as
    | { mobile: string; code_hash: string; expires_at: number; attempts: number }
    | undefined;

  if (!challenge || challenge.expires_at < Date.now()) {
    res.status(400).json({ error: 'OTP expired. Please request a new code.' });
    return;
  }
  if (challenge.attempts >= 5) {
    res.status(429).json({ error: 'Too many OTP attempts. Request a fresh code.' });
    return;
  }

  if (!verifySecretScrypt(otp, challenge.code_hash)) {
    db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE mobile = ?').run(mobile);
    res.status(401).json({ error: 'Incorrect OTP code' });
    return;
  }

  const existingUser = db.prepare('SELECT * FROM users WHERE mobile = ?').get(mobile) as unknown as UserRow | undefined;
  if (!existingUser && !ageVerified) {
    res.status(400).json({ error: 'You must confirm 18+ age verification to create an account' });
    return;
  }

  const result = withTransaction(() => {
    db.prepare('DELETE FROM otp_challenges WHERE mobile = ?').run(mobile);
    let user = db.prepare('SELECT * FROM users WHERE mobile = ?').get(mobile) as unknown as UserRow | undefined;
    let welcomeBonusGranted = false;

    if (!user) {
      const settings = getSettingsMap();
      const welcomeBonus = Number(settings.welcome_bonus || 200);
      const defaultLimit = Number(settings.default_daily_limit || 10000);
      const userId = generateUserId();
      const name = displayNameRaw.slice(0, 32) || `Player ${mobile.slice(-4)}`;
      const now = new Date().toISOString();

      db.prepare(
        'INSERT INTO users (id, mobile, display_name, balance, status, age_verified, daily_bet_limit, daily_spent, daily_spent_date, preferred_lang, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, 0, ?, ?, ?)',
      ).run(userId, mobile, name, welcomeBonus, 'active', defaultLimit, todayDateStr(), lang, now);

      const txId = `TX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(txId, userId, 'welcome_bonus', welcomeBonus, welcomeBonus, 'WELCOME-200', 'Welcome bonus demo credits', now);

      user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
      welcomeBonusGranted = true;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(token);
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    db.prepare('INSERT INTO sessions (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
      tokenHash,
      user.id,
      'user',
      expiresAt,
      new Date().toISOString(),
    );

    return { token, user, welcomeBonusGranted };
  });

  res.json({
    token: result.token,
    welcomeBonusGranted: result.welcomeBonusGranted,
    user: formatUserClient(result.user),
  });
});

app.get('/api/auth/me', requireUser, (req: AuthedRequest, res) => {
  res.json({ user: formatUserClient(req.authUser!) });
});

app.post('/api/auth/logout', requireUser, (req: AuthedRequest, res) => {
  if (req.authTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.authTokenHash);
  }
  res.json({ ok: true });
});

app.patch('/api/user/responsible-gaming', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const dailyBetLimit = req.body?.dailyBetLimit !== undefined ? Number(req.body.dailyBetLimit) : user.daily_bet_limit;
  const preferredLang = req.body?.preferredLang === 'hi' ? 'hi' : req.body?.preferredLang === 'en' ? 'en' : user.preferred_lang;
  const selfExcludeHours = req.body?.selfExcludeHours !== undefined ? Number(req.body.selfExcludeHours) : 0;

  if (!Number.isFinite(dailyBetLimit) || dailyBetLimit < 200 || dailyBetLimit > 100000) {
    res.status(400).json({ error: 'Daily limit must be between ₹200 and ₹1,00,000' });
    return;
  }

  let excludedUntil = user.self_excluded_until;
  if (selfExcludeHours > 0 && selfExcludeHours <= 168) {
    excludedUntil = new Date(Date.now() + selfExcludeHours * 3600 * 1000).toISOString();
  } else if (req.body?.clearExclusion === true) {
    excludedUntil = null;
  }

  db.prepare('UPDATE users SET daily_bet_limit = ?, preferred_lang = ?, self_excluded_until = ? WHERE id = ?').run(
    dailyBetLimit,
    preferredLang,
    excludedUntil,
    user.id,
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
  res.json({ user: formatUserClient(updated) });
});

// ---------- Wallet Routes ----------
app.get('/api/wallet/summary', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const settings = getSettingsMap();
  const deposits = db
    .prepare('SELECT * FROM deposit_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(user.id);
  const withdrawals = db
    .prepare('SELECT * FROM withdrawal_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(user.id);
  const transactions = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(user.id);

  res.json({
    balance: Math.round(user.balance * 100) / 100,
    upiId: settings.upi_id || 'guptaji777@upi',
    upiName: settings.upi_name || 'Gupta Ji Game 777',
    minDeposit: Number(settings.min_deposit || 200),
    minWithdrawal: Number(settings.min_withdrawal || 200),
    deposits,
    withdrawals,
    transactions,
  });
});

app.post('/api/wallet/deposit', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const settings = getSettingsMap();
  const minDeposit = Number(settings.min_deposit || 200);
  const amount = Number(req.body?.amount);
  const utrRef = typeof req.body?.utrRef === 'string' ? req.body.utrRef.trim().toUpperCase() : '';

  if (!Number.isFinite(amount) || amount < minDeposit || amount > 100000) {
    res.status(400).json({ error: `Minimum demo deposit is ₹${minDeposit} (max ₹1,00,000)` });
    return;
  }
  if (!/^[A-Z0-9]{6,24}$/.test(utrRef)) {
    res.status(400).json({ error: 'Enter a valid 6–24 character demo UTR / Reference ID' });
    return;
  }

  const depId = `DEP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO deposit_requests (id, user_id, amount, utr_ref, upi_id, status, admin_note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(depId, user.id, amount, utrRef, settings.upi_id || 'guptaji777@upi', 'pending', '', now);

  res.json({
    ok: true,
    deposit: {
      id: depId,
      user_id: user.id,
      amount,
      utr_ref: utrRef,
      upi_id: settings.upi_id || 'guptaji777@upi',
      status: 'pending',
      created_at: now,
    },
  });
});

app.post('/api/wallet/withdraw', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const settings = getSettingsMap();
  const minWithdrawal = Number(settings.min_withdrawal || 200);
  const amount = Number(req.body?.amount);
  const upiId = typeof req.body?.upiId === 'string' ? req.body.upiId.trim() : '';

  if (!Number.isFinite(amount) || amount < minWithdrawal || amount > 100000) {
    res.status(400).json({ error: `Minimum demo withdrawal is ₹${minWithdrawal}` });
    return;
  }
  if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(upiId)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@upi)' });
    return;
  }

  try {
    const result = withTransaction(() => {
      const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
      if (freshUser.status !== 'active') throw new Error('Account is currently frozen');
      if (freshUser.balance < amount) throw new Error('Insufficient demo wallet balance');

      const newBalance = Math.round((freshUser.balance - amount) * 100) / 100;
      db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBalance, user.id);

      const wId = `WDR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO withdrawal_requests (id, user_id, amount, upi_id, status, admin_note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(wId, user.id, amount, upiId, 'pending', '', now);

      const txId = `TX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(txId, user.id, 'withdrawal', -amount, newBalance, wId, `Demo withdrawal request to ${upiId}`, now);

      return { id: wId, newBalance, created_at: now };
    });

    res.json({ ok: true, withdrawalId: result.id, balance: result.newBalance });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Withdrawal failed' });
  }
});

// ---------- Game Endpoints ----------
function getNextNonce(userId: string): number {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM game_rounds WHERE user_id = ?').get(userId) as { cnt: number };
  return row.cnt + 1;
}

app.post('/api/games/color/play', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const amount = Number(req.body?.amount);
  const selection = typeof req.body?.selection === 'string' ? req.body.selection.trim() : '';
  const clientSeed =
    typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : 'guptaji-fair';

  const validSelections = ['red', 'green', 'violet', ...Array.from({ length: 10 }, (_, i) => `num:${i}`)];
  if (!validSelections.includes(selection)) {
    res.status(400).json({ error: 'Invalid color or digit selection' });
    return;
  }

  try {
    const data = withTransaction(() => {
      validateAndReserveBet(user.id, amount);
      const serverSeed = generateServerSeed();
      const serverSeedHash = hashSeed(serverSeed);
      const nonce = getNextNonce(user.id);
      const hmac = computeHmac(serverSeed, clientSeed, nonce);
      const outcome = evaluateColorRound(hmac, selection, amount);
      const roundId = `CLR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const now = new Date().toISOString();

      const updatedUser = creditWin(user.id, outcome.payout, roundId, 'Color Prediction');

      db.prepare(
        'INSERT INTO game_rounds (id, user_id, game_type, bet_amount, selection, outcome, multiplier, payout, server_seed, server_seed_hash, client_seed, nonce, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        roundId,
        user.id,
        'color',
        amount,
        selection,
        `${outcome.digit} (${outcome.colors.join('+')})`,
        outcome.multiplier,
        outcome.payout,
        serverSeed,
        serverSeedHash,
        clientSeed,
        nonce,
        now,
      );

      return {
        roundId,
        outcome,
        balance: updatedUser.balance,
        user: formatUserClient(updatedUser),
        fairPlay: { serverSeed, serverSeedHash, clientSeed, nonce },
      };
    });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place bet' });
  }
});

app.post('/api/games/aviator/start', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const amount = Number(req.body?.amount);
  const clientSeed =
    typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : 'aviator-fair';

  try {
    const data = withTransaction(() => {
      const updatedUser = validateAndReserveBet(user.id, amount);
      const serverSeed = generateServerSeed();
      const serverSeedHash = hashSeed(serverSeed);
      const nonce = getNextNonce(user.id);
      const hmac = computeHmac(serverSeed, clientSeed, nonce);
      const crashPoint = computeAviatorCrash(hmac);
      const roundId = `AVI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const startedAt = Date.now();

      db.prepare(
        'INSERT INTO aviator_active (id, user_id, bet_amount, crash_point, server_seed, server_seed_hash, client_seed, nonce, started_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(roundId, user.id, amount, crashPoint, serverSeed, serverSeedHash, clientSeed, nonce, startedAt, 'flying');

      return {
        roundId,
        serverSeedHash,
        clientSeed,
        nonce,
        startedAt,
        balance: updatedUser.balance,
        user: formatUserClient(updatedUser),
      };
    });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to start flight' });
  }
});

app.post('/api/games/aviator/cashout', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const roundId = typeof req.body?.roundId === 'string' ? req.body.roundId.trim() : '';
  const requestedMult = Number(req.body?.multiplier || 0);

  try {
    const data = withTransaction(() => {
      const active = db
        .prepare('SELECT * FROM aviator_active WHERE id = ? AND user_id = ?')
        .get(roundId, user.id) as
        | {
            id: string;
            user_id: string;
            bet_amount: number;
            crash_point: number;
            server_seed: string;
            server_seed_hash: string;
            client_seed: string;
            nonce: number;
            started_at: number;
            status: string;
          }
        | undefined;

      if (!active || active.status !== 'flying') {
        throw new Error('Flight round already settled');
      }

      const elapsedMs = Date.now() - active.started_at;
      const liveMaxMult = Math.max(1.01, aviatorMultiplierAtMs(elapsedMs));

      if (liveMaxMult >= active.crash_point || active.crash_point <= 1.0) {
        db.prepare('UPDATE aviator_active SET status = ? WHERE id = ?').run('crashed', active.id);
        db.prepare(
          'INSERT INTO game_rounds (id, user_id, game_type, bet_amount, selection, outcome, multiplier, payout, server_seed, server_seed_hash, client_seed, nonce, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(
          active.id,
          user.id,
          'aviator',
          active.bet_amount,
          'Flight',
          `Crashed @ ${active.crash_point.toFixed(2)}x`,
          0,
          0,
          active.server_seed,
          active.server_seed_hash,
          active.client_seed,
          active.nonce,
          new Date().toISOString(),
        );

        const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
        return {
          crashed: true,
          crashPoint: active.crash_point,
          payout: 0,
          multiplier: 0,
          balance: freshUser.balance,
          user: formatUserClient(freshUser),
          fairPlay: {
            serverSeed: active.server_seed,
            serverSeedHash: active.server_seed_hash,
            clientSeed: active.client_seed,
            nonce: active.nonce,
          },
        };
      }

      const cashMult = Math.max(
        1.01,
        Math.min(
          active.crash_point - 0.01,
          Math.floor(Math.min(requestedMult > 1 ? requestedMult : liveMaxMult, liveMaxMult) * 100) / 100,
        ),
      );
      const payout = Math.round(active.bet_amount * cashMult * 100) / 100;
      db.prepare('UPDATE aviator_active SET status = ? WHERE id = ?').run('cashed_out', active.id);

      const updatedUser = creditWin(user.id, payout, active.id, 'Aviator');
      db.prepare(
        'INSERT INTO game_rounds (id, user_id, game_type, bet_amount, selection, outcome, multiplier, payout, server_seed, server_seed_hash, client_seed, nonce, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        active.id,
        user.id,
        'aviator',
        active.bet_amount,
        `Cashout @ ${cashMult.toFixed(2)}x`,
        `Crash @ ${active.crash_point.toFixed(2)}x`,
        cashMult,
        payout,
        active.server_seed,
        active.server_seed_hash,
        active.client_seed,
        active.nonce,
        new Date().toISOString(),
      );

      return {
        crashed: false,
        cashoutMultiplier: cashMult,
        crashPoint: active.crash_point,
        payout,
        balance: updatedUser.balance,
        user: formatUserClient(updatedUser),
        fairPlay: {
          serverSeed: active.server_seed,
          serverSeedHash: active.server_seed_hash,
          clientSeed: active.client_seed,
          nonce: active.nonce,
        },
      };
    });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to cash out' });
  }
});

app.post('/api/games/aviator/tick', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const roundId = typeof req.body?.roundId === 'string' ? req.body.roundId.trim() : '';

  const active = db
    .prepare('SELECT * FROM aviator_active WHERE id = ? AND user_id = ?')
    .get(roundId, user.id) as
    | {
        id: string;
        user_id: string;
        bet_amount: number;
        crash_point: number;
        server_seed: string;
        server_seed_hash: string;
        client_seed: string;
        nonce: number;
        started_at: number;
        status: string;
      }
    | undefined;

  if (!active) {
    res.status(404).json({ error: 'Round not found' });
    return;
  }

  const elapsedMs = Date.now() - active.started_at;
  const currentMult = aviatorMultiplierAtMs(elapsedMs);

  if (active.status === 'flying' && (currentMult >= active.crash_point || active.crash_point <= 1.0)) {
    withTransaction(() => {
      db.prepare('UPDATE aviator_active SET status = ? WHERE id = ?').run('crashed', active.id);
      db.prepare(
        'INSERT INTO game_rounds (id, user_id, game_type, bet_amount, selection, outcome, multiplier, payout, server_seed, server_seed_hash, client_seed, nonce, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        active.id,
        user.id,
        'aviator',
        active.bet_amount,
        'Flight',
        `Crashed @ ${active.crash_point.toFixed(2)}x`,
        0,
        0,
        active.server_seed,
        active.server_seed_hash,
        active.client_seed,
        active.nonce,
        new Date().toISOString(),
      );
    });
    res.json({
      crashed: true,
      multiplier: active.crash_point,
      crashPoint: active.crash_point,
      fairPlay: {
        serverSeed: active.server_seed,
        serverSeedHash: active.server_seed_hash,
        clientSeed: active.client_seed,
        nonce: active.nonce,
      },
    });
    return;
  }

  res.json({
    crashed: active.status === 'crashed',
    multiplier: Math.min(currentMult, active.crash_point),
  });
});

app.post('/api/games/777/play', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const amount = Number(req.body?.amount);
  const clientSeed =
    typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : 'slots777-fair';

  try {
    const data = withTransaction(() => {
      validateAndReserveBet(user.id, amount);
      const serverSeed = generateServerSeed();
      const serverSeedHash = hashSeed(serverSeed);
      const nonce = getNextNonce(user.id);
      const hmac = computeHmac(serverSeed, clientSeed, nonce);
      const outcome = evaluate777Round(hmac, amount);
      const roundId = `S77-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const updatedUser = creditWin(user.id, outcome.payout, roundId, '777 Slots');
      db.prepare(
        'INSERT INTO game_rounds (id, user_id, game_type, bet_amount, selection, outcome, multiplier, payout, server_seed, server_seed_hash, client_seed, nonce, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        roundId,
        user.id,
        '777',
        amount,
        'Spin 3 Reels',
        `${outcome.reels.join(' | ')} (${outcome.label})`,
        outcome.multiplier,
        outcome.payout,
        serverSeed,
        serverSeedHash,
        clientSeed,
        nonce,
        new Date().toISOString(),
      );

      return {
        roundId,
        outcome,
        balance: updatedUser.balance,
        user: formatUserClient(updatedUser),
        fairPlay: { serverSeed, serverSeedHash, clientSeed, nonce },
      };
    });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to spin' });
  }
});

app.post('/api/games/555/play', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const amount = Number(req.body?.amount);
  const selection = typeof req.body?.selection === 'string' ? req.body.selection.trim() : '';
  const clientSeed =
    typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : 'dice555-fair';

  const valid = ['triple_5', 'any_triple', 'double_5', 'sum_15', 'contains_5'];
  if (!valid.includes(selection)) {
    res.status(400).json({ error: 'Invalid 555 bet option' });
    return;
  }

  try {
    const data = withTransaction(() => {
      validateAndReserveBet(user.id, amount);
      const serverSeed = generateServerSeed();
      const serverSeedHash = hashSeed(serverSeed);
      const nonce = getNextNonce(user.id);
      const hmac = computeHmac(serverSeed, clientSeed, nonce);
      const outcome = evaluate555Round(hmac, selection, amount);
      const roundId = `D55-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const updatedUser = creditWin(user.id, outcome.payout, roundId, '555 Dice');
      db.prepare(
        'INSERT INTO game_rounds (id, user_id, game_type, bet_amount, selection, outcome, multiplier, payout, server_seed, server_seed_hash, client_seed, nonce, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        roundId,
        user.id,
        '555',
        amount,
        selection,
        `[${outcome.dice.join('-')}] Sum ${outcome.sum}`,
        outcome.multiplier,
        outcome.payout,
        serverSeed,
        serverSeedHash,
        clientSeed,
        nonce,
        new Date().toISOString(),
      );

      return {
        roundId,
        outcome,
        balance: updatedUser.balance,
        user: formatUserClient(updatedUser),
        fairPlay: { serverSeed, serverSeedHash, clientSeed, nonce },
      };
    });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to roll' });
  }
});

app.post('/api/games/big-small/play', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const amount = Number(req.body?.amount);
  const selection = typeof req.body?.selection === 'string' ? req.body.selection.trim() : '';
  const clientSeed =
    typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : 'bigsmall-fair';

  const valid = ['big', 'small', 'odd', 'even', 'any_triple'];
  if (!valid.includes(selection)) {
    res.status(400).json({ error: 'Invalid Big & Small selection' });
    return;
  }

  try {
    const data = withTransaction(() => {
      validateAndReserveBet(user.id, amount);
      const serverSeed = generateServerSeed();
      const serverSeedHash = hashSeed(serverSeed);
      const nonce = getNextNonce(user.id);
      const hmac = computeHmac(serverSeed, clientSeed, nonce);
      const outcome = evaluateBigSmallRound(hmac, selection, amount);
      const roundId = `BSM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const updatedUser = creditWin(user.id, outcome.payout, roundId, 'Big & Small');
      db.prepare(
        'INSERT INTO game_rounds (id, user_id, game_type, bet_amount, selection, outcome, multiplier, payout, server_seed, server_seed_hash, client_seed, nonce, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        roundId,
        user.id,
        'big_small',
        amount,
        selection,
        `[${outcome.dice.join('-')}] Sum ${outcome.sum}`,
        outcome.multiplier,
        outcome.payout,
        serverSeed,
        serverSeedHash,
        clientSeed,
        nonce,
        new Date().toISOString(),
      );

      return {
        roundId,
        outcome,
        balance: updatedUser.balance,
        user: formatUserClient(updatedUser),
        fairPlay: { serverSeed, serverSeedHash, clientSeed, nonce },
      };
    });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to roll' });
  }
});

app.get('/api/games/history', requireUser, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const gameType = typeof req.query.gameType === 'string' ? req.query.gameType : null;
  const rows = gameType
    ? db
        .prepare('SELECT * FROM game_rounds WHERE user_id = ? AND game_type = ? ORDER BY created_at DESC LIMIT 30')
        .all(user.id, gameType)
    : db.prepare('SELECT * FROM game_rounds WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(user.id);
  res.json({ rounds: rows });
});

// ---------- Admin Auth & Console Routes ----------
app.get('/api/admin/status', (_req, res) => {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  const row = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
  res.json({
    configured: Boolean(envPass) || Boolean(row),
    envOverride: Boolean(envPass),
  });
});

app.post('/api/admin/bootstrap', (req, res) => {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass) {
    res.status(409).json({ error: 'Admin passcode is already configured via environment secret' });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (passcode.length < 6 || passcode.length > 64) {
    res.status(400).json({ error: 'Choose an admin passcode between 6 and 64 characters' });
    return;
  }

  try {
    const token = withTransaction(() => {
      const existing = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
      if (existing) {
        throw new Error('Admin passcode has already been claimed');
      }
      const hash = hashSecretScrypt(passcode);
      db.prepare('INSERT INTO admin_credentials (id, passcode_hash, updated_at) VALUES (1, ?, ?)').run(
        hash,
        new Date().toISOString(),
      );

      const t = crypto.randomBytes(32).toString('hex');
      db.prepare('INSERT INTO sessions (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
        hashToken(t),
        'ADMIN',
        'admin',
        Date.now() + 12 * 3600 * 1000,
        new Date().toISOString(),
      );
      return t;
    });
    res.json({ token });
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to claim admin passcode' });
  }
});

app.post('/api/admin/login', (req, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode) {
    res.status(400).json({ error: 'Passcode is required' });
    return;
  }

  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  let authorized = false;

  if (envPass) {
    authorized = timingSafeCompareText(passcode, envPass);
  } else {
    const row = db.prepare('SELECT passcode_hash FROM admin_credentials WHERE id = 1').get() as
      | { passcode_hash: string }
      | undefined;
    if (!row) {
      res.status(400).json({ error: 'Admin passcode not set up yet' });
      return;
    }
    authorized = verifySecretScrypt(passcode, row.passcode_hash);
  }

  if (!authorized) {
    res.status(401).json({ error: 'Invalid admin passcode' });
    return;
  }

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
    hashToken(token),
    'ADMIN',
    'admin',
    Date.now() + 12 * 3600 * 1000,
    new Date().toISOString(),
  );

  res.json({ token });
});

app.post('/api/admin/logout', requireAdmin, (req: AuthedRequest, res) => {
  if (req.authTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.authTokenHash);
  }
  res.json({ ok: true });
});

app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
  const userStats = db
    .prepare('SELECT COUNT(*) as totalUsers, COALESCE(SUM(balance), 0) as totalBalance FROM users')
    .get() as { totalUsers: number; totalBalance: number };
  const roundStats = db
    .prepare(
      'SELECT COUNT(*) as totalRounds, COALESCE(SUM(bet_amount), 0) as totalWagered, COALESCE(SUM(payout), 0) as totalPayout FROM game_rounds',
    )
    .get() as { totalRounds: number; totalWagered: number; totalPayout: number };
  const pendingDeposits = db
    .prepare("SELECT COUNT(*) as cnt FROM deposit_requests WHERE status = 'pending'")
    .get() as { cnt: number };
  const pendingWithdrawals = db
    .prepare("SELECT COUNT(*) as cnt FROM withdrawal_requests WHERE status = 'pending'")
    .get() as { cnt: number };

  const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 100').all() as unknown as UserRow[];
  const deposits = db
    .prepare(
      'SELECT d.*, u.mobile, u.display_name FROM deposit_requests d LEFT JOIN users u ON d.user_id = u.id ORDER BY d.created_at DESC LIMIT 100',
    )
    .all();
  const withdrawals = db
    .prepare(
      'SELECT w.*, u.mobile, u.display_name FROM withdrawal_requests w LEFT JOIN users u ON w.user_id = u.id ORDER BY w.created_at DESC LIMIT 100',
    )
    .all();
  const rounds = db
    .prepare(
      'SELECT g.*, u.mobile, u.display_name FROM game_rounds g LEFT JOIN users u ON g.user_id = u.id ORDER BY g.created_at DESC LIMIT 100',
    )
    .all();
  const transactions = db
    .prepare(
      'SELECT t.*, u.mobile, u.display_name FROM transactions t LEFT JOIN users u ON t.user_id = u.id ORDER BY t.created_at DESC LIMIT 120',
    )
    .all();
  const settings = getSettingsMap();

  res.json({
    metrics: {
      totalUsers: userStats.totalUsers,
      totalBalance: Math.round(userStats.totalBalance * 100) / 100,
      totalRounds: roundStats.totalRounds,
      totalWagered: Math.round(roundStats.totalWagered * 100) / 100,
      totalPayout: Math.round(roundStats.totalPayout * 100) / 100,
      pendingDeposits: pendingDeposits.cnt,
      pendingWithdrawals: pendingWithdrawals.cnt,
    },
    users: users.map(formatUserClient),
    deposits,
    withdrawals,
    rounds,
    transactions,
    settings,
  });
});

app.post('/api/admin/deposits/:id/review', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const action = req.body?.action;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : '';

  if (action !== 'approve' && action !== 'reject') {
    res.status(400).json({ error: 'Action must be approve or reject' });
    return;
  }

  try {
    withTransaction(() => {
      const dep = db.prepare('SELECT * FROM deposit_requests WHERE id = ?').get(id) as
        | { id: string; user_id: string; amount: number; status: string; utr_ref: string }
        | undefined;
      if (!dep) throw new Error('Deposit request not found');
      if (dep.status !== 'pending') throw new Error('Deposit request already reviewed');

      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      const now = new Date().toISOString();
      db.prepare('UPDATE deposit_requests SET status = ?, admin_note = ?, reviewed_at = ? WHERE id = ?').run(
        nextStatus,
        note,
        now,
        id,
      );

      if (action === 'approve') {
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(dep.user_id) as unknown as UserRow;
        const newBal = Math.round((user.balance + dep.amount) * 100) / 100;
        db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBal, dep.user_id);
        const txId = `TX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(txId, dep.user_id, 'deposit', dep.amount, newBal, dep.id, `Demo UPI deposit approved (UTR ${dep.utr_ref})`, now);
      }
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to review deposit' });
  }
});

app.post('/api/admin/withdrawals/:id/review', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const action = req.body?.action;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : '';

  if (action !== 'approve' && action !== 'reject') {
    res.status(400).json({ error: 'Action must be approve or reject' });
    return;
  }

  try {
    withTransaction(() => {
      const wdr = db.prepare('SELECT * FROM withdrawal_requests WHERE id = ?').get(id) as
        | { id: string; user_id: string; amount: number; status: string; upi_id: string }
        | undefined;
      if (!wdr) throw new Error('Withdrawal request not found');
      if (wdr.status !== 'pending') throw new Error('Withdrawal request already reviewed');

      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      const now = new Date().toISOString();
      db.prepare('UPDATE withdrawal_requests SET status = ?, admin_note = ?, reviewed_at = ? WHERE id = ?').run(
        nextStatus,
        note,
        now,
        id,
      );

      if (action === 'reject') {
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(wdr.user_id) as unknown as UserRow;
        const newBal = Math.round((user.balance + wdr.amount) * 100) / 100;
        db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBal, wdr.user_id);
        const txId = `TX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
        db.prepare(
          'INSERT INTO transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(txId, wdr.user_id, 'admin_bonus', wdr.amount, newBal, wdr.id, `Withdrawal rejected — refunded (${note || 'Demo review'})`, now);
      }
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to review withdrawal' });
  }
});

app.post('/api/admin/users/:id/status', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const status = req.body?.status === 'frozen' ? 'frozen' : 'active';
  const dailyBetLimit = req.body?.dailyBetLimit !== undefined ? Number(req.body.dailyBetLimit) : undefined;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow | undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const nextLimit =
    dailyBetLimit !== undefined && Number.isFinite(dailyBetLimit) && dailyBetLimit >= 200
      ? Math.min(100000, dailyBetLimit)
      : user.daily_bet_limit;

  db.prepare('UPDATE users SET status = ?, daily_bet_limit = ? WHERE id = ?').run(status, nextLimit, id);
  res.json({ ok: true });
});

app.post('/api/admin/bonus', requireAdmin, (req, res) => {
  const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
  const amount = Number(req.body?.amount);
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : 'Admin promotional demo bonus';

  if (!userId || !Number.isFinite(amount) || amount < 10 || amount > 50000) {
    res.status(400).json({ error: 'Valid User ID and bonus amount (₹10–₹50,000) required' });
    return;
  }

  try {
    withTransaction(() => {
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow | undefined;
      if (!user) throw new Error('User ID not found');
      const newBal = Math.round((user.balance + amount) * 100) / 100;
      db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBal, userId);

      const txId = `TX-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      db.prepare(
        'INSERT INTO transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(txId, userId, 'admin_bonus', amount, newBal, 'BONUS', note || 'Admin bonus credit', new Date().toISOString());
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to grant bonus' });
  }
});

app.post('/api/admin/settings', requireAdmin, (req, res) => {
  const allowed = [
    'upi_id',
    'upi_name',
    'min_deposit',
    'min_withdrawal',
    'default_daily_limit',
    'welcome_bonus',
    'responsible_notice',
  ];
  const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) {
      const val = String(req.body[key]).trim().slice(0, 240);
      if (val) stmt.run(key, val);
    }
  }
  res.json({ ok: true, settings: getSettingsMap() });
});

// ---------- Vite / Static Serving ----------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Gupta Ji Game 777 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
