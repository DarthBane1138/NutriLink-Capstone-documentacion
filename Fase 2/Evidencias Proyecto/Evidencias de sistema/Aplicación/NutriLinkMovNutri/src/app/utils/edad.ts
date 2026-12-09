// La edad y las reglas que dependen de ella, como en la web (patients/views.py:21-45 y :83-86).
// Lo usan la ficha, el historial clínico y la antropometría.

export type ReglasPorEdad = {
  edad: number;               // años cumplidos: 0 si tiene menos de un año
  edadTexto: string;          // '29 días', '1 mes', '45 años'
  esRecienNacido: boolean;    // hasta 29 días de vida
  esMenor2: boolean;
  esMenor3: boolean;          // antropometría: el perímetro cefálico es obligatorio
  esMenor18: boolean;
  muestraMaduracion: boolean; // maduración puberal: de 8 a 19 años
};

type FechaCivil = {
  anio: number;
  mes: number;
  dia: number;
};

const MS_POR_DIA = 24 * 60 * 60 * 1000;

// «hoy» es la fecha del teléfono. Si la fecha de nacimiento no se puede leer, devuelve null.
export function reglasPorEdad(fechaNacimiento: string | null | undefined, hoy: Date = new Date()): ReglasPorEdad | null {
  const nace = leerFecha(fechaNacimiento);
  if (!nace) {
    return null;
  }

  const actual: FechaCivil = { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1, dia: hoy.getDate() };
  // En UTC no hay cambios de horario: la resta da días enteros
  const dias = (Date.UTC(actual.anio, actual.mes - 1, actual.dia) - Date.UTC(nace.anio, nace.mes - 1, nace.dia)) / MS_POR_DIA;
  const { edad, edadTexto } = calcularEdad(nace, actual, dias);

  return {
    edad,
    edadTexto,
    esRecienNacido: dias >= 0 && dias <= 29,
    esMenor2: edad < 2,
    esMenor3: edad < 3,
    esMenor18: edad < 18,
    muestraMaduracion: edad >= 8 && edad <= 19
  };
}

// Menos de un mes en días, menos de un año en meses, y después en años
function calcularEdad(nace: FechaCivil, hoy: FechaCivil, dias: number): { edad: number; edadTexto: string } {
  if (dias < 0) {
    return { edad: 0, edadTexto: '0 días' };
  }

  let meses = (hoy.anio - nace.anio) * 12 + hoy.mes - nace.mes;
  if (hoy.dia < nace.dia) {
    meses -= 1;
  }

  if (meses < 1) {
    return { edad: 0, edadTexto: dias === 1 ? '1 día' : `${dias} días` };
  }
  if (meses < 12) {
    return { edad: 0, edadTexto: meses === 1 ? '1 mes' : `${meses} meses` };
  }

  const anios = Math.floor(meses / 12);
  return { edad: anios, edadTexto: anios === 1 ? '1 año' : `${anios} años` };
}

function leerFecha(texto: string | null | undefined): FechaCivil | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto ?? '');
  return partes ? { anio: Number(partes[1]), mes: Number(partes[2]), dia: Number(partes[3]) } : null;
}
