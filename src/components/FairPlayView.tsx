import React, { useEffect, useState } from 'react';
import { ShieldCheck, Scale, Clock, CheckCircle2, XCircle } from 'lucide-react';
import type { FairPlayProof, GameRoundRecord, Language, UserProfile } from '../types';
import { t } from '../i18n';
import { verifyProvablyFairRound } from '../utils/fairVerify';

interface FairPlayViewProps {
  lang: Language;
  token: string | null;
  user: UserProfile | null;
  initialProof: (FairPlayProof & { gameType: string }) | null;
  onUserUpdate: (u: UserProfile) => void;
}

export const FairPlayView: React.FC<FairPlayViewProps> = ({
  lang,
  token,
  user,
  initialProof,
  onUserUpdate,
}) => {
  const [serverSeed, setServerSeed] = useState(initialProof?.serverSeed || '');
  const [serverSeedHash, setServerSeedHash] = useState(initialProof?.serverSeedHash || '');
  const [clientSeed, setClientSeed] = useState(initialProof?.clientSeed || '');
  const [nonce, setNonce] = useState(String(initialProof?.nonce ?? 1));
  const [gameType, setGameType] = useState(initialProof?.gameType || 'color');
  const [verifyResult, setVerifyResult] = useState<{
    hashMatches: boolean;
    computedHash: string;
    hmacHex: string;
    derivedSummary: string;
  } | null>(null);

  const [rounds, setRounds] = useState<GameRoundRecord[]>([]);
  const [dailyLimit, setDailyLimit] = useState(String(user?.dailyBetLimit ?? 10000));
  const [rgMsg, setRgMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialProof) {
      setServerSeed(initialProof.serverSeed);
      setServerSeedHash(initialProof.serverSeedHash);
      setClientSeed(initialProof.clientSeed);
      setNonce(String(initialProof.nonce));
      setGameType(initialProof.gameType);
    }
  }, [initialProof]);

  useEffect(() => {
    if (!token) return;
    fetch('/api/games/history', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.rounds)) setRounds(d.rounds);
      })
      .catch(() => {});
  }, [token]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverSeed.trim() || !serverSeedHash.trim()) return;
    const res = await verifyProvablyFairRound({
      serverSeed: serverSeed.trim(),
      serverSeedHash: serverSeedHash.trim(),
      clientSeed: clientSeed.trim(),
      nonce: Number(nonce) || 1,
      gameType,
    });
    setVerifyResult(res);
  };

  const handleSaveLimit = async (pauseHours = 0) => {
    if (!token) return;
    setRgMsg(null);
    const res = await fetch('/api/user/responsible-gaming', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        dailyBetLimit: Number(dailyLimit),
        selfExcludeHours: pauseHours,
      }),
    });
    const data = await res.json();
    if (res.ok && data.user) {
      onUserUpdate(data.user);
      setRgMsg(
        pauseHours > 0
          ? `24h cooling-off pause activated until ${new Date(data.user.selfExcludedUntil).toLocaleString()}.`
          : 'Personal daily wager limit updated.',
      );
    } else {
      setRgMsg(data.error || 'Unable to update controls');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#F5D061]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'fairPlayTitle')}</h2>
            <p className="text-xs text-[#A39E93] mt-0.5">{t(lang, 'fairPlaySubtitle')}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Client-side Cryptographic Verifier */}
        <form onSubmit={handleVerify} className="lg:col-span-7 rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#F5F2EB]">Independent Hash & Outcome Verifier</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#A39E93] mb-1">Game Table</label>
              <select
                value={gameType}
                onChange={(e) => setGameType(e.target.value)}
                className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3 min-h-[44px] text-xs text-[#F5F2EB]"
              >
                <option value="color">Color Prediction</option>
                <option value="aviator">Aviator Flight</option>
                <option value="777">777 Royal Reels</option>
                <option value="555">555 Lucky Dice</option>
                <option value="big_small">Big & Small</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A39E93] mb-1">Nonce</label>
              <input
                type="number"
                value={nonce}
                onChange={(e) => setNonce(e.target.value)}
                className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3 min-h-[44px] font-mono text-xs text-[#F5F2EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#A39E93] mb-1">Client Seed</label>
            <input
              type="text"
              value={clientSeed}
              onChange={(e) => setClientSeed(e.target.value)}
              placeholder="guptaji-color-777"
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3 min-h-[44px] font-mono text-xs text-[#F5F2EB]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#A39E93] mb-1">Server Seed Hash (SHA-256 Pre-Commit)</label>
            <input
              type="text"
              value={serverSeedHash}
              onChange={(e) => setServerSeedHash(e.target.value)}
              placeholder="64-character SHA-256 hex"
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3 min-h-[44px] font-mono text-xs text-[#F5F2EB]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#A39E93] mb-1">Revealed Server Seed</label>
            <input
              type="text"
              value={serverSeed}
              onChange={(e) => setServerSeed(e.target.value)}
              placeholder="Revealed 64-character hex seed"
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3 min-h-[44px] font-mono text-xs text-[#F5F2EB]"
            />
          </div>

          <button type="submit" className="w-full min-h-[48px] rounded-xl gold-button font-semibold text-sm">
            {t(lang, 'verifyButton')}
          </button>

          {verifyResult && (
            <div className="rounded-xl bg-[#09090B] border border-white/10 p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold">
                {verifyResult.hashMatches ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400">SHA-256 Pre-Commit Hash Verified (No Manipulation)</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-red-400" />
                    <span className="text-red-400">Hash Mismatch — Check Seed Inputs</span>
                  </>
                )}
              </div>
              <div className="text-[#F5D061] font-mono">Derived Outcome: {verifyResult.derivedSummary}</div>
              <div className="text-[#8A8479] font-mono break-all">HMAC-SHA256: {verifyResult.hmacHex}</div>
            </div>
          )}
        </form>

        {/* Responsible Gaming & Legal Compliance */}
        <div className="lg:col-span-5 space-y-6">
          {user && (
            <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-display text-lg font-bold text-[#F5F2EB]">{t(lang, 'responsibleTitle')}</h3>
              </div>
              <p className="text-xs text-[#A39E93] leading-relaxed">{t(lang, 'responsibleDesc')}</p>

              <div>
                <label className="block text-xs text-[#D6D0C4] mb-1.5">Daily Demo Wager Limit (₹200 – ₹1,00,000)</label>
                <input
                  type="number"
                  min={200}
                  max={100000}
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                  className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3 min-h-[44px] font-mono text-sm text-[#F5F2EB]"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleSaveLimit(0)}
                  className="flex-1 min-h-[44px] rounded-xl gold-button text-xs font-semibold"
                >
                  {t(lang, 'saveControls')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveLimit(24)}
                  className="min-h-[44px] px-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-semibold"
                >
                  {t(lang, 'pause24h')}
                </button>
              </div>
              {rgMsg && <p className="text-xs text-[#F5D061]">{rgMsg}</p>}
            </div>
          )}

          <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#D4AF37]" />
              <h3 className="font-display text-lg font-bold text-[#F5F2EB]">Transparent Rules & Compliance</h3>
            </div>
            <ul className="text-xs text-[#A39E93] space-y-2 leading-relaxed list-disc pl-4">
              <li>Demo Mode Only: All balances, UPI QR previews, deposits, and payouts operate exclusively with virtual demo coins.</li>
              <li>18+ Age Gate: Strictly restricted to adults 18 years and older under Indian digital gaming guidelines.</li>
              <li>Zero Admin Rigging: Neither admins nor operators can alter a round outcome or pre-committed server seed.</li>
              <li>Fixed Mathematical Odds: Color (2x/4.5x/9x), Aviator (97% RTP curve), 777 Slots (up to 25x), 555 Dice (up to 50x), Big & Small (1.95x/24x).</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Recent Rounds Quick-Verify Table */}
      {rounds.length > 0 && (
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#F5F2EB]">Your Recent Rounds — Click to Populate Verifier</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#8A8479]">
                  <th className="py-2.5 pr-4 font-medium">Round ID</th>
                  <th className="py-2.5 pr-4 font-medium">Game</th>
                  <th className="py-2.5 pr-4 font-medium">Outcome</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Bet</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Payout</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rounds.slice(0, 12).map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-4 font-mono text-[#F5F2EB]">{r.id}</td>
                    <td className="py-2.5 pr-4 uppercase font-mono text-[#A39E93]">{r.game_type}</td>
                    <td className="py-2.5 pr-4 text-[#D6D0C4]">{r.outcome}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">₹{r.bet_amount}</td>
                    <td className={`py-2.5 pr-4 text-right font-mono tabular-nums ${r.payout > 0 ? 'text-emerald-400' : 'text-[#8A8479]'}`}>
                      ₹{r.payout}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setServerSeed(r.server_seed);
                          setServerSeedHash(r.server_seed_hash);
                          setClientSeed(r.client_seed);
                          setNonce(String(r.nonce));
                          setGameType(r.game_type);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-[#D4AF37] hover:underline font-mono"
                      >
                        Load Seed
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
