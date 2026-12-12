import React, { useState } from 'react';
import {
  Wallet,
  ShieldCheck,
  Volume2,
  VolumeX,
  Smartphone,
  ChevronLeft,
  Globe,
  LogOut,
  Gamepad2,
  Crown,
} from 'lucide-react';
import type { AppView, FairPlayProof, GameId, Language, UserProfile } from './types';
import { t } from './i18n';
import { setSoundMuted } from './utils/sound';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { PWAInstallModal } from './components/PWAInstallModal';
import { AuthPanel } from './components/AuthPanel';
import { WalletView } from './components/WalletView';
import { FairPlayView } from './components/FairPlayView';
import { AdminDashboard } from './components/AdminDashboard';
import { ColorPredictionGame } from './components/games/ColorPredictionGame';
import { AviatorGame } from './components/games/AviatorGame';
import { Slot777Game } from './components/games/Slot777Game';
import { Game555 } from './components/games/Game555';
import { BigSmallGame } from './components/games/BigSmallGame';

const GAME_CARDS: {
  id: GameId;
  titleKey: 'gameColorTitle' | 'gameAviatorTitle' | 'game777Title' | 'game555Title' | 'gameBigSmallTitle';
  descKey: 'gameColorDesc' | 'gameAviatorDesc' | 'game777Desc' | 'game555Desc' | 'gameBigSmallDesc';
  oddsMeta: string;
}[] = [
  {
    id: 'color',
    titleKey: 'gameColorTitle',
    descKey: 'gameColorDesc',
    oddsMeta: '2x · 4.5x · 9x',
  },
  {
    id: 'aviator',
    titleKey: 'gameAviatorTitle',
    descKey: 'gameAviatorDesc',
    oddsMeta: '1.01x – 100x',
  },
  {
    id: '777',
    titleKey: 'game777Title',
    descKey: 'game777Desc',
    oddsMeta: 'Max 25x Jackpot',
  },
  {
    id: '555',
    titleKey: 'game555Title',
    descKey: 'game555Desc',
    oddsMeta: 'Max 50x Triple 5',
  },
  {
    id: 'big_small',
    titleKey: 'gameBigSmallTitle',
    descKey: 'gameBigSmallDesc',
    oddsMeta: '1.95x · 24x',
  },
];

