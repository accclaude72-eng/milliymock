// Generates LAB_UNLOCK_CODE_HASH without writing the plain code anywhere.
// Usage:  npm run lab:hash -- "secret-code"   (case and surrounding spaces are ignored)
import { scryptSync, randomBytes } from "node:crypto";

const code = process.argv[2];
if (!code) {
  console.error('Usage: npm run lab:hash -- "secret-code"');
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(code.normalize("NFKC").trim().toLowerCase(), salt, 64, { N: 16384, r: 8, p: 1 });
console.log(`LAB_UNLOCK_CODE_HASH=scrypt:${salt.toString("hex")}:${hash.toString("hex")}`);
