import React from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import {
  moveFor,
  planName,
  planDate,
  startWorkout,
  switchWorkout,
  hasWorkoutData,
} from '../../training/model';
import { localDate, weekDates, shiftDay } from '../../domain/summary';
import { Card, Screen, Label, Button, Icon, IconButton, styles, BackLink } from '../../components/ui';
import {
  Title,
  Head,
  Panel,
  Row,
  Link,
  Hint,
  Badge,
  Cta,
  Segments,
  dateText,
  open,
  split,
  dense,
  back,
} from '../../components/JournalUI';
import { origin, onDay, sourceFor, syncWorkout } from '../../training/live';
import { useReadPlan } from '../../training/useLive';
import { selectedBlock, hasVisibleRows, asMove, dayLabel, sourceLine, setCount } from '../../training/blocks';
import { Meter } from '../../components/Charts';

export function SourceRow({ current = false }: { current?: boolean }) {
  const { data } = useTraining();
  const { mode } = useApp();
  const block = current && data.active ? sourceFor(data, data.active) : selectedBlock(data);
  const linked = mode === 'personal' && !!block?.source.link;
  const name = current ? data.active?.source : data.source?.name;
  return (
    <Panel>
      <Row
        first
        name={name || 'Moj plan'}
        icon="grid-outline"
        to={current ? '/sync' : '/blocks'}
        detail={
          current
            ? linked
              ? block?.source.provider
              : 'Rezultati na ovom uređaju'
            : block
              ? block.source.provider + ' · Blokovi treninga'
              : data.source?.link
                ? 'Učitaj sačuvani link'
                : 'Blokovi treninga'
        }
        tail={
          <View style={[styles.row, { flexShrink: 0, gap: 6 }]}>
            <Badge
              singleLine
              icon={mode === 'demo' ? 'eye-outline' : linked ? 'link-outline' : 'phone-portrait-outline'}
              good
            >
              {mode === 'demo' ? 'Demo' : linked ? (block?.live ? 'Upis' : 'Čitanje') : 'Lokalno'}
            </Badge>
            <Icon name="chevron-forward" size={15} />
          </View>
        }
      />
    </Panel>
  );
}
function Week({ dates, day, select }: { dates: string[]; day: string; select: (date: string) => void }) {
  const { data } = useTraining();
  const { colors } = useApp();
  return (
    <View style={{ flexDirection: 'row', gap: 1 }}>
      {dates.map((d, i) => {
        const active = d === day;
        const tint = active ? colors.white : colors.muted;
        return (
          <Pressable
            key={d}
            accessibilityRole="button"
            accessibilityLabel={dateText(d, true)}
            accessibilityState={{ selected: active }}
            style={{ flex: 1, minWidth: 0 }}
            onPress={() => select(d)}
          >
            <LinearGradient
              colors={active ? colors.primary : ['transparent', 'transparent']}
              style={{ alignItems: 'center', gap: 1, borderRadius: 17, paddingVertical: 7 }}
            >
              <Label style={{ fontSize: 11, lineHeight: 16, color: tint }}>
                {['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'][i]}
              </Label>
              <Label style={{ fontSize: 17, fontWeight: '600', color: active ? colors.white : colors.text }}>
                {Number(d.slice(-2))}
              </Label>
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 4,
                  backgroundColor: data.plan[i]?.length
                    ? active
                      ? colors.white
                      : colors.blue
                    : 'transparent',
                }}
              />
            </LinearGradient>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Plan({ detail = false, standalone = false }: { detail?: boolean; standalone?: boolean }) {
  const { mode, colors } = useApp();
  const { data, save } = useTraining();
  const params = useLocalSearchParams<{ date?: string; slot?: string }>();
  if (selectedBlock(data)) return <ImportedPlan detail={detail} standalone={standalone} slot={params.slot} />;
  const day = planDate(params.date);
  const choose = (date: string) => router.setParams({ date });
  const week = weekDates(day);
  const index = week.indexOf(day);
  const names = data.plan[index] ?? [];
  const today = localDate();
  const plan = Object.values(data.plan).filter((m) => m.length);
  const hasPlan = plan.length > 0;
  const moves = names.map(moveFor);
  const title = names.length ? planName(names) : hasPlan ? 'Dan odmora' : 'Napravi svoj plan';
  const edit = () => open('/exercises', { date: day });
  const launch = () => {
    if (data.active) return open('/session');
    if (!names.length) return edit();
    if (day > today) return;
    if (save({ active: startWorkout(randomUUID(), day, moves, data.source) })) open('/session');
  };
  const chooseWeight = () => router.navigate({ pathname: '/weight', params: { view: 'weight' } });
  const preview = () => open('/day', { date: day });
  const period = week[6] < today ? { days: '7', end: week[6] } : undefined;
  const dayTitle = (today === day ? 'Danas · ' : '') + dateText(day);
  const weekly = plan.flatMap((list) => list.map(moveFor));
  const footer = data.active ? (
    <Cta title="Nastavi trening" onPress={launch} icon="play-outline" />
  ) : names.length && day <= today ? (
    <Cta title="Započni trening" onPress={launch} icon="play-outline" />
  ) : names.length && !detail ? (
    <Cta title="Pogledaj trening" onPress={preview} icon="calendar-outline" />
  ) : (
    <Cta title={names.length ? 'Izmeni vežbe' : 'Dodaj vežbe'} icon="add" onPress={edit} />
  );
  const days = <Week dates={week} day={day} select={choose} />;
  return (
    <Screen standalone={standalone || detail} footer={footer}>
      {detail || standalone ? (
        <BackLink title={detail ? 'Plan treninga' : 'Nazad'} onPress={() => back('/training')} />
      ) : null}
      <Head
        title={detail ? title : 'Treninzi'}
        tag={detail ? dayTitle : mode === 'demo' ? 'BLOK 01 · DEMO' : 'MOJ PLAN'}
        sub={
          detail
            ? (data.source?.name ?? 'Lokalni plan') + ' · ' + dateText(day, true)
            : dateText(week[0]) +
              ' – ' +
              dateText(week[6]) +
              ' · ' +
              plan.length +
              ' ' +
              (plan.length === 1 ? 'trening' : 'treninga')
        }
        right={
          <IconButton
            label={detail ? 'Izbor vežbi' : 'Obaveštenja'}
            icon={detail ? 'list-outline' : 'notifications-outline'}
            onPress={detail ? edit : () => open('/notifications')}
          />
        }
      />
      {detail ? (
        <>
          {days}
          <Card hero style={dense}>
            <Title icon="clipboard-outline" end={<Badge>{moves.length} vežbi</Badge>}>
              Vežbe iz plana
            </Title>
            {moves.map((m) => (
              <Row
                key={m.name}
                name={m.name}
                icon="barbell-outline"
                detail={'RPE ' + m.rpe + ' · predlog'}
                value={m.target + ' × ' + m.reps}
                onPress={() => open('/progress', { exercise: m.name, ...period })}
              />
            ))}
            {!names.length ? (
              <Hint>Za ovaj dan nema zakazanih vežbi. Dodaj ih ili izaberi drugi dan.</Hint>
            ) : null}
            <Link icon="list-outline" onPress={edit}>
              Uredi vežbe za ovaj dan
            </Link>
          </Card>
          <Link icon="link" to="/blocks">
            Blokovi treninga
          </Link>
        </>
      ) : (
        <>
          <Segments
            options={['Kilaža', 'Treninzi']}
            index={1}
            choose={(i) => {
              if (!i) chooseWeight();
            }}
          />
          <SourceRow />
          <Card hero style={dense}>
            <Title
              icon="calendar-outline"
              end={<Link onPress={() => open('/log', { date: day })}>Dnevnik</Link>}
            >
              Plan za nedelju
            </Title>
            {days}
            <View style={{ paddingTop: 10, borderTopColor: colors.border, borderTopWidth: 1, gap: 3 }}>
              <Hint>{dayTitle}</Hint>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Vežbe po danu"
                onPress={preview}
                style={[styles.row, { minHeight: 42 }]}
              >
                <Label
                  style={{ flex: 1, fontSize: 24, fontWeight: '600', letterSpacing: -0.7, lineHeight: 30 }}
                >
                  {title}
                </Label>
                <Icon name="chevron-forward" size={18} color={colors.text} />
              </Pressable>
              <Hint>
                {names.length
                  ? names.length + ' vežbi · ' + moves.reduce((sum, m) => sum + m.target, 0) + ' serija'
                  : hasPlan
                    ? 'Vreme za oporavak.'
                    : 'Izaberi dan, pa dodaj vežbe iz biblioteke.'}
              </Hint>
            </View>
          </Card>
          <Volume weekly={weekly} period={period} edit={edit} />
          <View style={split}>
            {week[0] <= today ? (
              <Link icon="bed-outline" onPress={() => open('/recovery', { date: week[0] })}>
                Nedeljni pregled
              </Link>
            ) : null}
            <Link icon="pulse" onPress={() => open('/analysis', period)}>
              AI analiza
            </Link>
          </View>
          <View style={split}>
            <Link icon="chevron-back" onPress={() => choose(shiftDay(day, -7))}>
              Prošla nedelja
            </Link>
            <Link icon="chevron-forward" onPress={() => choose(shiftDay(day, 7))}>
              Sledeća nedelja
            </Link>
          </View>
          {day !== today ? (
            <Link icon="today-outline" onPress={() => choose(today)}>
              Vrati se na danas
            </Link>
          ) : null}
          <Button
            compact
            secondary
            title="Kalkulator opterećenja"
            icon="calculator-outline"
            onPress={() => open('/calc')}
          />
        </>
      )}
    </Screen>
  );
}
export function Day() {
  return <Plan detail />;
}
export function PlanRoute() {
  return <Plan standalone />;
}

function ImportedPlan({ detail, standalone, slot }: { detail: boolean; standalone: boolean; slot?: string }) {
  const { data, save } = useTraining();
  const { colors } = useApp();
  const block = selectedBlock(data)!;
  const { status, refresh } = useReadPlan(block);
  const wi = block.week ?? 0;
  const week = block.weeks[wi] ?? block.weeks[0];
  if (!hasVisibleRows(week) || !Object.keys(week.days).length)
    return (
      <Screen standalone={standalone || detail}>
        <Head
          tag="Moj plan"
          title={block.source.name}
          sub={
            hasVisibleRows(week)
              ? 'Nema vidljivih vežbi u tabeli.'
              : 'Proveravam koji su redovi vidljivi u tabeli.'
          }
        />
        <SourceRow />
        <Hint>{status || (block.source.link ? 'Osvežavam plan…' : 'Ponovo izaberi Excel fajl.')}</Hint>
        <Link
          icon="refresh"
          onPress={() => (block.source.link ? void refresh(true) : open('/file', { id: block.id }))}
        >
          Učitaj ponovo
        </Link>
        {data.active ? <Link to="/session">Nastavi trening</Link> : null}
      </Screen>
    );
  const days = Object.keys(week.days).map(Number);
  const today = localDate();
  const todaySlot = weekDates(today).indexOf(today);
  const index = days.includes(Number(slot))
    ? Number(slot)
    : !week.numbered && days.includes(todaySlot)
      ? todaySlot
      : days[0];
  const moves = week.days[index];
  const planned = moves.filter((m) => setCount(m) > 0);
  const info = week.info?.[index];
  const notes = [data.active, ...data.history].flatMap((w) => {
    if (!w || !onDay(w, block, week, index)) return [];
    // Keep the full history in the journal. On this screen show only visible plan entries.
    const visible = w.moves.filter((logged) =>
      moves.some((m) => m.name === logged.name && logged.steps?.[0]?.row === m.steps[0]?.row),
    );
    return [{ ...w, moves: visible }];
  });
  const title = moves
    .slice(0, 2)
    .map((m) => m.name)
    .join(' · ');
  const day = dayLabel(week, index);
  const changeWeek = (n: number) => {
    save({ blocks: data.blocks.map((b) => (b.id === block.id ? { ...b, week: n } : b)) });
  };
  const active = data.active;
  const same = active && onDay(active, block, week, index);
  const held = data.held?.find((w) => onDay(w, block, week, index));
  const other = !same && active && (active.moves.length || hasWorkoutData(active)) ? active : undefined;
  const start = () => {
    if (!planned.length) return;
    const previous = same ? active : held;
    const workout = previous
      ? syncWorkout(previous, block)
      : {
          ...startWorkout(randomUUID(), today, planned.map(asMove), block.source),
          name: title,
          planSlot: week.name + ' · ' + day,
          origin: origin(block, week, index),
        };
    if (save((current) => switchWorkout(current, workout))) open('/session');
  };

  return (
    <Screen
      standalone={standalone || detail}
      footer={
        planned.length ? (
          <Cta
            title={same || held ? 'Nastavi trening' : 'Započni trening danas'}
            icon="play-outline"
            onPress={start}
          />
        ) : (
          <Cta title="Blokovi treninga" icon="grid-outline" to="/blocks" />
        )
      }
    >
      {detail || standalone ? <BackLink title="Plan treninga" onPress={() => back('/training')} /> : null}
      <Head
        title={detail ? title : 'Treninzi'}
        tag={detail ? week.name + ' · ' + day : 'Moj plan'}
        sub={
          detail
            ? block.source.name
            : week.name + ' · ' + days.length + (days.length === 1 ? ' trening' : ' treninga')
        }
        right={
          !detail ? (
            <IconButton
              icon="notifications-outline"
              label="Obaveštenja"
              onPress={() => open('/notifications')}
            />
          ) : null
        }
      />
      {!detail ? (
        <Segments
          options={['Kilaža', 'Treninzi']}
          index={1}
          choose={(i) => {
            if (!i) router.navigate({ pathname: '/weight', params: { view: 'weight' } });
          }}
        />
      ) : null}
      <SourceRow />
      {block.source.link ? (
        <View style={split}>
          <Hint>
            {status || 'Provera plana na 20 s'} · {block.live ? 'Upis uključen' : 'Samo čitanje'}
          </Hint>
          <Link icon="refresh" onPress={() => void refresh(true)}>
            Osveži
          </Link>
        </View>
      ) : null}
      <Card hero style={dense}>
        <Title icon="calendar-outline" end={<Link to="/log">Dnevnik</Link>}>
          Plan za nedelju
        </Title>
        {block.weeks.length > 1 ? (
          <View style={split}>
            <IconButton
              label="Prethodna nedelja bloka"
              icon="chevron-back"
              disabled={wi === 0}
              onPress={() => changeWeek(wi - 1)}
            />
            <Label style={{ flex: 1, textAlign: 'center' }}>{week.name}</Label>
            <IconButton
              label="Sledeća nedelja bloka"
              icon="chevron-forward"
              disabled={wi + 1 === block.weeks.length}
              onPress={() => changeWeek(wi + 1)}
            />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {days.map((d) => (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: d === index }}
              accessibilityLabel={dayLabel(week, d)}
              onPress={() => router.setParams({ slot: String(d) })}
              style={{
                flexGrow: 1,
                minWidth: 50,
                paddingHorizontal: 8,
                minHeight: 44,
                justifyContent: 'center',
                alignItems: 'center',
                borderRadius: 16,
                backgroundColor: d === index ? colors.primary[0] : colors.subtle,
              }}
            >
              <Label style={{ fontWeight: '600', color: d === index ? colors.white : colors.text }}>
                {week.numbered ? 'Dan ' + (d + 1) : dayLabel(week, d).slice(0, 3)}
              </Label>
            </Pressable>
          ))}
        </View>
        <Hint>
          {info?.dayNo && !week.numbered ? 'Day ' + info.dayNo + ' · ' : ''}
          {day} · {moves.length} vežbi · {moves.reduce((n, m) => n + setCount(m), 0)} serija
        </Hint>
        {!detail ? (
          <Row name={title} label="Vežbe po danu" onPress={() => open('/day', { slot: String(index) })} />
        ) : null}
        {other ? (
          <View>
            <Hint>
              {other.source} · {other.name}
            </Hint>
            <Hint>Ako pokreneš izabrani dan, prethodni trening te čeka u dnevniku.</Hint>
            <Link icon="play-outline" to={other.moves.length ? '/session' : '/finish'}>
              {other.moves.length ? 'Nastavi prethodni trening' : 'Pregled prethodnog treninga'}
            </Link>
          </View>
        ) : same || held ? (
          <Hint>
            {same ? 'U toku' : 'Pauzirano'} · {block.source.name} · {day}
          </Hint>
        ) : null}
      </Card>
      <Card style={dense}>
        <Title icon="barbell-outline">Vežbe iz plana</Title>
        {moves.map((m, i) => (
          <Row
            key={i}
            name={m.name}
            detail={m.steps.map(sourceLine).join('\n')}
            onPress={() => open('/progress', { exercise: m.name })}
          />
        ))}
      </Card>
      {info?.notes ||
      info?.feedback ||
      notes.some((w) => w?.note || w?.moves.some((m) => m.note || m.sets.length)) ? (
        <Card style={dense}>
          <Title icon="chatbox-outline">Beleške i rezultati · {day}</Title>
          {info?.notes ? <Row name="Trener" detail={info.notes} /> : null}
          {info?.feedback ? <Row name="Klijent" detail={info.feedback} /> : null}
          {notes.map((w) =>
            w && (w.note || w.moves.some((m) => m.note || m.sets.length)) ? (
              <Row
                key={w.id}
                name={'Dnevnik · ' + dateText(w.day)}
                detail={[
                  w.note,
                  ...w.moves
                    .filter((m) => m.note || m.sets.length)
                    .map((m) =>
                      [m.name, m.note, m.sets.map((s) => s.kg + ' kg × ' + s.reps).join(', ')]
                        .filter(Boolean)
                        .join(' · '),
                    ),
                ]
                  .filter(Boolean)
                  .join('\n')}
                onPress={() => (w.id === data.active?.id ? open('/session') : open('/finish', { id: w.id }))}
              />
            ) : null,
          )}
        </Card>
      ) : null}
      {!detail ? <Volume weekly={Object.values(week.days).flat().map(asMove)} /> : null}
      <Hint>Izbor dana prikazuje plan iz tabele. Novi trening se beleži za danas, {dateText(today)}.</Hint>
      <View style={split}>
        <Link icon="bed-outline" to="/recovery">
          Nedeljni pregled
        </Link>
        <Link icon="pulse" to="/analysis">
          AI analiza
        </Link>
      </View>
      <Button
        compact
        secondary
        title="Kalkulator opterećenja"
        icon="calculator-outline"
        onPress={() => open('/calc')}
      />
    </Screen>
  );
}
function Volume({
  weekly,
  period,
  edit,
}: {
  weekly: ReturnType<typeof moveFor>[];
  period?: Record<string, string>;
  edit?: () => void;
}) {
  const { colors } = useApp();
  const summary = [
    ['Čučanj', /čučanj|squat/i, colors.blue],
    ['Benč', /benč|bench/i, colors.purple],
    ['Mrtvo dizanje', /dizanje|deadlift/i, colors.orange],
  ] as const;
  const totals: { label: string; tint: string; total: number }[] = summary.map(([label, re, tint]) => ({
    label,
    tint,
    total: weekly.filter((m) => re.test(m.name)).reduce((sum, m) => sum + m.target, 0),
  }));
  const other = weekly.reduce((sum, m) => sum + m.target, 0) - totals.reduce((sum, g) => sum + g.total, 0);
  const hasMainLifts = totals.some((g) => g.total > 0);
  if (other > 0 && !hasMainLifts) totals.push({ label: 'Ostale vežbe', total: other, tint: colors.accent });
  return (
    <Card style={dense}>
      <Title icon="bar-chart-outline" end={<Link onPress={() => open('/progress', period)}>Napredak</Link>}>
        {hasMainLifts ? 'Glavne vežbe' : 'Planirane serije'}
      </Title>
      {weekly.length ? (
        totals
          .filter((x) => x.total > 0)
          .map((x) => (
            <View key={x.label} style={{ gap: 4 }}>
              <View style={split}>
                <Label style={{ fontWeight: '600' }}>{x.label}</Label>
                <Hint>{x.total} serija</Hint>
              </View>
              <Meter amount={x.total} goal={Math.max(1, ...totals.map((t) => t.total))} tint={x.tint} />
            </View>
          ))
      ) : (
        <>
          <Hint>Ovde ćeš videti obim nedeljnog plana za svaku grupu vežbi.</Hint>
          {edit ? (
            <Link icon="barbell-outline" onPress={edit}>
              Izbor vežbi
            </Link>
          ) : null}
        </>
      )}
    </Card>
  );
}
