// appUserModelId.ts - the Windows taskbar identity (AppUserModelID) the running app claims.
//
// WHY (owner, 2026-12-09, Malkil's report: a blank icon on the taskbar button, the tray icon fine).
// The NSIS installer stamps every shortcut it makes with `appId` from electron-builder.yml
// (app-builder-lib's installer.nsh: `WinShell::SetLnkAUMI ... ${APP_ID}`). The app itself never
// claimed one, so the running window carried Windows' own exe-derived identity, not the shortcut's:
// a pinned or Start-menu shortcut and the window it starts were two different taskbar apps to
// Windows, which is the known way the button ends up with a generic icon. Claiming the installer's
// id puts the window and its shortcut back under one identity, icon included.
//
// DEV AND E2E keep apart on purpose: an unpackaged electron.exe claiming the installed app's id would
// fold the dev window into the installed app's taskbar group and pinned shortcut. They take the exe's
// own path instead, the idiom electron-vite's template uses (`is.dev ? process.execPath : appId`).
//
// No electron import: pure, so tests/appUserModelId.test.mts pins it against electron-builder.yml.

/** electron-builder.yml `appId`. Never changed (tests/communityIdentity.test.mts); pinned equal by test. */
export const INSTALLER_APP_ID = 'com.cadetmedia.eqcompanion.quest'

/** The id the running app claims: the installer's for the installed app, the exe path otherwise. */
export function appUserModelIdFor(channel: 'prod' | 'dev' | 'e2e', execPath: string): string {
  return channel === 'prod' ? INSTALLER_APP_ID : execPath
}
