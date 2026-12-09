// La maduración puberal (Tanner), como en la web (pediatria.js:176-260)

// Una fila de maduracion_puberal. Las fechas llegan como '2026-11-05T00:00:00.000Z'.
// La edad biológica y el madurador los calcula la base al guardar.
export type RegistroMaduracion = {
  fecha: string;
  estadio_mama: number | null;
  estadio_genital: number | null;
  estadio_vello: number | null;
  menarquia: boolean | null;
  fecha_menarquia: string | null;
  grado_tanner: number | null;
  edad_biologica_meses: number | null;
  clasif_madurador: string | null;
};

export type CuerpoMaduracion = {
  pacienteId: number;
  fecha: string;
  estadioMama: number | null;
  estadioGenital: number | null;
  estadioVello: number | null;
  gradoTanner: number | null;
  menarquia: boolean | null;
  fechaMenarquia: string | null;
};

// El grado es la mama en mujeres y el genital en hombres
export type FormularioMaduracion = {
  grado: number | null;
  vello: number | null;
  menarquia: boolean;
  fecha_menarquia: string;   // 'YYYY-MM-DD' o ''
};

export const GRADOS_TANNER = [1, 2, 3, 4, 5];

// Los textos de la web
const GRADO_MUJER: Record<number, string> = {
  1: 'Grado 1 · prepuberal, menos de 10 años 6 meses',
  2: 'Grado 2 · botón mamario, 10 años 6 meses',
  3: 'Grado 3 · un solo contorno, 11 años',
  4: 'Grado 4 · doble contorno, 12 años si no hay menarquia',
  5: 'Grado 5 · mama adulta, 12 años 8 meses'
};

const GRADO_HOMBRE: Record<number, string> = {
  1: 'Grado 1 · infantil, menos de 12 años',
  2: 'Grado 2 · testículos 4 a 8 cc, 12 años',
  3: 'Grado 3 · crece el pene, 12 años 6 meses',
  4: 'Grado 4 · glande y 15 a 20 cc, 13 años 6 meses',
  5: 'Grado 5 · adulto, 14 años 6 meses'
};

// Los valores de ck_maduracion_puberal_clasif. La web muestra el código; aquí, con su tilde.
const MADURADOR: Record<string, string> = {
  normal: 'normal',
  temprano: 'temprano',
  precoz: 'precoz',
  tardio: 'tardío',
  retrasado: 'retrasado'
};

export function textoGrado(grado: number | null, mujer: boolean): string {
  if (!grado) {
    return '';
  }
  return (mujer ? GRADO_MUJER : GRADO_HOMBRE)[grado] ?? `Grado ${grado}`;
}

// 135 da '11 años 3 meses'
export function textoEdadBiologica(meses: number | null): string {
  if (meses === null || meses === undefined) {
    return '—';
  }
  const anios = Math.floor(meses / 12);
  const resto = meses % 12;
  return `${anios} ${anios === 1 ? 'año' : 'años'} ${resto} ${resto === 1 ? 'mes' : 'meses'}`;
}

export function textoMadurador(clasif: string | null): string {
  return clasif ? MADURADOR[clasif] ?? clasif : '—';
}

// Una línea del historial de maduración, como las columnas de la tabla de la web
export function resumenMaduracion(fila: RegistroMaduracion, mujer: boolean): { detalle: string; resultado: string } {
  const valor = (numero: number | null) => numero ?? '—';
  const detalle = mujer
    ? `Mama ${valor(fila.estadio_mama)} · Vello ${valor(fila.estadio_vello)} · Menarquia ${fila.menarquia ? 'sí' : 'no'}`
    : `Genital ${valor(fila.estadio_genital)} · Vello ${valor(fila.estadio_vello)}`;
  return { detalle, resultado: `Grado ${valor(fila.grado_tanner)} · Madurador ${textoMadurador(fila.clasif_madurador)}` };
}

// El registro de hoy, si existe, para seguir editándolo; si no, vacío
export function maduracionDesde(fila: RegistroMaduracion | null, mujer: boolean): FormularioMaduracion {
  return {
    grado: (mujer ? fila?.estadio_mama : fila?.estadio_genital) ?? fila?.grado_tanner ?? null,
    vello: fila?.estadio_vello ?? null,
    menarquia: mujer && fila?.menarquia === true,
    fecha_menarquia: mujer ? (fila?.fecha_menarquia ?? '').split('T')[0] : ''
  };
}

// En hombres la base borra mama y menarquia. En mujeres no se envía el genital: la base no lo usa.
export function cuerpoMaduracion(idPaciente: number, fecha: string, formulario: FormularioMaduracion, mujer: boolean): CuerpoMaduracion {
  return {
    pacienteId: idPaciente,
    fecha,
    estadioMama: mujer ? formulario.grado : null,
    estadioGenital: mujer ? null : formulario.grado,
    estadioVello: formulario.vello,
    gradoTanner: formulario.grado,
    menarquia: mujer ? formulario.menarquia : null,
    fechaMenarquia: mujer && formulario.menarquia && formulario.fecha_menarquia ? formulario.fecha_menarquia : null
  };
}

// La web deja guardar sin grado, y así queda un registro sin nada. Vacío si está todo bien.
export function validarMaduracion(formulario: FormularioMaduracion, hoy: string): string {
  if (!formulario.grado) {
    return 'Elige el grado de Tanner.';
  }
  if (formulario.menarquia && formulario.fecha_menarquia > hoy) {
    return 'La fecha de menarquia no puede ser posterior a hoy.';
  }
  return '';
}
