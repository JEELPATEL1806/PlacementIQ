import { useState } from 'react';
import { KeyRound, Trash2 } from 'lucide-react';
import api, { errorMessage } from '../api';
import { useAuth } from '../auth.jsx';
import { Alert, Button, Card, Field, PageHeader, inputClass, useToast } from '../components/ui.jsx';

export default function Settings() {
  const toast = useToast();
  const { user, logout } = useAuth();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleting, setDeleting] = useState(false);

  const changePassword = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error('New password and confirmation do not match');
    setSaving(true);
    try { await api.post('/auth/change-password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword }); toast.success('Password updated'); setPw({ currentPassword: '', newPassword: '', confirm: '' }); }
    catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };
  const deleteAccount = async () => {
    if (!deletePw) return toast.error('Enter your current password to confirm');
    if (!window.confirm('Delete your account and ALL your data permanently? This cannot be undone.')) return;
    setDeleting(true);
    try { await api.delete('/auth/account', { data: { password: deletePw } }); logout(); }
    catch (err) { toast.error(errorMessage(err)); setDeleting(false); }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Settings" subtitle={`Signed in as ${user.email}`} />
      <Card title="Change password" icon={KeyRound}>
        <form onSubmit={changePassword} className="space-y-4">
          <Field label="Current password"><input type="password" className={inputClass} value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></Field>
          <Field label="New password" hint="At least 8 characters"><input type="password" minLength={8} className={inputClass} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></Field>
          <Field label="Confirm new password"><input type="password" minLength={8} className={inputClass} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required /></Field>
          <Button type="submit" loading={saving}>Update password</Button>
        </form>
      </Card>
      <Card title="Delete account" icon={Trash2}>
        <Alert tone="error" className="mb-4">This permanently deletes your profile, resumes, scores, roadmap, chat history, interview preparation and your resume search vectors. You will be logged out.</Alert>
        <div className="flex flex-wrap gap-2"><input type="password" placeholder="Current password" className={`${inputClass} max-w-xs`} value={deletePw} onChange={(e) => setDeletePw(e.target.value)} />
          <Button variant="danger" loading={deleting} onClick={deleteAccount}>Delete my account</Button></div>
      </Card>
    </div>
  );
}
