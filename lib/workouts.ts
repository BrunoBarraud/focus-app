import { z } from "zod";
import { isoDate, uuid } from "./validation";
const load = z
  .string()
  .trim()
  .regex(/^(?:\d{1,4}(?:[.,]\d{1,3})?)?$/, "Revisá el peso en kg.");
const quantity = z
  .string()
  .trim()
  .regex(
    /^(?:\d{1,6}(?:[.,]\d{1,2})?(?:[-–]\d{1,6})?)?$/,
    "Usá un número o rango, por ejemplo 8-12.",
  );
const short = z.string().max(50);
const name = z
  .string()
  .trim()
  .min(1, "Completá los nombres de la rutina, bloques y ejercicios.")
  .max(120);
const series = z.object({
  kg: load,
  value: quantity,
  type: short,
  effort: short,
  tempo: short,
  done: z.boolean(),
});
const exerciseSchema = z.object({
  name,
  unit: z.enum(["reps", "seg", "min", "m", "km"]),
  note: z.string().max(500),
  rest: z.number().int().min(0).max(3600),
  sets: z.array(series).min(1).max(50),
});
export const kinds = [
  "Individual",
  "Movilidad",
  "Circuito",
  "Superserie",
  "Cardio",
  "Descanso",
  "Nota",
  "Personalizado",
] as const;
const blockSchema = z
  .object({
    name,
    kind: z.enum(kinds),
    rounds: z.number().int().min(1).max(20),
    items: z.array(exerciseSchema).max(50),
  })
  .refine(
    (b) => b.kind === "Nota" || b.items.length > 0,
    "Agregá un ejercicio al bloque.",
  );
export const routineSchema = z
  .object({
    id: uuid,
    name,
    blocks: z.array(blockSchema).min(1, "Agregá un bloque.").max(40),
    rotation: z.number().int().min(0).max(999),
    habit: z.union([uuid, z.literal("")]),
  })
  .refine(
    (r) => r.blocks.some((b) => b.items.length > 0),
    "Agregá al menos un ejercicio.",
  )
  .refine(
    (r) => r.blocks.reduce((n, b) => n + b.rounds, 0) <= 40,
    "Máximo 40 bloques contando las vueltas.",
  )
  .refine(
    (r) =>
      r.blocks.reduce(
        (n, b) => n + b.rounds * b.items.reduce((a, e) => a + e.sets.length, 0),
        0,
      ) <= 500,
    "Máximo 500 series por rutina.",
  );
export const sessionSchema = z.object({
  id: uuid,
  date: isoDate,
  routine: routineSchema,
  started: z.number().int().nonnegative(),
  ended: z.number().int().nonnegative(),
  event: uuid.optional(),
});
export type Routine = z.infer<typeof routineSchema>;
export type Block = Routine["blocks"][number];
export type Exercise = Block["items"][number];
export type Session = z.infer<typeof sessionSchema>;
export function exercise(name = "", count = 1, value = "", kg = ""): Exercise {
  return {
    name,
    unit: "reps",
    note: "",
    rest: 0,
    sets: Array.from({ length: count }, () => ({
      value,
      kg,
      type: "Normal",
      effort: "",
      tempo: "",
      done: false,
    })),
  };
}
export function block(kind: Block["kind"]): Block {
  const e = exercise(kind === "Descanso" ? "Descanso" : "");
  if (kind === "Descanso" || kind === "Cardio") e.unit = "seg";
  return {
    name: kind,
    kind,
    rounds: kind === "Circuito" ? 2 : 1,
    items: kind === "Nota" ? [] : [e],
  };
}
export function monday(id: string): Routine {
  return {
    id,
    name: "Lunes · Tren superior",
    rotation: 0,
    habit: "",
    blocks: [
      {
        kind: "Movilidad",
        name: "Movilidad",
        rounds: 2,
        items: [
          exercise("Rotación de hombro"),
          exercise("Press Pallof", 1, "10"),
          exercise("Crunch abdominal", 1, "10"),
        ],
      },
      {
        kind: "Individual",
        name: "Principal",
        rounds: 1,
        items: [
          exercise("Press banca", 3, "10", "30"),
          exercise("Remo", 4, "12", "25"),
          exercise("Press inclinado", 3, "10", "7,5"),
          exercise("Remo cerrado", 4, "12", "35"),
          exercise("Vuelo lateral", 3, "12"),
          exercise("Curl bíceps alterno", 4, "10"),
          exercise("Extensión tríceps polea soga", 4, "10"),
        ],
      },
    ],
  };
}
export function expand(r: Routine): Routine {
  return {
    ...r,
    blocks: r.blocks.flatMap((b) =>
      Array.from({ length: b.rounds }, (_, i) => ({
        ...structuredClone(b),
        rounds: 1,
        name:
          b.rounds > 1
            ? b.name.slice(0, 106) + " · " + (i + 1) + "/" + b.rounds
            : b.name,
      })),
    ),
  };
}
export function nextRoutine(routines: Routine[], history: Session[]) {
  const list = routines
    .filter((r) => r.rotation)
    .sort((a, b) => a.rotation - b.rotation);
  const last = history.find((s) => list.some((r) => r.id === s.routine.id));
  return list.length
    ? list[(list.findIndex((r) => r.id === last?.routine.id) + 1) % list.length]
    : undefined;
}
export function logged(r: Routine) {
  return r.blocks.flatMap((b) =>
    b.items.flatMap((e) =>
      e.sets
        .filter((s) => s.done)
        .map((s) => ({ ...s, name: e.name, unit: e.unit })),
    ),
  );
}

export function beginSession(
  r: Routine,
  date: string,
  event?: string,
): Session {
  return {
    id: crypto.randomUUID(),
    routine: expand(r),
    date,
    started: Date.now(),
    ended: 0,
    event,
  };
}
