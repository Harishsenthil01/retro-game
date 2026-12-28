import { useEffect, useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { Spinner } from '../../kit';
import { RetroScreen } from '../../platform/Screen';
import { keepLink } from '../../platform/social/links';

/** An invitation link was tapped. It is kept until somebody is signed in and connected; state/social.js goes on from there. */
export default function Link() {
  const { token } = useLocalSearchParams();
  const [kept, setKept] = useState(false);
  useEffect(() => { keepLink('get', token).finally(() => setKept(true)); }, [token]);
  return kept ? <Redirect href="/" /> : <RetroScreen><Spinner /></RetroScreen>;
}
