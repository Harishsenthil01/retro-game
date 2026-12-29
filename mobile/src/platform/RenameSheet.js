import { useEffect, useState } from 'react';
import { useAuth } from '../state/auth';
import { useToast } from '../state/toast';
import { Btn, Field, Row, Sheet } from '../kit';
import { success } from '../lib/haptics';
import { tr } from './language';

/** Both names of a player: the display name, in any script, and the username, which only one player can have and which everybody sees at the table. */
export default function RenameSheet({ open, onClose }) {
  const { user, rename, setDisplayName } = useAuth();
  const toast = useToast();
  const both = user.displayName !== undefined; // an older server only knows the username
  const [shown, setShown] = useState('');
  const [value, setValue] = useState(user.username);
  const [error, setError] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setShown(user.displayName ?? ''); setValue(user.username); setError({}); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const newShown = both && shown.trim() !== (user.displayName ?? '');
  const newName = value.trim() !== user.username;
  const save = async () => {
    setBusy(true);
    setError({});
    let at = 'shown';
    try {
      if (newShown) await setDisplayName(shown.trim());
      at = 'name';
      const u = newName ? await rename(value.trim()) : null;
      success();
      toast(tr('account.rename.done', { name: shown.trim() || u?.username || user.username }), 'success');
      onClose();
    } catch (e) {
      setError({ [at]: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr('account.rename.title')}>
      {both && <Field label={tr('account.rename.shown')} value={shown} onChangeText={setShown} maxLength={24} placeholder={tr('account.rename.shown.enter')} error={error.shown} hint={tr('account.rename.shown.hint')} />}
      <Field label={tr('account.rename.field')} value={value} onChangeText={setValue} autoCapitalize="none" autoCorrect={false} maxLength={20} selectTextOnFocus={!both} autoFocus={!both} onSubmitEditing={save} error={error.name} hint={tr('account.rename.hint')} />
      <Row>
        <Btn title={tr('common.cancel')} variant="ghost" flex onPress={onClose} />
        <Btn title={tr('account.rename.save')} flex loading={busy} disabled={!value.trim() || (!newName && !newShown)} onPress={save} />
      </Row>
    </Sheet>
  );
}
