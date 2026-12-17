# Are You A Liar?

Multi-modal AI lie detector built on **Base44** (TanStack Start + Cloudflare Workers) featuring **frame-by-frame video & lip-reading analysis**, **single-frame facial micro-expression scanning**, and **voice stress & linguistic transcription**, complete with calibrated **Certainty Percentages**.

- **Base44 App ID:** `6b23f00d5931ffbada0280f3`
- **Base44 Editor:** https://app.base44.com/apps/6b23f00d5931ffbada0280f3/editor/preview
- **Repository (Source of Truth):** https://github.com/Zarken33/liar.git

## Features

- **Video & Lip-Reading Scanner (Frame-by-Frame):** Record live from mobile/desktop camera (with front/rear flip + lip-zone alignment HUD) or upload MP4/WebM/MOV clips. Automatically extracts chronological frames and lets you scrub to capture exact custom frames, plus transcribes the audio track for speech-lip alignment.
- **Photo / Face Micro-Scan:** Capture a live snapshot or upload a portrait to detect lip compression, unilateral smirks, eyelid tension, and gaze markers.
- **Voice Stress & Speech Scanner:** Record live audio with a real-time Web Audio API frequency visualizer or upload audio files (MP3, WAV, M4A, WebM) for automatic transcription and linguistic deception marker analysis.
- **Calibrated Certainty Percentage:** Every report separates **Deception Probability (0–100%)** from **Analysis Certainty (0–100%)**, transparently scoring lighting, face visibility, lip clarity, and audio clarity.
- **Case History & Forensic Dossiers:** All scans persist in the `DeceptionScan` Base44 entity with filterable history (`/history`), full frame-by-frame tension timelines (`/scans/$scanId`), and one-click report export.

## Project Structure

- `base44/entities/DeceptionScan.jsonc` — Data schema for persisted forensic scans
- `src/lib/server-fns.js` — Zod-validated TanStack Start server functions (`analyzeDeception`, `listScans`, `getScan`, `deleteScan`)
- `src/lib/frame-extractor.js` — Client-side HTML5 Canvas frame-by-frame video extractor & image compressor
- `src/routes/index.jsx` — Multi-modal scanner home page
- `src/routes/history.jsx` — Filterable Case History archive
- `src/routes/scans.$scanId.jsx` — Full Forensic Dossier page
- `src/routes/guide.jsx` — Methodology & Certainty Calibration guide
- `src/components/scanner/` — Modular capture panels, verdict gauge, Recharts tension timeline, and signal breakdowns
