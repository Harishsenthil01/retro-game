import { Btn, Row, Sheet, T } from '../kit';
import { useAuth } from '../state/auth';
import { NAMES } from './auth/UserAuthService';
import { tr } from './language';

/** Says what it takes to get back in. */
export default function SignOutSheet({ open, onClose }) {
  const { user, logout } = useAuth();
  const way = ['google', 'apple'].find((x) => user?.providers?.includes(x));
  return (
    <Sheet open={open} onClose={onClose} title={tr('account.signOut.title')}>
      <T v="muted">{tr(way ? 'account.signOut.google' : 'account.signOut.password', { name: user?.username, who: NAMES[way] })}</T>
      <Row>
        <Btn title={tr('common.stay')} variant="second" flex onPress={onClose} />
        <Btn title={tr('account.signOut')} variant="danger" flex onPress={() => { onClose(); logout(); }} />
      </Row>
    </Sheet>
  );
}
