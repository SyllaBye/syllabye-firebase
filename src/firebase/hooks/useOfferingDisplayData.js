import { useLayoutEffect, useState } from "react";

import { listenToOfferingDisplayData } from "../listeners";

const INITIAL_STATE = {
    displayData: {},
    isLoading: true,
    error: null,
};

export function useOfferingDisplayData(offerings) {
    const [state, setState] = useState(INITIAL_STATE);

    useLayoutEffect(() => {
        setState(INITIAL_STATE);

        const listener = listenToOfferingDisplayData({
            offerings,
            onChange: setState,
        });

        return () => listener.dispose();
    }, [offerings]);

    return state;
}