// Vigencia de las cotizaciones y aviso del último día, por empresa (30-nov).
// Espejo de grulla_be quotation/types/quotation_settings.types.ts.
export interface QuotationSettings {
  company_id: number;
  // Días que rigen para la empresa (los suyos o el estándar).
  validity_days: number;
  // Estándar de la plataforma (se usa si la empresa no definió los suyos).
  default_validity_days: number;
  uses_default: boolean;
  expiry_alert_enabled: boolean;
}

export interface UpdateQuotationSettingsDto {
  validity_days: number;
  expiry_alert_enabled: boolean;
  // Solo el Super Administrador (la empresa elegida).
  company_id?: number;
}

export interface UpdateQuotationSettingsResult {
  settings: QuotationSettings;
  // Pendientes sin pagos cuya "válida hasta" se corrió por el cambio de días.
  recalculated: number;
  // De esas, las que quedaron con la fecha ya pasada (se vencen en minutos).
  now_overdue: number;
}
