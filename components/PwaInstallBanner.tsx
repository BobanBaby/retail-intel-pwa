"use client";

import React, { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "fieldintel_pwa_install_dismissed_v1";

export default function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Already running in standalone PWA mode -> never show
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    if (localStorage.getItem(DISMISS_KEY) === "true") return;

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua) && !/crios|fxios/.test(ua);
    if (isIos) {
      setShowIosHint(true);
      setDismissed(false);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== "undefined") {
      localStorage.setItem(DISMISS_KEY, "true");
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDismissed(true);
    }
    setDeferredPrompt(null);
  };

  if (dismissed || (!deferredPrompt && !showIosHint)) return null;

  return (
    <div className="max-w-xl mx-auto px-4 pt-2.5">
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-3 border border-indigo-700/50 shadow-md flex items-center justify-between gap-2.5">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
            {showIosHint && !deferredPrompt ? (
              <Share className="w-4 h-4 text-white" />
            ) : (
              <Download className="w-4 h-4 text-white" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold leading-tight">Install FieldIntel App</p>
            <p className="text-[10px] text-slate-300 leading-snug mt-0.5">
              {showIosHint && !deferredPrompt
                ? "Tap Share → Add to Home Screen for instant offline access"
                : "Works faster in low-network areas across Kerala"}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 shrink-0">
          {deferredPrompt && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="bg-blue-500 hover:bg-blue-400 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition shadow-xs"
            >
              Install
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition"
            aria-label="Dismiss install prompt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
