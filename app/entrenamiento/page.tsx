import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getHabits, getPlannerData } from "@/lib/data";
import {
  routineSchema,
  sessionSchema,
  type Routine,
  type Session,
} from "@/lib/workouts";
import Gym from "./Gym";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ rutina?: string }>;
}) {
  const { user, supabase } = await getSession();
  if (!user) redirect("/login");
  const [planner, habits, query] = await Promise.all([
    getPlannerData(),
    getHabits(),
    searchParams,
  ]);
  const routines: Routine[] = [],
    history: Session[] = [];
  for (let start = 0; ; start += 200) {
    const { data, error } = await supabase
      .from("workouts")
      .select("data")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, start + 199);
    if (error)
      throw new Error(
        "No se pudo cargar Entrenamiento. Verificá la migración de Supabase.",
      );
    for (const row of data) {
      const record = routineSchema.or(sessionSchema).safeParse(row.data);
      if (record.success) {
        if ("routine" in record.data) history.push(record.data);
        else routines.push(record.data);
      }
    }
    if (data.length < 200) break;
  }
  return (
    <Gym
      user={user.id}
      routines={routines}
      history={history.sort((a, b) => b.ended - a.ended)}
      planner={planner}
      habits={habits.map(({ id, name }) => ({ id, name }))}
      selected={query.rutina}
    />
  );
}
