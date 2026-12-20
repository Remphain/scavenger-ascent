# SCAVENGER

SCAVENGER is an evidence-first investigation, research, and multi-domain intelligence workspace.

## Full Mode vs. Standalone Mode

SCAVENGER detects its runtime mode automatically at startup by sending a short `HEAD /api/health` probe rather than hardcoding a static flag. When you run **`npm start`** (or the development server), the bundled Express server answers and the app enters **Full Mode**, enabling the same-origin allowlisted proxy for **SEC EDGAR**, **CourtListener**, and **OpenCorporates** (with optional API keys kept strictly server-side in environment variables and arbitrary `?url=` open-proxy relays refused) as well as the **Buu Updater** child-process swap worker. When you open the single-file standalone HTML directly (`file://`) or without a running Express server, the app stays in **Standalone Mode**: manual archiving, direct public research sources, local NLP analysis, ADRE, Quick Find, and the 3D Globe continue to work normally, while those three server-proxied adapters and the child-process updater are clearly marked **Server mode only**.
