import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';

import { apiJson, createDisposableCashCompany, loginViaUi, waitForToastsToClear, wordStamp, type DisposableCashCompany } from '../helpers';

// Gráfica de crecimiento de Estadísticas (pedido del usuario, 02-dic: "un
// gráfico de líneas bonito que se vea cómo va creciendo la empresa comparado
// con el mes anterior y con los años, que se puedan modificar las fechas, que
// se pueda personalizar bastante y sea grande"). Empresa desechable con un
// cobro y dos egresos de este mes, armados por API.

const SUPERADMIN = { email: 'admin@acme.test', password: 'Test1234' };
const SHOTS = process.env.GROWTH_SHOTS_DIR;

interface Envelope<T> {
  data: T;
}

const signin = async (request: APIRequestContext, email: string, password: string): Promise<string> => {
  const session = await apiJson<Envelope<{ Jwt: string }>>(request, 'post', '/signin', null, { email, password });
  expect(session.status, JSON.stringify(session.body)).toBe(200);
  return session.body.data.Jwt;
};

test.describe.serial('Crecimiento de la empresa', () => {
  let company: DisposableCashCompany;
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ request, browser }: { request: APIRequestContext; browser: Browser }) => {
    const superToken = await signin(request, SUPERADMIN.email, SUPERADMIN.password);
    company = await createDisposableCashCompany(request, superToken);
    const adminToken = await signin(request, company.adminEmail, company.password);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
    const stamp = wordStamp().slice(0, 6);

    const call = async <T>(method: 'post' | 'put' | 'get', path: string, body?: Record<string, unknown>): Promise<T> => {
      const res = await apiJson<Envelope<T>>(request, method, path, adminToken, body);
      expect([200, 201], `${path}: ${JSON.stringify(res.body)}`).toContain(res.status);
      return res.body.data;
    };
    const client = await call<{ id: number }>('post', '/client/create', { company_id: company.companyId, name: `ClienteCrece${stamp}` });
    const product = await call<{ id: number }>('post', '/product/create', { company_id: company.companyId, name: `Taza Crece ${stamp}`, price_unit: 50 });
    const quotation = await call<{ id: number }>('post', '/quotation/create', {
      company_id: company.companyId,
      client_id: client.id,
      items: [{ product_id: product.id, quantity: 20, pricing_mode: 'unit' }],
    });
    await call('put', `/quotation/status/${quotation.id}`, { status: 'accepted' });
    // Meses anteriores (día 10): la empresa va creciendo, para que se vea la curva.
    const monthsAgo = (months: number) => {
      const [year = 0, month = 1] = today.split('-').map(Number);
      const date = new Date(Date.UTC(year, month - 1 - months, 10));
      return date.toISOString().slice(0, 10);
    };
    for (const [months, income, expense] of [
      [3, 60, 20],
      [2, 110, 30],
      [1, 150, 70],
    ] as const) {
      await call('post', `/quotation/${quotation.id}/payments`, { amount: income, method: 'cash', paid_at: monthsAgo(months) });
      await call('post', '/cash-movement/create', {
        direction: 'expense',
        category: 'otro_egreso',
        amount: expense,
        description: 'Gastos del local',
        occurred_at: monthsAgo(months),
      });
    }
    await call('post', `/quotation/${quotation.id}/payments`, { amount: 300, method: 'cash', paid_at: today });
    await call('post', `/quotation/${quotation.id}/expenses`, { description: 'Cajas', amount: 80, spent_at: today });
    await call('post', '/cash-movement/create', {
      direction: 'expense',
      category: 'otro_egreso',
      amount: 45,
      description: 'Luz del local',
      occurred_at: today,
    });

    context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    page = await context.newPage();
    await loginViaUi(page, company.adminEmail, company.password);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('mes a mes: resumen del mes, métricas a elegir y tabla', async () => {
    await page.goto('/estadisticas');
    await waitForToastsToClear(page);
    const card = page.getByTestId('chart-growth');
    await card.scrollIntoViewIfNeeded();
    const summary = card.getByTestId('growth-summary');
    await expect(summary).toContainText('Entradas');
    await expect(summary).toContainText('S/ 300.00');
    await expect(summary).toContainText('S/ 125.00');
    await expect(summary).toContainText('Ganancia neta');
    await expect(card.locator('.recharts-line')).not.toHaveCount(0);
    // Deja terminar la animación de las líneas antes de la foto.
    await page.waitForTimeout(1200);
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/crecimiento-meses.png` });

    // Se suman las métricas que se quieran ver.
    await card.getByRole('button', { name: 'Gastos generales' }).click();
    await card.getByRole('button', { name: 'Compras y gastos de cotizaciones' }).click();
    await expect(summary).toContainText('Gastos generales');
    await expect(summary).toContainText('S/ 45.00');
    await expect(summary).toContainText('S/ 80.00');

    await card.getByRole('button', { name: 'Tabla' }).click();
    await expect(card.getByRole('columnheader', { name: 'Gastos generales' })).toBeVisible();
    await card.getByRole('button', { name: 'Gráfico' }).click();
  });

  test('comparar años', async () => {
    const card = page.getByTestId('chart-growth');
    await card.getByRole('button', { name: 'Comparar años' }).click();
    const years = card.getByTestId('growth-years-summary');
    await expect(years).toContainText(String(new Date().getFullYear()));
    await expect(card.locator('.recharts-line')).not.toHaveCount(0);
    // Deja terminar la animación de las líneas antes de la foto.
    await page.waitForTimeout(1200);
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/crecimiento-anios.png` });
  });
});
