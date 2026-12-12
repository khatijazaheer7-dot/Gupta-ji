import React, { useState } from 'react';
import type { FairPlayProof, Language, UserProfile } from '../../types';
import { t } from '../../i18n';
import { BetControls } from './BetControls';
import { playClickTone, playLossTone, playWinChord } from '../../utils/sound';

interface ColorPredictionGameProps {
  lang: Language;
  token: string;
  user: UserProfile;
  onUserUpdate: (u: UserProfile) => void;
  onInspectFairPlay: (proof: FairPlayProof & { gameType: string }) => void;
}

interface ColorResult {
  digit: number;
  colors: ('red' | 'green' | 'violet')[];
  multiplier: number;
  payout: number;
  won: boolean;
}

export const ColorPredictionGame: React.FC<ColorPredictionGameProps> = ({
  lang,
  token,
  user,
  onUserUpdate,
  onInspectFairPlay,
}) => {
  const [amount, setAmount] = useState(50);
  const [selection, setSelection] = useState<string>('green');
  const [clientSeed, setClientSeed] = useState('guptaji-color-777');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    roundId: string;
    outcome: ColorResult;
    fairPlay: FairPlayProof;
  } | null>(null);
  const [history, setHistory] = useState<ColorResult[]>([]);

  const handlePlay = async () => {
    playClickTone();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/games/color/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount, selection, clientSeed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Round failed');
      onUserUpdate(data.user);
      setLastResult({ roundId: data.roundId, outcome: data.outcome, fairPlay: data.fairPlay });
      setHistory((prev) => [data.outcome, ...prev].slice(0, 12));
      if (data.outcome.won) playWinChord();
      else playLossTone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to play');
    } finally {
      setBusy(false);
    }
  };

  const getDigitColors = (d: number) => {
    if (d === 0) return 'from-red-600 to-violet-600 border-violet-400';
    if (d === 5) return 'from-emerald-600 to-violet-600 border-violet-400';
    return d % 2 === 0 ? 'from-red-600 to-red-700 border-red-400/50' : 'from-emerald-600 to-emerald-700 border-emerald-400/50';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Arena */}
      <div className="lg:col-span-7 rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6 flex flex-col justify-between gap-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'gameColorTitle')}</h2>
            <p className="text-xs text-[#A39E93] mt-0.5">{t(lang, 'gameColorDesc')}</p>
          </div>
          <div className="text-right font-mono text-xs text-[#D4AF37]">2x · 4.5x · 9x</div>
        </div>

        {/* Result Sphere */}
        <div className="rounded-2xl bg-[#09090B] border border-white/10 p-6 flex flex-col items-center justify-center min-h-[210px] gap-4">
          {busy ? (
            <div className="flex flex-col items-center gap-3">
              <div className="w-20 h-20 rounded-full border-4 border-[#D4AF37]/30 border-t-[#F5D061] animate-spin" />
              <span className="text-xs font-mono text-[#D4AF37]">{t(lang, 'rolling')}</span>
            </div>
          ) : lastResult ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <div
                className={`w-24 h-24 rounded-full bg-gradient-to-br ${getDigitColors(
                  lastResult.outcome.digit,
                )} border-2 flex items-center justify-center shadow-xl`}
              >
                <span className="font-mono text-4xl font-bold text-white tabular-nums">{lastResult.outcome.digit}</span>
              </div>
              <div className="text-xs font-mono text-[#D6D0C4]">
                {lastResult.roundId} <span aria-hidden="true">·</span> {lastResult.outcome.colors.join(' + ').toUpperCase()}
              </div>
              <div
                className={`text-sm font-semibold ${
                  lastResult.outcome.won ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {lastResult.outcome.won
                  ? `Won ₹${lastResult.outcome.payout} (${lastResult.outcome.multiplier}x)`
                  : 'No Win This Draw'}
              </div>
              <button
                type="button"
                onClick={() => onInspectFairPlay({ ...lastResult.fairPlay, gameType: 'color' })}
                className="text-xs text-[#D4AF37] hover:underline font-mono"
              >
                Verify Hash ({lastResult.fairPlay.serverSeedHash.slice(0, 12)}...)
              </button>
            </div>
          ) : (
            <div className="text-center space-y-2">
              <div className="flex items-center justify-center gap-3">
                <span className="w-10 h-10 rounded-full bg-red-600/80 border border-red-400/50" />
                <span className="w-10 h-10 rounded-full bg-emerald-600/80 border border-emerald-400/50" />
                <span className="w-10 h-10 rounded-full bg-violet-600/80 border border-violet-400/50" />
              </div>
              <p className="text-xs text-[#A39E93]">
                {lang === 'hi' ? 'अपना रंग या अंक चुनें और दांव लगाएं' : 'Choose a color or digit 0–9 below to draw'}
              </p>
            </div>
          )}
        </div>

        {/* Recent Draws */}
        <div className="space-y-2">
          <div className="text-xs text-[#A39E93]">{lang === 'hi' ? 'हाल के परिणाम' : 'Recent Outcomes'}</div>
          {history.length === 0 ? (
            <div className="text-xs text-[#57534E]">No rounds played in this session yet.</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {history.map((h, i) => (
                <div
                  key={i}
                  className={`w-9 h-9 rounded-full bg-gradient-to-br ${getDigitColors(
                    h.digit,
                  )} border flex items-center justify-center font-mono text-xs font-bold text-white`}
                >
                  {h.digit}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bet Selector */}
      <div className="lg:col-span-5 rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-5">
        <div>
          <div className="text-xs font-medium text-[#D6D0C4] mb-2">
            {lang === 'hi' ? 'रंग चुनें' : 'Select Color'}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'green', label: lang === 'hi' ? 'हरा (2x)' : 'Green 2x', cls: 'bg-emerald-600 hover:bg-emerald-500 text-white' },
              { id: 'violet', label: lang === 'hi' ? 'बैंगनी (4.5x)' : 'Violet 4.5x', cls: 'bg-violet-600 hover:bg-violet-500 text-white' },
              { id: 'red', label: lang === 'hi' ? 'लाल (2x)' : 'Red 2x', cls: 'bg-red-600 hover:bg-red-500 text-white' },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  playClickTone();
                  setSelection(c.id);
                }}
                className={`min-h-[48px] rounded-xl font-semibold text-xs transition-all ${c.cls} ${
                  selection === c.id ? 'ring-2 ring-[#F5D061] ring-offset-2 ring-offset-[#121218]' : 'opacity-80'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-[#D6D0C4] mb-2">
            {lang === 'hi' ? 'या सटीक अंक चुनें (9x)' : 'Or Pick Exact Digit (9x)'}
          </div>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 10 }, (_, d) => {
              const key = `num:${d}`;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    playClickTone();
                    setSelection(key);
                  }}
                  className={`min-h-[44px] rounded-xl bg-gradient-to-br ${getDigitColors(
                    d,
                  )} border font-mono text-sm font-bold text-white transition-all ${
                    selection === key ? 'ring-2 ring-[#F5D061] scale-[1.04]' : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <BetControls
          lang={lang}
          amount={amount}
          onAmountChange={setAmount}
          balance={user.balance}
          disabled={busy}
          actionLabel={busy ? t(lang, 'rolling') : `${t(lang, 'placeBet')} (${selection.replace('num:', '#')})`}
          onSubmit={handlePlay}
          clientSeed={clientSeed}
          onClientSeedChange={setClientSeed}
        />

        <div className="text-[11px] text-[#8A8479] border-t border-white/10 pt-3 leading-relaxed">
          Rules: Digits 1,3,7,9 = Green (2x). Digits 2,4,6,8 = Red (2x). 0 = Red+Violet (1.5x Red / 4.5x Violet). 5 = Green+Violet (1.5x Green / 4.5x Violet). Exact digit = 9x.
        </div>
      </div>
    </div>
  );
};
