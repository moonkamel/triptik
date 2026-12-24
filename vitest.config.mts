import { defineConfig } from 'vitest/config';
import path from 'node:path';
// Le test de sauvegarde remet la base locale à zéro : il ne tourne que sur demande.
export default defineConfig({ resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } }, test: { include: process.env.SAUVEGARDE ? ['tests/base/sauvegarde.manuel.ts'] : ['tests/{unit,base}/*.test.ts'] } });
