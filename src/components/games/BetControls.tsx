import React from 'react';
import type { Language } from '../../types';
import { t } from '../../i18n';

interface BetControlsProps {
  lang: Language;
  amount: number;
  onAmountChange: (next: number) => void;
  balance: number;
  disabled?: boolean;
  actionLabel?: string;
  onSubmit: () => void;
  clientSeed: string;
  onClientSeedChange: (next: string) => void;
}

const CHIPS = [10, 50, 100, 500, 1000];

export const BetControls: React.FC<BetControlsProps> = ({
  lang,
  amount,
  onAmountChange,
  balance,
  disabled,
  actionLabel,
  onSubmit,
  clientSeed,
  onClientSeedChange,
}) => {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between text-xs text-[#A39E93] mb-1.5">
          <span>{t(lang, 'stakeAmount')}</span>
          <span className="font-mono tabular-nums">
            {t(lang, 'balanceLabel')}: ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={10}
            max={50000}
            step={10}
            disabled={disabled}
            value={amount}
            onChange={(e) => onAmountChange(Math.max(10, Number(e.target.value) || 10))}
            className="w-full rounded-xl bg-[#09090B] border border-white/15 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] font-mono text-base font-semibold text-[#F5F2EB] tabular-nums focus:outline-none disabled:opacity-50"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAmountChange(Math.max(10, Math.floor(amount / 2)))}
            className="min-h-[48px] px-3.5 rounded-xl bg-[#191922] border border-white/10 hover:border-[#D4AF37]/40 font-mono text-xs text-[#D6D0C4] disabled:opacity-50"
          >
            1/2
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAmountChange(Math.min(50000, Math.max(10, amount * 2)))}
            className="min-h-[48px] px-3.5 rounded-xl bg-[#191922] border border-white/10 hover:border-[#D4AF37]/40 font-mono text-xs text-[#D6D0C4] disabled:opacity-50"
          >
            2x
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={disabled}
              onClick={() => onAmountChange(chip)}
              className={`min-h-[40px] px-3.5 rounded-lg font-mono text-xs font-medium border transition-colors ${
                amount === chip
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5D061]'
                  : 'border-white/10 bg-[#181820] text-[#C7C1B5] hover:border-[#D4AF37]/35'
              } disabled:opacity-50`}
            >
              ₹{chip}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-[11px] text-[#8A8479] mb-1">
          {lang === 'hi' ? 'क्लाइंट सीड (फेयर प्ले)' : 'Client Seed (Provably Fair)'}
        </label>
        <input
          type="text"
          maxLength={40}
          disabled={disabled}
          value={clientSeed}
          onChange={(e) => onClientSeedChange(e.target.value)}
          className="w-full rounded-lg bg-[#09090B] border border-white/10 px-3 min-h-[40px] font-mono text-xs text-[#A39E93] focus:outline-none focus:border-[#D4AF37]/50"
        />
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onSubmit}
        className="w-full min-h-[50px] rounded-xl gold-button font-semibold text-sm tracking-wide transition-transform active:scale-[0.99] disabled:opacity-50"
      >
        {actionLabel || t(lang, 'placeBet')}
      </button>
    </div>
  );
};
