import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, ArrowDownToLine, ArrowUpFromLine, History, Wallet } from 'lucide-react';
import type { Language, UserProfile, WalletSummary } from '../types';
import { t } from '../i18n';

interface WalletViewProps {
  lang: Language;
  token: string;
  user: UserProfile;
  onBalanceSync: (nextBalance: number) => void;
}

export const WalletView: React.FC<WalletViewProps> = ({ lang, token, user, onBalanceSync }) => {
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'deposit' | 'withdraw' | 'history'>('deposit');
  const [depositAmount, setDepositAmount] = useState('500');
  const [utrRef, setUtrRef] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('200');
  const [playerUpi, setPlayerUpi] = useState('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadSummary = async () => {
    try {
      const res = await fetch('/api/wallet/summary', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setSummary(data);
        onBalanceSync(data.balance);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!summary) return;
    const amt = Math.max(summary.minDeposit || 200, Number(depositAmount) || 200);
    const upiUri = `upi://pay?pa=${encodeURIComponent(summary.upiId)}&pn=${encodeURIComponent(
      summary.upiName,
    )}&am=${amt}&cu=INR&tn=${encodeURIComponent(`Demo ${user.id}`)}`;
    QRCode.toString(upiUri, {
      type: 'svg',
      margin: 2,
      color: { dark: '#09090B', light: '#F5F2EB' },
    })
      .then((svg) => setQrSvg(svg))
      .catch(() => setQrSvg(''));
  }, [summary, depositAmount, user.id]);

  const handleCopyUpi = () => {
    if (!summary) return;
    navigator.clipboard.writeText(summary.upiId).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/wallet/deposit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amount: Number(depositAmount),
          utrRef: utrRef.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Deposit request failed');
      setUtrRef('');
      setMessage({
        type: 'ok',
        text:
          lang === 'hi'
            ? `डिपॉज़िट अनुरोध ${data.deposit.id} सबमिट हो गया। एडमिन मंजूरी के बाद कॉइन जुड़ेंगे।`
            : `Deposit request ${data.deposit.id} submitted. Credits will post once approved in Admin Console.`,
      });
      await loadSummary();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amount: Number(withdrawAmount),
          upiId: playerUpi.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Withdrawal failed');
      setMessage({
        type: 'ok',
        text:
          lang === 'hi'
            ? `निकासी अनुरोध ${data.withdrawalId} सबमिट हो गया।`
            : `Withdrawal request ${data.withdrawalId} submitted for admin verification.`,
      });
      await loadSummary();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Withdrawal failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoUtr = () => {
    const rand = String(Math.floor(100000000000 + Math.random() * 899999999999));
    setUtrRef(`UTR${rand}`);
  };

  if (loading && !summary) {
    return (
      <div className="rounded-2xl bg-[#121218] border border-white/10 p-8 text-center text-sm text-[#A39E93]">
        Loading wallet ledger...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Balance Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#A39E93]">{t(lang, 'walletTitle')}</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5D061] tabular-nums mt-1">
                ₹{(summary?.balance ?? user.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </h2>
            </div>
            <div className="text-right text-xs text-[#A39E93] space-y-1">
              <div className="font-mono text-[#F5F2EB]">{user.id}</div>
              <div>
                +91 {user.mobile} <span aria-hidden="true">·</span> {t(lang, 'demoCredits')}
              </div>
            </div>
          </div>
          <p className="text-xs text-[#A39E93] border-t border-white/10 pt-4">{t(lang, 'walletSubtitle')}</p>
        </div>

        <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#A39E93]">
            <Wallet className="w-4 h-4 text-[#D4AF37]" />
            <span>{t(lang, 'dailyLimitLabel')}</span>
          </div>
          <div className="font-mono text-xl font-semibold text-[#F5F2EB] tabular-nums">
            ₹{user.dailySpent.toLocaleString('en-IN')} / ₹{user.dailyBetLimit.toLocaleString('en-IN')}
          </div>
          <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
            <div
              className="h-full bg-[#D4AF37] transition-all"
              style={{ width: `${Math.min(100, (user.dailySpent / Math.max(1, user.dailyBetLimit)) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-[#121218] border border-white/10 w-fit">
        <button
          onClick={() => setActiveTab('deposit')}
          className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === 'deposit' ? 'gold-button' : 'text-[#A39E93] hover:text-[#F5F2EB]'
          }`}
        >
          <ArrowDownToLine className="w-4 h-4" />
          {t(lang, 'depositTab')}
        </button>
        <button
          onClick={() => setActiveTab('withdraw')}
          className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === 'withdraw' ? 'gold-button' : 'text-[#A39E93] hover:text-[#F5F2EB]'
          }`}
        >
          <ArrowUpFromLine className="w-4 h-4" />
          {t(lang, 'withdrawTab')}
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === 'history' ? 'gold-button' : 'text-[#A39E93] hover:text-[#F5F2EB]'
          }`}
        >
          <History className="w-4 h-4" />
          {t(lang, 'historyTab')}
        </button>
      </div>

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border ${
            message.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Deposit Tab */}
      {activeTab === 'deposit' && summary && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-[#F5F2EB]">UPI QR Code & ID</h3>
              <p className="text-xs text-[#A39E93] mt-1 leading-relaxed">{t(lang, 'upiScanNote')}</p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div
                className="w-44 h-44 rounded-xl bg-[#F5F2EB] p-2 shrink-0 flex items-center justify-center overflow-hidden"
                aria-label="Demo UPI QR Code"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
              <div className="space-y-3 w-full">
                <div>
                  <span className="text-xs text-[#A39E93]">{t(lang, 'upiIdLabel')}</span>
                  <div className="mt-1 flex items-center justify-between gap-2 rounded-xl bg-[#09090B] border border-[#D4AF37]/25 px-3.5 py-2.5">
                    <span className="font-mono text-sm text-[#F5D061] truncate">{summary.upiId}</span>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#D4AF37]/15 text-[#F5D061] text-xs font-medium flex items-center gap-1.5 shrink-0"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? t(lang, 'copied') : t(lang, 'copyUpi')}</span>
                    </button>
                  </div>
                </div>
                <div className="text-xs text-[#A39E93] space-y-1">
                  <div>
                    Merchant: <span className="text-[#F5F2EB]">{summary.upiName}</span>
                  </div>
                  <div>
                    Minimum Demo Deposit: <span className="font-mono text-[#F5D061]">₹{summary.minDeposit}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleDepositSubmit} className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#F5F2EB]">{t(lang, 'submitDeposit')}</h3>
            <div>
              <label className="block text-xs text-[#D6D0C4] mb-1.5">{t(lang, 'depositAmountLabel')}</label>
              <input
                type="number"
                min={summary.minDeposit}
                max={100000}
                required
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="w-full rounded-xl bg-[#09090B] border border-white/10 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] font-mono text-sm text-[#F5F2EB] focus:outline-none"
              />
              <div className="flex flex-wrap gap-2 mt-2">
                {[200, 500, 1000, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDepositAmount(String(amt))}
                    className="min-h-[36px] px-3 rounded-lg bg-[#191922] border border-white/10 hover:border-[#D4AF37]/40 font-mono text-xs text-[#D6D0C4]"
                  >
                    +₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs text-[#D6D0C4]">{t(lang, 'utrLabel')}</label>
                <button type="button" onClick={fillDemoUtr} className="text-xs text-[#D4AF37] hover:underline">
                  Generate Demo UTR
                </button>
              </div>
              <input
                type="text"
                required
                minLength={6}
                maxLength={24}
                value={utrRef}
                onChange={(e) => setUtrRef(e.target.value.toUpperCase())}
                placeholder={t(lang, 'utrPlaceholder')}
                className="w-full rounded-xl bg-[#09090B] border border-white/10 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] font-mono text-sm text-[#F5F2EB] placeholder:text-[#57534E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl gold-button font-semibold text-sm disabled:opacity-50"
            >
              {submitting ? '...' : t(lang, 'submitDeposit')}
            </button>
          </form>
        </div>
      )}

      {/* Withdraw Tab */}
      {activeTab === 'withdraw' && summary && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleWithdrawSubmit} className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#F5F2EB]">{t(lang, 'submitWithdraw')}</h3>
            <div>
              <label className="block text-xs text-[#D6D0C4] mb-1.5">{t(lang, 'withdrawAmountLabel')}</label>
              <input
                type="number"
                min={summary.minWithdrawal}
                max={Math.max(summary.minWithdrawal, Math.floor(summary.balance))}
                required
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="w-full rounded-xl bg-[#09090B] border border-white/10 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] font-mono text-sm text-[#F5F2EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[#D6D0C4] mb-1.5">{t(lang, 'playerUpiLabel')}</label>
              <input
                type="text"
                required
                value={playerUpi}
                onChange={(e) => setPlayerUpi(e.target.value)}
                placeholder={t(lang, 'playerUpiPlaceholder')}
                className="w-full rounded-xl bg-[#09090B] border border-white/10 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] font-mono text-sm text-[#F5F2EB] placeholder:text-[#57534E] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || summary.balance < summary.minWithdrawal}
              className="w-full min-h-[48px] rounded-xl gold-button font-semibold text-sm disabled:opacity-50"
            >
              {submitting ? '...' : t(lang, 'submitWithdraw')}
            </button>
          </form>

          <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#F5F2EB]">{t(lang, 'withdrawHistory')}</h3>
            {summary.withdrawals.length === 0 ? (
              <p className="text-xs text-[#A39E93] py-6">No demo withdrawal requests yet.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {summary.withdrawals.map((w) => (
                  <div key={w.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-mono text-[#F5F2EB]">{w.id}</div>
                      <div className="text-[#A39E93]">
                        {w.upi_id} <span aria-hidden="true">·</span> {new Date(w.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-semibold text-[#F5F2EB] tabular-nums">₹{w.amount}</div>
                      <div
                        className={
                          w.status === 'approved'
                            ? 'text-emerald-400'
                            : w.status === 'rejected'
                            ? 'text-red-400'
                            : 'text-[#F5D061]'
                        }
                      >
                        {w.status.toUpperCase()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && summary && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#F5F2EB]">{t(lang, 'depositHistory')}</h3>
            {summary.deposits.length === 0 ? (
              <p className="text-xs text-[#A39E93] py-6">No deposit requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {summary.deposits.map((d) => (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-mono text-[#F5F2EB]">{d.utr_ref}</div>
                      <div className="text-[#A39E93]">
                        {d.id} <span aria-hidden="true">·</span> {new Date(d.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-semibold text-[#F5F2EB] tabular-nums">₹{d.amount}</div>
                      <div
                        className={
                          d.status === 'approved'
                            ? 'text-emerald-400'
                            : d.status === 'rejected'
                            ? 'text-red-400'
                            : 'text-[#F5D061]'
                        }
                      >
                        {d.status.toUpperCase()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#F5F2EB]">{t(lang, 'txLedger')}</h3>
            {summary.transactions.length === 0 ? (
              <p className="text-xs text-[#A39E93] py-6">No wallet transactions recorded yet.</p>
            ) : (
              <div className="divide-y divide-white/10 max-h-[380px] overflow-y-auto pr-1">
                {summary.transactions.map((tx) => (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="text-[#F5F2EB] font-medium">{tx.note}</div>
                      <div className="text-[#A39E93] font-mono">
                        {tx.type} <span aria-hidden="true">·</span> {new Date(tx.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono font-semibold tabular-nums ${
                          tx.amount >= 0 ? 'text-emerald-400' : 'text-[#D6D0C4]'
                        }`}
                      >
                        {tx.amount >= 0 ? `+₹${tx.amount}` : `-₹${Math.abs(tx.amount)}`}
                      </div>
                      <div className="font-mono text-[#A39E93] tabular-nums">Bal: ₹{tx.balance_after}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
