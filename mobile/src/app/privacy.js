import TextPage from '../platform/TextPage';

/** What the app keeps and what it doesn't. */
export default function Privacy() {
  return <TextPage area="privacy" parts={['account', 'games', 'friends', 'messages', 'voice', 'phone', 'problems', 'never', 'delete']} />;
}
