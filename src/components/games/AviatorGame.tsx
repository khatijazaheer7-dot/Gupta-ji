import React, { useEffect, useRef, useState } from 'react';
import { Plane } from 'lucide-react';
import type { FairPlayProof, Language, UserProfile } from '../../types';
import { t } from '../../i18n';
import { BetControls } from './BetControls';
import { playClickTone, playLossTone, playWinChord } from '../../utils/sound';

interface AviatorGameProps {
  lang: Language;
  token: string;
  user: UserProfile;
  onUserUpdate: (u: UserProfile) => void;
  onInspectFairPlay: (proof: FairPlayProof & { gameType: string }) => void;
}

export const AviatorGame: React.FC<AviatorGameProps> = ({
  lang,
  token,
  user,
  onUserUpdate,
  onInspectFairPlay,
}) => {
  const [amount, setAmount] = useState(50);
  const [clientSeed, setClientSeed] = useState('aviator-gold-777');
  const [phase, setPhase] = useState<'idle' | 'flying' | 'cashed' | 'crashed'>('idle');
  const [multiplier, setMultiplier] = useState(1.0);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [committedHash, setCommittedHash] = useState<string | null>(null);
  const [resultInfo, setResultInfo] = useState<{
    text: string;
    won: boolean;
    fairPlay?: FairPlayProof;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentCrashes, setRecentCrashes] = useState<number[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const pollRef = useRef<number | null>(null);
  const activeRoundRef = useRef<string | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const stopTimers = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTimers();
  }, []);

  const drawCurve = (currentMult: number, status: 'idle' | 'flying' | 'cashed' | 'crashed') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (status === 'idle') return;

    const progress = Math.min(1, Math.log(Math.max(1, currentMult)) / Math.log(8));
    const endX = 36 + progress * (w - 90);
    const endY = h - 30 - Math.pow(progress, 0.9) * (h - 70);

    // Fill area under curve
    const grad = ctx.createLinearGradient(0, endY, 0, h);
    if (status === 'crashed') {
      grad.addColorStop(0, 'rgba(239, 68, 68, 0.25)');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else {
      grad.addColorStop(0, 'rgba(212, 175, 55, 0.28)');
      grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
    }

    ctx.beginPath();
    ctx.moveTo(24, h - 24);
    ctx.quadraticCurveTo(endX * 0.55, h - 24, endX, endY);
    ctx.lineTo(endX, h - 24);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Curve stroke
    ctx.beginPath();
    ctx.moveTo(24, h - 24);
    ctx.quadraticCurveTo(endX * 0.55, h - 24, endX, endY);
    ctx.strokeStyle = status === 'crashed' ? '#EF4444' : '#F5D061';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Aircraft marker
    ctx.beginPath();
    ctx.arc(endX, endY, 6, 0, Math.PI * 2);
    ctx.fillStyle = status === 'crashed' ? '#EF4444' : '#F5D061';
    ctx.fill();
  };

  useEffect(() => {
    drawCurve(multiplier, phase);
  }, [multiplier, phase]);

  const handleStart = async () => {
    playClickTone();
    setError(null);
    setResultInfo(null);
    stopTimers();

    try {
      const res = await fetch('/api/games/aviator/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount, clientSeed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to launch');

      onUserUpdate(data.user);
      setRoundId(data.roundId);
      activeRoundRef.current = data.roundId;
      setCommittedHash(data.serverSeedHash);
      setMultiplier(1.0);
      setPhase('flying');
      startTimeRef.current = performance.now();

      const animate = () => {
        if (phaseRef.current !== 'flying') return;
        const elapsedSec = (performance.now() - startTimeRef.current) / 1000;
        const nextMult = Math.floor(Math.exp(0.085 * elapsedSec) * 100) / 100;
        setMultiplier(Math.max(1.0, nextMult));
        rafRef.current = requestAnimationFrame(animate);
      };
      rafRef.current = requestAnimationFrame(animate);

      pollRef.current = window.setInterval(async () => {
        if (!activeRoundRef.current || phaseRef.current !== 'flying') return;
        try {
          const tickRes = await fetch('/api/games/aviator/tick', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ roundId: activeRoundRef.current }),
          });
          const tickData = await tickRes.json();
          if (tickRes.ok && tickData.crashed) {
            stopTimers();
            setMultiplier(tickData.crashPoint);
            setPhase('crashed');
            setRecentCrashes((prev) => [tickData.crashPoint, ...prev].slice(0, 10));
            setResultInfo({
              text: `Flew away at ${tickData.crashPoint.toFixed(2)}x`,
              won: false,
              fairPlay: tickData.fairPlay,
            });
            playLossTone();
          }
        } catch {
          // ignore transient network poll errors
        }
      }, 280);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start');
    }
  };

  const handleCashout = async () => {
    if (!roundId || phase !== 'flying') return;
    stopTimers();
    try {
      const res = await fetch('/api/games/aviator/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ roundId, multiplier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cashout failed');
      onUserUpdate(data.user);

      if (data.crashed) {
        setMultiplier(data.crashPoint);
        setPhase('crashed');
        setRecentCrashes((prev) => [data.crashPoint, ...prev].slice(0, 10));
        setResultInfo({
          text: `Flew away at ${data.crashPoint.toFixed(2)}x`,
          won: false,
          fairPlay: data.fairPlay,
        });
        playLossTone();
      } else {
        setMultiplier(data.cashoutMultiplier);
        setPhase('cashed');
        setRecentCrashes((prev) => [data.crashPoint, ...prev].slice(0, 10));
        setResultInfo({
          text: `Cashed out @ ${data.cashoutMultiplier.toFixed(2)}x — Won ₹${data.payout}`,
          won: true,
          fairPlay: data.fairPlay,
        });
        playWinChord();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cashout failed');
      setPhase('idle');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-2xl bg-[#121218] border border-[#D4AF37]/20 p-6 flex flex-col justify-between gap-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'gameAviatorTitle')}</h2>
            <p className="text-xs text-[#A39E93] mt-0.5">{t(lang, 'gameAviatorDesc')}</p>
          </div>
          <Plane className="w-5 h-5 text-[#D4AF37]" />
        </div>

        <div className="relative rounded-2xl bg-[#09090B] border border-white/10 overflow-hidden h-[250px] flex items-center justify-center">
          <canvas ref={canvasRef} width={640} height={250} className="w-full h-full object-cover" />
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
            <div
              className={`font-mono text-4xl sm:text-5xl font-bold tabular-nums ${
                phase === 'crashed'
                  ? 'text-red-400'
                  : phase === 'cashed'
                  ? 'text-emerald-400'
                  : 'text-[#F5D061]'
              }`}
            >
              {multiplier.toFixed(2)}x
            </div>
            {committedHash && phase === 'flying' && (
              <div className="mt-2 font-mono text-[11px] text-[#A39E93]">
                Seed Hash Locked: {committedHash.slice(0, 16)}...
              </div>
            )}
            {resultInfo && (
              <div className={`mt-2 text-xs font-semibold ${resultInfo.won ? 'text-emerald-400' : 'text-red-400'}`}>
                {resultInfo.text}
              </div>
            )}
          </div>
        </div>

        {resultInfo?.fairPlay && (
          <button
            type="button"
            onClick={() => onInspectFairPlay({ ...resultInfo.fairPlay!, gameType: 'aviator' })}
            className="text-xs text-[#D4AF37] hover:underline font-mono text-left w-fit"
          >
            Verify Round Crash Point ({resultInfo.fairPlay.serverSeedHash.slice(0, 14)}...)
          </button>
        )}

        <div className="space-y-2">
          <div className="text-xs text-[#A39E93]">{lang === 'hi' ? 'पिछले क्रैश पॉइंट्स' : 'Recent Crash Multipliers'}</div>
          <div className="flex flex-wrap gap-2">
            {recentCrashes.length === 0 ? (
              <span className="text-xs text-[#57534E]">Launch a flight to record multipliers.</span>
            ) : (
              recentCrashes.map((c, idx) => (
                <span
                  key={idx}
                  className={`font-mono text-xs px-2.5 py-1 rounded-lg border tabular-nums ${
                    c >= 2
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/10 bg-[#191922] text-[#C7C1B5]'
                  }`}
                >
                  {c.toFixed(2)}x
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl bg-[#121218] border border-white/10 p-6 flex flex-col justify-between gap-5">
        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        {phase === 'flying' ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#09090B] border border-[#D4AF37]/30 p-5 text-center space-y-1">
              <div className="text-xs text-[#A39E93]">Live Potential Cashout</div>
              <div className="font-mono text-3xl font-bold text-emerald-400 tabular-nums">
                ₹{(amount * multiplier).toFixed(2)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCashout}
              className="w-full min-h-[56px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#09090B] font-bold text-base tracking-wide transition-transform active:scale-[0.98]"
            >
              Cash Out @ {multiplier.toFixed(2)}x
            </button>
          </div>
        ) : (
          <BetControls
            lang={lang}
            amount={amount}
            onAmountChange={setAmount}
            balance={user.balance}
            actionLabel={lang === 'hi' ? 'उड़ान शुरू करें (Take Off)' : 'Take Off Flight'}
            onSubmit={handleStart}
            clientSeed={clientSeed}
            onClientSeedChange={setClientSeed}
          />
        )}

        <div className="text-[11px] text-[#8A8479] border-t border-white/10 pt-3 leading-relaxed">
          Fair Play Rules: Crash multiplier (1.00x–100.00x) is mathematically locked via HMAC-SHA256 at takeoff before flight begins. Transparent 97% RTP curve.
        </div>
      </div>
    </div>
  );
};
