"""La validación del resumen del paciente (Paso 3 de ../propuesta-resumen-paciente.md): las cuatro reglas del
plan, cada una con su motivo, que vuelve al modelo en el reintento.

- acomodar() arregla la forma antes de validar, sin agregar ni quitar contenido, para que un detalle de forma
  no gaste el reintento (como acomodar_puntos en el resumen de exámenes).
- validar() revisa el largo, que cada línea sin viñeta sea un título de prompt.toml, que no haya HTML ni
  Markdown y que cada número esté en la ficha. Lista vacía: el resumen pasa.

Lo que pasa es el formato que lee la Web (Paso 4): líneas separadas por «\\n», sin líneas en blanco; una línea
que empieza con «- » es un punto y cualquier otra es un título.

Los motivos pueden citar trozos del resumen (hasta 40 caracteres): vuelven al modelo y van en el mensaje de la
falla, que guarda la base y muestra la Web, pero nunca en el registro.
"""

import re
from collections import Counter

from resumen_paciente.prompt import titulos_en_linea
from worker_gpu.validacion_resumen import MINIMO, Falla, normalizar, numeros_ajenos, problemas_de_formato

# Una viñeta al comienzo de la línea (ya sin sangría), seguida de un espacio o sola.
_VINETA = re.compile(r"^[-+•*·–—](?:\s+|$)")
# «Título: texto» en una sola línea.
_TITULO_Y_TEXTO = re.compile(r"^(.{1,80}?)\s*:\s*(\S.*)$")


def _clave_titulo(linea: str) -> str:
    """Una línea tal como se compara con los títulos: sin «#», «**», «__», «», comillas, dos puntos ni punto
    final, sin mayúsculas ni tildes."""
    t = re.sub(r"^#{1,6}\s*", "", linea.strip())
    t = t.strip("*_«»\"' ").rstrip(":.").strip("*_«»\"' ")
    return " ".join(normalizar(t).split())


def acomodar(texto: str, titulos: tuple[str, ...]) -> str:
    """El resumen (ya limpio) con la forma en orden, sin agregar ni quitar contenido:
    - sin líneas en blanco ni sangrías;
    - cada punto con «- » (también «•», «*», «+», «·», «–» o «—»); una viñeta sola, sin texto, no queda;
    - un título escrito con otras mayúsculas, sin tildes, entre «», con «**», con «#», con dos puntos al
      final o como punto («- Alertas») queda exacto, como en prompt.toml;
    - «Título: texto» en una línea queda como el título y, debajo, «- texto»."""
    canonicos = {_clave_titulo(t): t for t in titulos}
    salida: list[str] = []
    for linea in texto.splitlines():
        linea = linea.strip()
        if not linea:
            continue
        if m := _VINETA.match(linea):
            resto = linea[m.end() :].strip()
            if titulo := canonicos.get(_clave_titulo(resto)):
                salida.append(titulo)
            elif resto:
                salida.append(f"- {resto}")
        elif titulo := canonicos.get(_clave_titulo(linea)):
            salida.append(titulo)
        elif (m := _TITULO_Y_TEXTO.match(linea)) and (titulo := canonicos.get(_clave_titulo(m[1]))):
            salida += [titulo, "- " + m[2].lstrip("*_ ").strip()]
        else:
            salida.append(linea)
    return "\n".join(salida)


def _corto(texto: str, largo: int = 40) -> str:
    return texto if len(texto) <= largo else texto[: largo - 1].rstrip() + "…"


def problemas_de_titulos(texto: str, titulos: tuple[str, ...]) -> list[str]:
    """Lo que no calza con la forma «un título por línea y debajo sus puntos» (regla titulos). Sobre el texto
    tal como lo recibirá la Web: una línea con sangría o con espacios de más no es un título ni un punto."""
    ocurrencias: list[list] = []  # [título, cuántos puntos tiene], en orden
    sueltas, antes = [], False
    for linea in texto.splitlines():
        if not linea.strip():
            continue
        if linea.startswith("- ") and linea[2:].strip():
            if ocurrencias:
                ocurrencias[-1][1] += 1
            else:
                antes = True
        elif linea in titulos:
            ocurrencias.append([linea, 0])
        else:
            sueltas.append(linea)
    problemas = []
    if sueltas:
        citadas = ", ".join(f"«{_corto(linea)}»" for linea in sueltas[:3]) + ("…" if len(sueltas) > 3 else "")
        problemas.append("estas líneas no son un título ni un punto con «- »: " + citadas)
    if not ocurrencias:
        if texto.strip():
            problemas.append("no tiene ninguno de los títulos: " + titulos_en_linea(titulos))
        return problemas
    if antes:
        problemas.append("hay puntos antes del primer título")
    if vacios := list(dict.fromkeys(t for t, n in ocurrencias if n == 0)):
        problemas.append(
            "estos títulos no tienen puntos: " + ", ".join(f"«{t}»" for t in vacios)
            + ". Si la ficha no trae datos para un título, no lo escribas"
        )  # fmt: skip
    if repetidos := [t for t, n in Counter(t for t, _ in ocurrencias).items() if n > 1]:
        problemas.append("estos títulos van más de una vez: " + ", ".join(f"«{t}»" for t in repetidos))
    return problemas


def validar(texto: str, texto_ficha: str, titulos: tuple[str, ...], maximo: int) -> list[Falla]:
    """Las cuatro reglas, en este orden: largo, titulos, formato y numeros. `texto_ficha`: el texto que leyó el
    modelo (ficha.ficha_a_texto), con lo calculado; `titulos` y `maximo`: los de prompt.toml. Lista vacía: el
    resumen pasa."""
    fallas = []
    if (largo := len(texto.strip())) < MINIMO:
        fallas.append(Falla("largo", f"tiene {largo} caracteres; el mínimo es {MINIMO}"))
    elif (largo := len(texto)) > maximo:
        fallas.append(Falla("largo", f"tiene {largo} caracteres; el máximo es {maximo}"))
    if problemas := problemas_de_titulos(texto, titulos):
        fallas.append(Falla("titulos", "no tiene la forma pedida: " + "; ".join(problemas)))
    if formato := problemas_de_formato(texto, vinetas=True):
        fallas.append(Falla("formato", "no es texto plano: trae " + ", ".join(formato)))
    if ajenos := numeros_ajenos(texto, texto_ficha):
        fallas.append(Falla(
            "numeros",
            "trae números que no están en la ficha: " + ", ".join(dict.fromkeys(ajenos))
            + ". Usa solo los números de la ficha, tal como aparecen; no calcules ni cuentes",
        ))  # fmt: skip
    return fallas
