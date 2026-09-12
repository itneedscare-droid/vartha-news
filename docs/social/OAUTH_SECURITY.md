# OAuth Security

AES-256-GCM is used to encrypt OAuth credentials. The keyring must be provided via `SOCIAL_ENCRYPTION_KEYS_JSON` and `SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION`. There is no fallback to other keys.
