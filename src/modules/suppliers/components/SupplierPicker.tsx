import { useState } from 'react';
import { Plus } from 'lucide-react';

import { SupplierFormDialog } from '@/modules/suppliers/components/SupplierFormDialog';
import { SearchableSelect } from '@/presentation/components/shared/SearchableSelect';
import { Button } from '@/presentation/components/shared/ui/button';
import { usePermissionButton } from '@/presentation/hooks/shared/useAccess';

export interface SupplierPickerOption {
  id: number;
  name: string;
  // Texto secundario (ej. el RUC).
  hint?: string | null;
}

interface SupplierPickerProps {
  // Proveedores a elegir: cada pantalla los trae de donde puede (el módulo
  // Proveedores o, al registrar una compra, la orden de compra).
  options: SupplierPickerOption[];
  value: number | null;
  // Recibe el id y el nombre elegidos (null al quitarlo).
  onChange: (supplierId: number | null, supplierName: string | null) => void;
  // Empresa del proveedor nuevo que se cree con "+".
  companyId?: number;
  // Nombre del elegido aunque no esté entre las opciones cargadas.
  selectedLabel?: string | null;
  placeholder?: string;
  className?: string;
  // Prefijo de los ids del diálogo "Nuevo proveedor" (dos en la misma pantalla no chocan).
  idPrefix?: string;
  ariaLabel?: string;
  // Búsqueda en el servidor (opcional): la pantalla recibe lo escrito y manda
  // en `options` los resultados.
  onSearchChange?: (text: string) => void;
  isSearching?: boolean;
}

// Selector de proveedor con "Sin proveedor" y, para quien puede crear
// proveedores, "+" para dar de alta uno sin salir de la pantalla. Lo usan las
// facturas de compra, los códigos de producto y las compras de una orden.
export function SupplierPicker({
  options,
  value,
  onChange,
  companyId,
  selectedLabel,
  placeholder = 'Elige el proveedor',
  className = 'flex-1',
  idPrefix = '',
  ariaLabel,
  onSearchChange,
  isSearching,
}: SupplierPickerProps) {
  const canCreateSupplier = usePermissionButton('supplier.create.button');
  // El elegido (o el recién creado) puede no estar entre las opciones de una búsqueda posterior.
  const [pickedLabel, setPickedLabel] = useState<string | null>(null);
  const label = pickedLabel ?? selectedLabel ?? undefined;

  const choose = (supplierId: number | null, supplierName: string | null) => {
    setPickedLabel(supplierName);
    onChange(supplierId, supplierName);
  };

  return (
    <div className="flex items-center gap-1">
      <SearchableSelect
        className={className}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        value={value ? String(value) : undefined}
        selectedLabel={label}
        onChange={(next) => choose(Number(next), options.find((option) => String(option.id) === next)?.name ?? null)}
        onClear={() => choose(null, null)}
        clearLabel="Sin proveedor"
        options={options.map((option) => ({ value: String(option.id), label: option.name, hint: option.hint ?? undefined }))}
        emptyText="No hay proveedores con ese nombre"
        serverSearch={Boolean(onSearchChange)}
        onSearchChange={onSearchChange}
        isSearching={isSearching}
      />
      {canCreateSupplier && (
        <SupplierFormDialog
          fixedCompanyId={companyId}
          idPrefix={idPrefix}
          onCreated={(created) => choose(created.id, created.name)}
          trigger={
            <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0" title="Nuevo proveedor" aria-label="Nuevo proveedor">
              <Plus className="size-4" />
            </Button>
          }
        />
      )}
    </div>
  );
}
