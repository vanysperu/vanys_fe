// Asterisco de "campo obligatorio" junto a la etiqueta (pedido del usuario,
// 30-nov: "coloca los campos que son obligatorios al crear cotización").
// El asterisco lo dibuja el CSS (`content`), no es texto: la etiqueta sigue
// diciendo exactamente "Cantidad", "Cliente", etc. (pruebas E2E y lectores de
// pantalla la encuentran igual). La leyenda de arriba del formulario lo explica.
export function RequiredMark() {
  return <span aria-hidden="true" title="Obligatorio" className="ml-0.5 text-destructive after:content-['*']" />;
}

// Leyenda que explica el asterisco, para el inicio de un formulario.
export function RequiredLegend() {
  return (
    <p className="text-xs text-muted-foreground">
      Los campos con <span aria-hidden="true" className="text-destructive after:content-['*']" /> son obligatorios.
    </p>
  );
}
