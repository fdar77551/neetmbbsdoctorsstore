import React, { useState } from 'react';
import { Check, Copy, Database, Terminal, X } from 'lucide-react';
import { copySqlToClipboard } from '../lib/d1SqlHelper';

export interface AdminD1SqlModalState {
  title: string;
  subtitle?: string;
  sql: string;
  countLabel?: string;
  dangerNote?: string;
}

interface AdminD1SqlModalProps {
  state: AdminD1SqlModalState | null;
  onClose: () => void;
}

export const AdminD1SqlModal: React.FC<AdminD1SqlModalProps> = ({ state, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!state) return null;

  const handleCopy = async () => {
    const ok = await copySqlToClipboard(state.sql);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={state.title}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 bg-slate-900 text-white">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4 text-blue-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">{state.title}</h3>
              {state.subtitle && (
                <p className="text-[11px] text-slate-300 mt-0.5 break-words">{state.subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            aria-label="Close SQL modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {state.countLabel && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold">
              <Terminal className="w-3.5 h-3.5" />
              <span>{state.countLabel}</span>
            </div>
          )}

          <div className="relative">
            <pre className="w-full max-h-64 overflow-auto rounded-xl bg-slate-950 text-emerald-300 text-xs font-mono p-3.5 leading-relaxed border border-slate-800 whitespace-pre-wrap break-all">
              {state.sql}
            </pre>
          </div>

          {state.dangerNote && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
              {state.dangerNote}
            </p>
          )}

          <p className="text-[11px] text-slate-500">
            Paste this SQL in <span className="font-semibold text-slate-700">Cloudflare Dashboard → D1 SQL Database → Console</span> to run it directly on your live database.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy SQL'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
