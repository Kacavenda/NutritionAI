import { useFoodCatalog } from '../state/FoodCatalog';
import React, { useState } from 'react';
import { View } from 'react-native';
import { type Intake, intakeFacts } from '../domain/micronutrients';
import { nutrientList, nutritionList, favoriteGroups, microText } from '../domain/nutrientNames';
import { dailyProgress } from '../domain/microGoals';
import { useMicroGoals } from '../state/useMicroGoals';
import { useTraining } from '../training/TrainingProvider';
import { Card } from './ui';
import { Title, Hint, Row, Link, dense } from './JournalUI';

export function MicroPreview({ intake }: { intake: Intake }) {
  const goalFor = useMicroGoals();
  const { data } = useTraining();
  const [expanded, set] = useState(false);
  const facts = intakeFacts(intake, useFoodCatalog().products);
  const available = nutritionList.filter((n) => facts[n]);
  const chosen = favoriteGroups(data)
    .flat()
    .filter((n) => available.includes(n));
  if (!available.length) return <Hint>Za ovaj unos nemamo dodatne nutritivne podatke.</Hint>;
  const first = chosen.length ? chosen : available.slice(0, 3);
  const visible = expanded ? available : first;
  return (
    <Card style={dense}>
      <Title icon="leaf-outline">
        {expanded || first.some((n) => !nutrientList.includes(n))
          ? 'Nutritivne vrednosti'
          : 'Vitamini i minerali'}
      </Title>
      <View>
        {visible.map((n, i) => {
          const fact = facts[n]!;
          const progress = dailyProgress(fact.amount, goalFor(n).value);
          return (
            <Row
              key={n}
              first={i === 0}
              name={n}
              value={microText(n, fact.amount)}
              detail={[
                progress ? progress.text + (n === 'Fluorid' ? ' reference' : ' dnevnog cilja') : '',
                expanded ? (fact.estimated ? 'Procena · ' : '') + fact.source : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          );
        })}
      </View>
      {available.some((n) => facts[n]?.estimated) ? (
        <Hint>Procena za izabranu količinu. Sastav zavisi od proizvoda i pripreme.</Hint>
      ) : (
        <Hint>Prema deklaraciji za izabranu količinu.</Hint>
      )}
      {available.length > first.length ? (
        <Link onPress={() => set(!expanded)}>
          {expanded ? 'Prikaži manje' : 'Prikaži sve (' + available.length + ')'}
        </Link>
      ) : null}
    </Card>
  );
}
