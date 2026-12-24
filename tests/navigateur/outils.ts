import AxeBuilder from '@axe-core/playwright';
import { expect, type Browser, type Page } from '@playwright/test';
import { code, email, MDP, type Nom } from '../aide';

export async function entrer(b: Browser, n: Nom): Promise<Page> {
  const p = await (await b.newContext({ permissions: ['clipboard-write', 'clipboard-read'] })).newPage();
  p.on('pageerror', (e) => { throw e; });
  await p.goto('/');
  await expect(p).toHaveURL(/connexion/);
  await p.getByLabel('Mail').fill(email(n)); await p.getByLabel('Mot de passe', { exact: true }).fill(MDP);
  await p.getByRole('button', { name: 'Continuer' }).click();
  await p.getByLabel('Code à 6 chiffres').fill(code(n)); await p.getByRole('button', { name: 'Valider' }).click();
  await expect(p.getByRole('navigation', { name: 'Menu principal' })).toBeVisible({ timeout: 15000 });
  return p;
}
/** Accessibilité (axe), et aucun texte de moins de 16 px. */
export async function verifier(p: Page, nom: string) {
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${nom} : ${v.id} : ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
  const petits = await p.locator('body *').evaluateAll((l) => [...new Set(l.filter((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && x.getClientRects().length && !x.closest('.contacts') && parseFloat(getComputedStyle(x).fontSize) < 16).map((x) => `${x.tagName}.${x.className} ${getComputedStyle(x).fontSize}`))]);
  expect(petits, `${nom} : textes de moins de 16 px`).toEqual([]);
}
