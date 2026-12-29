/**
 * Notifications while the app is closed: "Hari wants to play Ace in Cards". They come through Firebase; without its settings in
 * the app (google-services.json) or on the server nothing is asked and nothing is sent, and invitations wait in the app.
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { api } from '../../lib/api';

let N = null; // the package is only loaded where it can work: an Android phone needs Firebase's settings in the app
if (Platform.OS === 'ios' || (Platform.OS === 'android' && Constants.expoConfig?.extra?.firebase)) {
  try {
    N = require('expo-notifications');
    // While the app is open it has a banner of its own for invitations.
    N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }) });
  } catch { N = null; }
}

const LINKS = /^\/(invite\/\d+|chat\/\d+|people(\?tab=\w+)?)$/; // where a notification may lead
const open = (response) => {
  const link = response?.notification?.request?.content?.data?.link;
  if (typeof link === 'string' && LINKS.test(link)) router.push(link);
};

/** `on`: somebody is signed in, has friends, and the server can send. Only then the phone asks whether it may. */
export function useNotifications({ on }) {
  const done = useRef(false);
  useEffect(() => {
    if (!N || !on || done.current) return;
    done.current = true;
    (async () => {
      if (Platform.OS === 'android') await N.setNotificationChannelAsync('friends', { name: 'Friends', importance: N.AndroidImportance.HIGH });
      let { granted } = await N.getPermissionsAsync();
      if (!granted) ({ granted } = await N.requestPermissionsAsync());
      if (!granted) return;
      const { data } = await N.getDevicePushTokenAsync();
      await api('/social/device', { method: 'PUT', body: { token: String(data), platform: Platform.OS } });
    })().catch((e) => { done.current = false; console.log('[notifications]', e?.message); });
  }, [on]);

  useEffect(() => {
    if (!N) return undefined;
    try { open(N.getLastNotificationResponse()); N.clearLastNotificationResponse(); } catch { /* none */ } // the app was opened by a tap on one
    const sub = N.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
}
