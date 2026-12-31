export const questions = [
  {
    question: "Who makes unite?",
    answer:
      "It is an experiment by Hey Audience, which turns real interviews into synthetic personas that companies can ask. For unite, we turned many hours of our own meetings into two synthetic personas and worked out all of unite in design sessions with them, in focus groups and interviews. The input comes from them, and Claude wrote the entire code.",
  },
  {
    question: "What does unite cost?",
    answer:
      "Nothing. All of it is open source under the MIT license, and there is no paid edition. You pay for the server it runs on, and for your own plan or API key if you want an agent to take part.",
  },
  {
    question: "Does somebody host it for me?",
    answer:
      "Not yet. Write to hello@heyaudience.app, and you hear from us as soon as that exists. Until then, you need a server with Docker, a bucket for files and a client at Google, Microsoft or Keycloak for signing in. The docs lead you through it.",
  },
  {
    question: "Is it ready?",
    answer:
      "Almost: the first alpha release is close. Everything on this website is there today, but expect changes, and keep backups.",
  },
  {
    question: "What happens to the sound of my meetings?",
    answer:
      "It never leaves your device, not even to your own server. As soon as the text is written, the sound is deleted. If you name a voice, what makes it recognisable goes to your own server, so that the apps of your whole team know it.",
  },
  {
    question: "Do I need AI for it?",
    answer:
      "No. Everything works without an AI service. Speech is understood on your device, and the search for similar things runs on your server. An agent acts only if you ask it to.",
  },
  {
    question: "Which devices does it run on?",
    answer:
      "In every modern browser, also offline. For iPhone, iPad and Mac there are native apps, which you build yourself until they are in the App Store. Recording needs one of them.",
  },
  {
    question: "Who sees what?",
    answer:
      "Everybody in your team sees everything, except for conversations they are not part of and the inbox of others. There are no roles or permissions, so unite is best for teams that trust each other.",
  },
  {
    question: "How do people sign in?",
    answer:
      "With Google, Microsoft, Keycloak or anything else that speaks OpenID Connect, and only those you allow: a whole company or single addresses.",
  },
];
