import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';

export const firebaseConfig = {
  apiKey: 'AIzaSyA7muDz56WLgrXRRZTIEjpLKZhctfsps0M',
  authDomain: 'chitieu-bf915.firebaseapp.com',
  projectId: 'chitieu-bf915',
  storageBucket: 'chitieu-bf915.firebasestorage.app',
  messagingSenderId: '241145119119',
  appId: '1:241145119119:web:4338d2815b4fdea0834bfa',
  measurementId: 'G-QS2C1MXH7N',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);

let analyticsInstance: Analytics | null = null;
if (typeof window !== 'undefined') {
  isAnalyticsSupported()
    .then((ok) => {
      if (ok) analyticsInstance = getAnalytics(firebaseApp);
    })
    .catch(() => {
      // Analytics blocked or unsupported in environment; ignore gracefully
    });
}

export function getFirebaseAnalytics(): Analytics | null {
  return analyticsInstance;
}
