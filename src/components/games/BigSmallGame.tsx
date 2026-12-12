import React, { useState } from 'react';
import type { FairPlayProof, Language, UserProfile } from '../../types';
import { t } from '../../i18n';
import { BetControls } from './BetControls';
import { playClickTone, playLossTone, playWinChord } from '../../utils/sound';

interface BigSmallGameProps {
  lang: Language;
  token: string;
  user: UserProfile;
  onUserUpdate: (u: UserProfile) => void;
  onInspectFairPlay: (proof: FairPlayProof & { gameType: string }) => void;
}

const MARKETS = [
  { id: 'big', labelEn: 'BIG (11–17)', labelHi: 'बड़ा (11–17)', mult: '1.95x' },
  { id: 'small', labelEn: 'SMALL (4–10)', labelHi: 'छोटा (4–10)', mult: '1.95x' },
  { id: 'odd', labelEn: 'ODD', labelHi: 'विषम (ODD)', mult: '1.95x' },
  { id: 'even', labelEn: 'EVEN', labelHi: 'सम (EVEN)', mult: '1.95x' },
  { id: 'any_triple', labelEn: 'ANY TRIPLE', labelHi: 'कोई भी ट्रिपल', mult: '24x' },
];

export const BigSmallGame: React.FC<BigSmallGameProps> = ({
  lang,
  token,
  user,
  onUserUpdate,
  onInspectFairPlay,
}) => {
  const [amount, setAmount] = useState(50);
  const [selection, setSelection] = useState('big');
  const [clientSeed, setClientSeed] = useState('big-small-777');
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<[number, number, number]>([4, 5, 3]);
  const [lastResult, setLastResult] = useState<{
    sum: number;
    isTriple: boolean;
    multiplier: number;
    payout: number;
    won: boolean;
    fairPlay: FairPlayProof;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handlePlay = async () => {
    playClickTone();
    setError(null);
    setRolling(true);
    try {
      const res = await fetch('/api/games/big-small/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount, selection, clientSeed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Roll failed');
      setTimeout(() => {
        setDice(data.outcome.dice);
        setLastResult({
          sum: data.outcome.sum,
          isTriple: data.outcome.isTriple,
          multiplier: data.outcome.multiplier,
          payout: data.outcome.payout,
          won: data.outcome.won,
          fairPlay: data.fairPlay,
        });
        onUserUpdate(data.user);
        setRolling(false);
        if (data.outcome.won) playWinChord();
        else playLossTone();
      }, 300);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to roll');
      setRolling(false);
    }
  };

  const sum = dice[0] + dice[1] + dice[2];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6 flex flex-col justify-between gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'gameBigSmallTitle')}</h2>
            <p className="text-xs text-[#A39E93] mt-0.5">{t(lang, 'gameBigSmallDesc')}</p>
          </div>
          <span className="font-mono text-xs text-[#D4AF37]">1.95x · 24x</span>
        </div>

        <div className="rounded-2xl bg-[#09090B] border border-white/10 p-6 flex flex-col items-center justify-center gap-5 min-h-[220px]">
          <div className="flex items-center justify-center gap-4">
            {dice.map((d, i) => (
              <div
                key={i}
                className={`w-20 h-20 rounded-2xl bg-[#16161F] border border-[#D4AF37]/30 flex items-center justify-center font-mono text-4xl font-bold text-[#F5D061] tabular-nums transition-transform ${
                  rolling ? 'scale-90 opacity-60' : 'scale-100 opacity-100'
                }`}
              >
                {d}
              </div>
            ))}
          </div>

          <div className="text-center space-y-1">
            <div className="font-mono text-sm text-[#F5F2EB] tabular-nums">
              Total Sum: {sum} <span aria-hidden="true">·</span> {sum >= 11 ? 'BIG' : 'SMALL'} <span aria-hidden="true">·</span> {sum % 2 === 0 ? 'EVEN' : 'ODD'}
            </div>
            {lastResult && !rolling && (
              <>
                <div className={`text-sm font-semibold ${lastResult.won ? 'text-emerald-400' : 'text-red-400'}`}>
                  {lastResult.won
                    ? `Won ₹${lastResult.payout} (${lastResult.multiplier}x)`
                    : 'No Win This Round'}
                </div>
                <button
                  type="button"
                  onClick={() => onInspectFairPlay({ ...lastResult.fairPlay, gameType: 'big_small' })}
                  className="text-xs text-[#D4AF37] hover:underline font-mono"
                >
                  Verify Roll Hash ({lastResult.fairPlay.serverSeedHash.slice(0, 12)}...)
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-5">
        <div className="grid grid-cols-2 gap-2.5">
          {MARKETS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                playClickTone();
                setSelection(m.id);
              }}
              className={`min-h-[48px] px-3 rounded-xl border flex items-center justify-between text-xs font-semibold transition-colors ${
                m.id === 'any_triple' ? 'col-span-2' : ''
              } ${
                selection === m.id
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5D061]'
                  : 'border-white/10 bg-[#09090B] text-[#D6D0C4] hover:border-[#D4AF37]/35'
              }`}
            >
              <span>{lang === 'hi' ? m.labelHi : m.labelEn}</span>
              <span className="font-mono">{m.mult}</span>
            </button>
          ))}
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
          disabled={rolling}
          actionLabel={rolling ? t(lang, 'rolling') : lang === 'hi' ? 'दांव लगाएं (Roll)' : 'Roll Big & Small'}
          onSubmit={handlePlay}
          clientSeed={clientSeed}
          onClientSeedChange={setClientSeed}
        />
      </div>
    </div>
  );
};
