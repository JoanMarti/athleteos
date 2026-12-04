export function Notice({ msg }: { msg: { tone: "ok" | "error" | "info"; text: string } | null }) {
  if (!msg) return null;
  const tone =
    msg.tone === "error" ? "border-bad text-bad" : msg.tone === "ok" ? "border-good text-good" : "border-night text-night";
  return (
    <p role="status" className={`mb-8 border-l-4 bg-white/60 px-4 py-3 font-medium ${tone}`}>
      {msg.text}
    </p>
  );
}
