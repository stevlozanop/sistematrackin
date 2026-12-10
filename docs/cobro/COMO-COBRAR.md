# Cómo cobramos System Tracking

> **En una frase:** la empresa paga **una vez** por la implementación y luego **una cuota mensual según cuántas
> unidades mueve**. Sus clientes y dealers entran **gratis**. Si paga el año completo, **2 meses le salen de regalo**.

Todo esto ya está funcionando en la consola de The Iceberg Labs: **Consola dev → Licencias y planes** (sección «Planes y precios» y el «Cobro sugerido» de cada empresa).

![La página de Licencias](0-pagina-licencias.png)

---

## 1. El modelo de cobro

| Qué se cobra | Cuándo | Por qué |
|---|---|---|
| **Implementación** | Una sola vez, al empezar | Instalar el sistema a medida, cargar su Excel, configurar rutas y plazos y capacitar a cada encargado. |
| **Suscripción mensual** (por plan) | Cada mes (o un pago al año) | Lo que le da valor al cliente es el **volumen** de unidades que sigue; también es lo que más gasta en base de datos y servidor. |
| **Unidades de más** | Solo si se pasa del plan | S/ 0.50 por cada unidad por encima de lo que incluye su plan. |
| **Cuentas del equipo de más** | Solo si se pasa del plan | S/ 30 al mes por cada supervisor o encargado adicional. |
| **Clientes y dealers** (Honda, sus tiendas) | **Gratis, sin límite** | Cuantos más usen el sistema (doble check, avisos), más vale para la empresa. No se castiga que se sumen. |
| **Mejoras a medida** fuera del plan | Por hora | S/ 90 la hora. Cada plan ya incluye algunas horas al mes. |

**¿Por qué no cobrar por usuario?** Porque cobraría cada dealer y cada conductor, y eso desanima a que entren, que es justo lo
que hace útil al sistema. Cobrar por volumen es más justo: una empresa chica paga poco y una grande paga más.

### Los tres planes (precios en soles, **sin IGV**; en la factura se suma 18 %)

![Planes y precios: los tres planes](1-como-cobramos.png)

| Plan | Al mes | Unidades incluidas | Cuentas del equipo | Mejoras incluidas | Implementación (una vez) |
|---|---|---|---|---|---|
| **Base** | S/ 1,200 | 1,000 | 10 | 2 h | S/ 3,500 |
| **Profesional** | S/ 2,400 | 4,000 | 25 | 6 h | S/ 6,500 |
| **Empresa** | S/ 4,200 | 10,000 | 60 | 15 h | S/ 12,000 |

**Pago anual:** se pagan 10 meses y se usan 12 (por ejemplo, Profesional: S/ 24,000 al año en vez de S/ 28,800).

### ¿Cuánto pagaría una empresa? (el sistema elige siempre el plan más barato para ella)

| Unidades al mes | Plan que le conviene | Cuota mensual (+ IGV) | Le sale por unidad |
|---|---|---|---|
| 800 | Base | S/ 1,200 | S/ 1.50 |
| 2,000 | Base + 1,000 de más | S/ 1,700 | S/ 0.85 |
| 5,200 (como Leyva) | Profesional + 1,200 de más | **S/ 3,000** | **S/ 0.58** |
| 8,000 | Empresa | S/ 4,200 | S/ 0.53 |
| 12,000 | Empresa + 2,000 de más | S/ 5,200 | S/ 0.43 |

**Argumento de venta:** seguir cada moto del puerto al dealer, con doble check, cuesta **menos de 60 céntimos por moto**.

---

## 2. Cómo se usa, paso a paso

### Paso 1 · Mira el cobro sugerido de la empresa

Cada empresa tiene su tarjeta con **«Cobro sugerido»**. El sistema lee su **uso real**:

- **Unidades al mes:** el promedio de lo facturado en los últimos 3 meses.
- **Cuentas del equipo:** sus supervisores y encargados (estas sí cuentan para el plan).
- **Cuentas de clientes:** consorcios y dealers (se muestran, pero **no se cobran**).

![Cobro sugerido](2-cobro-sugerido.png)

- La **★** marca el plan que le sale **más barato** con su uso. Puedes elegir otro plan si lo prefieres.
- **Mensual / Anual** cambia a cuota mensual o a pago anual (10 meses por 12).
- Abajo ves el **detalle** (plan + unidades de más), el **total**, el **total con IGV**, el **costo por unidad** y la
  **implementación**.

### Paso 2 · «Aplicar a la licencia»

Con un clic se guardan en su licencia **el plan** y **la cuota** (mensual o anual). No cambia su vencimiento, su cupo
de cuentas, su nota ni sus datos de pago. El botón pasa a **«Aplicado»** y en **Pagos** ya aparece la cuota.

![Licencia con el cobro aplicado](3-licencia-aplicada.png)

Todo queda en el **historial**: quién lo cambió, qué y cuándo.

![Historial de licencias](4-historial.png)

### Paso 3 · Crea el cobro del mes

En **Pagos → «Nuevo cobro»** el monto ya viene con la cuota que aplicaste. Pones el periodo (por ejemplo
«Diciembre 2026») y la fecha de vencimiento, y **«Crear cobro»**. A los supervisores de la empresa les llega una notificación.

![Nuevo cobro](5-nuevo-cobro.png)

### Paso 4 · La empresa lo ve y paga

La empresa ve su plan y su cuota en **Licencia y pagos**, cuánto tiene por pagar, cómo pagar (transferencia,
depósito, Yape o Plin) y su historial. Cuando paga, toca **«Ya pagué»** con el número de operación; The Iceberg Labs lo
confirma desde la consola y queda en el historial.

