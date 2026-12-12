import React, { useState } from 'react';
import type { FairPlayProof, Language, UserProfile } from '../../types';
import { t } from '../../i18n';
import { BetControls } from './BetControls';
import { playClickTone, playLossTone, playWinChord } from '../../utils/sound';

interface Game555Props {
  lang: Language;
  token: string;
  user: UserProfile;
  onUserUpdate: (u: UserProfile) => void;
  onInspectFairPlay: (proof: FairPlayProof & { gameType: string }) => void;
}

const OPTIONS = [
  { id: 'triple_5', labelEn: 'Triple 5 (5-5-5)', labelHi: 'ट्रिपल 5 (5-5-5)', mult: '50x' },
  { id: 'any_triple', labelEn: 'Any Triple', labelHi: 'कोई भी ट्रिपल', mult: '15x' },
  { id: 'double_5', labelEn: 'Two or More 5s', labelHi: 'दो या अधिक 5', mult: '10x' },
  { id: 'sum_15', labelEn: 'Exact Sum = 15', labelHi: 'कुल योग = 15', mult: '8x' },
  { id: 'contains_5', labelEn: 'At Least One 5', labelHi: 'कम से कम एक 5', mult: '2.2x' },
];

export const Game555: React.FC<Game555Props> = ({
  lang,
  token,
  user,
  onUserUpdate,
  onInspectFairPlay,
}) => {
  const [amount, setAmount] = useState(50);
  const [selection, setSelection] = useState('contains_5');
  const [clientSeed, setClientSeed] = useState('lucky-555-dice');
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<[number, number, number]>([5, 5, 5]);
  const [lastResult, setLastResult] = useState<{
    sum: number;
    multiplier: number;
    payout: number;
    won: boolean;
    fairPlay: FairPlayProof;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRoll = async () => {
    playClickTone();
    setError(null);
    setRolling(true);
    try {
      const res = await fetch('/api/games/555/play', {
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6 flex flex-col justify-between gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'game555Title')}</h2>
            <p className="text-xs text-[#A39E93] mt-0.5">{t(lang, 'game555Desc')}</p>
          </div>
          <span className="font-mono text-xs text-[#D4AF37]">MAX 50x</span>
        </div>

        <div className="rounded-2xl bg-[#09090B] border border-white/10 p-6 flex flex-col items-center justify-center gap-5 min-h-[220px]">
          <div className="flex items-center justify-center gap-4">
            {dice.map((val, idx) => (
              <div
                key={idx}
                className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 flex items-center justify-center font-mono text-4xl font-bold tabular-nums transition-transform ${
                  val === 5
                    ? 'bg-[#1F1A10] border-[#F5D061] text-[#F5D061]'
                    : 'bg-[#16161F] border-white/15 text-[#F5F2EB]'
                } ${rolling ? 'scale-90 opacity-60' : 'scale-100 opacity-100'}`}
              >
                {val}
              </div>
            ))}
          </div>

          {lastResult && !rolling && (
            <div className="text-center space-y-1">
              <div className="font-mono text-xs text-[#A39E93]">Sum: {lastResult.sum}</div>
              <div className={`text-sm font-semibold ${lastResult.won ? 'text-emerald-400' : 'text-red-400'}`}>
                {lastResult.won
                  ? `Won ₹${lastResult.payout} (${lastResult.multiplier}x)`
                  : 'Better Luck Next Roll'}
              </div>
              <button
                type="button"
                onClick={() => onInspectFairPlay({ ...lastResult.fairPlay, gameType: '555' })}
                className="text-xs text-[#D4AF37] hover:underline font-mono"
              >
                Verify Dice Seed ({lastResult.fairPlay.serverSeedHash.slice(0, 12)}...)
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#D6D0C4]">{lang === 'hi' ? 'दांव विकल्प चुनें' : 'Select 555 Outcome'}</div>
          <div className="space-y-2">
            {OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  playClickTone();
                  setSelection(opt.id);
                }}
                className={`w-full min-h-[44px] px-4 rounded-xl border flex items-center justify-between text-xs font-medium transition-colors ${
                  selection === opt.id
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5D061]'
                    : 'border-white/10 bg-[#09090B] text-[#D6D0C4] hover:border-[#D4AF37]/35'
                }`}
              >
                <span>{lang === 'hi' ? opt.labelHi : opt.labelEn}</span>
                <span className="font-mono font-semibold">{opt.mult}</span>
              </button>
            ))}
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
          disabled={rolling}
          actionLabel={rolling ? t(lang, 'rolling') : lang === 'hi' ? 'पासा फेंकें (Roll 555)' : 'Roll 555 Dice'}
          onSubmit={handleRoll}
          clientSeed={clientSeed}
          onClientSeedChange={setClientSeed}
        />
      </div>
    </div>
  );
};
