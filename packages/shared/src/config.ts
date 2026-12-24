/**
 * Values the SRS marks as "proposed" (section 10.2): the team has not decided
 * them yet. Change them here only; nothing else in the code repeats them.
 */
export const GAME_CONFIG = {
  /** BR-02 */
  passwordMinLength: 8,
  /** BR-05: failed logins in a row before the email is locked for a while. */
  maxFailedLogins: 5,
  loginLockMinutes: 15,
  verifyTokenHours: 24,
  resetTokenMinutes: 60,
  sessionHours: 12,
  /** NFR-02: below this for `lowFpsSeconds` the game suggests lower graphics. */
  minFps: 30,
  lowFpsSeconds: 5,
  /** The SRS only promises desktop Chrome and Edge. */
  mobileSupported: false,
  /** US-52: largest 3D file an editor may upload. */
  maxAssetBytes: 20 * 1024 * 1024,
} as const;
