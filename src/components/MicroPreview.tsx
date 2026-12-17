import React, { useState } from 'react';
import { View } from 'react-native';
import { type Intake, intakeFacts } from '../domain/micronutrients';
import { nutrientList, favoritesFor, microText } from '../domain/nutrientNames';
import { useTraining } from '../training/TrainingProvider';
import { Card } from './ui';
import { Title, Hint, Row, Link, dense } from './JournalUI';

export function MicroPreview({ intake }: { intake: Intake }) {
  const { data } = useTraining();
  const [expanded, set] = useState(false);
  const facts = intakeFacts(intake);
  const available = nutrientList.filter((n) => facts[n]);
  const chosen = favoritesFor(data.favorites).filter((n) => facts[n]);
  if (!available.length) return <Hint>Za ovaj unos nemamo podatke o vitaminima i mineralima.</Hint>;
  const first = chosen.length ? chosen : available.slice(0, 3);
  const visible = expanded ? available : first;
  return (
    <Card style={dense}>
      <Title icon="leaf-outline">Vitamini i minerali</Title>
      <View>
        {visible.map((n, i) => {
          const fact = facts[n]!;
          return (
            <Row
              key={n}
              first={i === 0}
              name={n}
              value={microText(n, fact.amount)}
              detail={expanded ? fact.source : undefined}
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
