import {
    GoogleAuthProvider,
    isSignInWithEmailLink,
    signInWithEmailLink,
    signInWithPopup,
    signOut,
} from "firebase/auth";

import { auth } from "./firebase";
import { sendEmailSignInLink } from "./functions";

const EMAIL_LINK_STORAGE_KEY = "syllabyeEmailForSignIn";

/**
 * Launches the Firebase Google OAuth popup sign-in flow and resolves with the
 * signed-in credential (triggering AuthContext's auth-state listener).
 *
 * Instantiates a fresh GoogleAuthProvider on every call instead of mutating a
 * shared singleton so an earlier `login_hint` never leaks into later sign-ins.
 * Uses `login_hint` when an email is known (allowing Google to skip the chooser),
 * and falls back to `prompt: "select_account"` otherwise.
 *
 * @param {string} [loginHint] - Email address pre-selected for Google's account chooser.
 * @returns {Promise<import("firebase/auth").UserCredential>} Resolves when OAuth completes.
 */
export function signInWithGoogle(loginHint) {
    // Use a fresh provider per attempt so custom OAuth parameters stay scoped to this click.
    const googleProvider = new GoogleAuthProvider();
    const normalizedHint = loginHint?.trim().toLowerCase();

    // Hint Google toward the faculty email when available; otherwise force the account picker.
    if (normalizedHint) {
        googleProvider.setCustomParameters({ login_hint: normalizedHint });
    } else {
        googleProvider.setCustomParameters({ prompt: "select_account" });
    }

    return signInWithPopup(auth, googleProvider);
}

/**
 * Requests a one-time email sign-in link from the backend SESv2 callable and
 * remembers the email in localStorage for same-browser confirmation.
 *
 * @param {string} email - Target email address entered or locked on the Login screen.
 * @returns {Promise<string>} Normalized email address passed to the backend.
 */
export async function requestEmailSignInLink(email) {
    const normalizedEmail = email.trim().toLowerCase();
    await sendEmailSignInLink({ email: normalizedEmail });

    try {
        window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, normalizedEmail);
    } catch {
        // Storage may be blocked in strict privacy modes; the callback falls back to ?email=.
    }

    return normalizedEmail;
}

/**
 * Reads the email address previously stored when requesting an email sign-in link.
 *
 * @returns {string} Normalized stored email, or empty string when unavailable.
 */
export function getStoredEmailForSignIn() {
    try {
        return (window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || "").trim().toLowerCase();
    } catch {
        return "";
    }
}

/**
 * Completes a Firebase email-link sign-in from the callback URL, signing out
 * any conflicting active session first so the new account takes effect cleanly.
 *
 * @param {string} actionUrl - Full browser URL containing the Firebase sign-in parameters.
 * @param {string} email - Email address confirming the link recipient.
 * @returns {Promise<import("firebase/auth").UserCredential>} Resolves when sign-in succeeds.
 */
export async function completeEmailSignInLink(actionUrl, email) {
    if (!isSignInWithEmailLink(auth, actionUrl)) {
        const invalidError = new Error("This sign-in link is invalid or incomplete.");
        invalidError.code = "auth/invalid-action-code";
        throw invalidError;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const activeEmail = auth.currentUser?.email?.trim().toLowerCase();

    // Sign out a conflicting session before consuming the one-time link.
    if (auth.currentUser && activeEmail !== normalizedEmail) {
        await signOut(auth);
    }

    const userCredential = await signInWithEmailLink(auth, normalizedEmail, actionUrl);

    try {
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
    } catch {
        // Clearing localStorage is best-effort after successful sign-in.
    }

    return userCredential;
}
