import { emailSchema, type Provider, type ProviderKind, providerKinds } from "@unite/contracts";
import { z } from "zod";
import { isWithinNetwork, publicUrl } from "../public-url.js";

/** Somebody, as the provider knows them. */
export interface Person {
  /** Never changes and never goes to somebody else, unlike an address. */
  id: string;
  /** Undefined if the provider does not vouch for it. Then nobody may come in with it. */
  email: string | undefined;
  name: string | undefined;
  /** Address of their picture. */
  picture?: string | undefined;
  /** The domain of the company this provider speaks for. */
  company: string | undefined;
}

interface Settings {
  name: string;
  /** Who vouches for people. What it says about itself is looked up there. */
  issuer: string;
  clientId: string;
  clientSecret: string;
}

const domainOf = (email: string | undefined) => email?.split("@")[1];

const claimsSchema = z.object({
  iss: z.string(),
  sub: z.string().min(1).max(255),
  email: emailSchema.optional().catch(undefined),
  email_verified: z.boolean().optional().catch(undefined),
  name: z.string().optional().catch(undefined),
  picture: z.string().optional().catch(undefined),
});
const googleSchema = claimsSchema.extend({ hd: z.string().toLowerCase().optional() });
const microsoftSchema = claimsSchema.extend({
  oid: z.uuid(),
  tid: z.uuid(),
  preferred_username: emailSchema.optional().catch(undefined),
  /** Where they have really signed in, if that is not this tenant. */
  idp: z.string().optional(),
  /** 0 for a member of the tenant and 1 for a guest. Only there if the registration of the app asks for it. */
  acct: z.unknown(),
});

/** Whose address this is, only the provider can say, and each says it in its own way. */
const readers: Record<ProviderKind, (claims: unknown) => Person> = {
  google: (claims) => {
    const { sub, email, email_verified, name, picture, hd } = googleSchema.parse(claims);
    return { id: sub, email: email_verified ? email : undefined, name, picture, company: hd };
  },
  /**
   * Only one tenant can sign in, that of the company itself, and there its administrators decide who has which address. With
   * accounts from anywhere, everybody could write the address of somebody else into theirs. That is why guests stay outside too:
   * their address comes from elsewhere.
   */
  microsoft: (claims) => {
    const person = microsoftSchema.parse(claims);
    if (person.acct === undefined) {
      throw new Error(
        "Microsoft does not say who is a guest. Add the optional claim acct to the ID token, see /docs/self-hosting/microsoft/",
      );
    }
    const isMember = person.acct === 0 && (!person.idp || person.idp.includes(person.tid));
    const email = isMember ? (person.email ?? person.preferred_username) : undefined;
    // `sub` is another one for each registration of an app.
    const id = `${person.tid}.${person.oid}`;
    return { id, email, name: person.name, company: domainOf(email) };
  },
  /** Whoever runs unite has chosen this one, so it speaks for the addresses it has confirmed. */
  oidc: (claims) => {
    const { iss, sub, email, email_verified, name } = claimsSchema.parse(claims);
    const confirmed = email_verified ? email : undefined;
    // Another one may count its people in the same way.
    return { id: `${iss} ${sub}`, email: confirmed, name, company: domainOf(confirmed) };
  },
};
export const readPerson = (kind: ProviderKind, claims: unknown) => readers[kind](claims);

/** All of these or none. Undefined for none. */
function settingsOf(...names: string[]): string[] | undefined {
  const values = names.map((name) => process.env[name]?.trim() ?? "");
  if (values.every((value) => !value)) return undefined;
  const missing = names.filter((_, index) => !values[index]);
  if (missing.length) throw new Error(`${missing.join(" and ")} has to be set as well`);
  return values;
}

function google(): Settings | undefined {
  const [clientId = "", clientSecret = ""] =
    settingsOf("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET") ?? [];
  if (!clientId) return undefined;
  // The id is in the address when somebody signs in, so the secret would be public.
  if (clientId.startsWith("GOCSPX-") || clientSecret.endsWith(".apps.googleusercontent.com")) {
    throw new Error(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are mixed up. The id ends with .apps.googleusercontent.com",
    );
  }
  return { name: "Google", issuer: "https://accounts.google.com", clientId, clientSecret };
}

function microsoft(): Settings | undefined {
  const [tenant = "", clientId = "", clientSecret = ""] =
    settingsOf("MICROSOFT_TENANT_ID", "MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET") ?? [];
  if (!tenant) return undefined;
  if (!z.uuid().safeParse(tenant).success) {
    throw new Error(
      "MICROSOFT_TENANT_ID has to be the id of your own tenant, such as 72f988bf-86f1-41af-91ab-2d7cd011db47. With common, organizations or consumers, anybody could claim any address",
    );
  }
  const issuer = `https://login.microsoftonline.com/${tenant.toLowerCase()}/v2.0`;
  return { name: "Microsoft", issuer, clientId, clientSecret };
}

function oidc(): Settings | undefined {
  const [issuer = "", clientId = "", clientSecret = ""] =
    settingsOf("OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET") ?? [];
  if (!issuer) return undefined;
  const address = URL.canParse(issuer) ? new URL(issuer) : undefined;
  const isSafe =
    address?.protocol === "https:" || (address?.protocol === "http:" && isWithinNetwork(address));
  if (!isSafe) {
    throw new Error(
      "OIDC_ISSUER has to start with https://, such as https://login.example.org/realms/company",
    );
  }
  const name = process.env.OIDC_NAME?.trim().slice(0, 40) || "OpenID Connect";
  return { name, issuer, clientId, clientSecret };
}

const readSettings = { google, microsoft, oidc };

/** Undefined if people cannot sign in there. */
export const providerSettings = (kind: ProviderKind) => readSettings[kind]();

/** Where people can sign in, from the settings. There has to be one. */
export function providers(): Provider[] {
  const found = providerKinds.flatMap((kind) => {
    const settings = providerSettings(kind);
    return settings ? [{ kind, name: settings.name }] : [];
  });
  if (!found.length) {
    throw new Error(
      "Nobody could sign in. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or the MICROSOFT_ or OIDC_ settings",
    );
  }
  return found;
}

const isLocal = ({ hostname }: URL) => ["localhost", "127.0.0.1"].includes(hostname);

/**
 * Where Google is. For development, `GOOGLE_STAND_IN` names a server that lets anybody in as anybody, see
 * `dev/google.ts`. An installation for others must never start with it.
 */
export function googleAddresses() {
  const standIn = process.env.GOOGLE_STAND_IN;
  if (!standIn) {
    return {
      signIn: "https://accounts.google.com/o/oauth2/v2/auth",
      api: "https://oauth2.googleapis.com/",
      /** Only the stand-in has one place for them. */
      pictures: undefined,
    };
  }
  const isDevelopment = process.env.NODE_ENV !== "production";
  if (!isDevelopment || !isLocal(publicUrl()) || !isLocal(new URL(standIn))) {
    throw new Error("GOOGLE_STAND_IN is only for development on your own computer");
  }
  const { href, origin } = new URL("/", standIn);
  return {
    signIn: new URL("/auth", standIn).href,
    api: href,
    pictures: origin,
  };
}
