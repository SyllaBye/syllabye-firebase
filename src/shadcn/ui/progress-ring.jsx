function ProgressRing({
    value,
    size = 72,
    stroke = 6,
    color = "text-green-600 dark:text-green-500",
    label,
}) {
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const clamped = Math.min(100, Math.max(0, value));
    const offset = circumference - (clamped / 100) * circumference;

    return (
        <div
            className="relative inline-grid place-items-center shrink-0"
            style={{ width: size, height: size }}
            role="progressbar"
            aria-valuenow={clamped}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={label ?? `${clamped}% confidence of a match`}
        >
            <svg width={size} height={size} className="-rotate-90">
                {/* Background track */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={stroke}
                    className="text-muted/40"
                />

                {/* Progress indicator */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    className={`${color} transition-[stroke-dashoffset] duration-500`}
                />
            </svg>

            <span className="absolute text-sm font-semibold tabular-nums">
                {Math.round(clamped)}%
            </span>
        </div>
    );
}


export default ProgressRing;
