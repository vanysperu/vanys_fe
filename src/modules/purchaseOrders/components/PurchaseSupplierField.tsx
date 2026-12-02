import { useState } from 'react';

import { usePurchaseSupplierOptions } from '@/modules/purchaseOrders/hooks/usePurchaseOrders';
import { SupplierPicker } from '@/modules/suppliers/components/SupplierPicker';
import { Label } from '@/presentation/components/shared/ui/label';
import { useDebouncedValue } from '@/presentation/hooks/shared/useDebouncedValue';

interface PurchaseSupplierFieldProps {
  // Item de la orden: el backend ofrece los proveedores activos de su empresa.
  itemId: number;
  // Empresa de la orden (para el proveedor nuevo que cree un administrador).
  companyId?: number;
  value: number | null;
  onChange: (supplierId: number | null, supplierName: string | null) => void;
  // Nombre del proveedor que ya tiene la compra (al corregirla).
  currentName?: string | null;
  idPrefix: string;
}

// "¿A qué proveedor le compraste?" (pedido del usuario, 02-dic). Opcional. Quien
// registra compras elige de la lista aunque no vea el módulo Proveedores; solo
// quien puede crear proveedores ve el "+".
export function PurchaseSupplierField({ itemId, companyId, value, onChange, currentName, idPrefix }: PurchaseSupplierFieldProps) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const { data, isFetching } = usePurchaseSupplierOptions(itemId, debouncedSearch);
  const options = (data?.data ?? []).map((supplier) => ({ id: supplier.id, name: supplier.name, hint: supplier.document_number }));

  return (
    <div className="space-y-1">
      <Label className="text-xs">Proveedor (opcional)</Label>
      <SupplierPicker
        options={options}
        value={value}
        onChange={onChange}
        selectedLabel={currentName}
        companyId={companyId}
        idPrefix={idPrefix}
        ariaLabel="Proveedor"
        placeholder="¿A quién se le compró?"
        onSearchChange={setSearch}
        isSearching={isFetching}
      />
    </div>
  );
}
