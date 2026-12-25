// Version de test : entrer avec le mail et le mot de passe, sans code du téléphone.
import { expect, test } from '@playwright/test';
import { creerComptes, email, MDP, sql, vider } from '../aide';

test.beforeAll(async () => { await vider(); await creerComptes(); });
test.afterAll(async () => { await vider(); });
test('le code disparaît seulement quand la base de test le permet', async ({ page }) => {
  const connexion = async () => {
    await page.goto('/connexion'); await page.getByLabel('Mail').fill(email('justine')); await page.getByLabel('Mot de passe', { exact: true }).fill(MDP);
    await page.getByRole('button', { name: 'Continuer' }).click();
  };
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  await connexion(); await expect(page.getByLabel('Code à 6 chiffres')).toBeVisible();
  await page.goto('/'); await expect(page).toHaveURL(/connexion/);
  await sql('update public.environnement set sans_code = true');
  await connexion(); await expect(menu).toBeVisible({ timeout: 15000 });
  await page.reload(); await expect(menu).toBeVisible({ timeout: 15000 });
  await sql('update public.environnement set sans_code = false');
  await page.goto('/'); await expect(page).toHaveURL(/connexion/);
});
