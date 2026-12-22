/** Réseau d'une adresse internet : l'adresse entière en IPv4, les 64 premiers bits en IPv6 (un abonné en a des milliards). */
export function networkOf(ip: string): string {
  const a = ip.trim().toLowerCase();
  if (!a.includes(":")) return a;
  const v4 = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  if (v4) return v4;
  const [head, tail] = a.split("::"), left = head ? head.split(":") : [], right = tail ? tail.split(":") : [];
  const full = a.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return full.slice(0, 4).map(x => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
