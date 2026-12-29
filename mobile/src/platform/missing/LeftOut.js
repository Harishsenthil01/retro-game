import { Redirect } from 'expo-router';

/** Stands in for the screens of a game that this version of the app doesn't have (metro.config.js). */
export default function LeftOut() {
  return <Redirect href="/hub" />;
}
