import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';
import Logo from '@/components/Logo';
import type { ReactNode } from 'react';
import {
  ArrowRight, ArrowUpRight, BarChart3, Check, Download, Monitor, Moon,
  Package, Receipt, ShieldCheck, Smartphone, Sparkles, Sun, Users, WifiOff,
} from 'lucide-react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

declare global {
  interface Window {
    deferredPrompt?: InstallPromptEvent | null;
  }
}

const features = [
  { icon: BarChart3, title: 'Sales tracking', desc: 'Record every sale with payment method, customer and profit — then watch the day add up.' },
  { icon: Package, title: 'Inventory', desc: 'Real-time stock levels with low-stock alerts before you run out.' },
  { icon: Receipt, title: 'Expenses', desc: 'Every cost, categorised. Know what you actually keep.' },
  { icon: Users, title: 'Customers', desc: 'Purchase history and relationships that stay with your business.' },
];

const marqueeItems = ['Point of sale', 'Inventory', 'Expenses', 'Customers', 'Reports', 'Branches', 'Mobile money', 'Offline sync', 'Staff accounts', 'AI insights'];

const weekBars = [38, 52, 44, 66, 58, 84, 72];

const trustPoints = ['No card required', 'Works offline', 'MTN & Airtel Money ready'];

const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.6, ease: 'easeOut' as const },
};

const Eyebrow = ({ n, children }: { n: string; children: ReactNode }) => (
  <p className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.28em] text-[color:var(--lp-eyebrow)]">
    <span className="font-display italic text-[color:var(--lp-eyebrow-dim)]">{n}</span>
    <span className="h-px w-8 bg-[var(--lp-eyebrow-dim)]" />
    {children}
  </p>
);

