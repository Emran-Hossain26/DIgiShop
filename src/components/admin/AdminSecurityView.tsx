import { useEffect, useState } from 'react';
import {
  KeyRound,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  ActiveSessionDTO,
  LoginAttemptDTO,
  SecuritySettingsDTO,
} from '../../shared/types.ts';

export function AdminSecurityView({ onToast }: { onToast: (msg: string) => void }) {
  const [settings, setSettings] = useState<SecuritySettingsDTO>({
    requireAdmin2FA: false,
    maxFailedLogins: 5,
    lockoutMinutes: 15,
    passwordMinLength: 8,
    sessionTimeoutHours: 72,
    duplicateOrderCooldownMin: 3,
  });
  const [sessions, setSessions] = useState<ActiveSessionDTO[]>([]);
  const [attempts, setAttempts] = useState<LoginAttemptDTO[]>([]);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [setupSecret, setSetupSecret] = useState('');
  const [otpUri, setOtpUri] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    try {
      const res = await apiFetch<{
        settings: SecuritySettingsDTO;
        sessions: ActiveSessionDTO[];
        attempts: LoginAttemptDTO[];
        currentUserTotpEnabled: boolean;
        currentUserHasPassword: boolean;
      }>('/api/admin/security/overview');
      setSettings(res.settings);
      setSessions(res.sessions);
      setAttempts(res.attempts);
      setTotpEnabled(res.currentUserTotpEnabled);
      setHasPassword(res.currentUserHasPassword);
    } catch {
      onToast('Failed to load security overview');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/security/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      onToast('Security & rate-limit policy saved!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSetup2FA = async () => {
    try {
      const res = await apiFetch<{ secret: string; otpauthUri: string }>('/api/admin/security/2fa/setup', {
        method: 'POST',
      });
      setSetupSecret(res.secret);
      setOtpUri(res.otpauthUri);
      onToast('Scan or enter the secret in your Authenticator app, then verify.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '2FA setup failed');
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/security/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode }),
      });
      setTotpEnabled(true);
      setSetupSecret('');
      setOtpUri('');
      setTotpCode('');
      onToast('Admin 2FA enabled successfully!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid code');
    }
  };

  const handleDisable2FA = async () => {
    try {
      await apiFetch('/api/admin/security/2fa/disable', { method: 'POST' });
      setTotpEnabled(false);
      onToast('2FA disabled.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to disable 2FA');
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/security/password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      setNewPassword('');
      setHasPassword(true);
      onToast('Strong admin password updated (scrypt hashed).');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Weak password');
    }
  };

  const handleRevokeSession = async (id: number) => {
    try {
      await apiFetch(`/api/admin/security/sessions/${id}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      onToast('Session revoked immediately.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Revoke failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* 2FA Setup Card */}
        <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#16A34A]" /> Admin Two-Factor Authentication (TOTP)
              </h3>
              <p className="text-xs text-slate-500 dark:text-emerald-200/70 mt-0.5">
                RFC 6238 authenticator app protection (Google Authenticator / Authy).
              </p>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${totpEnabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'}`}>
              {totpEnabled ? '2FA Enabled' : '2FA Off'}
            </span>
          </div>

          {!totpEnabled && !setupSecret && (
            <button type="button" onClick={() => void handleSetup2FA()} className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold">
              Set Up Authenticator 2FA
            </button>
          )}

          {setupSecret && (
            <form onSubmit={handleVerify2FA} className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-xs">
              <p className="font-semibold">Add this secret key to your authenticator app:</p>
              <code className="block p-2.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] font-mono text-sm tracking-wider select-all break-all">
                {setupSecret}
              </code>
              {otpUri && (
                <p className="text-[10px] text-slate-500 break-all font-mono">{otpUri}</p>
              )}
              <div className="flex gap-2">
                <input
                  required
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  className="flex-1 h-9 px-3 rounded-lg font-mono text-sm bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]"
                />
                <button type="submit" className="px-4 h-9 rounded-lg bg-[#16A34A] text-white font-bold">Verify &amp; Enable</button>
              </div>
            </form>
          )}

          {totpEnabled && (
            <button type="button" onClick={() => void handleDisable2FA()} className="px-4 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold">
              Disable 2FA
            </button>
          )}

          {/* Strong Password Policy form */}
          <form onSubmit={handlePasswordUpdate} className="pt-4 border-t border-slate-100 dark:border-[#1E4630] space-y-2.5 text-xs">
            <label className="font-bold text-slate-800 dark:text-emerald-100 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-[#16A34A]" /> {hasPassword ? 'Rotate Admin Password' : 'Set Strong Admin Password'}
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower, digit, symbol"
                className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]"
              />
              <button type="submit" className="px-4 h-9 rounded-lg bg-[#05190E] dark:bg-[#16A34A] text-white font-semibold">
                Save
              </button>
            </div>
          </form>
        </div>

        {/* Rate Limit & Security Policy */}
        <form onSubmit={handleSavePolicy} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4 text-xs">
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#16A34A]" /> Brute-Force &amp; Checkout Policies
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <label className="font-medium">
              Max Failed Logins
              <input type="number" min={3} max={20} value={settings.maxFailedLogins} onChange={(e) => setSettings({ ...settings, maxFailedLogins: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <label className="font-medium">
              Lockout Duration (min)
              <input type="number" min={5} max={120} value={settings.lockoutMinutes} onChange={(e) => setSettings({ ...settings, lockoutMinutes: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <label className="font-medium">
              Min Password Length
              <input type="number" min={8} max={32} value={settings.passwordMinLength} onChange={(e) => setSettings({ ...settings, passwordMinLength: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <label className="font-medium">
              Session Timeout (hours)
              <input type="number" min={1} max={720} value={settings.sessionTimeoutHours} onChange={(e) => setSettings({ ...settings, sessionTimeoutHours: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
            <label className="col-span-2 font-medium">
              Duplicate Order Cooldown Window (minutes)
              <input type="number" min={1} max={60} value={settings.duplicateOrderCooldownMin} onChange={(e) => setSettings({ ...settings, duplicateOrderCooldownMin: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
          </div>
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={settings.requireAdmin2FA} onChange={(e) => setSettings({ ...settings, requireAdmin2FA: e.target.checked })} className="w-4 h-4 accent-[#16A34A]" />
            Require 2FA policy for Admin password logins
          </label>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Security Policy'}
          </button>
        </form>
      </div>

      {/* Active Sessions */}
      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-[#1E4630] flex items-center justify-between">
          <h3 className="font-display font-bold text-sm flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#16A34A]" /> Active Sessions ({sessions.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase border-b border-slate-200 dark:border-[#1E4630]">
              <tr>
                <th className="py-2.5 px-4">User</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">IP / Device</th>
                <th className="py-2.5 px-3">Last Active</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-semibold">
                    {s.userName} {s.isCurrent && <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] uppercase font-bold">This Device</span>}
                    <span className="block text-[10px] font-normal text-slate-500">{s.userEmail}</span>
                  </td>
                  <td className="py-2.5 px-3 uppercase text-[10px] font-bold">{s.userRole}</td>
                  <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500 max-w-[220px] truncate">{s.ipAddress} · {s.userAgent}</td>
                  <td className="py-2.5 px-3 text-slate-500">{new Date(s.lastActiveAt).toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => void handleRevokeSession(s.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 font-semibold"
                    >
                      <Trash2 className="w-3 h-3" /> Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Login Attempt History */}
      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-[#1E4630]">
          <h3 className="font-display font-bold text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" /> Recent Login Attempts &amp; Lockouts ({attempts.length})
          </h3>
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase border-b border-slate-200 dark:border-[#1E4630]">
              <tr>
                <th className="py-2 px-4">Identifier</th>
                <th className="py-2 px-3">IP</th>
                <th className="py-2 px-3">Result</th>
                <th className="py-2 px-4 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
              {attempts.length === 0 ? (
                <tr><td colSpan={4} className="py-6 text-center text-slate-500">No password login attempts logged yet.</td></tr>
              ) : (
                attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 px-4 font-mono">{a.identifier}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{a.ipAddress}</td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${a.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
                        {a.success ? 'SUCCESS' : a.reason}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-right text-slate-500">{new Date(a.createdAt).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
