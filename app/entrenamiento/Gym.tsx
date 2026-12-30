"use client";
import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { addCalendarAction, addEventAction } from "@/app/actions/planner";
import { saveWorkout, removeWorkout } from "@/app/actions/workouts";
import { addDays, weekDates, weekDayOf, parseIsoDate } from "@/lib/dates";
import { eventToInput } from "@/lib/event-input";
import { occurrencesOn } from "@/lib/planner";
import type { PlannerData } from "@/lib/types";
import { useToday } from "@/lib/use-today";
import {
  block,
  monday,
  beginSession,
  logged,
  nextRoutine,
  routineSchema,
  sessionSchema,
  type Routine,
  type Session,
} from "@/lib/workouts";
import { Editor, type HabitOption } from "./Editor";
import { Training, Report } from "./Training";
import "./gym.css";
const tabs = ["Hoy", "Planificación", "Rutinas", "Historial", "Progreso"];
type Props = {
  user: string;
  routines: Routine[];
  history: Session[];
  planner: PlannerData;
  habits: HabitOption[];
  selected?: string;
};
export default function Gym(props: Props) {
  const today = useToday();
  return today ? (
    <Content {...props} today={today} />
  ) : (
    <p>Cargando entrenamiento…</p>
  );
}
function Content({
  user,
  routines,
  history,
  planner,
  habits,
  selected,
  today,
}: Props & { today: string }) {
  const key = "focus:gym:" + user;
  const [tab, go] = useState(selected ? 2 : 0);
  const [draft, edit] = useState<Routine>();
  const [session, setSession] = useState<Session | undefined>(() => {
    try {
      const saved = sessionSchema.safeParse(
        JSON.parse(localStorage.getItem(key) ?? "null"),
      );
      if (saved.success) return saved.data;
    } catch {}
  });
  const [date, setDate] = useState(today);
  const [choice, choose] = useState(selected ?? "");
  const [time, setTime] = useState("");
  const [end, setEnd] = useState("");
  const [weekly, repeat] = useState(false);
  const [message, notify] = useState("");
  const [busy, transition] = useTransition();
  const next = nextRoutine(routines, history);
  const chosen = routines.find((r) => r.id === choice) ?? routines[0];
  useEffect(() => {
    if (session)
      try {
        localStorage.setItem(key, JSON.stringify(session));
      } catch {
        console.warn("No se guardó el borrador local");
      }
  }, [session, key]);
  function run(fn: () => Promise<void>) {
    notify("");
    transition(async () => {
      try {
        await fn();
      } catch {
        notify("No se pudo guardar. Revisá tu conexión e intentá de nuevo.");
      }
    });
  }
  function start(r: Routine, event?: string) {
    notify("");
    setSession(beginSession(r, today, event));
    window.scrollTo(0, 0);
  }
  function close() {
    try {
      localStorage.removeItem(key);
    } catch {
      console.warn("Almacenamiento desactivado");
    }
    setSession(undefined);
  }
  function finish() {
    if (!session) return;
    const valid = sessionSchema.safeParse({ ...session, ended: Date.now() });
    if (!valid.success) return notify(valid.error.issues[0].message);
    run(async () => {
      const res = await saveWorkout(valid.data);
      if (!res.ok) return notify(res.error);
      close();
      go(3);
      notify(
        res.data.length
          ? "Sesión guardada. Revisá " + res.data.join(" y ") + "."
          : "Sesión guardada.",
      );
    });
  }
  function save(r: Routine) {
    const valid = routineSchema.safeParse(r);
    if (!valid.success) return notify(valid.error.issues[0].message);
    run(async () => {
      const res = await saveWorkout(valid.data);
      if (!res.ok) return notify(res.error);
      edit(undefined);
      choose(r.id);
      go(2);
      notify("Rutina guardada.");
      window.scrollTo(0, 0);
    });
  }
  function schedule() {
    if (!date || !chosen) return;
    run(async () => {
      let calendar =
        planner.calendars.find((c) => c.name.toLowerCase() === "gimnasio") ??
        planner.calendars.find((c) =>
          planner.events.some((e) => e.workoutId && e.calendarId === c.id),
        );
      if (!calendar) {
        const res = await addCalendarAction({
          name: "Gimnasio",
          color: "emerald",
          icon: "🏋️",
        });
        if (!res.ok) return notify(res.error);
        calendar = res.data;
      }
      const res = await addEventAction({
        workoutId: chosen.id,
        calendarId: calendar.id,
        title: chosen.name,
        allDay: !time,
        startTime: time || undefined,
        endTime: (time && end) || undefined,
        startDate: date,
        kind: "task",
        priority: "medium",
        recurrence: weekly
          ? { freq: "weekly", interval: 1, byWeekday: [weekDayOf(date)] }
          : null,
      });
      notify(
        res.ok
          ? "Entrenamiento agendado. Podés editarlo en el planificador."
          : res.error,
      );
    });
  }
  function duplicateWeek() {
    const events = planner.events.filter((e) => e.workoutId);
    const days = weekDates(date || today);
    const copies = events.filter(
      (e) =>
        !e.recurrence &&
        days.includes(e.startDate) &&
        !occurrencesOn(events, new Set(), addDays(e.startDate, 7)).some(
          (other) =>
            other.workoutId === e.workoutId && other.startTime === e.startTime,
        ),
    );
    if (!copies.length)
      return notify(
        "No hay sesiones puntuales para copiar. Las semanales ya se repiten.",
      );
    if (
      !confirm(
        "¿Copiar " +
          copies.length +
          " sesiones puntuales a la semana siguiente?",
      )
    )
      return;
    run(async () => {
      for (const event of copies) {
        const res = await addEventAction({
          ...eventToInput(event),
          startDate: addDays(event.startDate, 7),
          endDate: event.endDate ? addDays(event.endDate, 7) : undefined,
        });
        if (!res.ok) return notify("Se interrumpió la copia. " + res.error);
      }
      setDate(addDays(date || today, 7));
      notify("Semana copiada.");
    });
  }
  function agenda(day: string) {
    const list = occurrencesOn(
      planner.events,
      new Set(planner.completions),
      day,
    ).filter((o) => o.workoutId);
    return (
      <div key={day} className="space-y-2 border-t border-white/10 pt-3">
        <div className="row justify-between">
          <strong className={day === today ? "text-emerald-300" : "capitalize"}>
            {parseIsoDate(day).toLocaleDateString("es-AR", {
              weekday: "long",
              day: "numeric",
              month: "short",
            })}
          </strong>
          {tab === 1 && (
            <button
              onClick={() => {
                setDate(day);
                window.scrollTo(0, 0);
              }}
            >
              ＋ Agendar
            </button>
          )}
        </div>
        {!list.length && <p>Sin entrenamientos programados</p>}
        {list.map((o) => {
          const r = routines.find((x) => x.id === o.workoutId);
          return (
            <div className="row justify-between" key={o.id}>
              <span>
                {o.startTime ?? "Sin hora"} · {o.title}
              </span>
              {o.completed ||
              history.some((s) => s.event === o.id && s.date === day) ? (
                <span className="text-emerald-300">✓ Completado</span>
              ) : r && day === today ? (
                <button className="primary" onClick={() => start(r, o.id)}>
                  Iniciar
                </button>
              ) : (
                <Link href="/planificador">Planificador ↗</Link>
              )}
            </div>
          );
        })}
      </div>
    );
  }
  const create = (
    <div className="row">
      <button
        className="primary"
        onClick={() =>
          edit({
            id: crypto.randomUUID(),
            name: "",
            rotation: 0,
            habit: "",
            blocks: [block("Individual")],
          })
        }
      >
        ＋ Crear rutina
      </button>
      <button onClick={() => edit(monday(crypto.randomUUID()))}>
        Usar ejemplo de tren superior
      </button>
    </div>
  );
  return (
    <div className="gym space-y-5">
      <header className="row">
        <Dumbbell className="text-violet-400" />
        <h1 className="text-2xl font-bold">
          {draft
            ? "Editar rutina"
            : session
              ? session.routine.name
              : "Entrenamiento"}
        </h1>
      </header>
      {message && (
        <button
          className="sticky top-3 z-10 !bg-violet-950"
          role="status"
          onClick={() => notify("")}
        >
          {message} ×
        </button>
      )}
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {session ? (
          <Training
            s={session}
            update={setSession}
            history={history}
            finish={finish}
            cancel={() => {
              if (confirm("¿Descartar la sesión en curso?")) close();
            }}
          />
        ) : draft ? (
          <>
            <Editor r={draft} set={edit} habits={habits} />
            <div className="row bar">
              <button
                onClick={() => {
                  edit(undefined);
                  notify("");
                }}
              >
                Cancelar
              </button>
              <button className="primary" onClick={() => save(draft)}>
                Guardar rutina
              </button>
            </div>
          </>
        ) : (
          <>
            <nav className="row">
              {tabs.map((t, i) => (
                <button
                  key={t}
                  aria-pressed={i === tab}
                  className={i === tab ? "primary" : ""}
                  onClick={() => {
                    go(i);
                    notify("");
                  }}
                >
                  {t}
                </button>
              ))}
            </nav>
            {(tab === 0 || tab === 1) && !routines.length ? (
              <div className="panel">
                <h2>Armá tu primera rutina</h2>
                <p>
                  Entrená cuando quieras o reservá un día en el planificador.
                  Para seguir una secuencia, numerá tus rutinas en orden de
                  rotación.
                </p>
                {create}
              </div>
            ) : null}
            {tab === 0 && routines.length > 0 && (
              <>
                <div className="panel">
                  <h2>Agenda de hoy</h2>
                  {agenda(today)}
                </div>
                {next && (
                  <div className="panel">
                    <p>Siguiente en la rotación</p>
                    <h2>{next.name}</h2>
                    <button onClick={() => start(next)}>
                      Empezar rotación
                    </button>
                  </div>
                )}
                <div className="panel">
                  <h2>Entrenamiento libre</h2>
                  <div className="row">
                    {routines.map((r) => (
                      <button key={r.id} onClick={() => start(r)}>
                        {r.name} →
                      </button>
                    ))}
                  </div>
                  {create}
                </div>
              </>
            )}
            {tab === 1 && chosen && (
              <>
                <div className="panel">
                  <h2>Programar en Gimnasio</h2>
                  <label>
                    Rutina
                    <select
                      value={chosen.id}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {routines.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="row">
                    <label>
                      Fecha
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </label>
                    <label>
                      Hora opcional
                      <input
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                      />
                    </label>
                    {time && (
                      <label>
                        Fin opcional
                        <input
                          type="time"
                          value={end}
                          onChange={(e) => setEnd(e.target.value)}
                        />
                      </label>
                    )}
                    <label>
                      Repetición
                      <select
                        value={+weekly}
                        onChange={(e) => repeat(!!+e.target.value)}
                      >
                        <option value="0">Una vez</option>
                        <option value="1">Semanal</option>
                      </select>
                    </label>
                  </div>
                  <button
                    className="primary"
                    disabled={!date}
                    onClick={schedule}
                  >
                    Agregar al planificador
                  </button>
                </div>
                <div className="panel">
                  <div className="row justify-between">
                    <button onClick={() => setDate(addDays(date || today, -7))}>
                      ← Anterior
                    </button>
                    <button onClick={() => setDate(today)}>Hoy</button>
                    <button onClick={() => setDate(addDays(date || today, 7))}>
                      Siguiente →
                    </button>
                  </div>
                  {weekDates(date || today).map(agenda)}
                  <button onClick={duplicateWeek}>
                    Copiar a la semana siguiente
                  </button>
                </div>
              </>
            )}
            {tab === 2 && (
              <>
                {create}
                {[...routines]
                  .sort(
                    (a, b) => Number(b.id === choice) - Number(a.id === choice),
                  )
                  .map((r) => (
                    <div className="panel" key={r.id}>
                      <h2>{r.name}</h2>
                      {r.blocks.map((b, i) => (
                        <details key={i}>
                          <summary className="cursor-pointer text-violet-300">
                            {b.name} · {b.rounds} vuelta(s) · {b.items.length}{" "}
                            ejercicios
                          </summary>
                          {b.items.map((e, j) => (
                            <p key={j}>
                              {e.name} ·{" "}
                              {e.sets
                                .map(
                                  (s) =>
                                    (s.value ? s.value + " " + e.unit : "—") +
                                    (s.kg ? " × " + s.kg + " kg" : ""),
                                )
                                .join(" / ")}
                            </p>
                          ))}
                        </details>
                      ))}
                      <div className="row">
                        <button
                          className="primary"
                          onClick={() =>
                            start(
                              r,
                              occurrencesOn(
                                planner.events,
                                new Set(planner.completions),
                                today,
                              ).find(
                                (o) => o.workoutId === r.id && !o.completed,
                              )?.id,
                            )
                          }
                        >
                          Iniciar
                        </button>
                        <button
                          onClick={() => {
                            choose(r.id);
                            go(1);
                          }}
                        >
                          Agendar
                        </button>
                        <button onClick={() => edit(r)}>Editar</button>
                        <button
                          onClick={() =>
                            edit({
                              ...r,
                              id: crypto.randomUUID(),
                              name: r.name + " (copia)",
                              rotation: 0,
                            })
                          }
                        >
                          Duplicar
                        </button>
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                "¿Eliminar la rutina? Se conserva el historial.",
                              )
                            )
                              run(async () => {
                                const res = await removeWorkout(r.id);
                                notify(
                                  res.ok ? "Rutina eliminada." : res.error,
                                );
                              });
                          }}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  ))}
              </>
            )}
            {tab === 3 && (
              <div className="panel">
                <h2>Historial · {history.length} sesiones</h2>
                {history.map((s) => (
                  <details key={s.id}>
                    <summary className="cursor-pointer">
                      {s.date} · {s.routine.name} · {logged(s.routine).length}{" "}
                      series · {Math.ceil((s.ended - s.started) / 60000)} min
                    </summary>
                    {logged(s.routine).map((x, i) => (
                      <p key={i}>
                        {x.name} · {x.value} {x.unit}{" "}
                        {x.kg && "· " + x.kg + " kg"} {x.effort}
                      </p>
                    ))}
                  </details>
                ))}
              </div>
            )}
            {tab === 4 && <Report history={history} />}
          </>
        )}
      </fieldset>
    </div>
  );
}
