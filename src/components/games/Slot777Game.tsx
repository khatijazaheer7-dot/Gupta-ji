import React, { useState } from 'react';
import { Crown, Diamond, Bell } from 'lucide-react';
import type { FairPlayProof, Language, UserProfile } from '../../types';
import { t } from '../../i18n';
import { BetControls } from './BetControls';
import { playClickTone, playLossTone, playWinChord } from '../../utils/sound';

interface Slot777GameProps {
  lang: Language;
  token: string;
  user: UserProfile;
  onUserUpdate: (u: UserProfile) => void;
  onInspectFairPlay: (proof: FairPlayProof & { gameType: string }) => void;
}

type SymbolType = '7' | 'CROWN' | 'DIAMOND' | 'BELL' | 'BAR' | 'CHERRY';

export const Slot777Game: React.FC<Slot777GameProps> = ({
  lang,
  token,
  user,
  onUserUpdate,
  onInspectFairPlay,
}) => {
  const [amount, setAmount] = useState(50);
  const [clientSeed, setClientSeed] = useState('royal-777-spin');
  const [spinning, setSpinning] = useState(false);
  const [reels, setReels] = useState<[SymbolType, SymbolType, SymbolType]>(['7', '7', '7']);
  const [lastOutcome, setLastOutcome] = useState<{
    label: string;
    multiplier: number;
    payout: number;
    won: boolean;
    fairPlay: FairPlayProof;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const renderSymbol = (sym: SymbolType) => {
    switch (sym) {
      case '7':
        return <span className="font-display text-5xl font-bold gold-gradient-text">7</span>;
      case 'CROWN':
        return <Crown className="w-11 h-11 text-[#F5D061]" />;
      case 'DIAMOND':
        return <Diamond className="w-10 h-10 text-sky-400" />;
      case 'BELL':
        return <Bell className="w-10 h-10 text-amber-400" />;
      case 'BAR':
        return (
          <span className="font-mono text-xl font-bold tracking-widest text-[#F5F2EB] border border-[#D4AF37]/50 px-2.5 py-1 rounded">
            BAR
          </span>
        );
      case 'CHERRY':
        return <span className="font-display text-xl font-bold text-red-400">CHERRY</span>;
    }
  };

  const handleSpin = async () => {
    playClickTone();
    setError(null);
    setSpinning(true);
    try {
      const res = await fetch('/api/games/777/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount, clientSeed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Spin failed');
      setTimeout(() => {
        setReels(data.outcome.reels);
        setLastOutcome({
          label: data.outcome.label,
          multiplier: data.outcome.multiplier,
          payout: data.outcome.payout,
          won: data.outcome.won,
          fairPlay: data.fairPlay,
        });
        onUserUpdate(data.user);
        setSpinning(false);
        if (data.outcome.won) playWinChord();
        else playLossTone();
      }, 360);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to spin');
      setSpinning(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6 flex flex-col justify-between gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'game777Title')}</h2>
            <p className="text-xs text-[#A39E93] mt-0.5">{t(lang, 'game777Desc')}</p>
          </div>
          <span className="font-mono text-xs text-[#D4AF37]">MAX 25x</span>
        </div>

        {/* 3 Reels */}
        <div className="rounded-2xl bg-[#09090B] border border-[#D4AF37]/30 p-6">
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {reels.map((sym, idx) => (
              <div
                key={idx}
                className={`h-32 sm:h-40 rounded-xl bg-[#16161F] border border-[#D4AF37]/20 flex flex-col items-center justify-center gap-2 transition-transform ${
                  spinning ? 'scale-95 opacity-60' : 'scale-100 opacity-100'
                }`}
              >
                {renderSymbol(sym)}
                <span className="font-mono text-[10px] text-[#8A8479]">{sym}</span>
              </div>
            ))}
          </div>

          {lastOutcome && !spinning && (
            <div className="mt-5 text-center space-y-1">
              <div className={`text-sm font-semibold ${lastOutcome.won ? 'text-emerald-400' : 'text-[#A39E93]'}`}>
                {lastOutcome.won
                  ? `${lastOutcome.label} — Won ₹${lastOutcome.payout} (${lastOutcome.multiplier}x)`
                  : 'No Winning Combination'}
              </div>
              <button
                type="button"
                onClick={() => onInspectFairPlay({ ...lastOutcome.fairPlay, gameType: '777' })}
                className="text-xs text-[#D4AF37] hover:underline font-mono"
              >
                Verify Spin Seed ({lastOutcome.fairPlay.serverSeedHash.slice(0, 12)}...)
              </button>
            </div>
          )}
        </div>

        {/* Paytable */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
          <div className="rounded-lg bg-[#09090B] border border-white/10 px-3 py-2 flex justify-between">
            <span className="text-[#F5D061]">7 · 7 · 7</span>
            <span className="text-[#F5F2EB]">25x</span>
          </div>
          <div className="rounded-lg bg-[#09090B] border border-white/10 px-3 py-2 flex justify-between">
            <span className="text-[#D6D0C4]">3x CROWN</span>
            <span className="text-[#F5F2EB]">12x</span>
          </div>
          <div className="rounded-lg bg-[#09090B] border border-white/10 px-3 py-2 flex justify-between">
            <span className="text-[#D6D0C4]">3x DIAMOND</span>
            <span className="text-[#F5F2EB]">8x</span>
          </div>
          <div className="rounded-lg bg-[#09090B] border border-white/10 px-3 py-2 flex justify-between">
            <span className="text-[#D6D0C4]">3x BAR/BELL</span>
            <span className="text-[#F5F2EB]">5x</span>
          </div>
          <div className="rounded-lg bg-[#09090B] border border-white/10 px-3 py-2 flex justify-between">
            <span className="text-[#D6D0C4]">Any Two 7s</span>
            <span className="text-[#F5F2EB]">2.5x</span>
          </div>
          <div className="rounded-lg bg-[#09090B] border border-white/10 px-3 py-2 flex justify-between">
            <span className="text-[#D6D0C4]">2x Crown/Dia</span>
            <span className="text-[#F5F2EB]">1.5x</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl bg-[#121218] border border-white/10 p-6 flex flex-col justify-between gap-5">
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
          disabled={spinning}
          actionLabel={spinning ? t(lang, 'rolling') : lang === 'hi' ? 'स्पिन करें (Spin 777)' : 'Spin 777 Reels'}
          onSubmit={handleSpin}
          clientSeed={clientSeed}
          onClientSeedChange={setClientSeed}
        />
      </div>
    </div>
  );
};
