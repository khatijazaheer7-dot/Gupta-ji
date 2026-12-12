import React from 'react';
import { Download, Smartphone, X, CheckCircle2, FileJson } from 'lucide-react';
import type { Language } from '../types';
import { t } from '../i18n';

interface PWAInstallModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  open,
  onClose,
  lang,
  isInstallable,
  isInstalled,
  isIOS,
  onInstall,
}) => {
  if (!open) return null;

  const downloadTwaConfig = () => {
    const twaConfig = {
      packageId: 'com.guptaji.game777',
      host: window.location.host,
      name: 'Gupta Ji Game 777',
      launcherName: 'GuptaJi777',
      display: 'standalone',
      themeColor: '#09090B',
      backgroundColor: '#09090B',
      startUrl: '/',
      iconUrl: `${window.location.origin}/pwa-512x512.png`,
      maskableIconUrl: `${window.location.origin}/pwa-maskable-512x512.png`,
      orientation: 'portrait',
      buildCommand: 'npx @bubblewrap/cli init --manifest ' + window.location.origin + '/manifest.webmanifest && npx @bubblewrap/cli build',
    };
    const blob = new Blob([JSON.stringify(twaConfig, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'guptaji777-android-twa-manifest.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#121218] border border-[#D4AF37]/25 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#F5D061]">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#F5F2EB]">{t(lang, 'androidTitle')}</h3>
              <p className="text-xs text-[#A39E93]">{t(lang, 'androidSubtitle')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#A39E93] hover:text-[#F5F2EB] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm text-[#D6D0C4]">
          {isInstalled ? (
            <div className="flex items-center gap-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {lang === 'hi'
                  ? 'Gupta Ji Game 777 पहले से आपके डिवाइस पर स्टैंडअलोन ऐप के रूप में इंस्टॉल है।'
                  : 'Gupta Ji Game 777 is already installed in standalone app mode on your device.'}
              </span>
            </div>
          ) : isInstallable ? (
            <button
              onClick={async () => {
                await onInstall();
              }}
              className="w-full min-h-[48px] rounded-xl gold-button font-semibold flex items-center justify-center gap-2 transition-transform active:scale-[0.99]"
            >
              <Download className="w-4 h-4" />
              {lang === 'hi' ? 'Android / Desktop पर तुरंत इंस्टॉल करें' : 'Install App Directly on Android / Desktop'}
            </button>
          ) : isIOS ? (
            <div className="rounded-xl bg-[#191922] border border-white/10 p-4 space-y-1.5">
              <p className="font-semibold text-[#F5D061]">iOS Safari Installation</p>
              <p className="text-xs text-[#A39E93] leading-relaxed">
                1. Tap the Share icon in Safari. 2. Select &ldquo;Add to Home Screen&rdquo; to launch Gupta Ji Game 777 full-screen.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-[#191922] border border-white/10 p-4 space-y-1.5">
              <p className="font-semibold text-[#F5D061]">
                {lang === 'hi' ? 'Android Chrome इंस्टॉल निर्देश' : 'Android Chrome Direct Install'}
              </p>
              <p className="text-xs text-[#A39E93] leading-relaxed">
                {lang === 'hi'
                  ? 'Android Chrome में मेनू (⋮) खोलें और "Install app" या "Add to Home screen" चुनें।'
                  : 'Open Chrome on Android, tap the browser menu (⋮), and select "Install app" for full-screen standalone launch.'}
              </p>
            </div>
          )}

          <div className="rounded-xl bg-[#191922] border border-[#D4AF37]/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#F5F2EB]">
                {lang === 'hi' ? 'Android APK (Trusted Web Activity) पैकेजिंग' : 'Android APK (TWA / Bubblewrap) Packaging'}
              </span>
              <span className="text-xs font-mono text-[#D4AF37]">com.guptaji.game777</span>
            </div>
            <p className="text-xs text-[#A39E93] leading-relaxed">
              {lang === 'hi'
                ? 'इस वेब ऐप का स्टैंडअलोन Android APK बनाने के लिए नीचे दी गई TWA मेनिफ़ेस्ट फ़ाइल डाउनलोड करें और Bubblewrap CLI से साइन किया हुआ APK बिल्ड करें।'
                : 'To generate a signed installable Android .apk wrapping this live web app with offline service worker caching, download the pre-configured Bubblewrap TWA manifest below.'}
            </p>
            <button
              onClick={downloadTwaConfig}
              className="w-full min-h-[44px] rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#F5D061] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <FileJson className="w-4 h-4" />
              {lang === 'hi' ? 'Android APK TWA कॉन्फ़िग डाउनलोड करें' : 'Download Android APK TWA Config (.json)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
