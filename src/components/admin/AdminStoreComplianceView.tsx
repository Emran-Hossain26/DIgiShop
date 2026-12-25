import { useEffect, useState } from 'react';
import { FileCheck2, Save, ShieldCheck, UserCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { Language, PolicyTemplatesDTO } from '../../shared/types.ts';

interface CompliancePayload {
  dbidNumber: string;
  tradeLicenseRef: string;
  tinRef: string;
  officialHotline: string;
  supportHoursEn: string;
  supportHoursBn: string;
  allowGuestCheckout: boolean;
  policies: PolicyTemplatesDTO;
}

const EMPTY_POLICIES: PolicyTemplatesDTO = {
  termsEn: '',
  termsBn: '',
  deliveryEn: '',
  deliveryBn: '',
  returnRefundEn: '',
  returnRefundBn: '',
  afterSalesEn: '',
  afterSalesBn: '',
};

export function AdminStoreComplianceView({
  lang,
  onSaved,
  onToast,
}: {
  lang: Language;
  onSaved: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [form, setForm] = useState<CompliancePayload>({
    dbidNumber: '',
    tradeLicenseRef: '',
    tinRef: '',
    officialHotline: '+880 9611-223344',
    supportHoursEn: 'Sat–Thu, 9:00 AM – 10:00 PM',
    supportHoursBn: 'শনি–বৃহস্পতি, সকাল ৯:০০ – রাত ১০:০০',
    allowGuestCheckout: true,
    policies: EMPTY_POLICIES,
  });
  const [policyLang, setPolicyLang] = useState<'en' | 'bn'>(lang);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ compliance: CompliancePayload }>('/api/admin/settings/compliance')
      .then((res) => {
        setForm({
          dbidNumber: res.compliance.dbidNumber || '',
          tradeLicenseRef: res.compliance.tradeLicenseRef || '',
          tinRef: res.compliance.tinRef || '',
          officialHotline: res.compliance.officialHotline || '',
          supportHoursEn: res.compliance.supportHoursEn || '',
          supportHoursBn: res.compliance.supportHoursBn || '',
          allowGuestCheckout: res.compliance.allowGuestCheckout !== false,
          policies: { ...EMPTY_POLICIES, ...(res.compliance.policies ?? {}) },
        });
      })
      .catch(() => onToast('Failed to load compliance settings'))
      .finally(() => setLoading(false));
  }, [onToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings/compliance', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      onToast('Compliance, DBID, guest checkout & policies saved!');
      await onSaved();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] text-sm text-slate-500">
        Loading BD compliance &amp; policy templates...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* BD Compliance & DBID */}
      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#16A34A]" />
              {lang === 'bn'
                ? 'বাংলাদেশ DBID ও ব্যবসায়িক নিবন্ধন তথ্য'
                : 'Bangladesh DBID & Business Compliance'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-emerald-200/70 mt-0.5">
              Displayed cleanly as verified trust badges in the footer, About Us, and Checkout.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, allowGuestCheckout: !f.allowGuestCheckout }))}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
              form.allowGuestCheckout
                ? 'bg-[#DCFCE7] border-[#16A34A] text-[#15803D] dark:bg-[#163E28] dark:text-[#22C55E]'
                : 'bg-slate-100 border-slate-300 text-slate-600 dark:bg-[#072114] dark:border-[#1E4630] dark:text-slate-300'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Allow Guest Checkout: {form.allowGuestCheckout ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <label className="block font-medium text-slate-700 dark:text-emerald-100">
            DBID Registration Number
            <input
              value={form.dbidNumber}
              onChange={(e) => setForm({ ...form, dbidNumber: e.target.value })}
              placeholder="e.g. DBID-102938475"
              className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
            />
          </label>
          <label className="block font-medium text-slate-700 dark:text-emerald-100">
            Trade License Reference
            <input
              value={form.tradeLicenseRef}
              onChange={(e) => setForm({ ...form, tradeLicenseRef: e.target.value })}
              placeholder="e.g. TRAD/DNCC/045123/2026"
              className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
            />
          </label>
          <label className="block font-medium text-slate-700 dark:text-emerald-100">
            e-TIN / BIN Reference
            <input
              value={form.tinRef}
              onChange={(e) => setForm({ ...form, tinRef: e.target.value })}
              placeholder="e.g. 582910483920"
              className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
            />
          </label>
          <label className="block font-medium text-slate-700 dark:text-emerald-100">
            Official Hotline
            <input
              value={form.officialHotline}
              onChange={(e) => setForm({ ...form, officialHotline: e.target.value })}
              placeholder="+880 9611-223344"
              className="mt-1 w-full h-10 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
            />
          </label>
          <label className="block font-medium text-slate-700 dark:text-emerald-100">
            After-Sales Support Hours (EN)
            <input
              value={form.supportHoursEn}
              onChange={(e) => setForm({ ...form, supportHoursEn: e.target.value })}
              className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
            />
          </label>
          <label className="block font-medium text-slate-700 dark:text-emerald-100">
            After-Sales Support Hours (বাংলা)
            <input
              value={form.supportHoursBn}
              onChange={(e) => setForm({ ...form, supportHoursBn: e.target.value })}
              className="mt-1 w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-sm"
            />
          </label>
        </div>
      </div>

      {/* Bilingual Policy Templates */}
      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#16A34A]" />
              {lang === 'bn' ? 'দ্বিভাষিক পলিসি টেমপ্লেট (EN / বাংলা)' : 'Bilingual Policy Templates (EN / বাংলা)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-emerald-200/70">
              Live-synced to storefront policy pages (/policies/*) and footer links.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]">
            {(['en', 'bn'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setPolicyLang(code)}
                className={`px-3 py-1 rounded-md text-xs font-bold ${
                  policyLang === code
                    ? 'bg-[#16A34A] text-white'
                    : 'text-slate-600 dark:text-emerald-200'
                }`}
              >
                {code === 'en' ? 'English' : 'বাংলা'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {[
            {
              key: policyLang === 'en' ? 'termsEn' : 'termsBn',
              label: policyLang === 'en' ? 'Terms & Conditions (EN)' : 'শর্তাবলী (বাংলা)',
            },
            {
              key: policyLang === 'en' ? 'deliveryEn' : 'deliveryBn',
              label: policyLang === 'en' ? 'Delivery Timeline Policy (EN)' : 'ডেলিভারি সময়সীমা (বাংলা)',
            },
            {
              key: policyLang === 'en' ? 'returnRefundEn' : 'returnRefundBn',
              label: policyLang === 'en' ? 'Return / Refund / Replacement (EN)' : 'রিটার্ন / রিফান্ড / রিপ্লেসমেন্ট (বাংলা)',
            },
            {
              key: policyLang === 'en' ? 'afterSalesEn' : 'afterSalesBn',
              label: policyLang === 'en' ? 'After-Sales & Warranty Service (EN)' : 'আফটার-সেলস ও ওয়ারেন্টি সেবা (বাংলা)',
            },
          ].map((field) => (
            <label key={field.key} className="block font-semibold text-slate-700 dark:text-emerald-100">
              {field.label}
              <textarea
                rows={4}
                value={form.policies[field.key as keyof PolicyTemplatesDTO]}
                onChange={(e) =>
                  setForm({
                    ...form,
                    policies: { ...form.policies, [field.key]: e.target.value },
                  })
                }
                className="mt-1.5 w-full p-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-xs leading-relaxed font-normal"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Compliance & Policies'}
          </button>
        </div>
      </div>
    </form>
  );
}
