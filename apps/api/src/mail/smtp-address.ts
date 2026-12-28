/** Where emails are sent. An address that cannot be read is never repeated, because it contains the password. */
export function smtpAddress(address = process.env.SMTP_URL): URL | undefined {
  if (!address) return undefined;
  if (!URL.canParse(address) || !/^smtps?:$/.test(new URL(address).protocol)) {
    throw new Error(
      "SMTP_URL has to look like smtp://user:password@smtp.example.org:587. Special characters in the password have to be written as in addresses, such as %40 for @",
    );
  }
  return new URL(address);
}
