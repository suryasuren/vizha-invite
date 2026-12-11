export function recoveryArguments(args) {
  const [mode, fingerprint, userId] = args;
  if (
    args.length !== 3 ||
    mode !== "--reconcile" ||
    !/^[a-f0-9]{64}$/.test(fingerprint || "") ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(userId || "")
  )
    throw Error("Use --reconcile <claim fingerprint> <verified account ID>.");
  return { fingerprint, userId };
}
