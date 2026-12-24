import { Input } from "@/shadcn/ui/input";
import { Label } from "@/shadcn/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shadcn/ui/select";
import { Slider } from "@/shadcn/ui/slider";
import { cn } from "cn";


// --------------------------------------------------
// FILTER CONSTANTS & HELPERS
// --------------------------------------------------

const RECENT_REMINDER_WARNING_DAYS = 2;
export const NEVER_REMINDED_SLIDER_VALUE = 31;

export function formatSliderLabel(sliderValue) {
    if (sliderValue >= NEVER_REMINDED_SLIDER_VALUE) {
        return "Never reminded";
    }

    if (sliderValue <= 0) {
        return "0 days (All)";
    }

    return `${sliderValue}+ ${sliderValue === 1 ? "day" : "days"} ago`;
}


// --------------------------------------------------
// COMPONENT
// --------------------------------------------------

function EmailCenterFilters({
    periods,
    periodId,
    onPeriodChange,
    searchQuery,
    onSearchChange,
    sliderDays,
    onSliderDaysChange,
}) {
    const isRecentWarning = sliderDays <= RECENT_REMINDER_WARNING_DAYS;

    return (
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-3 md:items-start">
            <div className="space-y-1 mx-1">
                <Label htmlFor="email-center-period">Collection Period</Label>
                <Select
                    value={periodId}
                    onValueChange={onPeriodChange}
                    items={periods}
                >
                    <SelectTrigger id="email-center-period" className="h-8 w-full bg-background">
                        <SelectValue placeholder="Select a period" />
                    </SelectTrigger>

                    <SelectContent>
                        {periods.map((period) => (
                            <SelectItem key={period.value} value={period.value}>
                                {period.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <div className="space-y-1 mx-1">
                <Label htmlFor="email-center-search">Search Professor</Label>
                <Input
                    id="email-center-search"
                    type="search"
                    value={searchQuery}
                    onChange={(event) => onSearchChange(event.target.value)}
                    placeholder="Search name or email..."
                    className="h-8 bg-background"
                />
            </div>

            <div className="space-y-1.5 mx-1">
                <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="email-center-last-reminded">Last Reminded</Label>
                    <span
                        className={cn(
                            "text-xs font-medium",
                            isRecentWarning ? "text-destructive" : "text-muted-foreground"
                        )}
                    >
                        {formatSliderLabel(sliderDays)}
                    </span>
                </div>

                <Slider
                    id="email-center-last-reminded"
                    min={0}
                    max={NEVER_REMINDED_SLIDER_VALUE}
                    step={1}
                    value={[sliderDays]}
                    onValueChange={(nextValue) => {
                        const value = Array.isArray(nextValue) ? nextValue[0] : nextValue;
                        onSliderDaysChange(value);
                    }}
                    className={cn(
                        "py-1.5 [&_[data-slot=slider-track]]:h-2 [&_[data-slot=slider-track]]:border [&_[data-slot=slider-track]]:border-input [&_[data-slot=slider-track]]:bg-background [&_[data-slot=slider-thumb]]:size-4",
                        isRecentWarning &&
                            "[&_[data-slot=slider-range]]:bg-destructive [&_[data-slot=slider-thumb]]:border-destructive [&_[data-slot=slider-thumb]]:ring-destructive/40"
                    )}
                />

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>0</span>
                    <span>&infin;</span>
                </div>
            </div>
        </div>
    );
}

export default EmailCenterFilters;
