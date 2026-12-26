import { getRemoteConfig } from "firebase-admin/remote-config";
import { logger } from "firebase-functions";


// Default configuration used only when Remote Config cannot be loaded or is invalid.
const DEFAULT_CONFIG = {
    syllabus_matching_model: "gemini-decision-2",
};

// Cache configuration for 15 minutes per Cloud Function instance.
const CACHE_DURATION = 15 * 60 * 1000;

// Maximum time to wait for Remote Config before using defaults.
const CONFIG_LOAD_TIMEOUT = 5 * 1000;

let cachedConfig = null;
let cacheExpiresAt = 0;
let configPromise = null;

/**
 * Retrieves the server configuration from Firebase Remote Config.
 * Caches the configuration for {@link CACHE_DURATION}.
 * Falls back to default values if retrieval or validation fails or takes
 * longer than {@link CONFIG_LOAD_TIMEOUT}.
 *
 * @returns {Promise<{ syllabusMatchingModel: string }>}
 */
export async function getServerConfig() {
    // Return cached configuration if it has not expired.
    if (cachedConfig && Date.now() < cacheExpiresAt) {
        return cachedConfig;
    }

    // Reuse an existing request if another invocation is loading configuration.
    if (configPromise) {
        return withTimeout(configPromise, CONFIG_LOAD_TIMEOUT)
            .catch(() => getDefaultConfig());
    }

    // Retrieve, validate, and cache Remote Config.
    configPromise = loadServerConfig()
        .then(config => {
            // Cache the configuration for the next 15 minutes.
            cachedConfig = config;
            cacheExpiresAt = Date.now() + CACHE_DURATION;

            return config;
        })
        .catch(error => {
            // Fall back to defaults only if Remote Config fails or is invalid.
            logger.warn(
                "Failed to load valid Remote Config. Using defaults.",
                error
            );

            return null;
        })
        .finally(() => {
            // Allow another request after this load completes.
            configPromise = null;
        });

    return withTimeout(configPromise, CONFIG_LOAD_TIMEOUT)
        .then(config => config ?? getDefaultConfig());
}

async function loadServerConfig() {
    // Retrieve and evaluate the published server template.
    const remoteConfig = getRemoteConfig();
    const template = await remoteConfig.getServerTemplate({
        defaultConfig: DEFAULT_CONFIG,
    });

    const config = template.evaluate();

    // Ensure the required model parameter exists in the published template.
    const modelValue = config.getValue("syllabus_matching_model");

    if (
        modelValue.getSource() !== "remote" ||
        !modelValue.asString().trim()
    ) {
        throw new Error(
            "Remote Config parameter 'syllabus_matching_model' is missing or invalid."
        );
    }

    // Return validated configuration.
    return {
        syllabusMatchingModel: modelValue.asString(),
    };
}

function withTimeout(promise, timeout) {
    let timeoutId;

    const timeoutPromise = new Promise((_, reject) => {
        timeoutId = setTimeout(
            () => reject(new Error("Remote Config request timed out.")),
            timeout
        );
    });

    return Promise.race([promise, timeoutPromise])
        .finally(() => clearTimeout(timeoutId));
}

function getDefaultConfig() {
    return {
        syllabusMatchingModel: DEFAULT_CONFIG.syllabus_matching_model,
    };
}