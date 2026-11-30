import { useCallback, useState } from 'react';

type Flags = Record<string, boolean>;

const readFlags = (key: string): Flags => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    // Solo se aceptan valores sí/no: un dato raro guardado no rompe la pantalla.
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'));
  } catch {
    return {};
  }
};

const saveFlags = (key: string, flags: Flags): void => {
  try {
    localStorage.setItem(key, JSON.stringify(flags));
  } catch {
    // Sin storage (modo privado, bloqueado): solo no se recuerda.
  }
};

// Varios abiertos/cerrados (ej. los grupos de una lista), recordados en este
// navegador bajo una sola clave (pedido del usuario, 30-nov). Como
// usePersistentToggle, pero para una lista cuyo largo cambia. Lo que nunca se
// tocó no está en el mapa: quien lo usa decide su valor por defecto.
export function usePersistentFlags(storageKey: string): [Flags, (name: string, value: boolean) => void] {
  const [flags, setFlags] = useState<Flags>(() => readFlags(storageKey));

  const setFlag = useCallback(
    (name: string, value: boolean) =>
      setFlags((current) => {
        const next = { ...current, [name]: value };
        saveFlags(storageKey, next);
        return next;
      }),
    [storageKey],
  );

  return [flags, setFlag];
}
