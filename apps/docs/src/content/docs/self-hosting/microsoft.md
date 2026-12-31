---

title: Microsoft
description: Let people sign in with the Microsoft account of your company.
---

This is for companies with Microsoft 365 or Entra ID. Do it in the [Entra admin center](https://entra.microsoft.com):

1. **Register an app** under _App registrations_. As the account types, choose **only this organizational directory** (single
   tenant).
2. **Add a redirect URI** of the type _Web_. It is `PUBLIC_URL` with `/api/session/microsoft/callback` behind it, exactly:

   ```text
   https://unite.example.org/api/session/microsoft/callback
   ```

3. **Create a client secret** under _Certificates & secrets_, and copy its value: it is shown only once. It expires, so note
   when you have to make a new one.
4. **Let Microsoft say who is a guest.** Under _Token configuration_, press _Add optional claim_, choose _ID_ and tick `acct`. Without it, nobody
   can sign in, because unite could not tell guests from your own people.
5. **Copy** all three into `deploy/.env`. The first two are on the overview of the app:

   ```bash
   MICROSOFT_TENANT_ID=72f988bf-86f1-41af-91ab-2d7cd011db47
   MICROSOFT_CLIENT_ID=…
   MICROSOFT_CLIENT_SECRET=…
   ```

Then [decide who can join](/docs/self-hosting/sign-in/#decide-who-can-join).

- Only accounts of your own tenant can sign in. `common`, `organizations` and `consumers` are refused, because there
  anybody could give their account an address of your company.
- Guests of your tenant and private Microsoft accounts cannot sign in.
