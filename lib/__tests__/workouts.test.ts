import { describe, expect, it } from "vitest";
import {
  monday,
  beginSession,
  logged,
  nextRoutine,
  routineSchema,
  sessionSchema,
} from "../workouts";
import { eventToInput, inputToEvent } from "../event-input";
import { occurrencesOn } from "../planner";
import { eventInput } from "../validation";
describe("Entrenamiento", () => {
  const id = crypto.randomUUID(),
    day = "2026-11-23";
  it("conserva 25 series principales y dos vueltas de movilidad independientes", () => {
    const r = routineSchema.parse(monday(id));
    const s = beginSession(r, day);
    const [first, second, main] = s.routine.blocks;
    expect(main.items.flatMap((e) => e.sets)).toHaveLength(25);
    expect(main.items[2].sets[0].kg).toBe("7,5");
    first.items[0].sets[0].done = true;
    main.items[0].sets[0].kg = "35";
    expect(second.items[0].sets[0].done).toBe(false);
    expect(r.blocks[1].items[0].sets[0].kg).toBe("30");
    expect(logged(sessionSchema.parse(s).routine)).toHaveLength(1);
  });
  it("rota por última sesión, sin depender del día", () => {
    const a = { ...monday(id), rotation: 1 },
      b = { ...monday(crypto.randomUUID()), rotation: 2 };
    expect(nextRoutine([b, a], [])).toBe(a);
    expect(nextRoutine([a, b], [beginSession(a, day)])).toBe(b);
    expect(nextRoutine([a, b], [beginSession(b, day)])).toBe(a);
  });
  it("rechaza pesos negativos y rutinas sin ejercicios", () => {
    const r = monday(id);
    r.blocks[1].items[0].sets[0].kg = "-5";
    expect(routineSchema.safeParse(r).success).toBe(false);
    expect(routineSchema.safeParse({ ...r, blocks: [] }).success).toBe(false);
  });
  it("mantiene el enlace al editar y repetir el evento", () => {
    const e = inputToEvent(
      eventInput.parse({
        workoutId: id,
        title: "Gym",
        startDate: day,
        allDay: true,
        priority: "medium",
        kind: "task",
        recurrence: { freq: "weekly", interval: 1, byWeekday: ["L"] },
      }),
      crypto.randomUUID(),
      crypto.randomUUID(),
    );
    expect(eventToInput(e).workoutId).toBe(id);
    expect(occurrencesOn([e], new Set(), "2026-11-30")[0].workoutId).toBe(id);
  });
});