![Lo que ve la empresa](6-lo-que-ve-la-empresa.png)

Si no paga, desde la consola se puede **suspender** la licencia: nadie de esa empresa (ni de sus clientes) entra hasta
que se reactive, y no se pierde ningún dato.

---

## 3. Cómo se calcula (la fórmula)

```
cuota mensual = precio del plan
              + (unidades al mes − unidades del plan) × S/ 0.50     ← solo si se pasa
              + (cuentas del equipo − cuentas del plan) × S/ 30      ← solo si se pasa

cuota anual   = cuota mensual × 10
con IGV       = cuota × 1.18
costo por unidad = cuota mensual ÷ unidades al mes
```

El sistema calcula los tres planes y sugiere (★) el que da la cuota más baja.

---

## 4. Cómo cambiar los precios (o crear planes nuevos)

Desde la consola, sin tocar código: **Licencias y planes → pestaña «Planes y precios» → «Editar planes»**.

- Cambia el **precio al mes**, las **unidades** y **cuentas del equipo** que incluye, las **horas de mejoras** y la
  **implementación** de cada plan.
- **Agrega** planes nuevos (hasta 8) o **quita** los que no uses, y cámbiales el nombre o la descripción.
- Abajo, cambia el precio de la **unidad de más**, de la **cuenta del equipo de más**, de la **hora a medida** y cuántos
  **meses se pagan en el plan anual**.
- **«Guardar precios»** y listo. El cambio queda en el registro de la consola (quién y cuándo).

![Editor de planes y precios](7-editar-planes.png)

**¿Qué pasa con las empresas que ya pagan?** Su cuota **no cambia sola** (no se le sube el precio a nadie sin que lo
decidas). Su tarjeta muestra un aviso, por ejemplo: *«Los precios cambiaron: hoy paga S/ 2,293 y con los precios actuales
serían S/ 2,443»*, y con **«Actualizar cuota»** se le aplica el precio nuevo.

> **Una sola vez en producción:** para poder guardar los planes, la base necesita una columna nueva. Corre
> `npm run db:esquema`. Mientras no se corra, la consola muestra los precios de partida y avisa que falta ese paso.

Los precios de partida (los que se usan si nunca se guardó nada) están en `src/lib/pricing.ts` (`DEFAULT_PRICING`).

---

## 5. Cómo se implementó

En la base solo se agregó una columna para guardar los planes (`platform.pricing`, con `npm run db:esquema`). Para el cobro se usa lo que la licencia ya tenía: plan,
cuota, moneda, ciclo (mensual o anual), datos para pagar y cobros.

| Archivo | Qué hace |
|---|---|
| `src/lib/pricing.ts` | Los precios de partida, la fórmula (`quote`), el plan más barato (`bestPlan`), la revisión de lo que se guarda (`cleanPricing`) y el formato en soles. |
| `src/lib/pricing-db.ts` y `src/app/api/dev/pricing/route.ts` | Leen y guardan los planes y precios editados (columna `platform.pricing`). |
| `src/components/dev/PriceQuote.tsx` | La sección «Planes y precios» (`PriceList`), su editor (`PlanEditor`) y el cotizador de cada empresa (`PriceQuote`). |
| `src/app/(app)/dev/licenses/page.tsx` | Pone las dos piezas en la página de Licencias. «Aplicar» guarda el plan (acción `update`) y la cuota (acción `billing`). |
| `src/app/api/dev/licenses/route.ts` | Además de lo que ya daba, entrega el uso: unidades al mes (promedio de 3 meses) y cuentas del equipo y de clientes de cada empresa. |
| `src/components/dev/LicenseBilling.tsx` | Al abrir «Nuevo cobro» o «Cuota y datos», toma la cuota vigente (la que se acaba de aplicar). |

**Nota:** hoy todas las unidades son de una sola empresa de transporte, así que su volumen es el total del sistema.
Si en el futuro hay varias empresas, cada una tendrá que llevar sus propias unidades.

---

## 6. Antes de usarlo con un cliente

- Los precios son **un punto de partida** basado en cuánto cobran los sistemas de transporte en el mundo
  (entre 150 y 1,500 dólares al mes según el tamaño). Ajústalos con lo que responda Leyva y con tus costos reales
  (servidor, base de datos y tu tiempo).
- Consulta con un **contador** cómo facturarlo (servicio o licencia, IGV, detracciones).
- En el contrato, deja claro con un **abogado** si es una **licencia de uso** (el sistema sigue siendo de The Iceberg Labs)
  o una **cesión** del software, y qué pasa con el código y los datos si el cliente se va.

### Fuentes consultadas

- [Cargoson · cuánto cuesta un sistema de gestión de transporte](https://www.cargoson.com/es/blog/software-gestion-transporte-tms-precio-coste) y [sus planes](https://www.cargoson.com/es/pricing)
- [AntsRoute · precios por usuario o por vehículo](https://antsroute.com/es/?p=96343)
- [OCL Cargo · precio por vehículo al mes](https://www.capterra.es/software/1111757/OCL-Cargo)
- [PCS Software · cómo se arma el precio de un TMS](https://pcssoft.com/blog/tms-pricing/)
- [Descartes · costos recurrentes de un TMS](https://www.descartes.com/resources/blog/how-much-are-recurring-costs-shipper-tms)
- [Sacra · cobrar por usuario o por carga](https://sacra.com/chat/h/083534b3-e125-4797-ad10-58107aedb812/)
- [Modelo.pe · contrato de licencia de software a medida](https://modelo.pe/contrato-de-licencia-de-software-a-medida/)
