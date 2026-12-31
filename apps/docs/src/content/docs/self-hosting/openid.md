---

title: Keycloak and others
description: Let people sign in with Keycloak, Authentik or anything else that speaks OpenID Connect.
---

unite signs people in with every provider that speaks OpenID Connect. One of them can be set up, next to Google and Microsoft.

## Make a client

In Keycloak, in the realm of your company:

1. **Create a client** of the type _OpenID Connect_, with **Client authentication** on and the **Standard flow**.
2. **Enter the redirect URI.** It is `PUBLIC_URL` with `/api/session/oidc/callback` behind it, exactly:

   ```text
   https://unite.example.org/api/session/oidc/callback
   ```

3. **Copy** the settings into `deploy/.env`. The secret is under _Credentials_:

   ```bash
   OIDC_ISSUER=https://login.example.org/realms/company
   OIDC_CLIENT_ID=unite
   OIDC_CLIENT_SECRET=…
   OIDC_NAME=Keycloak
   ```

`OIDC_NAME` is what people read on the button. Then [decide who can join](/docs/self-hosting/sign-in/#decide-who-can-join).

With another provider, the issuer is the address that has `/.well-known/openid-configuration` behind it. unite has to be able to reach
it, and it needs HTTPS, unless it is a container in the same network.

## Confirmed addresses

The provider has to say that the address of somebody is confirmed (`email_verified`), or they cannot sign in. In Keycloak, that is
_Email verified_ at the user. Let nobody confirm an address without a check: whoever has one of your domain can join.