function GameCardArtwork({ id }: { id: GameId }) {
  if (id === 'color') {
    return (
      <div className="relative h-44 w-full bg-gradient-to-br from-[#191510] via-[#101016] to-[#09090B] flex items-center justify-center overflow-hidden border-b border-white/5">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-red-500 to-red-800 border border-red-300/40 shadow-lg" />
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-800 border border-emerald-300/40 shadow-lg" />
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-violet-500 to-violet-800 border border-violet-300/40 shadow-lg" />
        </div>
      </div>
    );
  }
  if (id === 'aviator') {
    return (
      <div className="relative h-44 w-full bg-gradient-to-br from-[#1B170D] via-[#101016] to-[#09090B] flex items-center justify-center overflow-hidden border-b border-white/5">
        <svg viewBox="0 0 240 120" className="w-56 h-28" fill="none">
          <path d="M20 98 Q115 95 205 24" stroke="#D4AF37" strokeWidth="3" strokeLinecap="round" />
          <path d="M20 98 Q115 95 205 24 L205 98 Z" fill="url(#aviGrad)" opacity="0.22" />
          <circle cx="205" cy="24" r="6" fill="#F5D061" />
          <defs>
            <linearGradient id="aviGrad" x1="0" y1="24" x2="0" y2="98" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5D061" />
              <stop offset="100%" stopColor="#09090B" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  }
  if (id === '777') {
    return (
      <div className="relative h-44 w-full bg-gradient-to-br from-[#1B160B] via-[#101016] to-[#09090B] flex items-center justify-center overflow-hidden border-b border-white/5">
        <div className="flex items-center gap-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-14 h-20 rounded-xl bg-[#09090B] border border-[#D4AF37]/45 flex items-center justify-center font-display text-4xl font-bold gold-gradient-text shadow-inner">
              7
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (id === '555') {
    return (
      <div className="relative h-44 w-full bg-gradient-to-br from-[#19150E] via-[#101016] to-[#09090B] flex items-center justify-center overflow-hidden border-b border-white/5">
        <div className="flex items-center gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-14 h-14 rounded-xl bg-[#181510] border border-[#F5D061]/60 flex items-center justify-center font-mono text-2xl font-bold text-[#F5D061]">
              5
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="relative h-44 w-full bg-gradient-to-br from-[#0F1B15] via-[#101016] to-[#09090B] flex items-center justify-center overflow-hidden border-b border-white/5">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-xl bg-[#09090B] border border-[#D4AF37]/45 flex items-center justify-center font-mono text-xl font-bold text-[#F5D061]">
          BIG
        </div>
        <div className="w-14 h-14 rounded-xl bg-[#09090B] border border-white/20 flex items-center justify-center font-mono text-base font-bold text-[#D6D0C4]">
          SML
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [muted, setMuted] = useState(false);
  const [view, setView] = useState<AppView>('lobby');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showPwaModal, setShowPwaModal] = useState(false);
  const [welcomeBanner, setWelcomeBanner] = useState(false);
  const [fairProof, setFairProof] = useState<(FairPlayProof & { gameType: string }) | null>(null);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const toggleLang = async () => {
    const next: Language = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    if (userToken) {
      fetch('/api/user/responsible-gaming', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ preferredLang: next }),
      }).catch(() => {});
    }
  };

  const handleAuthSuccess = (token: string, nextUser: UserProfile, bonusGranted: boolean) => {
    setUserToken(token);
    setUser(nextUser);
    setShowAuthModal(false);
    if (bonusGranted) {
      setWelcomeBanner(true);
      setTimeout(() => setWelcomeBanner(false), 6000);
    }
  };

  const handleSignOut = async () => {
    if (userToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userToken}` },
      }).catch(() => {});
    }
    setUserToken(null);
    setUser(null);
    setActiveGame(null);
    setView('lobby');
  };

  const openGame = (id: GameId) => {
    setActiveGame(id);
    setView('lobby');
    if (!userToken) {
      setShowAuthModal(true);
    }
  };

  const handleInspectFairPlay = (proof: FairPlayProof & { gameType: string }) => {
    setFairProof(proof);
    setActiveGame(null);
    setView('fairplay');
  };

  const navigateView = (nextView: AppView) => {
    setActiveGame(null);
    setView(nextView);
    if (nextView === 'wallet' && !userToken) {
      setShowAuthModal(true);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#09090B] text-[#F5F2EB] pb-20 md:pb-8">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-14 bg-[#09090B]/90 backdrop-blur-md border-b border-[#D4AF37]/15">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => navigateView('lobby')}
            className="font-display text-base sm:text-lg font-bold tracking-wider gold-gradient-text whitespace-nowrap shrink-0"
          >
            {t(lang, 'brand')}
          </button>

          {/* Zone 2: 4–5 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#C7C1B5]">
            <button
              type="button"
              onClick={() => navigateView('lobby')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#F5D061] ${
                view === 'lobby' ? 'text-[#F5D061] underline underline-offset-8 decoration-[#D4AF37]' : ''
              }`}
            >
              {t(lang, 'navLobby')}
            </button>
            <button
              type="button"
              onClick={() => navigateView('wallet')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#F5D061] ${
                view === 'wallet' ? 'text-[#F5D061] underline underline-offset-8 decoration-[#D4AF37]' : ''
              }`}
            >
              {t(lang, 'navWallet')}
            </button>
            <button
              type="button"
              onClick={() => navigateView('fairplay')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#F5D061] ${
                view === 'fairplay' ? 'text-[#F5D061] underline underline-offset-8 decoration-[#D4AF37]' : ''
              }`}
            >
              {t(lang, 'navFairPlay')}
            </button>
            <button
              type="button"
              onClick={() => navigateView('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#F5D061] ${
                view === 'admin' ? 'text-[#F5D061] underline underline-offset-8 decoration-[#D4AF37]' : ''
              }`}
            >
              {t(lang, 'navAdmin')}
            </button>
            <button
              type="button"
              onClick={() => setShowPwaModal(true)}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#F5D061]"
            >
              {t(lang, 'navAndroid')}
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigateView('wallet')}
                className="min-h-[40px] px-4 rounded-xl gold-button font-mono text-xs font-bold tabular-nums whitespace-nowrap shrink-0"
              >
                ₹{user.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="min-h-[40px] px-4 rounded-xl gold-button text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t(lang, 'signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {/* Workspace Utility Toolbar (Language, Audio, Player Session, Android APK) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[#A39E93]">
            {user ? (
              <>
                <span className="font-mono text-[#F5D061]">{user.id}</span>
                <span aria-hidden="true">·</span>
                <span>{user.displayName}</span>
                <span aria-hidden="true">·</span>
                <span>18+ Virtual Demo Mode</span>
              </>
            ) : (
              <span>{t(lang, 'welcomeBonusTag')} · 18+ Virtual Demo Mode</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="min-h-[38px] px-3 rounded-lg bg-[#121218] border border-white/10 hover:border-[#D4AF37]/40 text-[#D6D0C4] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{lang === 'en' ? 'हिंदी' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="min-h-[38px] px-3 rounded-lg bg-[#121218] border border-white/10 hover:border-[#D4AF37]/40 text-[#D6D0C4] flex items-center gap-1.5 whitespace-nowrap"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#A39E93]" /> : <Volume2 className="w-3.5 h-3.5 text-[#D4AF37]" />}
              <span>{muted ? t(lang, 'soundOff') : t(lang, 'soundOn')}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPwaModal(true)}
              className="md:hidden min-h-[38px] px-3 rounded-lg bg-[#121218] border border-[#D4AF37]/30 text-[#F5D061] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>APK</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[38px] px-3 rounded-lg bg-[#121218] border border-white/10 hover:border-red-500/40 text-[#D6D0C4] flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t(lang, 'signOut')}</span>
              </button>
            )}
          </div>
        </div>

        {welcomeBanner && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-3 text-xs text-emerald-300 flex items-center justify-between gap-4">
            <span>
              {lang === 'hi'
                ? `बधाई हो! आपका नया प्लेयर ID ${user?.id} बन गया है और ₹200 डेमो वेलकम बोनस जुड़ गया है।`
                : `Welcome to Gupta Ji Game 777! Player ID ${user?.id} created with ₹200 Demo Welcome Bonus.`}
            </span>
          </div>
        )}

        {/* Active Views */}
        {view === 'lobby' && !activeGame && (
          <div className="space-y-8">
            {/* Hero Banner */}
            <section className="relative rounded-3xl overflow-hidden border border-[#D4AF37]/25 bg-gradient-to-br from-[#19150D] via-[#101016] to-[#09090B] min-h-[280px] sm:min-h-[340px] flex items-center justify-between gap-8">
              <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-4">
                <p className="text-xs font-mono tracking-wider text-[#F5D061]">
                  GUPTA JI GAME 777 <span aria-hidden="true">·</span> PROVABLY FAIR <span aria-hidden="true">·</span> VIRTUAL COINS
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#F5F2EB] leading-tight [text-wrap:balance]">
                  {t(lang, 'heroTitle')}
                </h1>
                <p className="text-sm text-[#D6D0C4] leading-relaxed max-w-xl">{t(lang, 'heroSubtitle')}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => (user ? openGame('color') : setShowAuthModal(true))}
                    className="min-h-[48px] px-6 rounded-xl gold-button font-semibold text-sm transition-transform active:scale-[0.98]"
                  >
                    {user ? t(lang, 'playNow') : `${t(lang, 'signIn')} (+₹200)`}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateView('fairplay')}
                    className="min-h-[48px] px-5 rounded-xl bg-black/50 backdrop-blur-sm border border-[#D4AF37]/35 text-sm font-medium text-[#F5F2EB] hover:border-[#D4AF37]"
                  >
                    {t(lang, 'viewFairPlay')}
                  </button>
                </div>
              </div>

              <div className="hidden lg:flex items-center justify-center pr-12 shrink-0">
                <div className="w-56 h-56 rounded-full border-2 border-[#D4AF37]/40 bg-[#09090B]/80 flex flex-col items-center justify-center shadow-2xl">
                  <Crown className="w-9 h-9 text-[#F5D061] mb-1" />
                  <span className="font-display text-5xl font-bold gold-gradient-text tracking-wider">777</span>
                  <span className="font-mono text-[11px] tracking-[0.25em] text-[#A39E93] mt-1">ROYAL CLUB</span>
                </div>
              </div>
            </section>

            {/* 5-Game Grid */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t(lang, 'selectGame')}</h2>
                  <p className="text-xs text-[#A39E93] mt-1">{t(lang, 'allGamesDesc')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {GAME_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => openGame(card.id)}
                    className="group text-left rounded-2xl bg-[#121218] border border-white/10 hover:border-[#D4AF37]/45 overflow-hidden transition-all flex flex-col"
                  >
                    <GameCardArtwork id={card.id} />

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs font-mono text-[#D4AF37]">
                          <span>{card.oddsMeta}</span>
                          <span>HMAC-SHA256</span>
                        </div>
                        <h3 className="font-display text-xl font-bold text-[#F5F2EB] mt-1">{t(lang, card.titleKey)}</h3>
                        <p className="text-xs text-[#A39E93] mt-1.5 leading-relaxed">{t(lang, card.descKey)}</p>
                      </div>
                      <div className="text-xs font-semibold text-[#F5D061] group-hover:translate-x-0.5 transition-transform">
                        {t(lang, 'openTable')} →
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Active Game View */}
        {view === 'lobby' && activeGame && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#121218] border border-white/10 hover:border-[#D4AF37]/40 text-xs font-semibold text-[#F5F2EB] flex items-center gap-2"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{t(lang, 'backToLobby')}</span>
              </button>

              {/* Quick Table Switcher */}
              <div className="flex flex-wrap gap-1.5">
                {GAME_CARDS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setActiveGame(g.id)}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-medium whitespace-nowrap ${
                      activeGame === g.id
                        ? 'gold-button font-semibold'
                        : 'bg-[#121218] border border-white/10 text-[#C7C1B5] hover:border-[#D4AF37]/30'
                    }`}
                  >
                    {t(lang, g.titleKey)}
                  </button>
                ))}
              </div>
            </div>

            {!user || !userToken ? (
              <AuthPanel lang={lang} onSuccess={handleAuthSuccess} onCancel={() => setActiveGame(null)} />
            ) : (
              <>
                {activeGame === 'color' && (
                  <ColorPredictionGame
                    lang={lang}
                    token={userToken}
                    user={user}
                    onUserUpdate={setUser}
                    onInspectFairPlay={handleInspectFairPlay}
                  />
                )}
                {activeGame === 'aviator' && (
                  <AviatorGame
                    lang={lang}
                    token={userToken}
                    user={user}
                    onUserUpdate={setUser}
                    onInspectFairPlay={handleInspectFairPlay}
                  />
                )}
                {activeGame === '777' && (
                  <Slot777Game
                    lang={lang}
                    token={userToken}
                    user={user}
                    onUserUpdate={setUser}
                    onInspectFairPlay={handleInspectFairPlay}
                  />
                )}
                {activeGame === '555' && (
                  <Game555
                    lang={lang}
                    token={userToken}
                    user={user}
                    onUserUpdate={setUser}
                    onInspectFairPlay={handleInspectFairPlay}
                  />
                )}
                {activeGame === 'big_small' && (
                  <BigSmallGame
                    lang={lang}
                    token={userToken}
                    user={user}
                    onUserUpdate={setUser}
                    onInspectFairPlay={handleInspectFairPlay}
                  />
                )}
              </>
            )}
          </div>
        )}

        {/* Wallet View */}
        {view === 'wallet' && (
          user && userToken ? (
            <WalletView
              lang={lang}
              token={userToken}
              user={user}
              onBalanceSync={(bal) => setUser((prev) => (prev ? { ...prev, balance: bal } : prev))}
            />
          ) : (
            <AuthPanel lang={lang} onSuccess={handleAuthSuccess} />
          )
        )}

        {/* Fair Play View */}
        {view === 'fairplay' && (
          <FairPlayView
            lang={lang}
            token={userToken}
            user={user}
            initialProof={fairProof}
            onUserUpdate={setUser}
          />
        )}

        {/* Admin Web Console View */}
        {view === 'admin' && (
          <AdminDashboard lang={lang} adminToken={adminToken} onAdminTokenChange={setAdminToken} />
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-10 pb-4 text-xs text-[#78716C] flex flex-wrap items-center justify-between gap-4 border-t border-white/5 mt-12">
        <span>Gupta Ji Game 777 · Virtual Demo Credits Only · 18+ Responsible Play</span>
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => navigateView('fairplay')} className="hover:text-[#D4AF37]">
            {t(lang, 'navFairPlay')}
          </button>
          <button type="button" onClick={() => setShowPwaModal(true)} className="hover:text-[#D4AF37]">
            {t(lang, 'navAndroid')}
          </button>
          <button type="button" onClick={() => navigateView('admin')} className="hover:text-[#D4AF37]">
            {t(lang, 'navAdmin')}
          </button>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb-Zone Navigation) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#09090B]/95 backdrop-blur-md border-t border-[#D4AF37]/20 grid grid-cols-4 items-center">
        {[
          { id: 'lobby', label: t(lang, 'navLobby'), icon: Gamepad2 },
          { id: 'wallet', label: t(lang, 'navWallet'), icon: Wallet },
          { id: 'fairplay', label: t(lang, 'navFairPlay'), icon: ShieldCheck },
          { id: 'admin', label: t(lang, 'navAdmin'), icon: Crown },
        ].map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateView(item.id as AppView)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#F5D061]' : 'text-[#A39E93]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sign-In Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <AuthPanel
            lang={lang}
            onSuccess={handleAuthSuccess}
            onCancel={() => setShowAuthModal(false)}
          />
        </div>
      )}

      {/* Android APK / PWA Install Modal */}
      <PWAInstallModal
        open={showPwaModal}
        onClose={() => setShowPwaModal(false)}
        lang={lang}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstall={install}
      />

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-16 md:bottom-4 left-4 z-50 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[#09090B] shadow-lg">
          Offline Mode — Reconnect to settle rounds
        </div>
      )}
    </div>
  );
}
