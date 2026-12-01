import { Checkbox } from '@/presentation/components/shared/ui/checkbox';

interface CountsForIgvFieldProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

// "Cuenta para el IGV de compras" de una factura de gasto general (pedido del
// usuario, 30-nov): algunos gastos (de representación, por ejemplo) no son
// crédito fiscal; lo decide el contador.
export function CountsForIgvField({ id, checked, onChange }: CountsForIgvFieldProps) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-2 rounded-md border bg-muted/30 p-2.5">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} className="mt-0.5" />
      <span className="text-sm">
        <span className="font-medium">Cuenta para el IGV de compras</span>
        <span className="block text-xs text-muted-foreground">
          Su IGV se resta del IGV a pagar que estima Caja. Desmárcala si tu contador no la toma como crédito fiscal (por ejemplo, algunos
          gastos de representación).
        </span>
      </span>
    </label>
  );
}
