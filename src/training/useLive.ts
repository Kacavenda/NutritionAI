import React from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useTraining } from './TrainingProvider';
import { useApp } from '../state/AppProvider';
import { planIndex, type Block, type Workout } from './model';
import { download } from './source';
import { importPlan, NoVisibleRows } from './importPlan';
import { hasVisibleRows, nextStep } from './blocks';
import { applyRead, prepareWrite, sourceFor, weekFor, type WriteKind } from './live';
import { resetResults, writeResult } from './service';
import { randomUUID } from 'expo-crypto';
import { prepareReset, restartWorkout, verifiedReset } from './reset';

export function useReadPlan(block?: Block) {
  const { save } = useTraining();
  const focused = useIsFocused();
  const [last, setLast] = React.useState<{ id: string; link: string; text: string }>();
  const target = React.useRef({ block, save });
  const task = React.useRef<AbortController | null>(null);
  React.useEffect(() => {
    target.current = { block, save };
  }, [block, save]);
  const refresh = React.useCallback(async (force = false) => {
    const { block: b, save: commit } = target.current;
    if (!b?.source.link || (task.current && !force)) return;
    const statusTo = (text: string) => setLast({ id: b.id, link: b.source.link, text });
    task.current?.abort();
    const controller = new AbortController();
    task.current = controller;
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const raw = await download(b.source.link, controller.signal);
      if (controller.signal.aborted) return;
      const weeks = importPlan(raw);
      if (
        JSON.stringify(weeks) !== JSON.stringify(b.weeks) &&
        !commit((data) => applyRead(data, b, weeks, Date.now()))
      ) {
        statusTo('Osvežavanje nije sačuvano. Ponovo proveri plan.');
        return;
      }
      statusTo(
        'Provereno u ' +
          new Date().toLocaleTimeString('sr-Latn-RS', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
      );
      return weeks;
    } catch (e) {
      if (task.current !== controller) return;
      if (e instanceof NoVisibleRows) {
        const empty = b.weeks.map(({ name, sheet, numbered }) => ({
          name,
          sheet,
          numbered,
          visibleRowsOnly: true as const,
          days: {},
        }));
        if (JSON.stringify(empty) !== JSON.stringify(b.weeks))
          commit((data) => applyRead(data, b, empty, Date.now()));
        statusTo(e.message);
      } else {
        statusTo(
          hasVisibleRows(b.weeks[b.week ?? 0])
            ? 'Nema svežih podataka. Prikazana je sačuvana kopija.'
            : 'Provera vidljivih redova nije uspela. Pokušaj ponovo.',
        );
      }
    } finally {
      clearTimeout(timer);
      if (task.current === controller) task.current = null;
    }
  }, []);
  const id = block?.id,
    link = block?.source.link;
  React.useEffect(() => {
    if (!focused || !link) return;
    const run = () => {
      if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') void refresh();
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    const b = target.current.block;
    const first = setTimeout(
      run,
      b &&
        hasVisibleRows(b.weeks[b.week ?? 0]) &&
        Object.keys(b.weeks[b.week ?? 0].days).length &&
        Date.now() - b.readAt < 12000
        ? 12000
        : 0,
    );
    const interval = setInterval(run, 20000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
      sub.remove();
      task.current?.abort();
      task.current = null;
    };
  }, [id, link, focused, refresh]);
  const status = last && last.id === id && last.link === link ? last.text : '';
  return { status, refresh };
}

export function useWriter(w: Workout) {
  const { data, save, pending } = useTraining();
  const { mode } = useApp();
  const block = sourceFor(data, w);
  const { status, refresh } = useReadPlan(block);
  const [message, say] = React.useState('');
  const [sending, setSending] = React.useState(false);

  const enabled = mode === 'personal' && !!block?.live && !!block.grant && hasVisibleRows(weekFor(block, w));
  async function send(next: Workout, kind: WriteKind, index = 0, position = next.active) {
    if (!enabled || pending.has(w.id)) return;
    pending.add(w.id);
    setSending(true);
    say('Proveravam upis u tabelu…');
    try {
      const update = prepareWrite(data, next, kind, index, position);
      const result = await writeResult(update.block, update.body);
      const saved = save((current) => {
        const confirm = (item: Workout) =>
          item.id === next.id ? { ...item, sent: { ...item.sent, [update.key]: update.after } } : item;
        return {
          active: current.active && confirm(current.active),
          held: current.held?.map(confirm),
          history: current.history.map(confirm),
        };
      });
      say(result + (saved ? '' : ' Potvrda nije sačuvana na telefonu.'));
      const weeks = await refresh(true);
      // A Sheets export may still be cached right after batchUpdate. Wait for the
      // verified kg before showing the dependent sets, never calculate locally.
      if (
        update.body.mirrorLoad &&
        weeks &&
        next.origin &&
        nextStep(next.moves[position], planIndex(next.moves[position], index) + 1)
      ) {
        const { sheet, week: name, day } = next.origin;
        const published = weeks
          .find((week) => week.sheet === sheet && week.name === name)
          ?.days[
            day
          ]?.find((entry) => entry.name === update.body.exercise && entry.steps[0]?.row === update.body.exerciseRow);
        if (
          !published?.steps.find((s) => s.row === update.body.row)?.load ||
          published.steps.some((s) => s.awaitingLoad)
        ) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          await refresh(true);
        }
      }
      return saved;
    } catch (e) {
      say('Upis nije potvrđen. ' + (e instanceof Error ? e.message : 'Proveri tabelu.'));
    } finally {
      pending.delete(w.id);
      setSending(false);
    }
  }
  async function reset() {
    if (pending.has(w.id)) throw Error('Sačekaj potvrdu prethodnog upisa.');
    pending.add(w.id);
    setSending(true);
    try {
      const plan = prepareReset(data, w);
      let updated: ReturnType<typeof importPlan> | undefined;
      if (plan) {
        if (!enabled) throw Error('Uključi upis u Google Sheets za ovaj blok.');
        const loads = await resetResults(plan.block, plan.body);
        for (let i = 0; i < 3; i++) {
          if (i) await new Promise((resolve) => setTimeout(resolve, 900));
          const weeks = await refresh(true);
          if (weeks && verifiedReset(weeks, w, plan.body, loads)) {
            updated = weeks;
            break;
          }
        }
        if (!updated)
          throw Error(
            'Google je obradio zahtev, ali još nema sveže potvrde iz tabele. Trening je na telefonu. Pokušaj ponovo.',
          );
      }
      const id = randomUUID(),
        now = Date.now();
      if (!save((current) => restartWorkout(current, w, id, now, updated)))
        throw Error('Trening nije ponovo pokrenut. Proveri vezu i pokušaj ponovo.');
    } finally {
      pending.delete(w.id);
      setSending(false);
    }
  }
  return { enabled, send, message, sending, status, refresh, reset };
}
