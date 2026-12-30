"use client";
import { useState, useEffect } from "react";
import { logged, type Session } from "@/lib/workouts";
export function Training({
  s,
  update,
  history,
  finish,
  cancel,
}: {
  s: Session;
  update: (s: Session) => void;
  history: Session[];
  finish: () => void;
  cancel: () => void;
}) {
  const [until, rest] = useState(0);
  const [seconds, tick] = useState(0);
  useEffect(() => {
    if (!until) return;
    function refresh() {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      tick(left);
      if (!left) {
        rest(0);
        navigator.vibrate?.(200);
      }
    }
    const id = setInterval(refresh, 250);
    return () => clearInterval(id);
  }, [until]);
  const done = logged(s.routine).length;
  const total = s.routine.blocks
    .flatMap((b) => b.items)
    .reduce((n, e) => n + e.sets.length, 0);
  const previous = history.find((h) => h.routine.id === s.routine.id);
  return (
    <>
      <progress className="accent-violet-500 w-full" max={total} value={done} />
      {s.routine.blocks.map((b, i) => (
        <section key={i} className="panel">
          <h2 className="text-violet-300">{b.name}</h2>
          {b.items.map((e, j) => {
            const last = previous?.routine.blocks[i]?.items[j];
            function change(
              k: number,
              field: "kg" | "value" | "done",
              v: string,
            ) {
              const copy = structuredClone(s);
              const sets = copy.routine.blocks[i].items[j].sets;
              if (field === "done") {
                const checked = v === "yes";
                if (checked && e.rest) rest(Date.now() + e.rest * 1000);
                if (k === -1) sets.forEach((x) => (x.done = checked));
                else sets[k].done = checked;
              } else sets[k][field] = v;
              update(copy);
            }
            const all = e.sets.every((x) => x.done);
            return (
              <div key={j} className="space-y-2 border-t border-white/10 pt-4">
                <div className="row justify-between">
                  <strong>{e.name}</strong>
                  <button
                    className={all ? "done" : ""}
                    onClick={() => change(-1, "done", all ? "no" : "yes")}
                  >
                    {all ? "✓ Listo" : "Marcar todo"}
                  </button>
                </div>
                <p>
                  {e.note} {e.rest > 0 && " · Descanso " + e.rest + " s"}
                </p>
                {e.sets.map((x, k) => {
                  const old = last?.name === e.name ? last.sets[k] : undefined;
                  return (
                    <div className="row" key={k}>
                      <div className="w-20">
                        <b>#{k + 1}</b>
                        <p>
                          {x.type} {x.effort} {x.tempo}
                        </p>
                        {old?.done && (
                          <p>
                            Antes {old.kg && old.kg + " kg × "}
                            {old.value}
                          </p>
                        )}
                      </div>
                      <label>
                        Kg
                        <input
                          inputMode="decimal"
                          value={x.kg}
                          onChange={(ev) => change(k, "kg", ev.target.value)}
                        />
                      </label>
                      <label>
                        {e.unit}
                        <input
                          value={x.value}
                          onChange={(ev) => change(k, "value", ev.target.value)}
                        />
                      </label>
                      <button
                        aria-label={"Serie " + (k + 1) + " de " + e.name}
                        aria-pressed={x.done}
                        className={x.done ? "done" : ""}
                        onClick={() => change(k, "done", x.done ? "no" : "yes")}
                      >
                        {x.done ? "✓" : "○"}
                      </button>
                    </div>
                  );
                })}
                <button
                  disabled={e.sets.length >= 50 || total >= 500}
                  onClick={() => {
                    const copy = structuredClone(s);
                    copy.routine.blocks[i].items[j].sets.push({
                      ...e.sets.at(-1)!,
                      done: false,
                    });
                    update(copy);
                  }}
                >
                  ＋ Serie
                </button>
              </div>
            );
          })}
        </section>
      ))}
      <div className="row bar">
        <b>
          {done}/{total}
        </b>
        {until > 0 && (
          <button onClick={() => rest(0)}>Descanso {seconds} s · Saltar</button>
        )}
        <button
          disabled={!done}
          className="primary"
          onClick={() => {
            if (done === total || confirm("¿Guardar solo las series marcadas?"))
              finish();
          }}
        >
          Finalizar
        </button>
        <button onClick={cancel}>Descartar</button>
      </div>
    </>
  );
}
export function Report({ history }: { history: Session[] }) {
  const names = [
    ...new Set(history.flatMap((s) => logged(s.routine).map((x) => x.name))),
  ];
  const [selected, select] = useState("");
  const name = selected || names[0];
  const rows = history.flatMap((s) => {
    const sets = logged(s.routine).filter((x) => x.name === name);
    const kg = Math.max(0, ...sets.map((x) => Number(x.kg.replace(",", "."))));
    return sets.length
      ? [{ id: s.id, date: s.date, kg, count: sets.length }]
      : [];
  });
  const best = Math.max(0, ...rows.map((r) => r.kg));
  return (
    <section className="panel">
      <h2>Progreso por ejercicio</h2>
      {!names.length ? (
        <p>Completá una sesión para ver tu evolución.</p>
      ) : (
        <>
          <select
            aria-label="Ejercicio"
            value={name}
            onChange={(e) => select(e.target.value)}
          >
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <p>
            {rows.length} sesiones · {rows.reduce((n, r) => n + r.count, 0)}{" "}
            series {best > 0 && "· Máximo " + best + " kg"}
          </p>
          {rows.map((r) => (
            <div key={r.id}>
              <div className="row justify-between">
                <span>{r.date}</span>
                <span>
                  {r.count} series {r.kg > 0 && "· " + r.kg + " kg"}
                </span>
              </div>
              {best > 0 && (
                <div
                  className="mt-2 h-2 rounded-full bg-violet-400"
                  style={{ width: (100 * r.kg) / best + "%" }}
                />
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
