import { useEffect, useState } from "react";
import { fetchAndActivate, getValue } from "firebase/remote-config";
import { ChevronDown, ChevronUp, Filter, XIcon } from "lucide-react";

import { remoteConfig } from "@/firebase/firebase";
import { Button } from "@/shadcn/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/shadcn/ui/collapsible";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupInput,
} from "@/shadcn/ui/input-group";
import { Label } from "@/shadcn/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shadcn/ui/select";
import { Slider } from "@/shadcn/ui/slider";
import { Spinner } from "@/shadcn/ui/spinner";
import { cn } from "cn";


// --------------------------------------------------
// FILTER CONSTANTS & HELPERS
// --------------------------------------------------

const RECENT_REMINDER_WARNING_DAYS = 2;    // Slider <= 2 days turns red to warn about recent reminders.
export const NEVER_REMINDED_SLIDER_VALUE = 31; // Top stop above 30 days; filters strictly to never-reminded.
const MAX_FILTER_PREVIEW_SEARCH_CHARS = 30;    // Truncates preview text without limiting search input length.

/**
 * Formats the current slider numeric stop into a human-readable label.
 *
 * @param {number} sliderValue - Current slider value (0..31).
 * @returns {string} Display label shown above the slider.
 */
function formatSliderLabel(sliderValue) {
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

/**
 * Self-contained collapsible Email Center filter bar (summary, toggle,
 * Collection Period select, Search input, and Last Reminded slider).
 */
function EmailCenterFilters({
    periods,
    periodId,
    onPeriodChange,
    searchQuery,
    onSearchChange,
    sliderDays,
    onSliderDaysChange,
    defaultOpen = true,
}) {
    const [isOpen, setIsOpen] = useState(defaultOpen); // Owns filter bar expand/collapse state.
    const [isLoadingPeriod, setIsLoadingPeriod] = useState(true);

    // Load default collection group from Remote Config while locking the period dropdown.
    useEffect(() => {
        let cancelled = false;

        async function loadDefaultCollectionGroup() {
            try {
                await fetchAndActivate(remoteConfig);
                if (cancelled) return;

                const configuredGroup = getValue(remoteConfig, "currentCollectionGroup").asString().trim();
                const isKnownPeriod = periods.some((period) => period.value === configuredGroup);
                if (isKnownPeriod) {
                    onPeriodChange(configuredGroup);
                }
            } catch (error) {
                console.warn("Unable to load currentCollectionGroup from Remote Config:", error);
            } finally {
                if (!cancelled) {
                    setIsLoadingPeriod(false);
                }
            }
        }

        loadDefaultCollectionGroup();

        return () => {
            cancelled = true;
        };
    }, []);

    // Turn the slider red when recent reminders (<= 2 days) are included.
    const isRecentWarning = sliderDays <= RECENT_REMINDER_WARNING_DAYS;

    const activePeriodLabel = isLoadingPeriod
        ? "Loading period..."
        : (periods.find((period) => period.value === periodId)?.label ?? null);
    const trimmedSearch = searchQuery.trim();
    const searchSummary = trimmedSearch
        ? (trimmedSearch.length > MAX_FILTER_PREVIEW_SEARCH_CHARS
            ? `${trimmedSearch.slice(0, MAX_FILTER_PREVIEW_SEARCH_CHARS)}…`
            : trimmedSearch)
        : null;
    const filterSummary = [
        activePeriodLabel,
        searchSummary,
        sliderDays > 0 ? formatSliderLabel(sliderDays) : null,
    ].filter(Boolean).join(" · ");

    return (
        <Collapsible open={isOpen} onOpenChange={setIsOpen} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
                <span
                    className="hidden min-w-0 truncate text-sm text-muted-foreground md:inline"
                    title={filterSummary}
                >
                    {filterSummary}
                </span>

                <CollapsibleTrigger
                    render={<Button variant="ghost" className="ml-auto shrink-0" />}
                >
                    <Filter className="h-4 w-4" />
                    Filters
                    {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </CollapsibleTrigger>
            </div>

            <CollapsibleContent>
                <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-3 md:items-start">
                    <div className="space-y-1 mx-1">
                        <Label htmlFor="email-center-period">Collection Period</Label>
                        <Select
                            value={periodId}
                            onValueChange={onPeriodChange}
                            disabled={isLoadingPeriod}
                            items={periods}
                        >
                            <SelectTrigger id="email-center-period" className="h-8 w-full bg-background">
                                {isLoadingPeriod ? (
                                    <div className="flex items-center gap-2">
                                        <Spinner />
                                        <span>Loading Period...</span>
                                    </div>
                                ) : (
                                    <SelectValue placeholder="Select a period" />
                                )}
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
                        <InputGroup className="h-8 bg-background">
                            <InputGroupInput
                                id="email-center-search"
                                type="text"
                                value={searchQuery}
                                onChange={(event) => onSearchChange(event.target.value)}
                                placeholder="Search name or email..."
                            />
                            {searchQuery && (
                                <InputGroupAddon align="inline-end">
                                    <InputGroupButton
                                        variant="ghost"
                                        size="icon-xs"
                                        aria-label="Clear search"
                                        onClick={() => onSearchChange("")}
                                    >
                                        <XIcon className="pointer-events-none" />
                                    </InputGroupButton>
                                </InputGroupAddon>
                            )}
                        </InputGroup>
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
            </CollapsibleContent>
        </Collapsible>
    );
}

export default EmailCenterFilters;
