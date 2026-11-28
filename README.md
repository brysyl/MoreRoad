# MoreRoad — Pre-Commitment Reality Router

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![Hackathon](https://img.shields.io/badge/Hackathon-%23BuildHybridAI%202026-06B6D4)](https://devpost.com)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase%20AI%20Logic-Hybrid%20Inference-F59E0B)](https://firebase.google.com/docs/ai-logic)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6)](https://www.typescriptlang.org/)

> **Git branching for high-stakes decisions.**  
> A local-first **Pre-Commitment Reality Router** powered by the **Firebase AI Logic Hybrid Inference SDK** (`firebase/ai`). MoreRoad intercepts irreversible commitments—such as signing high-burn contracts, accepting scope creep, or locking in major weekly time/cash obligations—redacts sensitive context locally, computes deterministic capacity and unit-economics math on-device, and synthesizes three parallel 90-day counterfactual trajectories (**Shadow-Forks**) with automatic cloud fallback.

---

## Table of Contents

- [Core Thesis & Shadow-Fork Trajectories](#core-thesis--shadow-fork-trajectories)
- [Hybrid AI & System Architecture](#hybrid-ai--system-architecture)
- [Performance & Reliability Engineering](#performance--reliability-engineering)
- [Repository Structure](#repository-structure)
- [Quick Start & Local Development](#quick-start--local-development)
- [Enabling On-Device Gemini Nano in Chrome](#enabling-on-device-gemini-nano-in-chrome)
- [Deploying to Firebase Hosting (Free Spark Plan)](#deploying-to-firebase-hosting-free-spark-plan)
- [Chrome Manifest V3 Extension Setup](#chrome-manifest-v3-extension-setup)
- [Testing & Quality Assurance](#testing--quality-assurance)
- [Security, Privacy & License](#security-privacy--license)

---

## Core Thesis & Shadow-Fork Trajectories

Modern operators and founders commit directly to irreversible paths—contracts, retainers, hiring commitments, and heavy calendar obligations—without simulating second- and third-order operational consequences first.

MoreRoad evaluates a pending commitment against your locally stored **State Vector** (weekly available deep-work hours, burn rate, target effective hourly rate, active project load, and risk tolerance) and produces three **90-day Shadow-Forks**:

| Trajectory | Strategy | What It Reveals |
| :--- | :--- | :--- |
| **Road 0 (Default Impulse)** | Commit immediately as-is | Exposes hidden bottlenecks, weekly bandwidth overload, margin erosion, and delivery slip before you hit **Send** or **Sign**. |
| **Road A (Asymmetric Restructure)** | Apply milestone gates, delay clauses, or scope caps | Preserves upside while reducing downside lock-in, cognitive load debt, and cash-flow exposure. |
| **Road B (Unseen Off-Ramp)** | Delegate, automate, or restructure terms | Surfaces lower-friction or alternative-leverage options that maximize long-term optionality. |

Each trajectory is scored across:
- **90-Day Net Cash Impact** & **Weekly Bandwidth Utilization (%)**
- **Regret Risk Score (`0–100`)**
- **Cognitive Load Debt (`0–100`)**
- **Optionality Preservation Score (`0–100`)**

---

## Hybrid AI & System Architecture

On-device inference is fast, private, and free to execute, but local models are not available on every browser or device. MoreRoad uses **Firebase AI Logic Hybrid Inference** (`getAI` with `GoogleAIBackend` and `prefer_on_device` routing) so local models run when available and seamlessly fall back to cloud Gemini models when they are not.

```mermaid
flowchart TD
    A["Pending Commitment (Contract / Scope / Calendar / Proposal)"] --> B["Tier 1: Local Interceptor & PII Sanitizer (firebase/ai prefer_on_device)"]
    B --> C{"On-Device Model Available?"}
    C -- "Yes (ON_DEVICE)" --> D["Extract Terms & Redact PII Locally"]
    C -- "No / Fallback (IN_CLOUD)" --> E["Firebase App Check + Cloud Gemini Fallback"]
    D --> F["Tier 2: Deterministic TypeScript Constraint Solver (Local Math Core)"]
    E --> F
    F --> G["Tier 3: Anonymized Counterfactual Synthesis (Road 0, Road A, Road B)"]
    G --> H["Sovereign Merge / Discard Gate (IndexedDB Vault + Firestore Sync)"]

```

---

## Architectural Layers
 * Tier 1 — Local Crossroads Interceptor & PII Sanitizer (firebase/ai):
   * Uses getAI(app, { backend: new GoogleAIBackend() }) and getGenerativeModel(ai, { mode: "prefer_on_device" }) to extract commitment hours, deliverables, timelines, and commercial terms while stripping client names, emails, account numbers, and raw sensitive text locally before external requests occur.
   * Chunks long inputs deterministically to stay within on-device context limits and surfaces the live inferenceSource (ON_DEVICE vs. IN_CLOUD) alongside latency telemetry.
 * Tier 2 — Deterministic Constraint Engine (src/engine/deterministicSolver.ts):
   * Pure, auditable TypeScript math combining extracted commitment terms with the user's local State Vector in IndexedDB (idb).
   * Keeps financial, capacity, and score calculations deterministic rather than relying on probabilistic LLM arithmetic.
 * Tier 3 — Counterfactual Synthesis & Firebase Ecosystem:
   * Sends anonymized constraint parameters (never raw unredacted documents or private ledgers) with structured JSON output (responseMimeType: "application/json", responseSchema) to synthesize actionable negotiation adjustments, risk warnings, and off-ramps for Road 0, Road A, and Road B.
   * Integrates Firebase App Check (supporting reCAPTCHA Enterprise and debug tokens for development/testing/judging), Firebase Remote Config (for dynamic routing thresholds and model configuration), Firebase Authentication (anonymous/demo and federated sign-in), and Cloud Firestore (for syncing anonymized decision metadata and merged milestones).
Performance & Reliability Engineering
 * Zero-Latency Local Math First: Deterministic capacity and cash-flow formulas execute synchronously in TypeScript without waiting on network round-trips.
 * Resilient Hybrid Fallback: When Chrome's on-device model is unavailable, downloading, or unsupported on a given machine, prefer_on_device / cloud fallback ensures every user and hackathon judge gets a complete simulation without dead ends.
 * Lean Bundle & Code Splitting: Vite bundles static web assets cleanly for fast CDN delivery via Firebase Hosting on the free Spark plan, while keeping the Manifest V3 Chrome Extension self-contained with zero remote script execution.
 * Human-in-the-Loop Merge/Discard Gate: Users explicitly approve a trajectory to merge into their active plan or discard unchosen forks so experimental branches do not pollute live state.
Repository Structure

```

MoreRoad/
├── .devcontainer/
│   └── devcontainer.json          # Dev container config (Node 22, Firebase CLI)
├── extension/
│   ├── manifest.json              # Chrome Manifest V3 configuration
│   ├── background.ts              # MV3 service worker & message routing
│   ├── content.ts                 # Page/selection commitment trigger detection
│   └── sidepanel.html             # Side-panel entry UI
├── src/
│   ├── components/                # Workbench, trajectory graph, telemetry & merge UI
│   ├── engine/
│   │   ├── deterministicSolver.ts # Pure 90-day capacity, cash & risk math engine
│   │   └── piiSanitizer.ts        # Local entity & PII redaction helpers
│   ├── firebase/
│   │   ├── config.ts              # Firebase app, App Check, Auth, Remote Config & Firestore init
│   │   └── hybridRouter.ts        # Firebase AI Logic hybrid inference & fallback wrapper
│   ├── store/                     # IndexedDB (idb) local State Vector & decision vault
│   ├── App.tsx                    # Main web cockpit application
│   └── main.tsx                   # Application entry point
├── tests/                         # Vitest unit tests (solver, redaction, hybrid fallback)
├── .env.example                   # Required VITE_FIREBASE_* environment template
├── firebase.json                  # Firebase Hosting & rules configuration
├── firestore.rules                # Firestore access & privacy rules
├── LICENSE                        # Apache License 2.0
└── package.json
```

---

## Quick Start & Local Development
Prerequisites
 * Node.js (v20+ or v22+) and npm
 * A Firebase project on the Spark (free) plan with:
   * Firebase AI Logic enabled (Gemini Developer API)
   * Firebase App Check configured (reCAPTCHA Enterprise and/or a registered debug token)
   * Firebase Authentication enabled (e.g., Anonymous sign-in)
   * Cloud Firestore and Remote Config initialized as needed
1. Clone and Install Dependencies
```
git clone https://github.com/brysyl/MoreRoad.git
cd MoreRoad
npm install

```

3. Configure Environment Variables
Copy .env.example to .env and populate your Firebase web app credentials from Firebase Console → Project settings → General → Your apps:


```
cp .env.example .env

VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id
VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=your_recaptcha_enterprise_site_key
VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=optional_local_debug_token
```
---

> Note: Never commit real secret keys or production debug tokens to public repositories. For local testing or hackathon judging, generate a debug token in the Firebase console under App Check → Apps → Manage debug tokens and supply it only when needed.
> 
3. Run the Dev Server
npm run dev


Enabling On-Device Gemini Nano in Chrome
To test true local on-device execution alongside cloud fallback in Chrome:
 * Use a supported version of Google Chrome (Chrome 139+ for Firebase AI Logic web hybrid inference; Chrome 138+ for Chrome extensions).
 * Open chrome://flags/#prompt-api-for-gemini-nano-multimodal-input in the address bar and set it to Enabled.
 * If prompted, also check chrome://flags/#optimization-guide-on-device-model and set it to Enabled BypassPrefRequirement (on supported desktop hardware).
 * Relaunch Chrome and open DevTools (Ctrl+Shift+I on Windows/Linux or Cmd+Option+I on macOS).
 * In the DevTools Console, you can inspect on-device model readiness via await LanguageModel.availability() ("available", "downloadable", or "unavailable").
If on-device Gemini Nano is unavailable or still downloading on your machine, MoreRoad automatically routes through its cloud fallback via Firebase AI Logic so your workflow continues uninterrupted.
Deploying to Firebase Hosting (Free Spark Plan)
Standard Firebase Hosting runs on the no-cost Spark plan without requiring a billing upgrade (unlike Firebase App Hosting or Cloud Functions).
# 1. Install Firebase CLI globally (or run via npx firebase-tools)
npm install -g firebase-tools

# 2. Authenticate with Firebase
firebase login
# Tip: On Termux, SSH, or headless environments, use:
# firebase login --no-localhost

# 3. Link your MoreRoad Firebase project
firebase use --add

# 4. Initialize Hosting if firebase.json is not yet configured (public dir: dist, SPA rewrite: yes)
firebase init hosting

# 5. Build production bundle and deploy Hosting
npm run build
firebase deploy --only hosting

After deployment completes, your app is live at https://<YOUR_PROJECT_ID>.web.app and https://<YOUR_PROJECT_ID>.firebaseapp.com. Remember to add your live hosting domain(s) to Firebase Authentication → Settings → Authorized domains and to your reCAPTCHA Enterprise allowed domains list.
Chrome Manifest V3 Extension Setup
 * Build the extension bundle from the repository root:
   npm run build:extension

   (If your build script outputs to dist/ or extension/dist/, confirm the target folder in package.json.)
 * Open Chrome and navigate to chrome://extensions.
 * Toggle Developer mode ON in the top-right corner.
 * Click Load unpacked and select the built extension directory.
 * Note the generated Extension ID (chrome-extension://<EXTENSION_ID>) and add it to Firebase Authentication → Settings → Authorized domains if using federated sign-in.
Testing & Quality Assurance
Run unit tests and verify production TypeScript compilation before pushing or deploying:
# Run unit and integration test suite
npm test

# Verify strict TypeScript types and production build
npx tsc --noEmit
npm run build

# Security, Privacy & License
 * Local-First Data Handling: Sensitive decision context and personal operational constraints are kept local on-device in IndexedDB, with PII redacted before external cloud requests and only user-approved/anonymized records synced when enabled.
 * App Check Enforcement: Firebase AI Logic enforces Firebase App Check; always configure your web attestation provider (reCAPTCHA Enterprise) and/or debug tokens properly before sharing live links.
 * Open-Source License: This project is licensed under the Apache License 2.0 — see the LICENSE file for full terms.

