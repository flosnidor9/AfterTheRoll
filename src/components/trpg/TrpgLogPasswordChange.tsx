'use client';

import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { changeTrpgLogPassword } from '@/lib/trpgUpload';

type Post = { folderSlug: string; slug: string; htmlPath: string; encrypted?: boolean };

const FIELD_CLASS = 'mt-1 w-full rounded border border-[var(--atr-line)] bg-[var(--ledger-paper)] px-3 py-2 text-sm text-[var(--ledger-ink)]';
const EMPTY_FIELDS = { currentPassword: '', newPassword: '', passwordConfirm: '', masterKey: '', token: '' };
const FIELDS = [
  { name: 'currentPassword', label: '기존 비밀번호', autoComplete: 'current-password' },
  { name: 'newPassword', label: '새 비밀번호', autoComplete: 'new-password' },
  { name: 'passwordConfirm', label: '새 비밀번호 확인', autoComplete: 'new-password' },
  { name: 'masterKey', label: '마스터키', autoComplete: 'off' },
  { name: 'token', label: 'GitHub access token', autoComplete: 'off' },
] as const;

export default function TrpgLogPasswordChange({ post }: { post: Post }) {
  const { isAdmin, user, loading } = useAuth();
  if (loading || !isAdmin || !user?.emailVerified || !post.encrypted) return null;
  return <PasswordChangeForm key={`${user.uid}/${post.folderSlug}/${post.slug}`} post={post} />;
}

function PasswordChangeForm({ post }: { post: Post }) {
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatus('비밀번호를 확인하고 변경하고 있습니다…');
    try {
      await changeTrpgLogPassword(fields.token.trim(), post, fields.currentPassword, fields.newPassword, fields.passwordConfirm, fields.masterKey);
      setFields(EMPTY_FIELDS);
      setStatus('비밀번호를 변경했습니다. 배포 완료 후 새 비밀번호로 로그를 열 수 있습니다.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '비밀번호 변경 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.form onSubmit={submit} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-6 w-full max-w-[22rem] border-t border-[var(--atr-line)] pt-6">
      <fieldset disabled={busy} className="grid gap-3">
        <legend className="afterroll-meta mb-3 text-sm text-[var(--ledger-muted)]">관리자 · 로그 비밀번호 변경</legend>
        {FIELDS.map(({ name, label, autoComplete }) => (
          <label key={name} className="afterroll-meta block min-w-0 text-sm text-[var(--ledger-muted)]">
            {label}
            <input type={name === 'masterKey' || name === 'token' ? 'password' : 'text'} name={name} required autoComplete={autoComplete} value={fields[name]} onChange={(event) => setFields((previous) => ({ ...previous, [name]: event.target.value }))} className={FIELD_CLASS} />
          </label>
        ))}
      </fieldset>
      <p className="afterroll-meta mt-3 text-xs text-[var(--ledger-soft)]">비공개 로그 저장소의 Contents 읽기·쓰기 권한이 있는 토큰이 필요합니다. 토큰과 마스터키는 저장하지 않습니다. 변경 사항은 배포 완료 후 적용됩니다.</p>
      <p role="status" aria-live="polite" className="afterroll-meta mt-3 break-words text-sm text-[var(--ledger-muted)]">{status}</p>
      <motion.button type="submit" disabled={busy} whileTap={{ scale: 0.98 }} className="ledger-index-tab afterroll-meta mt-3 rounded px-4 py-2 text-sm disabled:opacity-50">
        {busy ? '변경 중…' : '비밀번호 변경 저장'}
      </motion.button>
    </motion.form>
  );
}
