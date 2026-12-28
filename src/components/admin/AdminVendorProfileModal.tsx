import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  Mail,
  MapPin,
  Package,
  Phone,
  Save,
  ShieldCheck,
  Store,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { formatBDT } from '../../shared/i18n.ts';
import type { Language, VendorDetailDTO } from '../../shared/types.ts';

interface AdminVendorProfileModalProps {
  vendorId: number;
  lang: Language;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
  onToast: (msg: string) => void;
}

function statusStyle(status: string): string {
  if (status === 'approved') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
  if (status === 'pending') return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
  if (status === 'rejected') return 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300';
  return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

export function AdminVendorProfileModal({
  vendorId,
  lang,
  onClose,
  onChanged,
  onToast,
}: AdminVendorProfileModalProps) {
  const [detail, setDetail] = useState<VendorDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [suspendMode, setSuspendMode] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [docBusyId, setDocBusyId] = useState<number | null>(null);
  const [docPreview, setDocPreview] = useState<{ fileName: string; mimeType: string; dataUrl: string } | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiFetch<VendorDetailDTO>(`/api/admin/vendors/${vendorId}`);
      setDetail(res);
      setNotesDraft(res.vendor.adminNotes ?? '');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load vendor profile.');
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const patchVendor = async (patch: Record<string, unknown>) => {
    setActionBusy(true);
    try {
      const res = await apiFetch<{ message?: string; emailSent?: boolean; emailReason?: string | null }>(
        `/api/admin/vendors/${vendorId}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
      );
      let msg = res.message || 'Vendor updated';
      if (!res.emailSent && res.emailReason && res.emailReason !== 'email_not_configured') {
        msg += ` (Email failed: ${res.emailReason})`;
      }
      onToast(msg);
      setRejectMode(false);
      setRejectReason('');
      setSuspendMode(false);
      setSuspendReason('');
      await loadDetail();
      await onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Vendor update failed');
    } finally {
      setActionBusy(false);
    }
  };

  const handleResendEmail = async () => {
    setActionBusy(true);
    try {
      const res = await apiFetch<{ message?: string; emailSent?: boolean; emailReason?: string | null }>(
        `/api/admin/vendors/${vendorId}/resend-email`,
        { method: 'POST' },
      );
      onToast(res.message || 'Vendor email processed');
      await loadDetail();
      await onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not resend vendor email');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveNotes = async () => {
    setActionBusy(true);
    try {
      await apiFetch(`/api/admin/vendors/${vendorId}/notes`, {
        method: 'PATCH',
        body: JSON.stringify({ adminNotes: notesDraft }),
      });
      onToast('Admin notes saved');
      await loadDetail();
      await onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save admin notes');
    } finally {
      setActionBusy(false);
    }
  };

  const fetchDocument = async (docId: number) => {
    const res = await apiFetch<{ fileName: string; mimeType: string; dataBase64: string }>(
      `/api/admin/vendors/${vendorId}/documents/${docId}`,
    );
    const binary = atob(res.dataBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: res.mimeType });
    return { ...res, blob };
  };

  const handleViewDocument = async (docId: number) => {
    setDocBusyId(docId);
    try {
      const { fileName, mimeType, dataBase64, blob } = await fetchDocument(docId);
      if (mimeType.startsWith('image/')) {
        setDocPreview({ fileName, mimeType, dataUrl: `data:${mimeType};base64,${dataBase64}` });
      } else {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not open document');
    } finally {
      setDocBusyId(null);
    }
  };

  const handleDownloadDocument = async (docId: number) => {
    setDocBusyId(docId);
    try {
      const { fileName, blob } = await fetchDocument(docId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName || `vendor-document-${docId}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not download document');
    } finally {
      setDocBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-[1px]">
      <div className="relative w-full max-w-5xl my-4 rounded-2xl border border-slate-200 dark:border-[#1A3E2A] bg-white dark:bg-[#0D2B1B] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 rounded-t-2xl border-b border-slate-200 dark:border-[#1A3E2A] bg-white/95 dark:bg-[#0D2B1B]/95 px-5 py-4 backdrop-blur">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#16A34A]">Vendor Profile</p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
              {detail ? detail.vendor.shopName : 'Loading vendor...'}
              {detail && (
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${statusStyle(detail.vendor.status)}`}>
                  {detail.vendor.status}
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#072114]"
            aria-label="Close vendor profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {loading && !detail ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading vendor profile...</div>
          ) : loadError && !detail ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-red-600">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadDetail()}
                className="px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : detail ? (
            <>
              {/* Action bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-[#1A3E2A] bg-slate-50 dark:bg-[#072114] p-3">
                {detail.vendor.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void patchVendor({ status: 'approved' })}
                    className="px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {detail.vendor.status === 'suspended' ? 'Re-activate & Approve' : 'Approve Vendor'}
                  </button>
                )}
                {detail.vendor.status !== 'rejected' && detail.vendor.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => {
                      setSuspendMode(false);
                      setRejectMode((v) => !v);
                    }}
                    className="px-3 py-2 rounded-lg border border-red-300 dark:border-red-900 text-red-600 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" /> Reject Application
                  </button>
                )}
                {detail.vendor.status === 'approved' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => {
                      setRejectMode(false);
                      setSuspendMode((v) => !v);
                    }}
                    className="px-3 py-2 rounded-lg border border-red-300 dark:border-red-900 text-red-600 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-4 h-4" /> Suspend Vendor
                  </button>
                )}
                {detail.vendor.status === 'approved' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleResendEmail()}
                    className="px-3 py-2 rounded-lg border border-emerald-300 dark:border-[#245339] text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Mail className="w-4 h-4" /> Resend Invite / Approval Email
                  </button>
                )}
                <span className="ml-auto text-[11px] text-slate-500 dark:text-slate-400">
                  Updated {formatDateTime(detail.vendor.updatedAt || detail.vendor.createdAt)}
                </span>
              </div>

              {rejectMode && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                    Reject application — reason will be emailed to the applicant
                  </p>
                  <textarea
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. NID number does not match the uploaded document."
                    className="w-full px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-[#072114] text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={actionBusy || rejectReason.trim().length < 3}
                      onClick={() => void patchVendor({ status: 'rejected', rejectionReason: rejectReason.trim() })}
                      className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      Confirm Rejection & Email
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectMode(false)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {suspendMode && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                    Suspend vendor — reason will be emailed to the vendor
                  </p>
                  <textarea
                    rows={2}
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Reason for suspension (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-[#072114] text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void patchVendor({ status: 'suspended', reason: suspendReason.trim() })}
                      className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      Confirm Suspension & Email
                    </button>
                    <button
                      type="button"
                      onClick={() => setSuspendMode(false)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Summary cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-3">
                  <p className="text-[10px] uppercase text-slate-500 font-semibold flex items-center gap-1">
                    <Wallet className="w-3 h-3" /> Net Payable
                  </p>
                  <p className="font-mono text-base font-bold text-[#16A34A] mt-1">
                    {formatBDT(detail.wallet.netPayable, lang)}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Paid: {formatBDT(detail.wallet.totalPaidOut, lang)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-3">
                  <p className="text-[10px] uppercase text-slate-500 font-semibold">Gross Sales</p>
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-white mt-1">
                    {formatBDT(detail.wallet.grossSales, lang)}
                  </p>
                  <p className="text-[10px] text-amber-600 mt-0.5">Comm: {formatBDT(detail.wallet.totalCommission, lang)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-3">
                  <p className="text-[10px] uppercase text-slate-500 font-semibold flex items-center gap-1">
                    <Package className="w-3 h-3" /> Products
                  </p>
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-white mt-1">
                    {detail.summary.productCount}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">{detail.summary.activeProductCount} active</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-3">
                  <p className="text-[10px] uppercase text-slate-500 font-semibold">Sub-orders</p>
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-white mt-1">
                    {detail.summary.subOrderCount}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {detail.summary.pendingSubOrderCount} pending / {detail.summary.deliveredSubOrderCount} delivered
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Business details */}
                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-3">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Store className="w-4 h-4 text-[#16A34A]" /> Business & KYC Summary
                  </h3>
                  <dl className="space-y-2 text-xs">
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Owner</dt>
                      <dd className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400" /> {detail.vendor.ownerName}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Email</dt>
                      <dd className="font-medium text-slate-900 dark:text-white break-all flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {detail.vendor.email}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Phone</dt>
                      <dd className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> {detail.vendor.phone}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Address</dt>
                      <dd className="font-medium text-slate-900 dark:text-white flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <span>{detail.vendor.address}, {detail.vendor.district}</span>
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">NID Number</dt>
                      <dd className="font-mono font-semibold text-slate-900 dark:text-white break-all">
                        {detail.vendor.nidNumber || detail.vendor.nidOrTradeLicense || '—'}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Trade License</dt>
                      <dd className="font-mono font-semibold text-slate-900 dark:text-white break-all">
                        {detail.vendor.tradeLicenseNumber || '—'}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Telegram Chat ID</dt>
                      <dd className="font-mono text-slate-900 dark:text-white break-all">
                        {detail.vendor.telegramChatId || '—'}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Commission</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{detail.vendor.commissionPercent}%</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-28 shrink-0 text-slate-500">Submitted</dt>
                      <dd className="text-slate-900 dark:text-white">{formatDateTime(detail.vendor.createdAt)}</dd>
                    </div>
                    {detail.vendor.reviewedBy && (
                      <div className="flex gap-2">
                        <dt className="w-28 shrink-0 text-slate-500">Reviewed By</dt>
                        <dd className="text-slate-900 dark:text-white">
                          {detail.vendor.reviewedBy} {detail.vendor.reviewedAt ? `· ${formatDateTime(detail.vendor.reviewedAt)}` : ''}
                        </dd>
                      </div>
                    )}
                    {detail.vendor.rejectionReason && (
                      <div className="flex gap-2">
                        <dt className="w-28 shrink-0 text-slate-500">Last Reason</dt>
                        <dd className="text-red-600 dark:text-red-300 font-medium">{detail.vendor.rejectionReason}</dd>
                      </div>
                    )}
                    {detail.vendor.bannerNote && (
                      <div className="flex gap-2">
                        <dt className="w-28 shrink-0 text-slate-500">Shop Bio</dt>
                        <dd className="text-slate-700 dark:text-slate-200">{detail.vendor.bannerNote}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Linked account + documents */}
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-2">
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#16A34A]" /> Linked User Account
                    </h3>
                    {detail.vendor.linkedUser ? (
                      <div className="text-xs space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {detail.vendor.linkedUser.name}{' '}
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#072114] text-[10px] uppercase text-slate-600 dark:text-slate-300">
                            {detail.vendor.linkedUser.role}
                          </span>
                        </p>
                        <p className="text-slate-500 break-all">{detail.vendor.linkedUser.email}</p>
                        <p className="text-slate-500">
                          {detail.vendor.linkedUser.hasPassword ? 'Password login enabled' : 'No password set'}
                          {detail.vendor.linkedUser.hasGoogle ? ' · Google linked' : ''}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-lg p-2.5 leading-relaxed">
                        No user account is linked yet. Approving this application will link an existing account with the same email, or create a passwordless account and email a one-time set-password invite link.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-2">
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#16A34A]" /> Uploaded Documents ({detail.vendor.documents.length})
                    </h3>
                    {detail.vendor.documents.length === 0 ? (
                      <p className="text-xs text-slate-500">No documents uploaded with this application.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.vendor.documents.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1E4630] bg-slate-50 dark:bg-[#072114] p-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{doc.fileName}</p>
                              <p className="text-[10px] text-slate-500 uppercase">
                                {doc.docType.replace('_', ' ')} · {(doc.fileSize / 1024).toFixed(0)} KB
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={docBusyId === doc.id}
                                onClick={() => void handleViewDocument(doc.id)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-[#245339] text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <Eye className="w-3.5 h-3.5" /> View
                              </button>
                              <button
                                type="button"
                                disabled={docBusyId === doc.id}
                                onClick={() => void handleDownloadDocument(doc.id)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-[#245339] text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <Download className="w-3.5 h-3.5" /> Download
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Admin notes */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-2">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">Internal Admin Notes</h3>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Private notes visible only to admins (verification call notes, document checks, etc.)"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-[#245339] bg-slate-50 dark:bg-[#072114] text-xs text-slate-900 dark:text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={actionBusy || notesDraft === (detail.vendor.adminNotes ?? '')}
                    onClick={() => void handleSaveNotes()}
                    className="px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Notes
                  </button>
                </div>
              </div>

              {/* Recent activity: products, orders, payouts, timeline */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-2">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    Recent Products ({detail.recentProducts.length})
                  </h3>
                  {detail.recentProducts.length === 0 ? (
                    <p className="text-xs text-slate-500">No products listed yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {detail.recentProducts.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 dark:border-[#1A3E2A] pb-1.5 last:border-0">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{p.nameEn}</p>
                            <p className="text-[10px] text-slate-500 font-mono">{p.sku} · Stock {p.stockQty}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono font-semibold text-slate-900 dark:text-white">
                              {formatBDT(p.salePrice ?? p.regularPrice, lang)}
                            </p>
                            <p className="text-[10px] text-slate-500">{p.approvalStatus}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-2">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    Recent Sub-orders & Payouts
                  </h3>
                  {detail.recentSubOrders.length === 0 ? (
                    <p className="text-xs text-slate-500">No sub-orders yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {detail.recentSubOrders.slice(0, 5).map((s) => (
                        <div key={s.id} className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 dark:border-[#1A3E2A] pb-1.5 last:border-0">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white font-mono">{s.subOrderCode}</p>
                            <p className="text-[10px] text-slate-500">{s.customerName} · {s.orderCode}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono font-semibold text-slate-900 dark:text-white">{formatBDT(s.subtotal, lang)}</p>
                            <p className="text-[10px] text-slate-500">{s.status}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {detail.payouts.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-[#1A3E2A] space-y-1">
                      <p className="text-[10px] uppercase font-semibold text-slate-500">Recent Payouts</p>
                      {detail.payouts.slice(0, 3).map((po) => (
                        <div key={po.id} className="flex justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-300">
                            {po.method.toUpperCase()} · {po.reference}
                          </span>
                          <span className="font-mono font-semibold text-[#16A34A]">{formatBDT(po.amount, lang)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Audit timeline */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1A3E2A] p-4 space-y-2">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-[#16A34A]" /> Audit Trail / Timeline ({detail.timeline.length})
                </h3>
                {detail.timeline.length === 0 ? (
                  <p className="text-xs text-slate-500">No timeline entries yet.</p>
                ) : (
                  <ol className="space-y-2">
                    {detail.timeline.map((item) => (
                      <li key={`${item.id}-${item.createdAt}`} className="flex gap-2.5 text-xs">
                        <span className="mt-1.5 w-2 h-2 rounded-full bg-[#16A34A] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-slate-900 dark:text-white">{item.summary}</p>
                          <p className="text-[10px] text-slate-500 flex flex-wrap items-center gap-1.5">
                            <Clock className="w-3 h-3" />
                            {formatDateTime(item.createdAt)} · {item.action} · {item.actorName} ({item.actorRole})
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {docPreview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
          <div className="relative max-w-3xl w-full rounded-2xl bg-white dark:bg-[#0D2B1B] p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3 mb-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{docPreview.fileName}</p>
              <button
                type="button"
                onClick={() => setDocPreview(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#072114]"
                aria-label="Close document preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={docPreview.dataUrl}
              alt={docPreview.fileName}
              className="max-h-[75vh] w-auto mx-auto rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
