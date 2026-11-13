import { config } from "dotenv";
// Même priorité locale que Next.js ; ne remplace jamais les variables du processus.
config({ path: [".env.local", ".env"], quiet: true });
