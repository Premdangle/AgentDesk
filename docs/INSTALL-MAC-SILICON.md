# AgentDesk — Installation Guide

For Mac with Apple Silicon (M1 / M2 / M3 / M4)

---

## What you need

```text
AgentDesk-1.0.0.dmg
```

---

## Install

1. Double-click `AgentDesk-1.0.0.dmg`
2. Drag **AgentDesk** into the **Applications** folder
3. Eject the disk image (`Cmd+E`)

---

## First launch (required)

macOS will block the app because it is unsigned. Run this once in **Terminal**:

```bash
xattr -cr /Applications/AgentDesk.app
```

Then double-click **AgentDesk** in Applications to open it.

---

## Setup

1. Click **Open Workspace** → pick any folder on your Mac
2. **Settings → API Keys** → add a key (Gemini and Groq have free tiers)
3. Click **+ New Agent** → name it → pick a model → **Create**
4. Type in the chat box and press **Enter**

---

## System Requirements

| | |
|---|---|
| **Chip** | M1, M2, M3, or M4 |
| **macOS** | 12 Monterey or later |
| **RAM** | 8 GB minimum |
| **Storage** | 500 MB free |
