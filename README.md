# Blood on the Clocktower — Town Square Companion

An unofficial, free, open-source web and standalone Windows companion for running **Blood on the Clocktower** games in person or over the internet.

## Features
- **3-Tier Flexibility**:
  - **Main Display (`botc_display.html`)**: Public Town Square circle, life/ghost vote status, Day/Dusk/Noms timer with synthesized belltower chimes, QR code phone link, and Night Order.
  - **Player Phone (`botc_phone.html`)**: Claim seats, vote & nominate (including Traveler Exile votes & Banshee 2x votes), view secret character cards (with Drunk/Marionette masking & Spy snapshots), 3-for-3 claim generator, and private notes.
  - **Storyteller Grimoire (`botc_grimoire.html`)**: Secret roles, reminder tokens, Demon bluffs, Build Bag with setup modifiers, Fabled & Jinxes, In-Play Night Order filtering, and automated rule checks (Teensyville + Toymaker, Riot Day 3+, Vortox, Legion, Boomdandy, Mastermind, Zombuul, Mayor, Heretic, Atheist, Organ Grinder secret voting).
- **16 Loaded Scripts** (3 Base Editions, 10 Custom Scripts, 3 Teensyville scripts) + **All Characters Almanac**.
- **Room Isolation & Optional Passwords**: Server-wide 10-minute Active Rooms listing with optional password protection (`botc_sync.php` or built into `BOTC-Server.exe`).
- **Standalone Windows Server (`win_exe/BOTC-Server.exe`)**: Single-file, zero-unpack Windows executable that hosts the entire app in memory, opens a clean chromeless app window, minimizes to the system tray, and stops hosting when closed.

## Building `BOTC-Server.exe` on Windows
No external SDKs are required on Windows 10/11 (uses the built-in .NET Framework `csc.exe`):
```powershell
powershell -ExecutionPolicy Bypass -File win_exe\build_exe.ps1
```

## Code Signing Policy
Free code signing provided by [SignPath.io](https://signpath.io), using a certificate by [SignPath Foundation](https://signpath.org).

## Privacy Policy
This program does not transfer any information to other networked systems unless specifically requested by the user (e.g., connecting players/displays over your local network or an explicitly configured sync endpoint). All game state in `BOTC-Server.exe` stays in memory on your machine and is discarded when the server stops.

## Disclaimer
This is an unofficial fan-made companion tool. *Blood on the Clocktower* is a trademark of The Pandemonium Institute.
