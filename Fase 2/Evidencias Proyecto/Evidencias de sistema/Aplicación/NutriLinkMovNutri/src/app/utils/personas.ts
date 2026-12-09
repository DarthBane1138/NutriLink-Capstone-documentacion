type Nombres = {
  primer_nombre: string;
  segundo_nombre: string | null;
  apellido_paterno: string;
  apellido_materno: string | null;
};

// Solo las partes que existen, como la web
export function nombreCompleto(persona: Nombres): string {
  return [persona.primer_nombre, persona.segundo_nombre, persona.apellido_paterno, persona.apellido_materno]
    .map(parte => parte?.trim())
    .filter(parte => !!parte)
    .join(' ');
}

// Primer nombre y apellido paterno, como el avatar de la web
export function iniciales(persona: Nombres): string {
  return `${persona.primer_nombre?.trim().charAt(0) ?? ''}${persona.apellido_paterno?.trim().charAt(0) ?? ''}`.toUpperCase();
}

// 12345678 y 9 dan 12.345.678-9, como la lista de pacientes de la web
export function rutConPuntos(rut: string, dv: string): string {
  return `${rut.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`;
}

// Solo dígitos, puntos, guion y espacios, con la K al final: así una palabra como «kevin» no se busca como RUT
const PARECE_RUT = /^[\d.\-\s]+k?$/;

// Sin tildes y en minúsculas: «jose» encuentra a «José»
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function soloRut(texto: string): string {
  return texto.replace(/[^\dk]/g, '');
}

// Coincide si cada palabra buscada está en el nombre, en cualquier orden, o si lo buscado es parte del RUT
export function coincideConBusqueda(nombre: string, rut: string, consulta: string): boolean {
  const buscado = normalizar(consulta);
  if (!buscado) {
    return true;
  }

  const nombreNormalizado = normalizar(nombre);
  if (buscado.split(/\s+/).every(palabra => nombreNormalizado.includes(palabra))) {
    return true;
  }

  return PARECE_RUT.test(buscado) && soloRut(normalizar(rut)).includes(soloRut(buscado));
}
