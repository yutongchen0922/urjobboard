/** Single-owner login: one password from APP_PASSWORD, a signed cookie, no user table. Runs in the proxy and on the server. */
export const COOKIE = "fitboard_session";

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export const authEnabled = () => Boolean(process.env.APP_PASSWORD);

/** The cookie value for the current password. Changing APP_PASSWORD signs everyone out. */
export async function sessionToken(): Promise<string> {
  const secret = process.env.AUTH_SECRET || process.env.APP_PASSWORD || "";
  return hmac(secret, `fitboard:v1:${process.env.APP_PASSWORD ?? ""}`);
}

export async function validSession(value: string | undefined): Promise<boolean> {
  if (!authEnabled()) return process.env.NODE_ENV !== "production";
  if (!value) return false;
  const expected = await sessionToken();
  if (value.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < value.length; i++) diff |= value.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function passwordMatches(input: string): Promise<boolean> {
  const real = process.env.APP_PASSWORD ?? "";
  if (!real) return false;
  // Compare HMACs so the comparison takes the same time whatever the input.
  const [a, b] = await Promise.all([hmac("cmp", input), hmac("cmp", real)]);
  return a === b;
}
