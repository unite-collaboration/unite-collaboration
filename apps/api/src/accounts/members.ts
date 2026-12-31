import type { Person } from "./providers.js";

/** Who can join, from the settings: whole companies by their domain, and single people by their address. */
export function members() {
  const entries = (process.env.MEMBERS ?? "")
    .toLowerCase()
    .split(",")
    .map((entry) => entry.trim().replace(/^@/, ""))
    .filter(Boolean);
  const wrong = entries.find((entry) => !/^([^\s@]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(entry));
  if (wrong || !entries.length) {
    throw new Error("MEMBERS has to name who can join, such as example.org or anna@gmail.com");
  }
  if (entries.includes("gmail.com")) {
    throw new Error("MEMBERS cannot contain gmail.com, which is everybody. Name single addresses");
  }
  return {
    domains: entries.filter((entry) => !entry.includes("@")),
    addresses: entries.filter((entry) => entry.includes("@")),
  };
}

/** Whether somebody with this address could ever sign in. Who they really are, only their provider can say. */
export function couldJoin(email: string): boolean {
  const { domains, addresses } = members();
  return addresses.includes(email) || domains.includes(email.split("@")[1] ?? "");
}

/**
 * Anybody can make a Google account with an address from elsewhere, and keeps it when that address is taken
 * away. So an address says something only where Google itself decides about it: at Gmail, and in a company
 * that uses Google Workspace. Only for the latter does Google name the company. The other providers speak only for the company
 * itself, see `providers.ts`, so it is always named.
 */
export function mayJoin({ email, company }: { email: string } & Pick<Person, "company">): boolean {
  const { domains, addresses } = members();
  if (company && domains.includes(company)) return true;
  return (company !== undefined || email.endsWith("@gmail.com")) && addresses.includes(email);
}
