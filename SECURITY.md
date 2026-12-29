# Security Policy

## Handling of API Keys

- API keys entered in the Settings dialog are stored only in your browser's `localStorage` (or Electron renderer storage) on your local machine.
- The local Node.js server relays requests to model providers to avoid browser CORS issues and does **not** log or persist API keys to disk.
- Workspace snapshot exports redact API keys before writing the JSON file.
- Never commit real API keys, tokens, or personal snapshots to this repository.

## Reporting a Vulnerability

If you discover a security issue (for example, a local network exposure bug, snapshot redaction bypass, or path traversal in the local server), please report it privately via GitHub Security Advisories on this repository or open a minimal issue without including sensitive details, keys, or exploit payloads. We will respond as soon as possible.