const Index = () => {
  // Dark remains the default; the toggle only changes the landing page.
  const [light, setLight] = useState(false);

  const installApp = (device: 'desktop' | 'mobile') => {
    const prompt = window.deferredPrompt;
    if (prompt) {
      prompt.prompt();
      prompt.userChoice.then((choice) => {
        if (choice.outcome === 'accepted') window.deferredPrompt = null;
      });
      return;
    }
    if (device === 'desktop') {
      alert('To install:\n\n• Chrome/Edge: Click the install icon (⊕) in your address bar, or go to Menu (⋮) → "Install SmartBiz Manager"\n\n• If you don\'t see it, make sure you\'re using Chrome or Edge browser.');
    } else if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
      alert('To install on iPhone/iPad:\n\n1. Tap the Share button (□↑) at the bottom of Safari\n2. Scroll down and tap "Add to Home Screen"\n3. Tap "Add"');
    } else {
      alert('To install on Android:\n\n1. Tap the menu (⋮) in Chrome\n2. Tap "Add to Home Screen" or "Install App"\n3. Tap "Install"');
    }
  };

  return (
    <div className="landing min-h-screen antialiased" data-theme={light ? 'light' : 'dark'}>
      {/* Landing-only styling: scoped so nothing else in the app is affected. */}
      <style>{`
        html { scroll-behavior: smooth; }
        .landing {
          --lp-bg: #060907;
          --lp-fg: #F2F1EA;
          --lp-muted: rgba(255,255,255,0.55);
          --lp-dim: rgba(255,255,255,0.35);
          --lp-line: rgba(255,255,255,0.08);
          --lp-line-mid: rgba(255,255,255,0.15);
          --lp-panel: rgba(255,255,255,0.03);
          --lp-panel-2: rgba(255,255,255,0.05);
          --lp-card-solid: #0A0F0C;
          --lp-nav: rgba(6,9,7,0.8);
          --lp-section: rgba(255,255,255,0.015);
          --lp-grid: rgba(255,255,255,0.035);
          --lp-cta-bg: #6EE7B7;
          --lp-cta-fg: #06120C;
          --lp-cta-hover: #A7F3D0;
          --lp-accent: #6EE7B7;
          --lp-accent-soft: rgba(110,231,183,0.8);
          --lp-eyebrow: rgba(110,231,183,0.8);
          --lp-eyebrow-dim: rgba(167,243,208,0.5);
          --lp-chip-border: rgba(110,231,183,0.2);
          --lp-chip-bg: rgba(110,231,183,0.05);
          --lp-chip-fg: rgba(167,243,208,0.9);
          --lp-card-hover-border: rgba(110,231,183,0.25);
          --lp-card-hover-bg: rgba(110,231,183,0.04);
          --lp-prem-border: rgba(110,231,183,0.3);
          --lp-prem-from: rgba(110,231,183,0.08);
          --lp-band-from: rgba(52,211,153,0.08);
          --lp-band-to: rgba(252,211,77,0.05);
          --lp-grain-opacity: 0.45;
          color: var(--lp-fg);
          background: var(--lp-bg);
        }
        .landing[data-theme="light"] {
          --lp-bg: #F6F4EE;
          --lp-fg: #101813;
          --lp-muted: rgba(16,24,19,0.6);
          --lp-dim: rgba(16,24,19,0.42);
          --lp-line: rgba(16,24,19,0.1);
          --lp-line-mid: rgba(16,24,19,0.18);
          --lp-panel: rgba(16,24,19,0.03);
          --lp-panel-2: rgba(16,24,19,0.06);
          --lp-card-solid: #FDFCF8;
          --lp-nav: rgba(246,244,238,0.85);
          --lp-section: rgba(16,24,19,0.02);
          --lp-grid: rgba(16,24,19,0.06);
          --lp-cta-bg: #059669;
          --lp-cta-fg: #FFFFFF;
          --lp-cta-hover: #10B981;
          --lp-accent: #047857;
          --lp-accent-soft: rgba(4,120,87,0.85);
          --lp-eyebrow: rgba(4,120,87,0.85);
          --lp-eyebrow-dim: rgba(4,120,87,0.45);
          --lp-chip-border: rgba(5,150,105,0.25);
          --lp-chip-bg: rgba(5,150,105,0.07);
          --lp-chip-fg: #065F46;
          --lp-card-hover-border: rgba(4,120,87,0.3);
          --lp-card-hover-bg: rgba(5,150,105,0.05);
          --lp-prem-border: rgba(5,150,105,0.35);
          --lp-prem-from: rgba(5,150,105,0.08);
          --lp-band-from: rgba(5,150,105,0.08);
          --lp-band-to: rgba(245,158,11,0.07);
          --lp-grain-opacity: 0.22;
        }
        .landing ::selection { background: rgba(52, 211, 153, 0.3); }
        .landing .font-display {
          font-family: 'Fraunces', 'Space Grotesk', Georgia, serif;
          font-optical-sizing: auto;
        }
        .landing .grain::before {
          content: "";
          position: absolute;
          inset: 0;
          pointer-events: none;
          opacity: var(--lp-grain-opacity);
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.32'/%3E%3C/svg%3E");
        }
        .landing .hero-grid {
          background-image:
            linear-gradient(var(--lp-grid) 1px, transparent 1px),
            linear-gradient(90deg, var(--lp-grid) 1px, transparent 1px);
          background-size: 64px 64px;
          -webkit-mask-image: radial-gradient(ellipse 85% 60% at 50% 0%, black 25%, transparent 78%);
          mask-image: radial-gradient(ellipse 85% 60% at 50% 0%, black 25%, transparent 78%);
        }
        .landing .lp-line { border-color: var(--lp-line); }
        .landing .lp-line-mid { border-color: var(--lp-line-mid); }
        .landing .lp-muted { color: var(--lp-muted); }
        .landing .lp-dim { color: var(--lp-dim); }
        .landing .lp-accent { color: var(--lp-accent); }
        .landing .lp-card {
          border-color: var(--lp-line);
          background-color: var(--lp-panel);
        }
        .landing .lp-card:hover {
          border-color: var(--lp-card-hover-border);
          background-color: var(--lp-card-hover-bg);
        }
        .landing .lp-card:hover .lp-card-icon {
          border-color: var(--lp-card-hover-border);
          background-color: var(--lp-card-hover-bg);
        }
        .landing .lp-cta {
          background-color: var(--lp-cta-bg) !important;
          color: var(--lp-cta-fg) !important;
        }
        .landing .lp-cta:hover { background-color: var(--lp-cta-hover) !important; }
        .landing .lp-ghost {
          color: var(--lp-muted);
          background: transparent;
        }
        .landing .lp-ghost:hover {
          color: var(--lp-fg);
          background: var(--lp-panel-2);
        }
        .landing .lp-outline {
          border-color: var(--lp-line-mid);
          background: transparent;
          color: var(--lp-fg);
        }
        .landing .lp-outline:hover {
          background: var(--lp-panel-2);
          color: var(--lp-fg);
        }
        .landing .lp-link { color: var(--lp-muted); }
        .landing .lp-link:hover { color: var(--lp-fg); }
        @keyframes marquee { to { transform: translateX(-50%); } }
        .landing .marquee-track {
          display: flex;
          width: max-content;
          animation: marquee 34s linear infinite;
        }
        .landing .marquee:hover .marquee-track { animation-play-state: paused; }
        @keyframes floaty {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
        .landing .floaty { animation: floaty 7s ease-in-out infinite; }
        .landing .floaty-delayed { animation: floaty 9s ease-in-out -4s infinite; }
        @media (prefers-reduced-motion: reduce) {
          .landing .marquee-track, .landing .floaty, .landing .floaty-delayed { animation: none; }
        }
      `}</style>

      {/* Nav */}
      <header className="sticky top-0 z-50 border-b lp-line bg-[var(--lp-nav)] backdrop-blur-md">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo className="h-8 w-8" />
            <span className="font-heading text-lg font-semibold tracking-tight">
              SmartBiz <span className="font-normal lp-dim">Manager</span>
            </span>
          </Link>
          <div className="hidden items-center gap-8 text-sm md:flex">
            <a href="#features" className="lp-link transition-colors">Features</a>
            <a href="#install" className="lp-link transition-colors">Install</a>
            <a href="#pricing" className="lp-link transition-colors">Pricing</a>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLight(v => !v)}
              aria-label={light ? 'Switch to dark mode' : 'Switch to light mode'}
              className="lp-ghost rounded-full"
            >
              {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            <Link to="/auth">
              <Button variant="ghost" size="sm" className="lp-ghost">Sign in</Button>
            </Link>
            <Link to="/auth">
              <Button size="sm" className="lp-cta rounded-full font-semibold">
                Get started <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section className="grain relative overflow-hidden">
        <div className="hero-grid absolute inset-0" aria-hidden="true" />
        <div className="absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-emerald-500/[0.15] blur-[120px]" aria-hidden="true" />
        <div className="absolute right-[-140px] top-40 h-72 w-72 rounded-full bg-amber-400/10 blur-[100px]" aria-hidden="true" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-6 pb-24 pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-32 lg:pt-24">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[color:var(--lp-chip-border)] bg-[var(--lp-chip-bg)] px-4 py-1.5 text-xs font-medium text-[color:var(--lp-chip-fg)]">
              <Sparkles className="h-3.5 w-3.5" />
              Built for small businesses in Uganda
            </div>
            <h1 className="font-display text-5xl leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">
              Your business,
              <br />
              <span className="italic lp-accent">beautifully</span> organized.
            </h1>
            <p className="mt-7 max-w-lg text-base leading-relaxed lp-muted">
              Sales, stock, expenses and customers in one calm dashboard.
              Insights that help you grow, receipts your customers trust, and a till
              that keeps working when the internet doesn't.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/auth">
                <Button size="lg" className="lp-cta rounded-full px-7 font-semibold">
                  Start free <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <a href="#pricing">
                <Button size="lg" variant="ghost" className="lp-ghost rounded-full">
                  See pricing <ArrowUpRight className="ml-1 h-4 w-4" />
                </Button>
              </a>
            </div>
            <ul className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs lp-dim">
              {trustPoints.map(point => (
                <li key={point} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-[color:var(--lp-accent-soft)]" /> {point}
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Dashboard preview */}
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15 }}
            className="relative mx-auto w-full max-w-md"
          >
            <div className="absolute -inset-8 rounded-[2.5rem] bg-emerald-400/10 blur-2xl" aria-hidden="true" />
            <div className={`floaty relative rounded-2xl border border-white/10 p-5 shadow-2xl shadow-black/50 backdrop-blur-md ${light ? 'bg-[#0A0F0C]/95 text-[#F2F1EA]' : 'bg-white/[0.04]'}`}>
              <div className="mb-4 flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-300/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-300/70" />
                <span className="ml-auto text-[10px] tracking-wide text-white/[0.35]">smartbiz · dashboard</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/[0.35]">Today's sales</p>
                  <p className="mt-1 font-heading text-lg font-semibold">UGX 248,000</p>
                  <p className="text-[10px] text-emerald-300/90">+12% vs yesterday</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-white/[0.35]">Net profit</p>
                  <p className="mt-1 font-heading text-lg font-semibold">UGX 96,500</p>
                  <p className="text-[10px] text-white/[0.35]">This week</p>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex items-center justify-between text-[10px] text-white/40">
                  <span className="uppercase tracking-[0.14em]">Weekly revenue</span>
                  <span className="text-emerald-300/90">UGX 1.4M</span>
                </div>
                <div className="mt-3 flex h-20 items-end gap-1.5" aria-hidden="true">
                  {weekBars.map((h, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-t-sm ${i === 5 ? 'bg-gradient-to-t from-emerald-600 to-emerald-300' : 'bg-emerald-400/20'}`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {[
                  { name: 'Matooke bunch', qty: '×3', total: 'UGX 30,000' },
                  { name: 'Sugar 1kg', qty: '×2', total: 'UGX 8,000' },
                ].map(row => (
                  <div key={row.name} className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
                    <span className="text-white/70">{row.name} <span className="text-white/30">{row.qty}</span></span>
                    <span className="font-heading font-medium text-white/80">{row.total}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="floaty-delayed absolute -bottom-7 -right-3 flex items-center gap-3 rounded-xl border border-emerald-300/20 bg-[#0B1510]/95 px-4 py-3 shadow-xl shadow-black/40 backdrop-blur sm:-right-8">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-300/[0.15]">
                <Check className="h-4 w-4 text-emerald-300" />
              </span>
              <div>
                <p className="text-xs font-medium text-white/[0.85]">Sale complete</p>
                <p className="text-[10px] text-white/40">UGX 45,000 · MTN MoMo</p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Marquee */}
      <div className="marquee overflow-hidden border-y lp-line py-5">
        <div className="marquee-track">
          {[0, 1].map(copy => (
            <div key={copy} className="flex items-center" aria-hidden={copy === 1}>
              {marqueeItems.map(item => (
                <span key={`${copy}-${item}`} className="flex items-center whitespace-nowrap text-[11px] uppercase tracking-[0.32em] lp-dim">
                  {item}
                  <span className="mx-7 h-1 w-1 rounded-full bg-[var(--lp-accent-soft)]" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24 lg:px-8">
        <motion.div {...reveal}>
          <Eyebrow n="01">Everything in one place</Eyebrow>
          <h2 className="mt-6 max-w-xl font-display text-4xl leading-tight tracking-tight sm:text-5xl">
            Less paperwork. <span className="italic lp-accent">More clarity.</span>
          </h2>
        </motion.div>

        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-6">
          {features.map(({ icon: Icon, title, desc }, i) => (
            <motion.div
              key={title}
              {...reveal}
              transition={{ ...reveal.transition, delay: 0.08 * i }}
              className={`lp-card group relative overflow-hidden rounded-2xl border p-7 transition-colors duration-300 ${i % 2 === 0 ? 'md:col-span-4' : 'md:col-span-2'}`}
            >
              <div className="lp-card-icon mb-6 flex h-10 w-10 items-center justify-center rounded-xl border lp-line bg-[var(--lp-panel-2)] transition-colors">
                <Icon className="h-5 w-5 text-[color:var(--lp-accent)]" />
              </div>
              <h3 className="font-heading text-lg font-semibold">{title}</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed lp-muted">{desc}</p>
              <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-emerald-400/0 blur-2xl transition-colors duration-500 group-hover:bg-emerald-400/10" aria-hidden="true" />
            </motion.div>
          ))}
        </div>

        <motion.div {...reveal} className="mt-8 flex flex-wrap items-center gap-2 text-xs lp-dim">
          <span className="mr-1 uppercase tracking-[0.2em]">Also inside</span>
          {['POS mode', 'Reports & PDF export', 'Multi-branch', 'Staff accounts', 'Offline sync', 'AI insights'].map(chip => (
            <span key={chip} className="rounded-full border lp-line bg-[var(--lp-panel)] px-3 py-1">{chip}</span>
          ))}
        </motion.div>
      </section>

      {/* Install */}
      <section id="install" className="grain relative scroll-mt-24 overflow-hidden border-y lp-line bg-[var(--lp-section)]">
        <div className="absolute left-1/2 top-0 h-64 w-[560px] -translate-x-1/2 rounded-full bg-amber-400/[0.06] blur-[100px]" aria-hidden="true" />
        <div className="relative mx-auto max-w-5xl px-6 py-24 lg:px-8">
          <motion.div {...reveal} className="flex flex-col items-center text-center">
            <Eyebrow n="02">Feels native, installs nowhere</Eyebrow>
            <h2 className="mt-6 font-display text-4xl tracking-tight sm:text-5xl">
              Put it on your <span className="italic lp-accent">home screen</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed lp-muted">
              No app store, no downloads, no storage anxiety. Install SmartBiz Manager straight from your browser
              for a full-screen, native-like experience.
            </p>
          </motion.div>

          <div className="mx-auto mt-12 grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
            <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.1 }} className="rounded-2xl border lp-line bg-[var(--lp-card-solid)] p-7">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border lp-line bg-[var(--lp-panel-2)]">
                <Monitor className="h-5 w-5 text-[color:var(--lp-accent)]" />
              </div>
              <h3 className="font-heading text-lg font-semibold">Desktop</h3>
              <p className="mt-1.5 text-sm lp-muted">Install as a desktop app for quick access from your taskbar.</p>
              <Button variant="outline" className="lp-outline mt-5 w-full rounded-full" onClick={() => installApp('desktop')}>
                <Download className="mr-2 h-4 w-4" /> Install on desktop
              </Button>
              <p className="mt-3 text-center text-[11px] lp-dim">Chrome / Edge: look for ⊕ in the address bar</p>
            </motion.div>

            <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.2 }} className="rounded-2xl border lp-line bg-[var(--lp-card-solid)] p-7">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border lp-line bg-[var(--lp-panel-2)]">
                <Smartphone className="h-5 w-5 text-[color:var(--lp-accent)]" />
              </div>
              <h3 className="font-heading text-lg font-semibold">Mobile</h3>
              <p className="mt-1.5 text-sm lp-muted">Add to your home screen for a full-screen app experience.</p>
              <Button variant="outline" className="lp-outline mt-5 w-full rounded-full" onClick={() => installApp('mobile')}>
                <Download className="mr-2 h-4 w-4" /> Install on mobile
              </Button>
              <p className="mt-3 text-center text-[11px] leading-relaxed lp-dim">
                iOS: Safari → Share → Add to Home Screen<br />Android: Chrome → Menu → Install App
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-5xl scroll-mt-24 px-6 py-24 lg:px-8">
        <motion.div {...reveal} className="flex flex-col items-center text-center">
          <Eyebrow n="03">Simple pricing</Eyebrow>
          <h2 className="mt-6 font-display text-4xl tracking-tight sm:text-5xl">
            Start free. Grow <span className="italic lp-accent">when ready.</span>
          </h2>
        </motion.div>

        <div className="mx-auto mt-14 grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
          <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.1 }} className="flex flex-col rounded-2xl border lp-line bg-[var(--lp-panel)] p-8">
            <h3 className="font-heading text-lg font-semibold">Free</h3>
            <p className="mt-4 font-display text-4xl">UGX 0<span className="ml-1 font-body text-sm lp-dim">/month</span></p>
            <ul className="mt-6 flex-1 space-y-3 text-sm lp-muted">
              {['Up to 50 sales records', 'Up to 20 products', 'Single branch', 'Basic dashboard & reports'].map(item => (
                <li key={item} className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4 shrink-0 text-[color:var(--lp-accent-soft)]" />{item}</li>
              ))}
            </ul>
            <Link to="/auth" className="mt-8">
              <Button variant="outline" className="lp-outline w-full rounded-full">Get started</Button>
            </Link>
          </motion.div>

          <motion.div
            {...reveal}
            transition={{ ...reveal.transition, delay: 0.2 }}
            className="relative flex flex-col rounded-2xl border p-8"
            style={{
              borderColor: 'var(--lp-prem-border)',
              backgroundImage: 'linear-gradient(to bottom, var(--lp-prem-from), transparent)',
            }}
          >
            <span className="absolute -top-3 left-8 rounded-full bg-[var(--lp-cta-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--lp-cta-fg)]">Popular</span>
            <h3 className="flex items-center gap-2 font-heading text-lg font-semibold">Premium <Sparkles className="h-4 w-4 text-amber-500" /></h3>
            <p className="mt-4 font-display text-4xl">UGX 50,000<span className="ml-1 font-body text-sm lp-dim">/month</span></p>
            <ul className="mt-6 flex-1 space-y-3 text-sm lp-muted">
              {['Unlimited sales & products', 'Multi-branch support', 'Staff accounts & roles', 'Advanced reports & PDF export', 'Offline sync', 'AI business insights', 'Priority support'].map(item => (
                <li key={item} className="flex items-center gap-2.5"><Check className="h-4 w-4 shrink-0 text-[color:var(--lp-accent)]" />{item}</li>
              ))}
            </ul>
            <Link to="/auth" className="mt-8">
              <Button className="lp-cta w-full rounded-full font-semibold">Upgrade now</Button>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-6xl px-6 pb-24 lg:px-8">
        <motion.div
          {...reveal}
          className="grain relative overflow-hidden rounded-3xl border lp-line px-8 py-16 text-center sm:px-16"
          style={{
            backgroundImage: 'linear-gradient(to bottom right, var(--lp-band-from), transparent 55%, var(--lp-band-to))',
          }}
        >
          <div className="absolute left-1/2 top-0 h-48 w-96 -translate-x-1/2 rounded-full bg-emerald-300/10 blur-[90px]" aria-hidden="true" />
          <h2 className="relative font-display text-4xl leading-tight tracking-tight sm:text-5xl">
            Ready when <span className="italic lp-accent">you</span> are.
          </h2>
          <p className="relative mx-auto mt-4 max-w-md text-sm lp-muted">
            Set up your business in minutes. Free to start, no card required.
          </p>
          <div className="relative mt-8 flex justify-center">
            <Link to="/auth">
              <Button size="lg" className="lp-cta rounded-full px-8 font-semibold">
                Create your account <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t lp-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-xs lp-dim sm:flex-row lg:px-8">
          <div className="flex items-center gap-2">
            <Logo className="h-5 w-5" />
            © 2026 SmartBiz Manager
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="lp-link transition-colors">Features</a>
            <a href="#pricing" className="lp-link transition-colors">Pricing</a>
            <Link to="/auth" className="lp-link transition-colors">Sign in</Link>
          </div>
          <span className="flex items-center gap-1.5"><WifiOff className="h-3 w-3" /> Works offline · Made for Uganda 🇺🇬</span>
        </div>
      </footer>
    </div>
  );
};

export default Index;
