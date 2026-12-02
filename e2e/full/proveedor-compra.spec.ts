import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';

import {
  apiJson,
  chooseSearchableSelect,
  createDisposableCashCompany,
  loginViaUi,
  waitForToastsToClear,
  wordStamp,
  type DisposableCashCompany,
} from '../helpers';

// Proveedor de cada compra de una orden de compra (pedido del usuario, 02-dic:
// "cuando tiene una orden de compra también debes poder seleccionar a qué
// proveedor le compraste"). El Gestor, que no ve el módulo Proveedores, elige
// el proveedor al registrar la compra y lo ve en la lista de compras. Empresa
// desechable; la orden se arma por API.

const SUPERADMIN = { email: 'admin@acme.test', password: 'Test1234' };

interface Envelope<T> {
  data: T;
}

const signin = async (request: APIRequestContext, email: string, password: string): Promise<string> => {
  const session = await apiJson<Envelope<{ Jwt: string }>>(request, 'post', '/signin', null, { email, password });
  expect(session.status, JSON.stringify(session.body)).toBe(200);
  return session.body.data.Jwt;
};

test.describe.serial('Proveedor de las compras', () => {
  let company: DisposableCashCompany;
  let supplierName: string;
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ request, browser }: { request: APIRequestContext; browser: Browser }) => {
    const superToken = await signin(request, SUPERADMIN.email, SUPERADMIN.password);
    company = await createDisposableCashCompany(request, superToken);
    const adminToken = await signin(request, company.adminEmail, company.password);
    const stamp = wordStamp().slice(0, 6);
    supplierName = `Distribuidora Compras ${stamp}`;

    const call = async <T>(method: 'post' | 'put' | 'get', path: string, body?: Record<string, unknown>): Promise<T> => {
      const res = await apiJson<Envelope<T>>(request, method, path, adminToken, body);
      expect([200, 201], `${path}: ${JSON.stringify(res.body)}`).toContain(res.status);
      return res.body.data;
    };
    await call('post', '/supplier/create', { company_id: company.companyId, name: supplierName });
    const client = await call<{ id: number }>('post', '/client/create', {
      company_id: company.companyId,
      business_unit_id: company.storeId,
      name: `ClienteProveedor${stamp}`,
    });
    const product = await call<{ id: number }>('post', '/product/create', {
      company_id: company.companyId,
      name: `Polo Proveedor ${stamp}`,
      price_unit: 20,
    });
    const quotation = await call<{ id: number }>('post', '/quotation/create', {
      company_id: company.companyId,
      business_unit_id: company.storeId,
      client_id: client.id,
      items: [{ product_id: product.id, quantity: 10, pricing_mode: 'unit' }],
    });
    await call('put', `/quotation/status/${quotation.id}`, { status: 'accepted' });
    const detail = await call<{ items: { id: number }[] }>('get', `/quotation/find/${quotation.id}`);
    const users = await call<{ data: { id: number; email: string }[] }>('get', '/user/list?page=1&limit=100');
    const gestorId = users.data.find((user) => user.email === company.gestorEmail)?.id;
    expect(gestorId).toBeDefined();
    await call('post', '/purchase-order/create', {
      company_id: company.companyId,
      quotation_id: quotation.id,
      assigned_to: gestorId,
      items: [{ quotation_item_id: detail.items[0]?.id, quantity: 10 }],
    });

    context = await browser.newContext();
    page = await context.newPage();
    await loginViaUi(page, company.gestorEmail, company.password);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('el gestor elige el proveedor al registrar la compra y lo ve en la lista', async () => {
    await page.goto('/ordenes-compra');
    await waitForToastsToClear(page);
    await page.locator('main button[title="Registrar compra"]').first().click();
    await page.fill('#purchase-amount', '150');
    // El Gestor elige de la lista, pero no crea proveedores.
    await expect(page.locator('main').getByRole('button', { name: 'Nuevo proveedor' })).toHaveCount(0);
    await chooseSearchableSelect(page, 'Proveedor \\(opcional\\)', supplierName);
    await page.locator('main [data-testid="invoice-question"]').getByRole('button', { name: 'No lleva factura' }).click();
    await page.locator('main').getByRole('button', { name: 'Guardar compra' }).click();
    await expect(page.getByText(/Compra registrada/).first()).toBeVisible();

    await page.locator('main').getByRole('button', { name: /Ver compras \(1\)/ }).click();
    await expect(page.getByTestId('purchase-supplier')).toHaveText(`Proveedor: ${supplierName}`);
  });
});
