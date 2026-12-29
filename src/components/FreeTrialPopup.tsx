import React, { useEffect, useState } from 'react';
import {
  X,
  ArrowRight,
  Clock,
  HelpCircle,
  Trophy,
  Sparkles,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  Award
} from 'lucide-react';
import { FreeTrialConfig, MockTest } from '../types';
import { DEFAULT_FREE_TRIAL_BANNER } from '../lib/freeTrialData';
import { resolveImageUrl } from '../lib/storage';

interface FreeTrialPopupProps {
  isOpen: boolean;
  config: FreeTrialConfig;
  test: MockTest | null;
  onClose: () => void;
  onStartTrial: (test: MockTest) => Promise<void> | void;
  isStarting?: boolean;
  errorMessage?: string | null;
  isPreview?: boolean;
}

export const FreeTrialPopup: React.FC<FreeTrialPopupProps> = ({
  isOpen,
  config,
  test,
  onClose,
  onStartTrial,
  isStarting = false,
  errorMessage = null,
  isPreview = false
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [config.bannerImageUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !test) return null;

  const durationMins = config.durationOverrideMinutes
    ? Number(config.durationOverrideMinutes)
    : Number(test.durationMinutes || 180);
  const totalQuestions = Number(test.questionsCount || test.totalQuestions || 0);
  const maxMarks = Number(test.maxMarks || test.totalMarks || (totalQuestions > 0 ? totalQuestions * (test.correctMarks || 4) : 720));
  const subjectsLabel = Array.isArray(test.subjects) && test.subjects.length > 0
    ? test.subjects.join(' · ')
    : test.subject || 'Physics · Chemistry · Biology';
  const difficulty = test.difficulty || 'NEET Standard';
  const rawBanner = config.bannerImageUrl?.trim() || '';
  const resolvedBanner = !rawBanner || rawBanner.startsWith('/src/')
    ? DEFAULT_FREE_TRIAL_BANNER
    : rawBanner.startsWith('data:') || rawBanner.startsWith('blob:')
      ? rawBanner
      : rawBanner.startsWith('http://') || rawBanner.startsWith('https://') || rawBanner.startsWith('/')
        ? resolveImageUrl(rawBanner)
        : DEFAULT_FREE_TRIAL_BANNER;
  const objectPos = config.bannerObjectPosition?.trim() || '50% 50%';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200 motion-reduce:animate-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="free-trial-popup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isStarting) onClose();
      }}
    >
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-indigo-200/80 animate-in zoom-in-95 duration-200 motion-reduce:animate-none">
        {/* Top-Right Close Button (Always visible, ≥44px touch target) */}
        <button
          type="button"
          id="free-trial-close-btn"
          onClick={onClose}
          disabled={isStarting}
          aria-label="Close free trial popup"
          className="absolute top-3 right-3 z-20 w-11 h-11 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white border border-white/30 flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Top Colorful 3D Artwork Header */}
        <div className="relative aspect-[16/9] sm:aspect-[16/8.2] w-full overflow-hidden bg-gradient-to-br from-blue-700 via-indigo-700 to-purple-800">
          {!imgFailed && resolvedBanner ? (
            <img
              src={resolvedBanner}
              alt={test.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              style={{ objectPosition: objectPos }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-600 via-violet-600 to-orange-500 p-6">
              <div className="text-center text-white space-y-1">
                <Trophy className="w-12 h-12 mx-auto text-yellow-300 drop-shadow" />
                <p className="text-sm font-bold tracking-wide">NEET CBT Examination Experience</p>
              </div>
            </div>
          )}

          {/* Contrast scrim for crisp legibility over artwork */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-indigo-950/40 to-transparent" />

          {/* Preview label when opened from Admin Panel */}
          {isPreview && (
            <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-black shadow">
              Admin Preview Mode
            </div>
          )}

          {/* Bottom-left title overlay on artwork */}
          <div className="absolute bottom-3 left-4 right-4 text-white space-y-1">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300 tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{config.badgeLabel || 'FREE ACCESS'}</span>
              <span aria-hidden="true" className="text-white/50">·</span>
              <span className="text-emerald-300">No Payment Required</span>
            </div>
            <h2
              id="free-trial-popup-title"
              className="text-xl sm:text-2xl font-black leading-tight text-balance font-['Outfit',sans-serif] drop-shadow"
            >
              {config.promoTitle || 'FREE NEET TRIAL TEST'}
            </h2>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 space-y-4">
          {/* Selected Test Headline */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-indigo-700">
              <span>{subjectsLabel}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-orange-600">{difficulty}</span>
              {test.testNumber ? (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-500">{test.testNumber}</span>
                </>
              ) : null}
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug font-['Outfit',sans-serif]">
              {test.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {config.promoDescription || test.shortDescription || test.description}
            </p>
          </div>

          {/* Colorful Key Exam Metrics Strip (Tabular Numerals) */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-blue-50/90 border border-blue-200/70 px-2 py-2.5">
              <HelpCircle className="w-4 h-4 text-blue-600 mx-auto mb-1" />
              <div className="text-base sm:text-lg font-black text-slate-900 tabular-nums leading-none">
                {totalQuestions > 0 ? totalQuestions : 'Full'}
              </div>
              <div className="text-[11px] font-semibold text-blue-700 mt-1">Questions</div>
            </div>

            <div className="rounded-2xl bg-purple-50/90 border border-purple-200/70 px-2 py-2.5">
              <Award className="w-4 h-4 text-purple-600 mx-auto mb-1" />
              <div className="text-base sm:text-lg font-black text-slate-900 tabular-nums leading-none">
                {maxMarks}
              </div>
              <div className="text-[11px] font-semibold text-purple-700 mt-1">Total Marks</div>
            </div>

            <div className="rounded-2xl bg-orange-50/90 border border-orange-200/70 px-2 py-2.5">
              <Clock className="w-4 h-4 text-orange-600 mx-auto mb-1" />
              <div className="text-base sm:text-lg font-black text-slate-900 tabular-nums leading-none">
                {durationMins}m
              </div>
              <div className="text-[11px] font-semibold text-orange-700 mt-1">Duration</div>
            </div>
          </div>

          {/* Authentic CBT Highlights (Unboxed clean line) */}
          <div className="flex items-center justify-center flex-wrap gap-x-2.5 gap-y-1 text-[11px] sm:text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              Live CBT Timer
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>Question Palette</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>Mark for Review</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>Instant Result</span>
          </div>

          {/* Backend Auth Error Alert */}
          {errorMessage && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 flex items-start gap-2 text-xs font-semibold text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Primary Prominent Gradient CTA */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              id="free-trial-start-btn"
              disabled={isStarting}
              onClick={() => onStartTrial(test)}
              className="w-full min-h-[52px] px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-600 via-violet-600 to-orange-500 hover:from-blue-700 hover:via-violet-700 hover:to-orange-600 active:scale-[0.99] text-white font-black text-sm sm:text-base tracking-wide shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isStarting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Starting Free CBT Exam...</span>
                </>
              ) : (
                <>
                  <span>{config.ctaText || 'START FREE TEST'}</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={isStarting}
              className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
            >
              Maybe later, continue browsing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
