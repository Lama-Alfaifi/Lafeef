export interface FirebaseSettings {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const REQUIRED = ["apiKey", "authDomain", "projectId", "appId"] as const;
const OPTIONAL = ["storageBucket", "messagingSenderId"] as const;

/** Visible ASCII only: anything else (spaces, quotes, Arabic or invisible characters) breaks the HTTP headers the SDK sends. */
const SAFE_VALUE = /^[\x21-\x7e]+$/;

/**
 * Names (never values) of settings that are missing or contain characters Firebase cannot send.
 * A bad `appId` makes the browser reject every sign-in request before it leaves the page,
 * which Firebase reports as a misleading "network request failed".
 */
export function invalidFirebaseSettings(settings: FirebaseSettings): string[] {
  const bad: string[] = REQUIRED.filter((k) => !settings[k] || !SAFE_VALUE.test(settings[k]!));
  for (const k of OPTIONAL) {
    const v = settings[k];
    if (v && !SAFE_VALUE.test(v)) bad.push(k);
  }
  return bad;
}