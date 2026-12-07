/**
 * The ITSC 4155 Lucky 13 team. Seeded users get a GitHub account row with
 * these ids, so each person's real GitHub sign-in opens their seeded user.
 */
export const TEAM = [
  { login: "dudebehinddude", githubId: 66212375 },
  { login: "cgriff92", githubId: 196564794 },
  { login: "Tbercher", githubId: 181278771 },
  { login: "Beowwolfe", githubId: 183566878 },
  { login: "silyas-uncc", githubId: 260308513 },
] as const;

export type TeamLogin = (typeof TEAM)[number]["login"];
