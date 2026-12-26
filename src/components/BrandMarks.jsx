/**
 * SyllaBye brand lockup (document + tilted mortarboard mark).
 * Adapts automatically to light and dark theme tokens.
 */
export function SyllaByeMark() {
    return (
        <div className="flex items-center justify-center gap-2.5">
            <svg className="size-8 shrink-0" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <rect x="11" y="19" width="35" height="39" rx="7" className="fill-primary" />
                <path
                    d="M22.5 11L43.5 5.5L59 19.5L38 25L22.5 11Z"
                    strokeWidth="3"
                    strokeLinejoin="round"
                    className="fill-primary stroke-background"
                />
                <path
                    d="M55.8 20.6L55.8 34"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    className="stroke-amber-600 dark:stroke-amber-400"
                />
                <path
                    d="M55.8 32.5C53.9 35.2 52.8 37.3 52.8 39C52.8 40.7 54.1 42 55.8 42C57.5 42 58.8 40.7 58.8 39C58.8 37.3 57.7 35.2 55.8 32.5Z"
                    className="fill-amber-600 dark:fill-amber-400"
                />
                <circle cx="40.8" cy="15.2" r="2.2" className="fill-amber-600 dark:fill-amber-400" />
                <rect x="18" y="34" width="21" height="3.2" rx="1.6" className="fill-background" />
                <rect x="18" y="41.5" width="16" height="3.2" rx="1.6" className="fill-background" />
                <rect x="18" y="49" width="10" height="3.2" rx="1.6" className="fill-amber-600 dark:fill-amber-400" />
            </svg>
            <span className="text-xl font-semibold tracking-tight">SyllaBye</span>
        </div>
    );
}

export function GoogleIcon() {
    return (
        <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
        </svg>
    );
}
