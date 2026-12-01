import { expect, test } from '@playwright/test';

import { SUPERADMIN } from '../auth';
import { apiJson, createDisposableCashCompany, loginViaUi } from '../helpers';

// Pedido del usuario (30-nov): "coloca los campos que son obligatorios al crear
// cotización y, si se da guardar y falta algún dato, señálalo bien: a veces no
// se crea y no dice cuál es el error". Antes, sin producto elegido, el botón no
// hacía nada visible (el error del producto no se mostraba en ningún lado).
//
// Usa una empresa desechable con su propio administrador: no inicia sesión con
// admin.qa (cada login cierra la sesión anterior de ese usuario).
test('nueva cotización: marca los obligatorios y dice qué falta al guardar', async ({ page, request }) => {
  const superSession = await apiJson<{ data: { Jwt: string } }>(request, 'post', '/signin', null, SUPERADMIN);
  expect(superSession.status).toBe(200);
  const company = await createDisposableCashCompany(request, superSession.body.data.Jwt);
  await loginViaUi(page, company.adminEmail, company.password);

  await page.goto('/cotizaciones');
  await page.click('button:has-text("Nueva cotización")');
  const dialog = page.locator('div[role="dialog"]', { hasText: 'Nueva cotización' });
  await expect(dialog).toBeVisible();

  // Leyenda y asteriscos en los obligatorios (la etiqueta sigue diciendo "Cliente").
  await expect(dialog.getByText('son obligatorios.')).toBeVisible();
  for (const label of ['Cliente', 'Productos', 'Producto', 'Modo de precio', 'Cantidad']) {
    const mark = dialog.locator('label', { hasText: new RegExp(`^${label}$`) }).first().locator('span[title="Obligatorio"]');
    await expect(mark, label).toHaveCount(1);
  }
  // "Notas" no es obligatorio: sin asterisco.
  await expect(dialog.locator('label', { hasText: /^Notas$/ }).locator('span[title="Obligatorio"]')).toHaveCount(0);

  // Guardar sin cliente ni producto: aviso con la lista de lo que falta y el
  // mensaje debajo de cada campo (también el del producto, que antes no salía).
  await dialog.getByRole('button', { name: 'Crear cotización' }).click();
  const toast = page.locator('[data-sonner-toast]', { hasText: 'Falta completar algunos datos' });
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('Cliente');
  await expect(toast).toContainText('Ítem 1: producto');
  // El campo vacío dice lo mismo ("Selecciona un cliente"): se busca el mensaje de error.
  await expect(dialog.locator('[data-field-error]', { hasText: 'Selecciona un cliente' })).toBeVisible();
  await expect(dialog.locator('[data-field-error]', { hasText: 'Selecciona un producto' })).toBeVisible();
  await page.screenshot({ path: 'test-results/quotation-required-fields.png' });
  // El diálogo sigue abierto: no se creó nada.
  await expect(dialog).toBeVisible();
});
