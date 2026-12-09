import { PerfilPediatrico } from 'src/app/services/historial.service';
import { numeroONull } from './historial';

// El perfil perinatal, como en la web (metricas.html:138-153 y pediatria.js:67-88 y :149-165).
// Solo se lee: los datos de nacimiento se anotan en el historial clínico, y la base los clasifica al guardarlos.

export type FilaPerinatal = {
  nombre: string;
  valor: string;
};

// Los nombres de la web (pediatria.js:67-83). Un código que no está aquí se muestra sin guiones bajos, como en la web: 'normal'.
const NOMBRES_RN: Record<string, string> = {
  pretermino: 'pretérmino',
  termino: 'de término',
  postermino: 'postérmino',
  peg: 'pequeño para la edad gestacional',
  aeg: 'adecuado para la edad gestacional',
  geg: 'grande para la edad gestacional',
  severo: 'severo',
  leve_moderado: 'leve a moderado',
  macrosomico: 'macrosómico',
  insuficiente: 'peso insuficiente',
  bajo: 'bajo peso de nacimiento',
  muy_bajo: 'muy bajo peso de nacimiento',
  extremo_bajo: 'extremadamente bajo peso',
  asimetrico: 'asimétrico',
  simetrico: 'simétrico'
};

// La curva de la base cubre de las 24 a las 42 semanas cumplidas
const SIN_CURVA = 'sin curva para esa edad gestacional';

// Las siete filas de la web, en su orden. Sin perfil, todas en '—'.
export function filasPerinatal(perfil: PerfilPediatrico | null): FilaPerinatal[] {
  const edadGestacional = numeroONull(perfil?.edad_gestacional_sem);
  const fueraDeCurva = edadGestacional !== null && (edadGestacional < 24 || edadGestacional >= 43);

  // Lo que la base compara con la curva. Si no lo clasificó porque la edad gestacional queda fuera, se dice.
  const contraCurva = (dato: unknown, clasificacion: string | null | undefined, nombres: Record<string, string> | null): string => {
    if (clasificacion) {
      return nombre(clasificacion, nombres);
    }
    return fueraDeCurva && numeroONull(dato) !== null ? SIN_CURVA : '—';
  };

  let pesoEdadGestacional = contraCurva(perfil?.peso_nacimiento_g, perfil?.clasif_peso_eg, NOMBRES_RN);
  if (perfil?.subtipo_peg) {
    pesoEdadGestacional += `, ${nombre(perfil.subtipo_peg, NOMBRES_RN)}`;
  }

  return [
    // La clasificación, no las semanas: pretérmino, de término o postérmino
    { nombre: 'Edad gestacional', valor: nombre(perfil?.clasif_eg, NOMBRES_RN) },
    { nombre: 'Peso de nacimiento', valor: nombre(perfil?.clasif_peso_nacimiento, NOMBRES_RN) },
    { nombre: 'Peso para la edad gestacional', valor: pesoEdadGestacional },
    // Como la web, la talla y el PC van sin los nombres del peso: con ellos, el PC 'bajo' se leería «bajo peso de nacimiento»
    { nombre: 'Talla al nacer', valor: contraCurva(perfil?.talla_nacimiento_cm, perfil?.clasif_talla_rn, null) },
    { nombre: 'PC al nacer', valor: contraCurva(perfil?.pc_nacimiento_cm, perfil?.clasif_pc_rn, null) },
    { nombre: 'Índice ponderal', valor: dosDecimales(perfil?.indice_ponderal) },
    { nombre: 'RCIU', valor: nombre(perfil?.rciu, NOMBRES_RN) }
  ];
}

function nombre(codigo: string | null | undefined, nombres: Record<string, string> | null): string {
  if (!codigo) {
    return '—';
  }
  return nombres?.[codigo] ?? codigo.replace(/_/g, ' ');
}

// Con coma y dos decimales: la web lo muestra tal como llega, '2.39'. Sin valor, '—'.
function dosDecimales(valor: unknown): string {
  const numero = numeroONull(valor);
  return numero === null ? '—' : numero.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
