"use server";
import { revalidatePath } from "next/cache";
import {
  dbFail,
  fail,
  ok,
  parse,
  requireUser,
  SESSION_EXPIRED,
} from "@/lib/action-helpers";
import {
  routineSchema,
  sessionSchema,
  type Routine,
  type Session,
  logged,
} from "@/lib/workouts";
import { uuid } from "@/lib/validation";
import { setOccurrenceCompletionAction } from "./planner";
import { setHabitDayAction } from "./habits";
export async function saveWorkout(input: Routine | Session) {
  const parsed = parse(routineSchema.or(sessionSchema), input);
  if (!parsed.ok) return parsed;
  const auth = await requireUser();
  if (!auth) return SESSION_EXPIRED;
  const data = parsed.data;
  if ("routine" in data && (!data.ended || !logged(data.routine).length))
    return fail("Marcá al menos una serie.");
  const { error } = await auth.supabase
    .from("workouts")
    .upsert(
      { id: data.id, user_id: auth.user.id, data },
      { onConflict: "user_id,id" },
    );
  if (error) return dbFail("guardar el entrenamiento", error);
  const warnings: string[] = [];
  if ("routine" in data) {
    if (
      data.event &&
      !(await setOccurrenceCompletionAction(data.event, data.date, true)).ok
    )
      warnings.push("el calendario");
    if (
      data.routine.habit &&
      !(await setHabitDayAction(data.routine.habit, data.date, true)).ok
    )
      warnings.push("el hábito");
  }
  revalidatePath("/entrenamiento");
  return ok(warnings);
}
export async function removeWorkout(id: string) {
  const auth = await requireUser();
  if (!auth) return SESSION_EXPIRED;
  if (!uuid.safeParse(id).success) return fail("Identificador inválido");
  const { error } = await auth.supabase
    .from("workouts")
    .delete()
    .eq("user_id", auth.user.id)
    .eq("id", id);
  if (error)
    return error.code === "23503"
      ? fail("Eliminá primero los eventos asociados del planificador.")
      : dbFail("eliminar la rutina", error);
  revalidatePath("/entrenamiento");
  return ok();
}
