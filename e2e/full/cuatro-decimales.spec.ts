import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';

import {
  apiJson,
  chooseSearchableSelect,
  chooseSelectNear,
  createDisposableCashCompany,
  loginViaUi,
  waitForToastsToClear,
  wordStamp,
  type DisposableCashCompany,
} from '../helpers';

// "Montos con 4 decimales" (pedido del usuario, 02-dic: "que a las empresas les
// podamos dejar ingresar y trabajar a 4 decimales, que sea algo que se le
// habilite a la empresa"; alcance elegido: todo el dinero). Una empresa
// desechable con la funcionalidad prendida: el catálogo, la vista previa y el
// detalle de la cotización, y Caja muestran y calculan a 4 decimales. El resto
// del sistema (2 decimales) lo cubre sistema-completo.spec.ts.

const SUPERADMIN = { email: 'admin@acme.test', password: 'Test1234' };

interface Envelope<T> {
  data: T;
}

const signin = async (request: APIRequestContext, email: string, password: string): Promise<string> => {
  const session = await apiJson<Envelope<{ Jwt: string }>>(request, 'post', '/signin', null, { email, password });
  expect(session.status, JSON.stringify(session.body)).toBe(200);
  return session.body.data.Jwt;
};

test.describe.serial('Montos con 4 decimales', () => {
  let company: DisposableCashCompany;
  let context: BrowserContext;
  let page: Page;
  const names = { client: `ClienteCuatro${wordStamp().slice(0, 6)}`, product: `Lapicero Cuatro ${wordStamp().slice(0, 6)}`, technique: `Tampo Cuatro ${wordStamp().slice(0, 6)}` };

  test.beforeAll(async ({ request, browser }: { request: APIRequestContext; browser: Browser }) => {
    const superToken = await signin(request, SUPERADMIN.email, SUPERADMIN.password);
    company = await createDisposableCashCompany(request, superToken);
    const enabled = await apiJson(request, 'put', `/company-feature/${company.companyId}`, superToken, { features: { four_decimals: true } });
    expect(enabled.status, JSON.stringify(enabled.body)).toBe(200);

    // Catálogo y un movimiento de Caja por API (lo que se revisa es cómo se ven).
    const adminToken = await signin(request, company.adminEmail, company.password);
    // Los clientes son por tienda: en la del gestor, que es quien cotiza.
    const client = await apiJson(request, 'post', '/client/create', adminToken, {
      company_id: company.companyId,
      business_unit_id: company.storeId,
      name: names.client,
    });
    expect(client.status, JSON.stringify(client.body)).toBe(201);
    const product = await apiJson(request, 'post', '/product/create', adminToken, {
      company_id: company.companyId,
      name: names.product,
      price_unit: 0.4583,
      requires_customization: true,
    });
    expect(product.status, JSON.stringify(product.body)).toBe(201);
    const technique = await apiJson(request, 'post', '/customization-technique/create', adminToken, {
      company_id: company.companyId,
      name: names.technique,
      price_unit: 0.1234,
    });
    expect([200, 201]).toContain(technique.status);
    const movement = await apiJson(request, 'post', '/cash-movement/create', adminToken, {
      direction: 'expense',
      category: 'otro_egreso',
      amount: 10.1234,
      description: 'Gasto con cuatro decimales',
      occurred_at: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date()),
    });
    expect(movement.status, JSON.stringify(movement.body)).toBe(201);

    context = await browser.newContext();
    page = await context.newPage();
    await loginViaUi(page, company.gestorEmail, company.password);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('la cotización calcula y muestra a 4 decimales', async () => {
    await page.goto('/cotizaciones');
    await waitForToastsToClear(page);
    await page.click('button:has-text("Nueva cotización")');
    const dialog = page.getByRole('dialog', { name: 'Nueva cotización' });
    await chooseSearchableSelect(page, 'Cliente', names.client);
    await chooseSearchableSelect(page, 'Producto', names.product);
    await chooseSearchableSelect(page, 'Técnica', names.technique);
    await chooseSelectNear(page, 'Modo de precio', 'Por unidad');
    await dialog.locator('div.space-y-1', { hasText: 'Cantidad' }).locator('input').first().fill('333');
    await expect(dialog.getByTestId('item-price-breakdown-0')).toContainText(
      'Producto S/ 0.4583 + técnica S/ 0.1234 = S/ 0.5817 c/u',
    );
    await expect(dialog.getByTestId('item-price-breakdown-0')).toContainText('S/ 193.7061');
    await expect(dialog.getByTestId('quotation-totals')).toContainText('193.7061');
    await dialog.getByRole('button', { name: 'Crear cotización' }).click();
    await expect(page.getByText('Cotización creada correctamente')).toBeVisible();

    await waitForToastsToClear(page);
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await page.getByText(names.client, { exact: true }).first().click();
    const detail = page.getByRole('dialog', { name: /^Cotización #\d+$/ });
    await expect(detail).toBeVisible();
    await expect(detail.getByText('S/ 0.5817').first()).toBeVisible();
    await expect(detail.getByText('S/ 193.7061').first()).toBeVisible();
  });

  test('el administrador ve el catálogo y Caja con 4 decimales', async ({ browser }: { browser: Browser }) => {
    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await loginViaUi(admin, company.adminEmail, company.password);

    await admin.goto('/productos');
    await waitForToastsToClear(admin);
    await expect(admin.locator('tr', { hasText: names.product })).toContainText('Unidad: S/ 0.4583');

    await admin.goto('/caja');
    await waitForToastsToClear(admin);
    await expect(admin.getByText('S/ 10.1234').first()).toBeVisible();
    await adminContext.close();
  });
});
