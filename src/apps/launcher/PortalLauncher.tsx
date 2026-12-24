import { useState } from 'react';
import { ArrowRight, BookOpen, Lock, Shield, Smartphone, Sparkles, X } from 'lucide-react';
import { GENERATED_ASSETS } from '../../types/gigglego';

export type PortalRoute = 'launcher' | 'kids' | 'parent' | 'admin';

interface PortalLauncherProps {
  onOpenPortal: (route: PortalRoute) => void;
}

export function PortalLauncher({ onOpenPortal }: PortalLauncherProps) {
  const [showDocs, setShowDocs] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            GiggleGo
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#apps" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Applications
            </a>
            <a href="#security" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Security
            </a>
            <button
              type="button"
              onClick={() => setShowDocs(true)}
              className="hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Architecture Guide
            </button>
          </nav>
          <button
            type="button"
            onClick={() => onOpenPortal('parent')}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Parent Sign-In
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 lg:py-16 space-y-16">
        {/* Hero Split */}
        <section className="grid gap-10 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-teal-700 tracking-wide">
              Digital wellness platform for ages 4–14
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mt-3 leading-[1.08]">
              Less scrolling. More doing. Real achievements. Real rewards.
            </h1>
            <p className="text-base text-slate-600 mt-4 leading-relaxed max-w-xl">
              GiggleGo separates children, parents, and operations into three independent applications backed by strict role-based security rules, atomic GiggleCoin transactions, and private proof storage.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenPortal('kids')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
              >
                Open Kids App <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowDocs(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
              >
                <BookOpen className="h-4 w-4" /> Setup & API Docs
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-3xl overflow-hidden border border-slate-200 bg-white min-h-[300px]">
            <img
              src={GENERATED_ASSETS.adventureHero}
              alt="GiggleGo outdoor adventure landscape"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </section>

        {/* Three Independent Applications */}
        <section id="apps" className="space-y-6">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Three strictly separated applications
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Each application runs with its own route, visual language, login flow, and database permission scope.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {/* Kids */}
            <div className="rounded-2xl border border-amber-200/80 bg-white p-6 flex flex-col justify-between">
              <div>
                <img
                  src={GENERATED_ASSETS.mascot}
                  alt="GiggleGo Kids mascot"
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-2xl object-cover border border-amber-100"
                />
                <p className="text-xs font-medium text-amber-700 mt-4">Application A · /kids</p>
                <h3 className="font-display text-xl font-bold text-slate-900 mt-1">GiggleGo Kids</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Age-adaptive experience for Little Explorers (4–6), Adventure Seekers (7–10), and Challenge Masters (11–14). Contains zero parent or admin shortcuts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenPortal('kids')}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-600 transition-colors"
              >
                Launch Kids App <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* Parent */}
            <div className="rounded-2xl border border-teal-200/80 bg-white p-6 flex flex-col justify-between">
              <div>
                <div className="h-16 w-16 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
                  <Shield className="h-8 w-8" />
                </div>
                <p className="text-xs font-medium text-teal-700 mt-4">Application B · /parent</p>
                <h3 className="font-display text-xl font-bold text-slate-900 mt-1">GiggleGo Parent</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Add children, issue 6-character pairing codes, configure screen-time schedules, inspect private proof photos, approve tasks, and approve gift orders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenPortal('parent')}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 transition-colors"
              >
                Launch Parent App <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* Admin */}
            <div className="rounded-2xl border border-slate-300 bg-slate-950 text-white p-6 flex flex-col justify-between">
              <div>
                <div className="h-16 w-16 rounded-2xl bg-slate-800 text-emerald-400 flex items-center justify-center">
                  <Lock className="h-8 w-8" />
                </div>
                <p className="text-xs font-medium text-emerald-400 mt-4">Application C · /admin</p>
                <h3 className="font-display text-xl font-bold mt-1">GiggleGo Admin</h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                  Authorized operator console for product inventory, gift pricing, courier fulfillment, refunds, mission catalog CRUD, support tickets, and audit logs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenPortal('admin')}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                Launch Admin Console <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Security & Real Integrations Summary */}
        <section id="security" className="grid gap-6 md:grid-cols-3 border-t border-slate-200 pt-10">
          <div>
            <Sparkles className="h-5 w-5 text-teal-700" />
            <h3 className="font-display text-base font-bold text-slate-900 mt-3">Database-enforced isolation</h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Security rules verify parent-child ownership, reject self-approvals, prevent direct balance tampering, and isolate private proof photos.
            </p>
          </div>
          <div>
            <Smartphone className="h-5 w-5 text-teal-700" />
            <h3 className="font-display text-base font-bold text-slate-900 mt-3">Honest device control status</h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Strong app blocking requires Android Enterprise Device Owner provisioning. Unmanaged devices clearly show reminder and monitoring mode.
            </p>
          </div>
          <div>
            <Lock className="h-5 w-5 text-teal-700" />
            <h3 className="font-display text-base font-bold text-slate-900 mt-3">Atomic coin & stock ledger</h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Approvals, bonus credits, gift redemptions, stock reservations, and refunds run inside transactions with deterministic idempotency IDs.
            </p>
          </div>
        </section>
      </main>

      {showDocs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  GiggleGo Architecture & Setup Guide
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Quick start for testing all three independent apps and external integrations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDocs(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="font-semibold text-slate-900">1. First-time testing flow</p>
                <p>
                  Open <strong>GiggleGo Admin</strong> and click <strong>Seed default catalog</strong> to populate 16 age-adaptive missions and 8 gift products. Next open <strong>GiggleGo Parent</strong>, add a child profile (try age 5, 9, or 13 to see the UI adapt), and generate a 6-character pairing code. Open <strong>/kids</strong> to pair and submit proof!
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="font-semibold text-slate-900">2. Independent routes</p>
                <p className="font-mono text-[11px]">
                  /kids — Child-only interface (no parent or admin navigation)<br />
                  /parent — Family dashboard, policies, approvals & wallet<br />
                  /admin — Authorized inventory, fulfillment, missions & audit logs
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1.5 text-amber-950">
                <p className="font-semibold">3. External integrations requiring credentials</p>
                <p>
                  <strong>Payments:</strong> Connect Stripe or Google Play Billing keys on a server webhook before charging live cards for subscriptions.<br />
                  <strong>Courier tracking:</strong> Connect ShipEngine/EasyPost/local carrier API credentials for automated shipping status updates.<br />
                  <strong>Android Enterprise:</strong> Strong non-bypassable blocking requires provisioning a factory-reset Android device with a Device Policy Controller (DPC) in Device Owner mode.
                </p>
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 space-y-1.5 text-teal-950">
                <p className="font-semibold">4. Native Android apps & FCM push backend</p>
                <p className="font-mono text-[11px]">
                  /android/app-kids — com.gigglego.kids (Kotlin + Jetpack Compose)<br />
                  /android/app-parent — com.gigglego.parent (Kotlin + Jetpack Compose)<br />
                  /android/core — Shared models, quiet hours, channels & age-adaptive copy<br />
                  /backend/fcm-service — Standalone Node.js FCM notification sender<br />
                  /docs/ — Build, keystore signing, APK/AAB & FCM test guides
                </p>
                <p className="pt-1">
                  Signed APK/AAB builds require Android Studio or Gradle with JDK 17+ and your own <span className="font-mono">google-services.json</span> files. Live FCM push requires deploying <span className="font-mono">/backend/fcm-service</span> to a Firebase-enabled Cloud Run project.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
