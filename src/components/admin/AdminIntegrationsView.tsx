import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  KeyRound,
  Save,
  Send,
  Truck,
  Webhook,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { formatBDT } from '../../shared/i18n.ts';
import type {
  IntegrationsSettingsDTO,
  Language,
  OrderDTO,
  PaymentTransactionDTO,
} from '../../shared/types.ts';

export function AdminIntegrationsView({
  lang,
  orders,
  onOrdersChanged,
  onToast,
}: {
  lang: Language;
  orders: OrderDTO[];
  onOrdersChanged: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [sub, setSub] = useState<'gateways' | 'couriers' | 'transactions' | 'cod'>('gateways');
  const [cfg, setCfg] = useState<IntegrationsSettingsDTO | null>(null);
  const [txs, setTxs] = useState<PaymentTransactionDTO[]>([]);
  const [saving, setSaving] = useState(false);

  // Secret input drafts (never pre-filled with real secrets from server!)
  const [secrets, setSecrets] = useState({
    sslPassword: '',
    spPassword: '',
    apSignature: '',
    stfApiKey: '',
    stfSecretKey: '',
    pthSecret: '',
    rdxToken: '',
  });

  // Webhook sandbox tester
  const [testProvider, setTestProvider] = useState<'sslcommerz' | 'shurjopay' | 'aamarpay'>('sslcommerz');
  const [testOrderCode, setTestOrderCode] = useState('');
  const [testTrxId, setTestTrxId] = useState('');
  const [testResult, setTestResult] = useState<string>('');

  const loadAll = async () => {
    try {
      const [intRes, txRes] = await Promise.all([
        apiFetch<{ integrations: IntegrationsSettingsDTO }>('/api/admin/settings/integrations'),
        apiFetch<{ transactions: PaymentTransactionDTO[] }>('/api/admin/payment-transactions'),
      ]);
      setCfg(intRes.integrations);
      setTxs(txRes.transactions);
    } catch {
      onToast('Failed to load integrations');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSave = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      const payload = {
        payments: {
          sslcommerz: { ...cfg.payments.sslcommerz, storePassword: secrets.sslPassword || undefined },
          shurjopay: { ...cfg.payments.shurjopay, password: secrets.spPassword || undefined },
          aamarpay: { ...cfg.payments.aamarpay, signatureKey: secrets.apSignature || undefined },
        },
        couriers: {
          steadfast: {
            ...cfg.couriers.steadfast,
            apiKey: secrets.stfApiKey || undefined,
            secretKey: secrets.stfSecretKey || undefined,
          },
          pathao: { ...cfg.couriers.pathao, clientSecret: secrets.pthSecret || undefined },
          redx: { ...cfg.couriers.redx, accessToken: secrets.rdxToken || undefined },
        },
      };
      const res = await apiFetch<{ integrations: IntegrationsSettingsDTO }>('/api/admin/settings/integrations', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setCfg(res.integrations);
      setSecrets({ sslPassword: '', spPassword: '', apSignature: '', stfApiKey: '', stfSecretKey: '', pthSecret: '', rdxToken: '' });
      onToast('Payment & Courier API configuration saved securely (masked).');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleTestWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTrxId.trim()) return;
    try {
      const res = await apiFetch<{ idempotent: boolean; message?: string }>(`/api/webhooks/payment/${testProvider}`, {
        method: 'POST',
        body: JSON.stringify({
          transaction_id: testTrxId.trim(),
          order_code: testOrderCode.trim(),
          status: 'paid',
          amount: 1000,
        }),
      });
      setTestResult(
        res.idempotent
          ? 'Idempotency verified: Duplicate transaction_id ignored without double-credit.'
          : 'Webhook accepted & recorded in payment_transactions!',
      );
      await loadAll();
      await onOrdersChanged();
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Webhook test failed');
    }
  };

  const handleCodStatus = async (orderId: number, status: 'pending_settlement' | 'settled' | 'disputed') => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}/cod-settlement`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onToast(`COD settlement marked ${status.replace('_', ' ')}`);
      await onOrdersChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const codOrders = orders.filter((o) => o.paymentMethod === 'cod');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'gateways', label: 'Payment Gateways', icon: CreditCard },
            { id: 'couriers', label: 'Courier APIs', icon: Truck },
            { id: 'transactions', label: `Webhook Logs (${txs.length})`, icon: Webhook },
            { id: 'cod', label: `COD Reconciliation (${codOrders.length})`, icon: CheckCircle2 },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSub(t.id as typeof sub)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                sub === t.id
                  ? 'bg-[#16A34A] border-[#16A34A] text-white'
                  : 'bg-white dark:bg-[#0D2B1B] border-slate-200 dark:border-[#1E4630] text-slate-700 dark:text-emerald-100'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {(sub === 'gateways' || sub === 'couriers') && (
          <button
            type="button"
            disabled={saving || !cfg}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save API Config'}
          </button>
        )}
      </div>

      {/* PAYMENT GATEWAYS */}
      {sub === 'gateways' && cfg && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* SSLCommerz */}
          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">SSLCommerz</h3>
              <button
                type="button"
                onClick={() =>
                  setCfg({
                    ...cfg,
                    payments: { ...cfg.payments, sslcommerz: { ...cfg.payments.sslcommerz, enabled: !cfg.payments.sslcommerz.enabled } },
                  })
                }
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${cfg.payments.sslcommerz.enabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200 text-slate-600'}`}
              >
                {cfg.payments.sslcommerz.enabled ? 'ENABLED' : 'OFF'}
              </button>
            </div>
            <div className="flex gap-2">
              {(['sandbox', 'live'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCfg({ ...cfg, payments: { ...cfg.payments, sslcommerz: { ...cfg.payments.sslcommerz, mode: m } } })}
                  className={`flex-1 py-1.5 rounded-lg font-bold uppercase text-[10px] border ${cfg.payments.sslcommerz.mode === m ? 'bg-[#05190E] text-[#22C55E] border-[#16A34A]' : 'border-slate-200 dark:border-[#1E4630]'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <label className="block font-medium">
              Store ID
              <input
                value={cfg.payments.sslcommerz.storeId}
                onChange={(e) => setCfg({ ...cfg, payments: { ...cfg.payments, sslcommerz: { ...cfg.payments.sslcommerz, storeId: e.target.value } } })}
                className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
              />
            </label>
            <label className="block font-medium">
              Store Password {cfg.payments.sslcommerz.storePasswordMasked && <span className="text-[#16A34A] font-mono">({cfg.payments.sslcommerz.storePasswordMasked})</span>}
              <input
                type="password"
                value={secrets.sslPassword}
                onChange={(e) => setSecrets({ ...secrets, sslPassword: e.target.value })}
                placeholder="Enter new secret to rotate"
                className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
              />
            </label>
            <p className="font-mono text-[10px] text-slate-500 break-all bg-slate-50 dark:bg-[#072114] p-2 rounded">
              POST /api/webhooks/payment/sslcommerz
            </p>
          </div>

          {/* ShurjoPay */}
          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">ShurjoPay</h3>
              <button
                type="button"
                onClick={() =>
                  setCfg({
                    ...cfg,
                    payments: { ...cfg.payments, shurjopay: { ...cfg.payments.shurjopay, enabled: !cfg.payments.shurjopay.enabled } },
                  })
                }
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${cfg.payments.shurjopay.enabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200 text-slate-600'}`}
              >
                {cfg.payments.shurjopay.enabled ? 'ENABLED' : 'OFF'}
              </button>
            </div>
            <div className="flex gap-2">
              {(['sandbox', 'live'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCfg({ ...cfg, payments: { ...cfg.payments, shurjopay: { ...cfg.payments.shurjopay, mode: m } } })}
                  className={`flex-1 py-1.5 rounded-lg font-bold uppercase text-[10px] border ${cfg.payments.shurjopay.mode === m ? 'bg-[#05190E] text-[#22C55E] border-[#16A34A]' : 'border-slate-200 dark:border-[#1E4630]'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <label className="block font-medium">
              Username
              <input
                value={cfg.payments.shurjopay.username}
                onChange={(e) => setCfg({ ...cfg, payments: { ...cfg.payments, shurjopay: { ...cfg.payments.shurjopay, username: e.target.value } } })}
                className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
              />
            </label>
            <label className="block font-medium">
              API Password {cfg.payments.shurjopay.passwordMasked && <span className="text-[#16A34A] font-mono">({cfg.payments.shurjopay.passwordMasked})</span>}
              <input
                type="password"
                value={secrets.spPassword}
                onChange={(e) => setSecrets({ ...secrets, spPassword: e.target.value })}
                placeholder="Enter new secret to rotate"
                className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
              />
            </label>
            <p className="font-mono text-[10px] text-slate-500 break-all bg-slate-50 dark:bg-[#072114] p-2 rounded">
              POST /api/webhooks/payment/shurjopay
            </p>
          </div>

          {/* aamarPay */}
          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">aamarPay</h3>
              <button
                type="button"
                onClick={() =>
                  setCfg({
                    ...cfg,
                    payments: { ...cfg.payments, aamarpay: { ...cfg.payments.aamarpay, enabled: !cfg.payments.aamarpay.enabled } },
                  })
                }
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${cfg.payments.aamarpay.enabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200 text-slate-600'}`}
              >
                {cfg.payments.aamarpay.enabled ? 'ENABLED' : 'OFF'}
              </button>
            </div>
            <div className="flex gap-2">
              {(['sandbox', 'live'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCfg({ ...cfg, payments: { ...cfg.payments, aamarpay: { ...cfg.payments.aamarpay, mode: m } } })}
                  className={`flex-1 py-1.5 rounded-lg font-bold uppercase text-[10px] border ${cfg.payments.aamarpay.mode === m ? 'bg-[#05190E] text-[#22C55E] border-[#16A34A]' : 'border-slate-200 dark:border-[#1E4630]'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <label className="block font-medium">
              Store ID
              <input
                value={cfg.payments.aamarpay.storeId}
                onChange={(e) => setCfg({ ...cfg, payments: { ...cfg.payments, aamarpay: { ...cfg.payments.aamarpay, storeId: e.target.value } } })}
                className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
              />
            </label>
            <label className="block font-medium">
              Signature Key {cfg.payments.aamarpay.signatureKeyMasked && <span className="text-[#16A34A] font-mono">({cfg.payments.aamarpay.signatureKeyMasked})</span>}
              <input
                type="password"
                value={secrets.apSignature}
                onChange={(e) => setSecrets({ ...secrets, apSignature: e.target.value })}
                placeholder="Enter new secret to rotate"
                className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
              />
            </label>
            <p className="font-mono text-[10px] text-slate-500 break-all bg-slate-50 dark:bg-[#072114] p-2 rounded">
              POST /api/webhooks/payment/aamarpay
            </p>
          </div>

          <div className="lg:col-span-3 rounded-xl bg-emerald-50/70 dark:bg-[#072114] border border-emerald-200 dark:border-[#1E4630] p-3.5 text-xs flex items-center gap-2 text-slate-700 dark:text-emerald-100/85">
            <KeyRound className="w-4 h-4 text-[#16A34A] shrink-0" />
            API secrets remain encrypted/stored on the server only and are strictly masked (`••••XXXX`) in responses. Manual bKash/Nagad/Rocket TrxID verification continues to work alongside gateway webhooks.
          </div>
        </div>
      )}

      {/* COURIER APIS */}
      {sub === 'couriers' && cfg && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          {/* Steadfast */}
          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Steadfast Courier</h3>
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, couriers: { ...cfg.couriers, steadfast: { ...cfg.couriers.steadfast, mode: cfg.couriers.steadfast.mode === 'sandbox' ? 'live' : 'sandbox' } } })}
                className="px-2 py-0.5 rounded bg-[#05190E] text-[#22C55E] font-mono uppercase text-[10px]"
              >
                {cfg.couriers.steadfast.mode}
              </button>
            </div>
            <label className="block font-medium">
              API Key {cfg.couriers.steadfast.apiKeyMasked && <span className="text-[#16A34A] font-mono">({cfg.couriers.steadfast.apiKeyMasked})</span>}
              <input type="password" value={secrets.stfApiKey} onChange={(e) => setSecrets({ ...secrets, stfApiKey: e.target.value })} placeholder="Rotate API key" className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <label className="block font-medium">
              Secret Key {cfg.couriers.steadfast.secretKeyMasked && <span className="text-[#16A34A] font-mono">({cfg.couriers.steadfast.secretKeyMasked})</span>}
              <input type="password" value={secrets.stfSecretKey} onChange={(e) => setSecrets({ ...secrets, stfSecretKey: e.target.value })} placeholder="Rotate Secret key" className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label>Inside Dhaka (৳)<input type="number" value={cfg.couriers.steadfast.insideDhakaCharge} onChange={(e) => setCfg({ ...cfg, couriers: { ...cfg.couriers, steadfast: { ...cfg.couriers.steadfast, insideDhakaCharge: Number(e.target.value) } } })} className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
              <label>Outside Dhaka (৳)<input type="number" value={cfg.couriers.steadfast.outsideDhakaCharge} onChange={(e) => setCfg({ ...cfg, couriers: { ...cfg.couriers, steadfast: { ...cfg.couriers.steadfast, outsideDhakaCharge: Number(e.target.value) } } })} className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
            </div>
          </div>

          {/* Pathao */}
          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Pathao Courier</h3>
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, couriers: { ...cfg.couriers, pathao: { ...cfg.couriers.pathao, mode: cfg.couriers.pathao.mode === 'sandbox' ? 'live' : 'sandbox' } } })}
                className="px-2 py-0.5 rounded bg-[#05190E] text-[#22C55E] font-mono uppercase text-[10px]"
              >
                {cfg.couriers.pathao.mode}
              </button>
            </div>
            <label className="block font-medium">
              Client ID
              <input value={cfg.couriers.pathao.clientId} onChange={(e) => setCfg({ ...cfg, couriers: { ...cfg.couriers, pathao: { ...cfg.couriers.pathao, clientId: e.target.value } } })} className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <label className="block font-medium">
              Client Secret {cfg.couriers.pathao.clientSecretMasked && <span className="text-[#16A34A] font-mono">({cfg.couriers.pathao.clientSecretMasked})</span>}
              <input type="password" value={secrets.pthSecret} onChange={(e) => setSecrets({ ...secrets, pthSecret: e.target.value })} placeholder="Rotate Client secret" className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label>Inside Dhaka (৳)<input type="number" value={cfg.couriers.pathao.insideDhakaCharge} onChange={(e) => setCfg({ ...cfg, couriers: { ...cfg.couriers, pathao: { ...cfg.couriers.pathao, insideDhakaCharge: Number(e.target.value) } } })} className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
              <label>Outside Dhaka (৳)<input type="number" value={cfg.couriers.pathao.outsideDhakaCharge} onChange={(e) => setCfg({ ...cfg, couriers: { ...cfg.couriers, pathao: { ...cfg.couriers.pathao, outsideDhakaCharge: Number(e.target.value) } } })} className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
            </div>
          </div>

          {/* RedX */}
          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">RedX Parcel</h3>
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, couriers: { ...cfg.couriers, redx: { ...cfg.couriers.redx, mode: cfg.couriers.redx.mode === 'sandbox' ? 'live' : 'sandbox' } } })}
                className="px-2 py-0.5 rounded bg-[#05190E] text-[#22C55E] font-mono uppercase text-[10px]"
              >
                {cfg.couriers.redx.mode}
              </button>
            </div>
            <label className="block font-medium">
              Access Token {cfg.couriers.redx.accessTokenMasked && <span className="text-[#16A34A] font-mono">({cfg.couriers.redx.accessTokenMasked})</span>}
              <input type="password" value={secrets.rdxToken} onChange={(e) => setSecrets({ ...secrets, rdxToken: e.target.value })} placeholder="Rotate Access token" className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label>Inside Dhaka (৳)<input type="number" value={cfg.couriers.redx.insideDhakaCharge} onChange={(e) => setCfg({ ...cfg, couriers: { ...cfg.couriers, redx: { ...cfg.couriers.redx, insideDhakaCharge: Number(e.target.value) } } })} className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
              <label>Outside Dhaka (৳)<input type="number" value={cfg.couriers.redx.outsideDhakaCharge} onChange={(e) => setCfg({ ...cfg, couriers: { ...cfg.couriers, redx: { ...cfg.couriers.redx, outsideDhakaCharge: Number(e.target.value) } } })} className="mt-1 w-full h-9 px-2 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
            </div>
            <p className="text-[11px] text-slate-500">Use one-click &ldquo;Book Courier&rdquo; inside the Orders tab to generate consignments &amp; tracking codes automatically.</p>
          </div>
        </div>
      )}

      {/* WEBHOOK TRANSACTIONS & IDEMPOTENCY TESTER */}
      {sub === 'transactions' && (
        <div className="space-y-4">
          <form onSubmit={handleTestWebhook} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 flex flex-wrap items-end gap-3 text-xs">
            <label className="font-medium">
              Provider
              <select value={testProvider} onChange={(e) => setTestProvider(e.target.value as typeof testProvider)} className="mt-1 block h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]">
                <option value="sslcommerz">SSLCommerz</option>
                <option value="shurjopay">ShurjoPay</option>
                <option value="aamarpay">aamarPay</option>
              </select>
            </label>
            <label className="font-medium">
              Unique transaction_id
              <input required value={testTrxId} onChange={(e) => setTestTrxId(e.target.value)} placeholder="SSL-TEST-1001" className="mt-1 block h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <label className="font-medium">
              Order Code (optional)
              <input value={testOrderCode} onChange={(e) => setTestOrderCode(e.target.value)} placeholder="DG-2026-..." className="mt-1 block h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <button type="submit" className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#16A34A] text-white font-semibold">
              <Send className="w-3.5 h-3.5" /> Test Idempotent Webhook
            </button>
            {testResult && <p className="w-full text-[11px] font-semibold text-[#16A34A] dark:text-[#22C55E]">{testResult}</p>}
          </form>

          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase border-b border-slate-200 dark:border-[#1E4630]">
                <tr>
                  <th className="py-3 px-4">Transaction ID</th>
                  <th className="py-3 px-3">Provider</th>
                  <th className="py-3 px-3">Order</th>
                  <th className="py-3 px-3">Mode</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
                {txs.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">No gateway webhook callbacks recorded yet.</td></tr>
                ) : (
                  txs.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 px-4 font-mono font-semibold">{tx.transactionId}</td>
                      <td className="py-3 px-3 uppercase font-bold">{tx.provider}</td>
                      <td className="py-3 px-3 font-mono">{tx.orderCode || '—'}</td>
                      <td className="py-3 px-3 uppercase text-[10px]">{tx.mode}</td>
                      <td className="py-3 px-3"><span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 uppercase text-[10px] font-bold">{tx.status}</span></td>
                      <td className="py-3 px-4 text-right font-mono font-bold">{formatBDT(tx.amount, lang)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COD SETTLEMENT & RECONCILIATION */}
      {sub === 'cod' && (
        <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[700px]">
            <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase border-b border-slate-200 dark:border-[#1E4630]">
              <tr>
                <th className="py-3 px-4">Order</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Courier / Tracking</th>
                <th className="py-3 px-3 text-right">COD Amount</th>
                <th className="py-3 px-3">Settlement Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
              {codOrders.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No Cash on Delivery orders found.</td></tr>
              ) : (
                codOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 px-4 font-mono font-bold">{o.orderCode}</td>
                    <td className="py-3 px-3">{o.customerName}<span className="block text-[10px] text-slate-500">{o.district}</span></td>
                    <td className="py-3 px-3 font-mono text-[11px]">{o.courierName ? `${o.courierName} · ${o.trackingCode || ''}` : 'Not booked'}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">{formatBDT(o.totalAmount, lang)}</td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${
                        o.codSettlementStatus === 'settled'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : o.codSettlementStatus === 'disputed'
                            ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}>
                        {(o.codSettlementStatus || 'pending_settlement').replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button type="button" onClick={() => void handleCodStatus(o.id, 'settled')} className="px-2 py-1 rounded bg-[#DCFCE7] text-[#15803D] font-semibold">Settle</button>
                      <button type="button" onClick={() => void handleCodStatus(o.id, 'disputed')} className="px-2 py-1 rounded border border-red-300 text-red-600 font-semibold">Dispute</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
