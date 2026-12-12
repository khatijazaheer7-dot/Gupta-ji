import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Smartphone, ArrowRight } from 'lucide-react';
import type { Language, UserProfile } from '../types';
import { t } from '../i18n';

interface AuthPanelProps {
  lang: Language;
  onSuccess: (token: string, user: UserProfile, welcomeBonusGranted: boolean) => void;
  onCancel?: () => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({ lang, onSuccess, onCancel }) => {
  const [mobile, setMobile] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [otp, setOtp] = useState('');
  const [ageVerified, setAgeVerified] = useState(true);
  const [step, setStep] = useState<'mobile' | 'otp'>('mobile');
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [isNewUser, setIsNewUser] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobile.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send OTP');
      setDemoOtp(data.demoOtp || null);
      setIsNewUser(Boolean(data.isNewUser));
      if (data.demoOtp) {
        setOtp(data.demoOtp);
      }
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: mobile.trim(),
          otp: otp.trim(),
          displayName: displayName.trim(),
          ageVerified,
          preferredLang: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed');
      onSuccess(data.token, data.user, Boolean(data.welcomeBonusGranted));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto rounded-2xl bg-[#121218] border border-[#D4AF37]/25 p-6 sm:p-8 shadow-2xl">
      <div className="flex items-center gap-3 mb-2">
        <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#F5D061]">
          <Smartphone className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-display text-xl font-bold text-[#F5F2EB]">{t(lang, 'loginTitle')}</h2>
          <p className="text-xs text-[#D4AF37]">{t(lang, 'welcomeBonusTag')}</p>
        </div>
      </div>

      <p className="text-sm text-[#A39E93] leading-relaxed mb-6">{t(lang, 'loginDesc')}</p>

      {error && (
        <div className="mb-4 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {step === 'mobile' ? (
        <form onSubmit={handleRequestOtp} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#D6D0C4] mb-1.5">{t(lang, 'mobileLabel')}</label>
            <div className="flex items-center rounded-xl bg-[#09090B] border border-white/10 focus-within:border-[#D4AF37]/60 px-3 min-h-[48px]">
              <span className="font-mono text-sm text-[#A39E93] pr-2 border-r border-white/10">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder={t(lang, 'mobilePlaceholder')}
                className="w-full bg-transparent px-3 py-2 text-sm font-mono text-[#F5F2EB] placeholder:text-[#57534E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D6D0C4] mb-1.5">{t(lang, 'nameLabel')}</label>
            <input
              type="text"
              maxLength={32}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t(lang, 'namePlaceholder')}
              className="w-full rounded-xl bg-[#09090B] border border-white/10 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] text-sm text-[#F5F2EB] placeholder:text-[#57534E] focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-3 rounded-xl bg-[#181820] border border-white/5 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={ageVerified}
              onChange={(e) => setAgeVerified(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#D4AF37] rounded"
            />
            <span className="text-xs text-[#C7C1B5] leading-relaxed">{t(lang, 'ageConfirm')}</span>
          </label>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loading || mobile.length !== 10}
              className="flex-1 min-h-[48px] rounded-xl gold-button font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity"
            >
              <span>{loading ? '...' : t(lang, 'sendOtp')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[48px] px-4 rounded-xl border border-white/15 text-xs font-medium text-[#D6D0C4] hover:bg-white/5"
              >
                {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
            )}
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[#A39E93]">
            <span>
              +91 {mobile} <span aria-hidden="true">·</span> {isNewUser ? 'New Player ID + ₹200 Bonus' : 'Existing Account'}
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('mobile');
                setOtp('');
                setDemoOtp(null);
                setError(null);
              }}
              className="text-[#D4AF37] hover:underline font-medium min-h-[32px]"
            >
              {t(lang, 'changeMobile')}
            </button>
          </div>

          {demoOtp && (
            <div className="rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#F5D061]">
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'demoOtpNotice')}</span>
              </div>
              <span className="font-mono text-base font-bold tracking-widest text-[#F5D061] tabular-nums">{demoOtp}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#D6D0C4] mb-1.5">{t(lang, 'otpLabel')}</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full rounded-xl bg-[#09090B] border border-white/10 focus:border-[#D4AF37]/60 px-4 min-h-[52px] text-center font-mono text-xl tracking-[0.4em] text-[#F5F2EB] placeholder:text-[#57534E] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading || otp.length !== 6 || (!ageVerified && isNewUser)}
            className="w-full min-h-[48px] rounded-xl gold-button font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{loading ? '...' : t(lang, 'verifyOtp')}</span>
          </button>
        </form>
      )}
    </div>
  );
};
