export function parseSites(text: string) {
  const all = text.split(/[\s,，;；]+/).filter(Boolean);
  const hosts = new Set<string>();
  const invalid: string[] = [];
  for (const word of all) {
    try {
      const { hostname } = new URL(/^https?:\/\//i.test(word) ? word : "https://" + word);
      const host = hostname.toLowerCase().replace(/^www\./, "");
      if (host.includes(".") && !host.endsWith(".")) hosts.add(host);
      else invalid.push(word);
    } catch {
      invalid.push(word);
    }
  }
  return { hosts: Array.from(hosts), invalid };
}
