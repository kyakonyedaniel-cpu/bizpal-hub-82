import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import {
  ArrowRight, ArrowUpRight, BarChart3, Check, Download, Monitor,
  Package, Receipt, ShieldCheck, Smartphone, Sparkles, Users, WifiOff,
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
  <p className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.28em] text-emerald-300/80">
    <span className="font-display italic text-emerald-200/50">{n}</span>
    <span className="h-px w-8 bg-emerald-300/30" />
    {children}
  </p>
);

const Index = () => {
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
    <div className="landing min-h-screen bg-[#060907] text-[#F2F1EA] antialiased">
      {/* Landing-only styling: scoped so nothing else in the app is affected. */}
      <style>{`
        html { scroll-behavior: smooth; }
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
          opacity: 0.45;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.32'/%3E%3C/svg%3E");
        }
        .landing .hero-grid {
          background-image:
            linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
          background-size: 64px 64px;
          -webkit-mask-image: radial-gradient(ellipse 85% 60% at 50% 0%, black 25%, transparent 78%);
          mask-image: radial-gradient(ellipse 85% 60% at 50% 0%, black 25%, transparent 78%);
        }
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
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#060907]/80 backdrop-blur-md">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-300 to-emerald-600 font-heading text-sm font-bold text-[#06120C]">S</span>
            <span className="font-heading text-lg font-semibold tracking-tight">
              SmartBiz <span className="font-normal text-white/40">Manager</span>
            </span>
          </Link>
          <div className="hidden items-center gap-8 text-sm text-white/60 md:flex">
            <a href="#features" className="transition-colors hover:text-white">Features</a>
            <a href="#install" className="transition-colors hover:text-white">Install</a>
            <a href="#pricing" className="transition-colors hover:text-white">Pricing</a>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/auth">
              <Button variant="ghost" size="sm" className="text-white/70 hover:bg-white/5 hover:text-white">Sign in</Button>
            </Link>
            <Link to="/auth">
              <Button size="sm" className="rounded-full bg-emerald-300 font-semibold text-[#06120C] hover:bg-emerald-200">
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
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/5 px-4 py-1.5 text-xs font-medium text-emerald-200/90">
              <Sparkles className="h-3.5 w-3.5" />
              Built for small businesses in Uganda
            </div>
            <h1 className="font-display text-5xl leading-[1.04] tracking-tight text-[#F4F2EA] sm:text-6xl lg:text-7xl">
              Your business,
              <br />
              <span className="italic text-emerald-300">beautifully</span> organized.
            </h1>
            <p className="mt-7 max-w-lg text-base leading-relaxed text-white/[0.55]">
              Sales, stock, expenses and customers in one calm dashboard.
              Insights that help you grow, receipts your customers trust, and a till
              that keeps working when the internet doesn't.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/auth">
                <Button size="lg" className="rounded-full bg-emerald-300 px-7 font-semibold text-[#06120C] hover:bg-emerald-200">
                  Start free <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <a href="#pricing">
                <Button size="lg" variant="ghost" className="rounded-full text-white/70 hover:bg-white/5 hover:text-white">
                  See pricing <ArrowUpRight className="ml-1 h-4 w-4" />
                </Button>
              </a>
            </div>
            <ul className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-white/40">
              {trustPoints.map(point => (
                <li key={point} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-300/80" /> {point}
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
            <div className="floaty relative rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-black/50 backdrop-blur-md">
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
      <div className="marquee overflow-hidden border-y border-white/5 py-5">
        <div className="marquee-track">
          {[0, 1].map(copy => (
            <div key={copy} className="flex items-center" aria-hidden={copy === 1}>
              {marqueeItems.map(item => (
                <span key={`${copy}-${item}`} className="flex items-center whitespace-nowrap text-[11px] uppercase tracking-[0.32em] text-white/[0.35]">
                  {item}
                  <span className="mx-7 h-1 w-1 rounded-full bg-emerald-300/40" />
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
            Less paperwork. <span className="italic text-emerald-300">More clarity.</span>
          </h2>
        </motion.div>

        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-6">
          {features.map(({ icon: Icon, title, desc }, i) => (
            <motion.div
              key={title}
              {...reveal}
              transition={{ ...reveal.transition, delay: 0.08 * i }}
              className={`group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] p-7 transition-colors duration-300 hover:border-emerald-300/25 hover:bg-emerald-300/[0.04] ${i % 2 === 0 ? 'md:col-span-4' : 'md:col-span-2'}`}
            >
              <div className="mb-6 flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] transition-colors group-hover:border-emerald-300/30 group-hover:bg-emerald-300/10">
                <Icon className="h-5 w-5 text-emerald-300" />
              </div>
              <h3 className="font-heading text-lg font-semibold">{title}</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-white/[0.45]">{desc}</p>
              <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-emerald-400/0 blur-2xl transition-colors duration-500 group-hover:bg-emerald-400/10" aria-hidden="true" />
            </motion.div>
          ))}
        </div>

        <motion.div {...reveal} className="mt-8 flex flex-wrap items-center gap-2 text-xs text-white/40">
          <span className="mr-1 uppercase tracking-[0.2em] text-white/30">Also inside</span>
          {['POS mode', 'Reports & PDF export', 'Multi-branch', 'Staff accounts', 'Offline sync', 'AI insights'].map(chip => (
            <span key={chip} className="rounded-full border border-white/[0.08] bg-white/[0.02] px-3 py-1">{chip}</span>
          ))}
        </motion.div>
      </section>

      {/* Install */}
      <section id="install" className="grain relative scroll-mt-24 overflow-hidden border-y border-white/5 bg-white/[0.015]">
        <div className="absolute left-1/2 top-0 h-64 w-[560px] -translate-x-1/2 rounded-full bg-amber-400/[0.06] blur-[100px]" aria-hidden="true" />
        <div className="relative mx-auto max-w-5xl px-6 py-24 lg:px-8">
          <motion.div {...reveal} className="flex flex-col items-center text-center">
            <Eyebrow n="02">Feels native, installs nowhere</Eyebrow>
            <h2 className="mt-6 font-display text-4xl tracking-tight sm:text-5xl">
              Put it on your <span className="italic text-emerald-300">home screen</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/[0.45]">
              No app store, no downloads, no storage anxiety. Install SmartBiz Manager straight from your browser
              for a full-screen, native-like experience.
            </p>
          </motion.div>

          <div className="mx-auto mt-12 grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
            <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.1 }} className="rounded-2xl border border-white/[0.08] bg-[#0A0F0C]/80 p-7">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                <Monitor className="h-5 w-5 text-emerald-300" />
              </div>
              <h3 className="font-heading text-lg font-semibold">Desktop</h3>
              <p className="mt-1.5 text-sm text-white/[0.45]">Install as a desktop app for quick access from your taskbar.</p>
              <Button variant="outline" className="mt-5 w-full rounded-full border-white/15 bg-transparent text-white/80 hover:bg-white/5 hover:text-white" onClick={() => installApp('desktop')}>
                <Download className="mr-2 h-4 w-4" /> Install on desktop
              </Button>
              <p className="mt-3 text-center text-[11px] text-white/30">Chrome / Edge: look for ⊕ in the address bar</p>
            </motion.div>

            <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.2 }} className="rounded-2xl border border-white/[0.08] bg-[#0A0F0C]/80 p-7">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                <Smartphone className="h-5 w-5 text-emerald-300" />
              </div>
              <h3 className="font-heading text-lg font-semibold">Mobile</h3>
              <p className="mt-1.5 text-sm text-white/[0.45]">Add to your home screen for a full-screen app experience.</p>
              <Button variant="outline" className="mt-5 w-full rounded-full border-white/15 bg-transparent text-white/80 hover:bg-white/5 hover:text-white" onClick={() => installApp('mobile')}>
                <Download className="mr-2 h-4 w-4" /> Install on mobile
              </Button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-white/30">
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
            Start free. Grow <span className="italic text-emerald-300">when ready.</span>
          </h2>
        </motion.div>

        <div className="mx-auto mt-14 grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
          <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.1 }} className="flex flex-col rounded-2xl border border-white/[0.08] bg-white/[0.03] p-8">
            <h3 className="font-heading text-lg font-semibold">Free</h3>
            <p className="mt-4 font-display text-4xl">UGX 0<span className="ml-1 font-body text-sm text-white/40">/month</span></p>
            <ul className="mt-6 flex-1 space-y-3 text-sm text-white/50">
              {['Up to 50 sales records', 'Up to 20 products', 'Single branch', 'Basic dashboard & reports'].map(item => (
                <li key={item} className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300/70" />{item}</li>
              ))}
            </ul>
            <Link to="/auth" className="mt-8">
              <Button variant="outline" className="w-full rounded-full border-white/15 bg-transparent text-white/80 hover:bg-white/5 hover:text-white">Get started</Button>
            </Link>
          </motion.div>

          <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.2 }} className="relative flex flex-col rounded-2xl border border-emerald-300/30 bg-gradient-to-b from-emerald-300/[0.08] to-transparent p-8">
            <span className="absolute -top-3 left-8 rounded-full bg-emerald-300 px-3 py-1 text-[11px] font-semibold text-[#06120C]">Popular</span>
            <h3 className="flex items-center gap-2 font-heading text-lg font-semibold">Premium <Sparkles className="h-4 w-4 text-amber-300" /></h3>
            <p className="mt-4 font-display text-4xl">UGX 50,000<span className="ml-1 font-body text-sm text-white/40">/month</span></p>
            <ul className="mt-6 flex-1 space-y-3 text-sm text-white/50">
              {['Unlimited sales & products', 'Multi-branch support', 'Staff accounts & roles', 'Advanced reports & PDF export', 'Offline sync', 'AI business insights', 'Priority support'].map(item => (
                <li key={item} className="flex items-center gap-2.5"><Check className="h-4 w-4 shrink-0 text-emerald-300" />{item}</li>
              ))}
            </ul>
            <Link to="/auth" className="mt-8">
              <Button className="w-full rounded-full bg-emerald-300 font-semibold text-[#06120C] hover:bg-emerald-200">Upgrade now</Button>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-6xl px-6 pb-24 lg:px-8">
        <motion.div
          {...reveal}
          className="grain relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-emerald-400/[0.08] via-transparent to-amber-300/[0.05] px-8 py-16 text-center sm:px-16"
        >
          <div className="absolute left-1/2 top-0 h-48 w-96 -translate-x-1/2 rounded-full bg-emerald-300/10 blur-[90px]" aria-hidden="true" />
          <h2 className="relative font-display text-4xl leading-tight tracking-tight sm:text-5xl">
            Ready when <span className="italic text-emerald-300">you</span> are.
          </h2>
          <p className="relative mx-auto mt-4 max-w-md text-sm text-white/[0.45]">
            Set up your business in minutes. Free to start, no card required.
          </p>
          <div className="relative mt-8 flex justify-center">
            <Link to="/auth">
              <Button size="lg" className="rounded-full bg-emerald-300 px-8 font-semibold text-[#06120C] hover:bg-emerald-200">
                Create your account <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-xs text-white/[0.35] sm:flex-row lg:px-8">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded bg-emerald-300/90 font-heading text-[10px] font-bold text-[#06120C]">S</span>
            © 2026 SmartBiz Manager
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="transition-colors hover:text-white/70">Features</a>
            <a href="#pricing" className="transition-colors hover:text-white/70">Pricing</a>
            <Link to="/auth" className="transition-colors hover:text-white/70">Sign in</Link>
          </div>
          <span className="flex items-center gap-1.5"><WifiOff className="h-3 w-3" /> Works offline · Made for Uganda 🇺🇬</span>
        </div>
      </footer>
    </div>
  );
};

export default Index;
