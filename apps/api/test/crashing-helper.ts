process.on("message", (message: string) => {
  if (message === "crash") process.exit(1);
  if (message === "hang") for (;;);
  if (message === "fail") process.send?.({ ok: false, error: "No" });
  // Helpers open files from strangers, so they must not know any secrets.
  else if (message === "environment")
    process.send?.({ ok: true, value: "DATABASE_URL" in process.env });
  else process.send?.({ ok: true, value: message });
});
process.on("disconnect", () => process.exit());
