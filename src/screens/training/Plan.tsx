import React from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { moveFor, planName, planDate, startWorkout } from '../../training/model';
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
import { Meter } from '../../components/Charts';

export function SourceRow({ current = false }: { current?: boolean }) {
  const { data } = useTraining();
  const { mode } = useApp();
  const name = current ? data.active?.source : data.source?.name;
  return (
    <Panel>
      <Row
        first
        name={name || 'Moj plan'}
        icon="grid-outline"
        to={current ? '/sync' : '/file'}
        detail={
          current
            ? 'Rezultati na ovom uređaju'
            : data.source
              ? data.source.provider + (data.source.link ? ' · link sačuvan' : ' · primer')
              : 'Izaberi tabelu treninga'
        }
        tail={
          <View style={styles.row}>
            <Badge icon={mode === 'demo' ? 'eye-outline' : 'phone-portrait-outline'} good>
              {mode === 'demo' ? 'Demo' : 'Lokalno'}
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
  const { colors, mode } = useApp();
  const { data, save } = useTraining();
  const params = useLocalSearchParams<{ date?: string }>();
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
          <Link icon="link" to="/file">
            Izbor tabele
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
          <Card style={dense}>
            <Title
              icon="bar-chart-outline"
              end={<Link onPress={() => open('/progress', period)}>Napredak</Link>}
            >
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
                <Link icon="barbell-outline" onPress={edit}>
                  Izbor vežbi
                </Link>
              </>
            )}
          </Card>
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
