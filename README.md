# Spectra Lumen ZX

[![Latest Release](https://img.shields.io/github/v/release/lkghost7/SpectraLumenZX?label=release&color=2f7df6)](https://github.com/lkghost7/SpectraLumenZX/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-3ddc97.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078d4.svg)](https://github.com/lkghost7/SpectraLumenZX/releases/latest)

Open-source, free **ZX Spectrum 48K / 128K / Pentagon 128 (TR-DOS)** emulator with built-in 2-player online netplay, an on-demand game catalog, **Spectra Lumen Plus** enhanced mode, custom smoothing filters, EN / RU / ES interface, and instant hot-updates without restarting.

---

## Download

<p>
  <a href="https://github.com/lkghost7/SpectraLumenZX/releases/latest/download/SpectraLumenZX.exe">
    <img src="https://img.shields.io/badge/%E2%AC%87%20DOWNLOAD%20SpectraLumenZX.exe-Windows%2010%2F11-2ea043?style=for-the-badge&logo=windows&logoColor=white" height="44" alt="Download SpectraLumenZX.exe" />
  </a>
</p>

- **[Latest Release & Changelog](https://github.com/lkghost7/SpectraLumenZX/releases/latest)**
- **Single portable `.exe`** — no installation and no Python required on Windows 10 / 11 (uses built-in WebView2).

> **Architecture:** The entire emulator is a single self-contained `ZX.html` file (JavaScript core + embedded ROMs). Python is used only as a lightweight native window wrapper.

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/theme-art-keys.jpg" alt="Start Screen & Themes" /><br/>
      <sub><b>Start Screen · Illustrated Theme &amp; Quick Key Remapping</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/plus-mode.jpg" alt="Spectra Lumen Plus" /><br/>
      <sub><b>Spectra Lumen Plus · Enhanced 60–240 Hz Versions</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/catalog-grid.jpg" alt="Built-in Game Catalog" /><br/>
      <sub><b>Built-in Game Catalog · Cover Art Grid</b></sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/catalog-releases.jpg" alt="All Releases Archive" /><br/>
      <sub><b>All Releases View · 16,700+ Titles Table</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/netplay-games.jpg" alt="2-Player Online Netplay" /><br/>
      <sub><b>2-Player Online Netplay · WebRTC Direct / Relay</b></sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/netplay-room.jpg" alt="Netplay Room & Chat" /><br/>
      <sub><b>Netplay Room · Synced CPU Clock, Chat &amp; Infinite Lives</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/filters-light.jpg" alt="Video Filters & Light Theme" /><br/>
      <sub><b>Custom Video Filters &amp; Light Theme</b></sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/start-blue-toolbar.jpg" alt="Dark Theme & Toolbar Customization" /><br/>
      <sub><b>Dark Neon Theme &amp; Customizable Toolbar</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/controls-gamepad.jpg" alt="Controls & Gamepad Setup" /><br/>
      <sub><b>Controls, Gamepad &amp; Hotkey Configuration</b></sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/start-warm.jpg" alt="Warm Theme Start Screen" /><br/>
      <sub><b>Warm Theme Start Screen</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/context-menu-themes.jpg" alt="Context Menu & Theme Switcher" /><br/>
      <sub><b>Right-Click Menu &amp; 15 Built-in Themes</b></sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/theme-retro-collage.jpg" alt="Classic ZX Collage Theme" /><br/>
      <sub><b>Classic ZX Spectrum Collage Theme</b></sub>
    </td>
  </tr>
</table>

---

## Key Features

### Spectra Lumen Plus (`Ctrl+A`)
Enhanced mode for classic titles — *Exolon*, *R-Type*, *Nether Earth*, *Black Raven*, and *Lode Runner 128K*:
- Runs the original Z80 game code with stabilized pacing and smooth frame-interpolated movement (60–240 Hz).
- Includes Kempston Mouse support where applicable (*Black Raven*) and 2-player modes (local or online).

### Built-in Game Catalog (`Ctrl+L`)
Browse games with cover art or switch to the **All Releases** table view (author, year, version, size) covering the full archive.
- Streams on demand in byte ranges from a single hosted ZIP archive — only the index, thumbnails, and the game you click are downloaded.
- Cached locally in `data\cat` for instant offline access.

### 2-Player Online Netplay (`Ctrl+N`)
Built-in lobby with game selection, chat, synced CPU clock, automatic input-delay tuning, and optional infinite lives.
- **WebRTC · Direct (Default):** Photon handles matchmaking, then gameplay runs peer-to-peer with automatic fallback to relay if a direct path is blocked.
- **Epic Online Services (P2P / Relay):** Free global lobbies and direct P2P with automatic Epic relay fallback — no Epic account required (anonymous Device ID login).
- **Photon · Relay:** Routes traffic through the Photon server.
- **Direct IP / Self-Hosted:** Host opens a room and shares their IP (`TCP 47800`, automatic UPnP attempt; also works over Radmin VPN / ZeroTier). Self-host a relay on Linux/VPS via `python3 netrelay.py 47800`.

### Instant Hot-Updates & Feedback
- **Hot-Update:** Check for updates manually via the refresh icon in the footer or *Settings → Updates* (auto-check can be toggled). When an update is available, click the blinking **`Update`** badge in the footer to update both UI and core in ~1 second without restarting.
- **Feedback & Languages:** Send bug reports or feature requests directly from the top bar, and switch UI language between **EN**, **RU**, and **ES** on the fly.

---

## Running from Source / CLI

- `ZX.cmd` — launch via Python 3 (auto-installs `pywebview` on first run).
- `build_exe.cmd` — builds a standalone `SpectraLumenZX.exe` using icons from `icons/`.
- **Browser mode:** open `ZX.html` directly in Edge, Chrome, or Firefox.
- **CLI options:**
  - `run.py game.tap` — open a file directly at startup.
  - `run.py --frame` — use the standard Windows titlebar/frame.
  - `run.py --browser` — launch directly in Edge/Chrome.
  - `run.py --many` — allow multiple instances (single-instance mode is enabled by default).

---

## Supported Formats

Drag and drop any file into the window (or press `Ctrl+O` / Right-Click → *Open file…*). Format is auto-detected from file contents:

| Format | Type | Behavior |
| :--- | :--- | :--- |
| `TAP`, `TZX`, `CSW` | Tape | Auto-types `LOAD ""`; instant trap loading for standard blocks, accelerated real signal for custom loaders |
| `Z80`, `SNA`, `SZX`, `SP`, `SLT` | Snapshot | Instant load (`SLT` supports multi-level data) |
| `TRD`, `SCL`, `FDI`, `UDI` | TR-DOS Disk | Boots Pentagon 128 into TR-DOS and runs `boot` (or the first BASIC program on disk) |
| `$B`, `$C`, … (Hobeta) | Single TR-DOS file | Mounted onto a clean virtual disk and auto-run |
| `ROM` | 16 KB / 32 KB ROM | Replaces the standard system ROM |
| `SCR` | Screen | Displays the screen image |
| `ZIP` | Archive | Launches the first playable file; all entries are accessible from the bottom **files in archive** menu |

- **Swap disk or tape without reset (multi-disk games / Side B):**
  - Inside a ZIP archive: click another disk/tape in **files in archive** to insert it without resetting RAM (use the `↻` button or `Shift+click` to cold-boot from scratch).
  - Separate files: Right-Click → **Insert disk / tape…** (`Ctrl+Shift+O`), or hold `Shift` while dragging and dropping.
- **Limitations:** `+3` disks (`.dsk`), `TD0`, and `RAR` / `7z` archives are not supported. Disk writes stay in memory for the current session (preserved across disk swaps until restart).

---

## Controls & Hotkeys

- **Input Presets:** Click the bottom-right input indicator to cycle `Kempston`, `Sinclair 1`, `Sinclair 2`, `Cursor`, and `QAOP + Space` (applies to gamepad when connected, otherwise keyboard), or toggle **Kempston Mouse** (also auto-detects when any game polls Kempston Mouse ports `0xFADF / 0xFBDF / 0xFFDF`).
- **Default Keyboard:** Arrow keys or `W A S D` for movement, `Left / Right Ctrl` for fire (`Left Shift` = Caps Shift, `Right Shift` = Symbol Shift).
- **Remapping:** Click any key on the start screen to rebind (right-click to reset), or open **Controls (`F8`)** for full keyboard and gamepad configuration.

### Default Hotkeys *(all customizable)*
- `F1` — Restart game *(instant from memory when tape fast-load is active)*
- `F2` / `F3` *(hold)* — Rewind (~30 s buffer) / Fast-forward (`×2`–`×8`)
- `F4` / `Ctrl+O` — Open file
- `Ctrl+Shift+O` — Insert disk / tape without reset
- `F5` / `F7` — Quick save / Quick load state
- `F6` — Mute / Unmute audio
- `F8` — Controls & Gamepad setup
- `F10` — Settings
- `F11` / `Alt+Enter` — Fullscreen
- `F12` — Reset to start screen
- `Esc` — Pause
- `Tab` — On-screen ZX Spectrum keyboard
- `Ctrl+L` — Game catalog
- `Ctrl+A` — Spectra Lumen Plus
- `Ctrl+N` — Online Netplay

---

## Video, CPU & Customization

- **Filters:** None, Bilinear (adjustable), Lumen Vision, `Scale2x / 3x / 4x`, `xBR 2x`, plus custom shaders **Lumen Clear**, **Soft**, and **Silk**.
- **CPU Overclocking:** Z80 clock from `3.5 MHz` (`×1`) to `7.0 MHz` (`×2`) in `0.05` steps (automatically resets to `3.5 MHz` when starting a new game).
- **Frame Blending (Mesh / FPS):** Smooths motion on `>50 Hz` displays (disabled automatically with heavy filters).
- **Themes & Toolbar:** 15 built-in themes in the right-click menu. Right-click the top bar to toggle icons, add up to 5 spacers, reorder via drag-and-drop, and lock the layout.
- **File Associations (Windows):** One-click setup in *Settings → Files* (per-user HKCU, no admin rights needed; `.zip` and `.rom` are left untouched).

---

## Repository Structure

- `dev/` — Source code (`src`), ROMs (`rom`), tests, and build tooling (`python dev/build.py` compiles `ZX.html` and the hot-update bundle).
- `netplay/` — Original `ZxNetplay` (C#) networking core kept unmodified for reference.
- TR-DOS `5.13f` ROM is sourced from the open-source `UnrealSpeccyP` repository.

---

## License, Code Signing & Privacy

- **License:** Open-source under the **[MIT License](LICENSE)**.
- **Code Signing Policy:** Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
- **Privacy:** See **[PRIVACY.md](PRIVACY.md)**. This program does not transmit data to external servers unless explicitly initiated by the user (online netplay, catalog downloads, optional feedback submission, or update checks).
