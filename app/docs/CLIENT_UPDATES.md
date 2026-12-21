# Client 1.0.6

Download: https://tarkov.koddona.ru/downloads/1.0.6/TarkovSquadMapper.exe

Run TarkovSquadMapper.exe directly. No installer or account is required to download updates. Settings and cached data are stored in AppData. Windows WebView2 runtime is required by the UI.

Settings displays the executable version. Check for updates fetches the public release list from https://tarkov.koddona.ru/updates/repos/ObsidianNetwork/Tarkov-Nexus/releases. Download and install verifies SHA-256, replaces the executable and offers a restart. Restart is required to run the new version.

Build: powershell -ExecutionPolicy Bypass -File app/build.ps1
Publish: powershell -ExecutionPolicy Bypass -File app/deploy/publish-client.ps1 -Version 1.0.3

For the next release, update the version in build.ps1, internal/updater/version.go and ui-wails/wails.json. Build and publish with that version. Publishing retains earlier manifests and versioned downloads. Server configuration is backed up before enabling static download routes; nginx is tested before reload.

Validation: Go test suite and frontend suite passed; Windows EXE built; public unauthenticated download was compared with the local SHA-256. Full replacement and restart in a running Windows UI was not exercised.

Old installers, release copies and obsolete packaging were removed with user approval. See release/CLEANUP.txt.

1.0.3: updater initialization restored at startup; stable channel only. Settings shows the installed version, server version, and last-check time. Tests cover public version checks and migration from saved beta settings.

1.0.3: diagnostics navigation removed; group route drawing, deletion, and current-map clear added. Route state is in-memory and scoped to the group. Client and server test suites passed, including a real WebSocket group exchange and browser pointer tests with two map windows. See RELEASE_1.0.3.md for controls.

1.0.4: raid-end events from the log watcher reset all group routes only for the leader. A server epoch rejects delayed edits from previous raids. Alt+X requests game window focus using only FindWindowW and SetForegroundWindow. Process enumeration and process-based minimap lifetime monitoring removed. No process access, memory access, thread attachment or simulated input is used for the game. Focus behavior is unit tested through the window API boundary; an in-game focus check remains necessary.

1.0.5: all 147 exit markers across the 17 map variants have Russian names. POI tooltips/cards use localized names for transits, bosses, containers, switches, hazards and spawn points. Source IDs/names and positions are retained. The complete point catalogue is checked for missing/non-Russian labels; browser coverage verifies visible Customs labels, a formerly technical exit card and unknown-ID fallback. All 48 frontend tests and the Go client suite passed.

1.0.6: observed localhost:44444 serving a legacy local-map page without route controls while the new EXE was available. Server.Start now binds the port synchronously and returns an error on conflict. Main startup aborts overlay initialization and shows a native error before quitting the new instance; it never terminates the older client. Route button label is explicit. Added occupied-port test and an actual large-overlay iframe drawing test. Go suite and 48 existing frontend tests passed, plus the added iframe drawing test.
