// El embarazo del historial clínico, como en la web (historial-clinico.html:81 e historial-clinico.js:261-278)

export type DatosEmbarazo = {
  trimestre: string;
  energiaExtra: number;   // kcal que se suman al requerimiento
};

// El recuadro aparece en mujeres de 10 años o más
export function muestraEmbarazo(sexo: string | null, edad: number): boolean {
  return sexo === 'F' && edad >= 10;
}

// Solo se muestran: no se guardan. Sin semanas, como la web: N/A y 0 kcal.
export function datosEmbarazo(semanas: number | null): DatosEmbarazo {
  if (semanas === null || !(semanas > 0)) {
    return { trimestre: 'N/A', energiaExtra: 0 };
  }
  if (semanas <= 12) {
    return { trimestre: '1er trimestre', energiaExtra: 0 };
  }
  if (semanas <= 28) {
    return { trimestre: '2do trimestre', energiaExtra: 340 };
  }
  return { trimestre: '3er trimestre', energiaExtra: 452 };
}

// El mismo límite y el mismo mensaje de la base (fn_actualizar_condicion_embarazo). Vacío si está bien.
export function validarSemanas(semanas: number | null): string {
  if (semanas === null || !(semanas > 0) || semanas > 42) {
    return 'Para pacientes embarazadas, las semanas de gestación deben estar entre 1 y 42.';
  }
  return '';
}
