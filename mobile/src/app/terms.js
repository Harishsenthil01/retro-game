import TextPage from '../platform/TextPage';

/** The rules for everybody who plays. */
export default function Terms() {
  return <TextPage area="terms" parts={['kind', 'reports', 'yours', 'game', 'account', 'care']} />;
}
