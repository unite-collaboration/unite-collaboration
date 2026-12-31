declare module "hyphen/*" {
  const language: {
    hyphenateSync(text: string, options?: { minWordLength?: number; hyphenChar?: string }): string;
  };
  export default language;
}
