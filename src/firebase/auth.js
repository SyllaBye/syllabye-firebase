import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

import { auth } from "./firebase";

/**
 * Launches the Firebase Google OAuth popup sign-in flow and resolves with the
 * signed-in credential (triggering AuthContext's auth-state listener).
 *
 * Instantiates a fresh GoogleAuthProvider on every call instead of mutating a
 * shared singleton so an earlier `login_hint` never leaks into later sign-ins,
 * and forces account selection so Chrome does not silently auto-sign-in with a
 * wrong cached Google account.
 *
 * @param {string} [loginHint] - Email address pre-selected for Google's account chooser.
 * @returns {Promise<import("firebase/auth").UserCredential>} Resolves when OAuth completes.
 */
export function signInWithGoogle(loginHint) {
    // Use a fresh provider per attempt so custom OAuth parameters stay scoped to this click.
    const googleProvider = new GoogleAuthProvider();
    const customParams = { prompt: "select_account" };
    const normalizedHint = loginHint?.trim().toLowerCase();

    // Hint Google toward the faculty email (e.g. from ?email= or manual input) when available.
    if (normalizedHint) {
        customParams.login_hint = normalizedHint;
    }

    googleProvider.setCustomParameters(customParams);
    return signInWithPopup(auth, googleProvider);
}
