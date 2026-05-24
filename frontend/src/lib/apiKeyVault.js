/**
 * ApiKeyVault — provider-key storage abstraction.
 *
 * TODO for Tauri migration:
 *   Replace this prototype implementation with Tauri/OS secure storage:
 *     - Windows Credential Manager
 *     - macOS Keychain
 *     - Linux Secret Service
 *     - or a Tauri secure-storage plugin (e.g. `tauri-plugin-stronghold`)
 *
 * The current prototype delegates to the backend (which currently stores plaintext —
 * NOT production secure). The UI clearly labels this as demo-only.
 */
import { getSettings, updateSettings } from "@/lib/api";

export const apiKeyVault = {
  /**
   * @returns {Promise<null>} we never return the raw key from the backend; this
   * resolves to null but the caller can read `hasKey` to know if one is stored.
   */
  async getKey(/* providerId */) {
    // The backend never echoes the raw key. We don't keep keys in JS memory either.
    return null;
  },

  async setKey(providerId, key) {
    if (!key) return;
    await updateSettings({ provider: providerId, api_key: key });
  },

  async deleteKey(providerId) {
    await updateSettings({ provider: providerId, api_key: "" });
  },

  async hasKey(providerId) {
    try {
      const s = await getSettings();
      return s.provider === providerId && Boolean(s.api_key_set);
    } catch {
      return false;
    }
  },
};

export default apiKeyVault;
