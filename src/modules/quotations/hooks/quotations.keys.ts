import type { QuotationBoardParams, QuotationListParams, QuotationStatus } from '@/modules/quotations/types/quotation.types';

export const quotationsKeys = {
  all: ['quotations'] as const,
  lists: () => [...quotationsKeys.all, 'list'] as const,
  list: (params: QuotationListParams) => [...quotationsKeys.lists(), params] as const,
  // Cuelgan de lists(): todo lo que invalida los listados (cambiar de estado,
  // crear, editar...) refresca también el tablero y sus "Ver más".
  board: (params: QuotationBoardParams) => [...quotationsKeys.lists(), 'board', params] as const,
  boardColumn: (status: QuotationStatus, params: QuotationBoardParams) =>
    [...quotationsKeys.lists(), 'board-column', status, params] as const,
  detail: (id: number) => [...quotationsKeys.all, 'detail', id] as const,
  // Cuelga del detalle: todo lo que invalida el detalle (cambio de estado,
  // pagos...) invalida también la vista previa del PDF ya generada.
  pdf: (id: number) => [...quotationsKeys.detail(id), 'pdf'] as const,
  // También cuelga del detalle: un pago o gasto nuevo invalida el detalle y,
  // con él, la ganancia.
  profit: (id: number) => [...quotationsKeys.detail(id), 'profit'] as const,
  // Qué borraría resetearla: cuelga del detalle, un pago nuevo la refresca.
  resetPreview: (id: number) => [...quotationsKeys.detail(id), 'reset-preview'] as const,
  // Un gasto suelto (diálogo de corrección).
  expense: (id: number) => [...quotationsKeys.all, 'expense', id] as const,
  // Enlace para compartir con el cliente: cuelga del detalle (compartir deja
  // un evento en el historial, que se refresca con el detalle).
  publicLink: (id: number) => [...quotationsKeys.detail(id), 'public-link'] as const,
  // Mockups (21-nov): NO cuelgan del detalle (un cambio de estado no debe
  // volver a bajar los archivos). El archivo de un diseño nunca cambia.
  mockups: (quotationId: number) => [...quotationsKeys.all, 'mockups', quotationId] as const,
  mockupFile: (mockupId: number) => [...quotationsKeys.all, 'mockup-file', mockupId] as const,
  // Vigencia y aviso del último día de la empresa (30-nov). companyId solo
  // lo usa el Super Administrador (la empresa elegida).
  settings: (companyId?: number) => [...quotationsKeys.all, 'settings', companyId ?? 'own'] as const,
};

// Vista pública (/c/<código>): no es de la sesión, va aparte.
export const publicQuotationKeys = {
  view: (code: string) => ['public-quotation', code] as const,
};
