import { useMemo } from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";

import { useUsers } from "@/firebase/hooks";

import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/shadcn/ui/combobox";
import { Skeleton } from "@/shadcn/ui/skeleton";


// selectionMode: "all" | "optional"
// "all"      - selecting the All option is allowed
// "optional" - selecting None is allowed
// Role filters (activeProfessor, activeAdmin, activeDeveloper) combine with OR logic
// and accept true, false, "any" (active or inactive), or null (omit filter).

/**
 * Searchable user Combobox generalized from the former SelectProfessor component.
 * Role filters combine with OR logic and each accepts `true | false | "any" | null`.
 *
 * @param {object} props
 * @param {string} [props.value] Selected user ID (`"all"` or `"none"` in special modes).
 * @param {(value: string) => void} props.onValueChange Called when selection changes.
 * @param {"all" | "optional"} [props.selectionMode="optional"] `"all"` allows an All option; `"optional"` allows a None option.
 * @param {true | false | "any" | null} [props.activeProfessor=null] Filter by `activeProfessor` status.
 * @param {true | false | "any" | null} [props.activeAdmin=null] Filter by `activeAdmin` status.
 * @param {true | false | "any" | null} [props.activeDeveloper=null] Filter by `activeDeveloper` status.
 * @param {string[]} [props.excludeIds=[]] User IDs omitted from the dropdown options.
 * @param {string} [props.placeholder] Input placeholder text.
 * @param {boolean} [props.showClear=true] Whether to render a clear button.
 * @param {boolean} [props.autoFocus=false] Whether to focus the input on mount.
 * @param {string} [props.className] Additional wrapper classes.
 */
function SelectUser({
    value,
    onValueChange,
    selectionMode = "optional",
    activeProfessor = null,
    activeAdmin = null,
    activeDeveloper = null,
    excludeIds = [],
    placeholder,
    showClear = true,
    autoFocus = false,
    className,
}) {
    // Validate Props
    const validModes = ["all", "optional"];

    if (!validModes.includes(selectionMode)) {
        throw new Error(`Invalid selectionMode: ${selectionMode}`);
    }

    // Component Logic
    const { users, isLoading: loading } = useUsers({
        activeProfessor,
        activeAdmin,
        activeDeveloper,
    });

    const sortedUsers = useMemo(() => {
        const excludedSet = new Set(excludeIds);

        return users
            .filter((user) => !excludedSet.has(user.id))
            .sort((a, b) => {
                const lastNameComparison = (a.fields.nameLast ?? "").localeCompare(b.fields.nameLast ?? "");
                if (lastNameComparison !== 0) return lastNameComparison;

                const firstNameComparison = (a.fields.nameFirst ?? "").localeCompare(b.fields.nameFirst ?? "");
                if (firstNameComparison !== 0) return firstNameComparison;

                return (a.fields.email ?? "").localeCompare(b.fields.email ?? "");
            });
    }, [users, excludeIds]);

    const items = useMemo( // Create Combobox items using user UUIDs as values
        () => ComboboxPrimitive.createItems(sortedUsers, {
            getValue: (user) => user.id,
            getLabel: (user) => `${user.fields.nameLast}, ${user.fields.nameFirst}`,
        }),
        [sortedUsers]
    );

    let defaultPlaceholder = "";
    if (selectionMode === "all") {
        defaultPlaceholder = "All users";
    } else if (selectionMode === "optional") {
        defaultPlaceholder = "None";
    }
    const placeholderText = placeholder ?? defaultPlaceholder;

    // Return both the selected user ID and normalized display metadata.
    function handleValueChange(selectedValue) {
        if (selectedValue === null) {
            onValueChange({ value: null, label: placeholderText, data: null });
            return;
        }

        const selectedUser = sortedUsers.find((user) => user.id === selectedValue);
        const response = selectedUser
            ? {
                value: selectedUser.id,
                label: `${selectedUser.fields.nameLast}, ${selectedUser.fields.nameFirst}`,
                data: {
                    nameFirst: selectedUser.fields.nameFirst,
                    nameLast: selectedUser.fields.nameLast,
                    email: selectedUser.fields.email,
                },
            }
            : null;
        onValueChange(response);
    }

    // Render JSX
    return (
        <Combobox
            items={items}
            value={loading ? null : value}
            onValueChange={handleValueChange}
            filter={(user, query) => {
                const search = query.toLowerCase().trim();
                const fullNameOption1 = `${user.fields.nameLast}, ${user.fields.nameFirst}`.toLowerCase();
                const fullNameOption2 = `${user.fields.nameFirst} ${user.fields.nameLast}`.toLowerCase();
                return (
                    fullNameOption1.includes(search) ||
                    fullNameOption2.includes(search) ||
                    user.fields.email?.toLowerCase().includes(search)
                );
            }}
            autoHighlight
        >
            <ComboboxInput
                className={`h-8 w-64 font-normal! ${className ?? ""}`}
                placeholder={loading ? "Loading users..." : placeholderText}
                showClear={showClear}
                autoFocus={autoFocus}
            />

            <ComboboxContent>
                {loading ? (
                    <div className="flex flex-col gap-2 p-2" role="status">
                        <span className="sr-only">Loading users...</span>
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-3/4" />
                    </div>
                ) : (
                    <>
                        <ComboboxEmpty>No items found.</ComboboxEmpty>

                        <ComboboxList>
                            {(user) => (
                                <ComboboxItem
                                    key={user.id}
                                    value={user.id}
                                    className="py-2"
                                >
                                    <div className="flex min-w-0 flex-col gap-0.5">
                                        <span className="font-medium">
                                            {`${user.fields.nameLast}, ${user.fields.nameFirst}`}
                                        </span>

                                        <span className="truncate text-xs text-muted-foreground">
                                            {user.fields.email}
                                        </span>
                                    </div>
                                </ComboboxItem>
                            )}
                        </ComboboxList>
                    </>
                )}
            </ComboboxContent>
        </Combobox>
    );
}

export default SelectUser;
