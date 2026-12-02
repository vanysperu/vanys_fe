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
// habilite a la empresa"; alcance elegido: todo el dinero) y "Montos a 2
// decimales (precios a 4)" (mismo día: "trabajamos con precios de 4 decimales
// pero las cotizaciones nos gustan que salgan a 2 decimales el total"). Cada
// bloque usa una empresa desechable con sus funcionalidades: el catálogo, la
// vista previa y el detalle de la cotización, y Caja. El resto del sistema (2
// decimales) lo cubre sistema-completo.spec.ts.

const SUPERADMIN = { email: 'admin@acme.test', password: 'Test1234' };

interface Envelope<T> {
  data: T;
}

interface PreparedCompany {
  company: DisposableCashCompany;
  names: { client: string; product: string; technique: string };
}

const signin = async (request: APIRequestContext, email: string, password: string): Promise<string> => {
  const session = await apiJson<Envelope<{ Jwt: string }>>(request, 'post', '/signin', null, { email, password });
  expect(session.status, JSON.stringify(session.body)).toBe(200);
  return session.body.data.Jwt;
};

// Empresa desechable con las funcionalidades pedidas, su catálogo (producto
// S/ 0.4583 + técnica S/ 0.1234) y un egreso de Caja, todo por API: lo que se
// revisa es cómo se ve.
const prepareCompany = async (
  request: APIRequestContext,
  features: Record<string, boolean>,
  cashAmount: number,
): Promise<PreparedCompany> => {
  const superToken = await signin(request, SUPERADMIN.email, SUPERADMIN.password);
  const company = await createDisposableCashCompany(request, superToken);
  const enabled = await apiJson(request, 'put', `/company-feature/${company.companyId}`, superToken, { features });
  expect(enabled.status, JSON.stringify(enabled.body)).toBe(200);

  const names = {
    client: `ClienteDecimales${wordStamp().slice(0, 6)}`,
    product: `Lapicero Decimales ${wordStamp().slice(0, 6)}`,
    technique: `Tampo Decimales ${wordStamp().slice(0, 6)}`,
  };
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
    amount: cashAmount,
    description: 'Gasto de la prueba de decimales',
    occurred_at: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date()),
  });
  expect(movement.status, JSON.stringify(movement.body)).toBe(201);
  return { company, names };
};

// El gestor arma la cotización de 333 unidades y revisa la vista previa y el detalle.
const quoteAndCheck = async (page: Page, prepared: PreparedCompany, subtotal: RegExp) => {
  const { names } = prepared;
  await page.goto('/cotizaciones');
  await waitForToastsToClear(page);
  await page.click('button:has-text("Nueva cotización")');
  const dialog = page.getByRole('dialog', { name: 'Nueva cotización' });
  await chooseSearchableSelect(page, 'Cliente', names.client);
  await chooseSearchableSelect(page, 'Producto', names.product);
  await chooseSearchableSelect(page, 'Técnica', names.technique);
  await chooseSelectNear(page, 'Modo de precio', 'Por unidad');
  await dialog.locator('div.space-y-1', { hasText: 'Cantidad' }).locator('input').first().fill('333');
  // El precio por unidad siempre con 4 decimales.
  await expect(dialog.getByTestId('item-price-breakdown-0')).toContainText(
    'Producto S/ 0.4583 + técnica S/ 0.1234 = S/ 0.5817 c/u',
  );
  await expect(dialog.getByTestId('item-price-breakdown-0')).toContainText(subtotal);
  await expect(dialog.getByTestId('quotation-totals')).toContainText(subtotal);
  await dialog.getByRole('button', { name: 'Crear cotización' }).click();
  await expect(page.getByText('Cotización creada correctamente')).toBeVisible();

  await waitForToastsToClear(page);
  await page.getByRole('button', { name: 'Lista', exact: true }).click();
  await page.getByText(names.client, { exact: true }).first().click();
  const detail = page.getByRole('dialog', { name: /^Cotización #\d+$/ });
  await expect(detail).toBeVisible();
  await expect(detail.getByText('S/ 0.5817').first()).toBeVisible();
  await expect(detail.getByText(subtotal).first()).toBeVisible();
};

// El administrador ve el precio del catálogo y el egreso de Caja.
const checkCatalogAndCash = async (browser: Browser, prepared: PreparedCompany, cashText: RegExp) => {
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await loginViaUi(admin, prepared.company.adminEmail, prepared.company.password);

  await admin.goto('/productos');
  await waitForToastsToClear(admin);
  await expect(admin.locator('tr', { hasText: prepared.names.product })).toContainText('Unidad: S/ 0.4583');

  await admin.goto('/caja');
  await waitForToastsToClear(admin);
  await expect(admin.getByText(cashText).first()).toBeVisible();
  await adminContext.close();
};

test.describe.serial('Montos con 4 decimales', () => {
  let prepared: PreparedCompany;
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ request, browser }: { request: APIRequestContext; browser: Browser }) => {
    prepared = await prepareCompany(request, { four_decimals: true }, 10.1234);
    context = await browser.newContext();
    page = await context.newPage();
    await loginViaUi(page, prepared.company.gestorEmail, prepared.company.password);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('la cotización calcula y muestra a 4 decimales', async () => {
    await quoteAndCheck(page, prepared, /S\/ 193\.7061/);
  });

  test('el administrador ve el catálogo y Caja con 4 decimales', async ({ browser }: { browser: Browser }) => {
    await checkCatalogAndCash(browser, prepared, /S\/ 10\.1234/);
  });
});

test.describe.serial('Precios a 4 y montos a 2 decimales', () => {
  let prepared: PreparedCompany;
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ request, browser }: { request: APIRequestContext; browser: Browser }) => {
    prepared = await prepareCompany(request, { four_decimals: true, two_decimal_amounts: true }, 10.12);
    context = await browser.newContext();
    page = await context.newPage();
    await loginViaUi(page, prepared.company.gestorEmail, prepared.company.password);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('la cotización lleva el precio a 4 decimales y el subtotal a 2', async () => {
    // 0.5817 × 333 = 193.7061 → S/ 193.71 (nunca "193.7100").
    await quoteAndCheck(page, prepared, /S\/ 193\.71(?!\d)/);
  });

  test('el catálogo sigue a 4 decimales y Caja va a 2', async ({ browser }: { browser: Browser }) => {
    await checkCatalogAndCash(browser, prepared, /S\/ 10\.12(?!\d)/);
  });
});
