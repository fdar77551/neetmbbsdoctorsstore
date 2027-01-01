import React, { useState, useEffect } from 'react';
import { Headphones, ArrowLeft, Mail, Phone, MessageCircle, Send, CheckCircle2 } from 'lucide-react';
import { addSupportMessage, getStoredStoreConfig } from '../lib/storage';
import type { StoreConfig, SupportMessage, UserProfile } from '../types';

interface ContactSupportViewProps {
  userProfile?: UserProfile | null;
  onNavigateLink: (href: string) => void;
}

export const ContactSupportView: React.FC<ContactSupportViewProps> = ({
  userProfile,
  onNavigateLink
}) => {
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(getStoredStoreConfig());
  const [name, setName] = useState(userProfile?.displayName || '');
  const [email, setEmail] = useState(userProfile?.email || '');
  const [phone, setPhone] = useState(userProfile?.phoneNumber || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    setStoreConfig(getStoredStoreConfig());
    const handleUpdate = () => setStoreConfig(getStoredStoreConfig());
    window.addEventListener('neetmbbs_store_config_updated', handleUpdate);
    return () => window.removeEventListener('neetmbbs_store_config_updated', handleUpdate);
  }, []);

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateLink(href);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setIsSubmitting(true);

    const newMsg: SupportMessage = {
      id: `MSG-${Math.floor(1000 + Math.random() * 9000)}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || undefined,
      subject: subject.trim() || 'General Inquiry',
      message: message.trim(),
      createdAt: new Date().toISOString(),
      status: 'unread'
    };
    addSupportMessage(newMsg);

    setIsSubmitting(false);
    setSent(true);
    setSubject('');
    setMessage('');
  };

  const emails = (storeConfig.supportEmails || []).filter(Boolean);
  const phones = (storeConfig.supportPhones || []).filter(Boolean);
  const whatsappNumber = storeConfig.whatsappNumber || '';
  const telegramHref = storeConfig.telegramLink || 'https://t.me/neetmbbsdoctors';

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
      <div className="flex items-center gap-2">
        <a
          href="/"
          onClick={(e) => handleLink(e, '/')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Home
        </a>
      </div>

      <header className="bg-gradient-to-r from-blue-700 to-blue-600 text-white rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-1.5">
          <Headphones className="w-5 h-5 text-blue-100" />
          <h1 className="text-xl sm:text-2xl font-black font-['Outfit',sans-serif]">
            Contact &amp; Support
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-2xl">
          Need help with NEET CBT mock tests, PDF downloads, printed book orders, payments, or your account? Reach our support team directly below.
        </p>
      </header>

      <div className="grid md:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">Direct Support Channels</h2>
          <div className="space-y-2.5 text-xs">
            {emails.map((em, idx) => (
              <a
                key={idx}
                href={`mailto:${em}`}
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 transition-colors font-semibold text-slate-800"
              >
                <Mail className="w-4 h-4 text-blue-700 shrink-0" />
                <span>{em}</span>
              </a>
            ))}
            {phones.map((ph, idx) => (
              <a
                key={idx}
                href={`tel:${ph.replace(/[^0-9+]/g, '')}`}
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 transition-colors font-semibold text-slate-800"
              >
                <Phone className="w-4 h-4 text-blue-700 shrink-0" />
                <span>{ph}</span>
              </a>
            ))}
            {whatsappNumber && (
              <a
                href={`https://wa.me/${whatsappNumber.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 transition-colors font-semibold text-emerald-900"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>WhatsApp Support: {whatsappNumber}</span>
              </a>
            )}
            <a
              href={telegramHref}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 p-2.5 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-50 transition-colors font-semibold text-blue-900"
            >
              <Send className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Official Telegram Channel</span>
            </a>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">Send a Support Message</h2>
          {sent ? (
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-1.5">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-slate-900">Message received</p>
              <p className="text-xs text-slate-600">Our support team will review your request and reply shortly.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Your name"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="10-digit mobile"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Subject / Order ID</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g. Mock test access or book delivery"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Message *</label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Describe your question or issue"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl transition cursor-pointer disabled:opacity-70"
              >
                {isSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};
