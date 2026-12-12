import React, { useEffect, useState } from 'react';
import { Lock, LogOut, Download, Users, ArrowDownToLine, ArrowUpFromLine, Gift, History, Shield } from 'lucide-react';
import type { AdminDashboardData, Language } from '../types';
import { t } from '../i18n';

interface AdminDashboardProps {
  lang: Language;
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ lang, adminToken, onAdminTokenChange }) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [tab, setTab] = useState<'users' | 'deposits' | 'withdrawals' | 'bonus' | 'games' | 'transactions' | 'controls'>('deposits');
  const [searchQuery, setSearchQuery] = useState('');
  const [bonusUserId, setBonusUserId] = useState('');
  const [bonusAmount, setBonusAmount] = useState('200');
  const [bonusNote, setBonusNote] = useState('Promotional demo bonus');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});

  const fetchStatus = async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/admin/status');
      const d = await res.json();
      setConfigured(Boolean(d.configured));
    } finally {
      setStatusLoading(false);
    }
  };

  const fetchDashboard = async (tok: string) => {
    const res = await fetch('/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${tok}` },
    });
    if (res.status === 401) {
      onAdminTokenChange(null);
      return;
    }
    const d = await res.json();
    if (res.ok) {
      setData(d);
      setSettingsForm(d.settings || {});
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  useEffect(() => {
    if (adminToken) {
      fetchDashboard(adminToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Setup failed');
      setPasscode('');
      setConfirmPasscode('');
      setConfigured(true);
      onAdminTokenChange(d.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Login failed');
      setPasscode('');
      onAdminTokenChange(d.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    onAdminTokenChange(null);
    setData(null);
  };

  const reviewDeposit = async (id: string, action: 'approve' | 'reject') => {
    if (!adminToken) return;
    setActionMsg(null);
    const res = await fetch(`/api/admin/deposits/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action }),
    });
    const d = await res.json();
    setActionMsg(res.ok ? `Deposit ${id} ${action}d.` : d.error);
    await fetchDashboard(adminToken);
  };

  const reviewWithdrawal = async (id: string, action: 'approve' | 'reject') => {
    if (!adminToken) return;
    setActionMsg(null);
    const res = await fetch(`/api/admin/withdrawals/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ action }),
    });
    const d = await res.json();
    setActionMsg(res.ok ? `Withdrawal ${id} ${action}d.` : d.error);
    await fetchDashboard(adminToken);
  };

  const toggleUserFreeze = async (id: string, currentStatus: string) => {
    if (!adminToken) return;
    const nextStatus = currentStatus === 'active' ? 'frozen' : 'active';
    await fetch(`/api/admin/users/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: nextStatus }),
    });
    setActionMsg(`User ${id} updated to ${nextStatus}.`);
    await fetchDashboard(adminToken);
  };

  const grantBonus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionMsg(null);
    const res = await fetch('/api/admin/bonus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        userId: bonusUserId.trim(),
        amount: Number(bonusAmount),
        note: bonusNote.trim(),
      }),
    });
    const d = await res.json();
    setActionMsg(res.ok ? `Granted ₹${bonusAmount} demo bonus to ${bonusUserId}.` : d.error);
    if (res.ok) {
      setBonusUserId('');
      await fetchDashboard(adminToken);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify(settingsForm),
    });
    setActionMsg(res.ok ? 'Responsible gaming & UPI settings saved.' : 'Failed to save settings');
    await fetchDashboard(adminToken);
  };

  const exportTransactionsCsv = () => {
    if (!data) return;
    const header = 'ID,UserID,Type,Amount,BalanceAfter,Reference,Note,CreatedAt';
    const rows = data.transactions.map((tx) =>
      [tx.id, tx.user_id, tx.type, tx.amount, tx.balance_after, tx.reference_id, `"${tx.note.replace(/"/g, '""')}"`, tx.created_at].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guptaji777-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (statusLoading) {
    return <div className="p-8 text-center text-xs text-[#A39E93]">Checking admin console status...</div>;
  }

  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto rounded-2xl bg-[#121218] border border-[#D4AF37]/25 p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#F5D061]">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#F5F2EB]">
              {configured ? t(lang, 'adminTitle') : 'First-Run Admin Setup'}
            </h2>
            <p className="text-xs text-[#A39E93]">
              {configured
                ? 'Enter your server-verified admin passcode to open the console.'
                : 'Claim the initial Admin Console passcode (stored securely with scrypt hashing on the server).'}
            </p>
          </div>
        </div>

        {authError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-300">
            {authError}
          </div>
        )}

        <form onSubmit={configured ? handleLogin : handleBootstrap} className="space-y-4">
          <div>
            <label className="block text-xs text-[#D6D0C4] mb-1.5">
              {configured ? 'Admin Passcode' : 'Choose Admin Passcode (min 6 chars)'}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="w-full rounded-xl bg-[#09090B] border border-white/15 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] text-sm text-[#F5F2EB] focus:outline-none"
            />
          </div>

          {!configured && (
            <div>
              <label className="block text-xs text-[#D6D0C4] mb-1.5">Confirm Passcode</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                className="w-full rounded-xl bg-[#09090B] border border-white/15 focus:border-[#D4AF37]/60 px-3.5 min-h-[48px] text-sm text-[#F5F2EB] focus:outline-none"
              />
            </div>
          )}

          <button type="submit" disabled={authBusy} className="w-full min-h-[48px] rounded-xl gold-button font-semibold text-sm">
            {authBusy ? '...' : configured ? 'Unlock Admin Console' : 'Claim & Enter Admin Console'}
          </button>
        </form>
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-center text-xs text-[#A39E93]">Loading admin records...</div>;
  }

  const filteredUsers = data.users.filter(
    (u) =>
      u.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.mobile.includes(searchQuery) ||
      u.displayName.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'adminTitle')}</h2>
          <p className="text-xs text-[#A39E93] mt-0.5">{t(lang, 'adminSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-[44px] px-4 rounded-xl border border-white/15 text-xs font-medium text-[#D6D0C4] hover:bg-white/5 flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Lock Console</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-5">
          <div className="text-xs text-[#A39E93]">Registered Players</div>
          <div className="font-mono text-2xl font-bold text-[#F5F2EB] tabular-nums mt-1">{data.metrics.totalUsers}</div>
        </div>
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-5">
          <div className="text-xs text-[#A39E93]">Virtual Coins Held</div>
          <div className="font-mono text-2xl font-bold text-[#F5D061] tabular-nums mt-1">
            ₹{data.metrics.totalBalance.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-5">
          <div className="text-xs text-[#A39E93]">Pending Deposits / Withdrawals</div>
          <div className="font-mono text-2xl font-bold text-[#F5F2EB] tabular-nums mt-1">
            {data.metrics.pendingDeposits} / {data.metrics.pendingWithdrawals}
          </div>
        </div>
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-5">
          <div className="text-xs text-[#A39E93]">Rounds · Wagered</div>
          <div className="font-mono text-2xl font-bold text-[#F5F2EB] tabular-nums mt-1">
            {data.metrics.totalRounds} · ₹{data.metrics.totalWagered.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Console Sub-Nav */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-xl bg-[#121218] border border-white/10">
        {[
          { id: 'deposits', label: `Deposits (${data.metrics.pendingDeposits})`, icon: ArrowDownToLine },
          { id: 'withdrawals', label: `Withdrawals (${data.metrics.pendingWithdrawals})`, icon: ArrowUpFromLine },
          { id: 'users', label: 'Users', icon: Users },
          { id: 'bonus', label: 'Bonuses', icon: Gift },
          { id: 'games', label: 'Game History', icon: History },
          { id: 'transactions', label: 'Reports', icon: Download },
          { id: 'controls', label: 'Responsible Play', icon: Shield },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`min-h-[42px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
                tab === item.id ? 'gold-button' : 'text-[#A39E93] hover:text-[#F5F2EB]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {actionMsg && (
        <div className="rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 px-4 py-3 text-xs text-[#F5D061]">
          {actionMsg}
        </div>
      )}

      {/* Deposits Tab */}
      {tab === 'deposits' && (
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#8A8479]">
                <th className="py-2.5 pr-4">Request ID</th>
                <th className="py-2.5 pr-4">Player</th>
                <th className="py-2.5 pr-4">UTR Reference</th>
                <th className="py-2.5 pr-4 text-right">Amount</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.deposits.map((d) => (
                <tr key={d.id}>
                  <td className="py-3 pr-4 font-mono">{d.id}</td>
                  <td className="py-3 pr-4">
                    <div>{d.user_id}</div>
                    <div className="text-[#8A8479]">{d.mobile}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-[#F5D061]">{d.utr_ref}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">₹{d.amount}</td>
                  <td className="py-3 pr-4 font-mono uppercase">{d.status}</td>
                  <td className="py-3 text-right">
                    {d.status === 'pending' ? (
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => reviewDeposit(d.id, 'approve')}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewDeposit(d.id, 'reject')}
                          className="min-h-[36px] px-3 rounded-lg bg-red-500/20 text-red-300 border border-red-500/30 font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-[#8A8479]">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Withdrawals Tab */}
      {tab === 'withdrawals' && (
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#8A8479]">
                <th className="py-2.5 pr-4">Request ID</th>
                <th className="py-2.5 pr-4">Player</th>
                <th className="py-2.5 pr-4">UPI ID</th>
                <th className="py-2.5 pr-4 text-right">Amount</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.withdrawals.map((w) => (
                <tr key={w.id}>
                  <td className="py-3 pr-4 font-mono">{w.id}</td>
                  <td className="py-3 pr-4">
                    <div>{w.user_id}</div>
                    <div className="text-[#8A8479]">{w.mobile}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-[#F5D061]">{w.upi_id}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">₹{w.amount}</td>
                  <td className="py-3 pr-4 font-mono uppercase">{w.status}</td>
                  <td className="py-3 text-right">
                    {w.status === 'pending' ? (
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => reviewWithdrawal(w.id, 'approve')}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewWithdrawal(w.id, 'reject')}
                          className="min-h-[36px] px-3 rounded-lg bg-red-500/20 text-red-300 border border-red-500/30 font-semibold"
                        >
                          Reject & Refund
                        </button>
                      </div>
                    ) : (
                      <span className="text-[#8A8479]">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by User ID, mobile, or name..."
            className="w-full max-w-sm rounded-xl bg-[#09090B] border border-white/10 px-3.5 min-h-[44px] text-xs text-[#F5F2EB]"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#8A8479]">
                  <th className="py-2.5 pr-4">Player ID</th>
                  <th className="py-2.5 pr-4">Name · Mobile</th>
                  <th className="py-2.5 pr-4 text-right">Demo Balance</th>
                  <th className="py-2.5 pr-4 text-right">Daily Spent / Limit</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-mono text-[#F5D061]">{u.id}</td>
                    <td className="py-3 pr-4">
                      <div>{u.displayName}</div>
                      <div className="text-[#8A8479]">+91 {u.mobile}</div>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">₹{u.balance}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      ₹{u.dailySpent} / ₹{u.dailyBetLimit}
                    </td>
                    <td className="py-3 pr-4 font-mono uppercase">{u.status}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleUserFreeze(u.id, u.status)}
                        className="min-h-[36px] px-3 rounded-lg border border-white/15 hover:bg-white/5 font-medium"
                      >
                        {u.status === 'active' ? 'Freeze' : 'Unfreeze'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bonus Tab */}
      {tab === 'bonus' && (
        <form onSubmit={grantBonus} className="max-w-lg rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#F5F2EB]">Grant Demo Bonus Credits</h3>
          <div>
            <label className="block text-xs text-[#A39E93] mb-1">Player User ID (e.g. GJ777-10001...)</label>
            <input
              type="text"
              required
              value={bonusUserId}
              onChange={(e) => setBonusUserId(e.target.value)}
              placeholder="GJ777-..."
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3.5 min-h-[44px] font-mono text-xs text-[#F5F2EB]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#A39E93] mb-1">Bonus Amount (₹10 – ₹50,000)</label>
            <input
              type="number"
              min={10}
              max={50000}
              required
              value={bonusAmount}
              onChange={(e) => setBonusAmount(e.target.value)}
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3.5 min-h-[44px] font-mono text-xs text-[#F5F2EB]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#A39E93] mb-1">Ledger Note</label>
            <input
              type="text"
              maxLength={120}
              value={bonusNote}
              onChange={(e) => setBonusNote(e.target.value)}
              className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3.5 min-h-[44px] text-xs text-[#F5F2EB]"
            />
          </div>
          <button type="submit" className="w-full min-h-[48px] rounded-xl gold-button font-semibold text-sm">
            Credit Demo Bonus
          </button>
        </form>
      )}

      {/* Game History Tab */}
      {tab === 'games' && (
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#8A8479]">
                <th className="py-2.5 pr-4">Round</th>
                <th className="py-2.5 pr-4">Player</th>
                <th className="py-2.5 pr-4">Game</th>
                <th className="py-2.5 pr-4">Outcome</th>
                <th className="py-2.5 pr-4 text-right">Bet</th>
                <th className="py-2.5 pr-4 text-right">Payout</th>
                <th className="py-2.5">Seed Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.rounds.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4 font-mono">{r.id}</td>
                  <td className="py-2.5 pr-4 font-mono">{r.user_id}</td>
                  <td className="py-2.5 pr-4 font-mono uppercase">{r.game_type}</td>
                  <td className="py-2.5 pr-4">{r.outcome}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">₹{r.bet_amount}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-400">₹{r.payout}</td>
                  <td className="py-2.5 font-mono text-[#8A8479]">{r.server_seed_hash.slice(0, 14)}...</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Transactions Report Tab */}
      {tab === 'transactions' && (
        <div className="rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-[#F5F2EB]">Transaction Ledger Report</h3>
            <button
              type="button"
              onClick={exportTransactionsCsv}
              className="min-h-[42px] px-4 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F5D061] text-xs font-semibold flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#8A8479]">
                  <th className="py-2.5 pr-4">Tx ID</th>
                  <th className="py-2.5 pr-4">Player</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Note</th>
                  <th className="py-2.5 pr-4 text-right">Amount</th>
                  <th className="py-2.5 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-4 font-mono">{tx.id}</td>
                    <td className="py-2.5 pr-4 font-mono">{tx.user_id}</td>
                    <td className="py-2.5 pr-4 font-mono">{tx.type}</td>
                    <td className="py-2.5 pr-4 text-[#A39E93]">{tx.note}</td>
                    <td className={`py-2.5 pr-4 text-right font-mono tabular-nums ${tx.amount >= 0 ? 'text-emerald-400' : 'text-[#D6D0C4]'}`}>
                      {tx.amount >= 0 ? `+₹${tx.amount}` : `-₹${Math.abs(tx.amount)}`}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">₹{tx.balance_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Responsible Gaming & UPI Controls Tab */}
      {tab === 'controls' && (
        <form onSubmit={saveSettings} className="max-w-xl rounded-2xl bg-[#121218] border border-white/10 p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#F5F2EB]">Global Responsible Play & Demo UPI Settings</h3>
          {[
            { key: 'upi_id', label: 'Demo UPI ID' },
            { key: 'upi_name', label: 'UPI Merchant Display Name' },
            { key: 'min_deposit', label: 'Minimum Demo Deposit (₹)' },
            { key: 'min_withdrawal', label: 'Minimum Demo Withdrawal (₹)' },
            { key: 'welcome_bonus', label: 'New Player Welcome Bonus (₹)' },
            { key: 'default_daily_limit', label: 'Default Daily Wager Limit (₹)' },
            { key: 'responsible_notice', label: 'Responsible Gaming Banner Text' },
          ].map((f) => (
            <div key={f.key}>
              <label className="block text-xs text-[#A39E93] mb-1">{f.label}</label>
              <input
                type="text"
                value={settingsForm[f.key] || ''}
                onChange={(e) => setSettingsForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="w-full rounded-xl bg-[#09090B] border border-white/10 px-3.5 min-h-[44px] text-xs text-[#F5F2EB]"
              />
            </div>
          ))}
          <button type="submit" className="min-h-[48px] px-6 rounded-xl gold-button font-semibold text-sm">
            Save Platform Settings
          </button>
        </form>
      )}
    </div>
  );
};
