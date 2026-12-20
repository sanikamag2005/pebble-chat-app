import Constants from 'expo-constants';

// ============================================================
//  SERVER URL - sirf yahi ek jagah change karni hai
// ------------------------------------------------------------
//  Online server (Render) ban jaye to uska URL yahan paste karo:
//      export const SERVER_URL = 'https://pebble-server.onrender.com';
//
//  Khali ('') chhoda to Expo Go me laptop ka IP khud pakad lega
//  (phone aur laptop same Wi-Fi par hone chahiye, server laptop
//  par chalta hua). APK banane se pehle online URL zaroor dalna.
// ============================================================
export const SERVER_URL = '';

const devHost = (
  Constants.expoConfig?.hostUri ||
  Constants.expoGoConfig?.debuggerHost ||
  ''
).split(':')[0];

export const API_URL = SERVER_URL
  ? SERVER_URL.replace(/\/+$/, '')
  : devHost
    ? `http://${devHost}:5000`
    : 'http://192.168.1.10:5000'; // last fallback: apne laptop ka IP
