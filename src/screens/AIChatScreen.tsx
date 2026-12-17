import { Link,open,split } from '../components/JournalUI';
import { asksForHydration } from '../../supabase/functions/_shared/hydrationQuestion';
import { aiEndpoint } from '../config/supabase';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../state/AppProvider';
import { useTraining } from '../training/TrainingProvider';
import { useAI } from '../ai/AIProvider';
import { OrbMark } from '../components/AIOrb';
import { Atmosphere } from '../components/Atmosphere';
import { LinearGradient } from 'expo-linear-gradient';
import { radius, typography } from '../theme/tokens';
import { Button, Card, IconButton, Label, Notice, styles } from '../components/ui';
import { ModeNotice } from '../components/JournalControls';
import { number } from '../domain/summary';
import type { ActionReceipt } from '../ai/models';
import type { JournalEntry } from '../domain/journal';

function ActionCard({ receipt, turnId }: { receipt: ActionReceipt; turnId: string }) {
  const { applyAI, busy, colors, personal, mode } = useApp();
  const [error, setError] = useState('');
  const act = (decision: 'confirm' | 'reject' | 'undo') => {
    void applyAI({ type: 'resolve', turnId, actionId: receipt.id, decision, now: new Date().toISOString() }).catch(
      (error: Error) => setError(error.message),
    );
  };
  const action = receipt.action;
  const target =
    action.type === 'propose_delete'
      ? [...personal.entries, ...personal.weights, ...personal.symptoms].find(
          (row) => row.id === action.payload.target_id,
        )
      : undefined;
  const targetLabel = target
    ? `${'title' in target ? target.title : 'weight_kg' in target ? `${number(target.weight_kg, 1)} kg` : target.original_text} · ${target.local_date}`
    : 'Unos više nije dostupan';
  const food =
    action.type === 'add_food' || action.type === 'add_beverage'
      ? action.payload
      : action.type === 'propose_edit'
        ? action.payload.replacement
        : null;
  const saved = (receipt.changes.length ? receipt.changes : (receipt.previewChanges ?? [])).find(
    (change) => change.entity === 'consumption',
  )?.after as JournalEntry | undefined;
  const before = (receipt.changes.length ? receipt.changes : (receipt.previewChanges ?? [])).find(
    (change) => change.entity === 'consumption',
  )?.before as JournalEntry | undefined;
  const nutrient = saved ?? food?.nutrients;
  const amount = (value: number | null | undefined) => (value == null ? '?' : number(value, 1));
  const title = food
    ? food.title
    : action.type === 'add_weight'
      ? `${number(action.payload.weight_kg, 1)} kg · ${action.payload.period === 'morning' ? 'jutarnje' : action.payload.period === 'night' ? 'večernje' : 'nepoznato vreme'}`
      : action.type === 'add_symptom'
        ? action.payload.original_text
        : action.type === 'propose_memory'
          ? action.payload.text
          : action.type === 'propose_label'
            ? action.payload.title
            : action.type === 'propose_delete'
              ? 'Brisanje izabranog unosa'
              : action.type === 'propose_goals'
                ? 'Promena dnevnih ciljeva'
                : 'Promena AI konteksta';
  const status =
    receipt.status === 'applied'
      ? action.type === 'propose_delete'
        ? '✓ Obrisano'
        : action.type.startsWith('propose_')
          ? '✓ Promenjeno'
          : '✓ Dodato'
      : receipt.status === 'pending'
        ? 'Čeka tvoju potvrdu'
        : receipt.status === 'undone'
          ? 'Poništeno'
          : 'Predlog odbijen';
  return (
    <Card testID={`ai-action-${receipt.id}`} style={{ padding: 14, gap: 9 }}>
      <Label
        style={{
          color: receipt.status === 'applied' ? colors.positive : colors.accent,
          fontWeight: '600',
          fontSize: 13,
        }}
      >
        {status}
      </Label>
      <Label style={{ fontWeight: '600' }}>{title}</Label>
      {action.type === 'add_weight' || action.type === 'add_symptom' ? (
        <Label muted>{action.payload.date}</Label>
      ) : null}
      {action.type === 'propose_edit' && before ? (
        <Label muted>
          Pre: {before.title} · {number(before.quantity, 1)} {before.unit} · {amount(before.energy_kcal)} kcal
        </Label>
      ) : null}
      {food ? (
        <>
          <Label muted>
            {number(saved?.quantity ?? food.quantity, 1)} {food.unit === 'portion' ? 'porcija' : food.unit} ·{' '}
            {food.date}
          </Label>
          <Label>
            {amount(nutrient?.energy_kcal)} kcal · P {amount(nutrient?.protein_g)} · UH {amount(nutrient?.carbs_g)}{' '}
            · M {amount(nutrient?.fat_g)} g
          </Label>
          {saved?.ai_metadata?.is_estimated || (!saved && food.source_type === 'ai_estimate') ? (
            <Label style={{ color: colors.warning, fontWeight: '600', fontSize: 11 }}>
              PROCENA · nutritivne vrednosti nisu potvrđena deklaracija
            </Label>
          ) : null}
        </>
      ) : null}
      {action.type === 'propose_delete' ? (
        <Label muted>{targetLabel}. Brisanje će ukloniti unos iz dnevnih zbirnih vrednosti.</Label>
      ) : null}
      {action.type === 'propose_goals' ? (
        <Label muted>
          {Object.entries(action.payload)
            .map(
              ([key, value]) =>
                `${{ energy: 'kcal', protein: 'P', carbs: 'UH', fat: 'M', fluids: 'ml' }[key]}: ${value ?? 'bez cilja'}`,
            )
            .join(' · ')}
        </Label>
      ) : null}
      {action.type === 'propose_profile' ? (
        <Label muted>
          {action.payload.target_weight_kg !== null ? `Cilj: ${action.payload.target_weight_kg} kg. ` : ''}
          {action.payload.target_date ?? ''} {action.payload.preference ?? ''}
        </Label>
      ) : null}
      {action.type === 'propose_memory' ? (
        <Label muted>Mogući obrazac, bez dijagnoze. Osnova: {action.payload.evidence}</Label>
      ) : null}
      {action.type === 'propose_label' ? (
        <Label muted>
          Potvrdi prepis na 100 {action.payload.unit}:{' '}
          {Object.entries(action.payload.per_100)
            .map(
              ([key, value]) =>
                `${{ energy_kcal: 'kcal', protein_g: 'Proteini g', carbs_g: 'Ugljeni hidrati g', fat_g: 'Masti g', potassium_mg: 'Kalijum mg', sodium_mg: 'Natrijum mg', magnesium_mg: 'Magnezijum mg' }[key]}: ${value ?? '?'}`,
            )
            .join(' · ')}
          . Izvor: {action.payload.evidence}
        </Label>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      {receipt.status==='applied'&&saved&&!saved.deleted_at&&personal.entries.some(e=>e.id===saved.id&&!e.deleted_at&&e.local_revision===saved.local_revision)?<Link icon="create-outline" onPress={()=>open('/confirm',{id:saved.id})}>Izmeni količinu</Link>:null}
      {receipt.status === 'pending' ? (
        <View style={{ gap: 8 }}>
          <Button
            compact
            title="Potvrdi promenu"
            disabled={busy || mode !== 'personal'}
            onPress={() => act('confirm')}
          />
          <Button
            compact
            secondary
            title="Odbij predlog"
            disabled={busy || mode !== 'personal'}
            onPress={() => act('reject')}
          />
        </View>
      ) : receipt.status === 'applied' ? (
        <Button
          secondary
          compact
          title="Poništi"
          disabled={busy || mode !== 'personal'}
          onPress={() => act('undo')}
        />
      ) : null}
    </Card>
  );
}
export default function AIChatScreen({ modal = false }: { modal?: boolean }) {
  const { personal, colors, mode, applyAI } = useApp();
  const ai = useAI();
  const { insight: insightId, training } = useLocalSearchParams<{ insight?: string; training?: string }>();
  const { question, prepareQuestion } = useTraining();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => modal && training === '1' && mode === 'personal' ? question : '');
  useEffect(() => {
    if (modal && training === '1') prepareQuestion('');
  }, [modal, prepareQuestion, training]);
  const [limit, setLimit] = useState(40);
  const scroll = useRef<ScrollViewInstance>(null);
  const turns = mode==='personal'?personal.ai.turns:[];
  const insight = mode==='personal'?personal.ai.insights.find((row) => row.id === insightId):undefined;
  useEffect(() => {
    if (insight?.status === 'unread')
      void applyAI({ type: 'insight', id: insight.id, status: 'read' }).catch(() => {});
  }, [insight, applyAI]);
  const send = async () => {
    const text = draft.trim();
    if (!text || ai.processing) return;
    setDraft('');
    const result = await ai.send(text);
    if (result === false) setDraft(text);
  };
  const basis = {
    personal_history: 'Na osnovu tvoje istorije',
    current_context: 'Na osnovu trenutnih unosa',
    general: 'Opšta smernica',
    web: 'Spoljni izvori + dostupni podaci',
    insufficient_data: 'Još nema dovoljno podataka',
  };
  return (
    <SafeAreaView
      edges={modal ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}
      style={{ flex: 1 }}
    >
      <Atmosphere />
      {modal ? (
        <View
          style={{
            width: 42,
            height: 5,
            borderRadius: 3,
            alignSelf: 'center',
            backgroundColor: colors.track,
            marginTop: 8,
          }}
        />
      ) : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View
          style={{
            width: '100%',
            maxWidth: 540,
            alignSelf: 'center',
            paddingHorizontal: 20,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <OrbMark size={38} processing={ai.processing} />
          <View style={{ flex: 1 }}>
            <Label accessibilityRole="header" style={styles.title}>
              Tvoj AI asistent
            </Label>
            <Label muted style={{ fontSize: 12, lineHeight: 17 }}>
              {aiEndpoint() && ai.session ? 'Privatni razgovor' : 'Lokalni dnevnik'}
            </Label>
          </View>
          <IconButton icon="options-outline" label="AI podešavanja" onPress={() => router.push('/ai-settings')} />
          {modal ? <IconButton icon="close" label="Zatvori AI razgovor" onPress={() => router.back()} /> : null}
        </View>
        <ScrollView
          ref={scroll}
          testID="ai-messages"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          style={{ flex: 1 }}
          contentContainerStyle={{ width: '100%', maxWidth: 540, alignSelf: 'center', padding: 20, gap: 18 }}
          onContentSizeChange={() => {
            if (limit === 40) scroll.current?.scrollToEnd({ animated: false });
          }}
        >
          {mode === 'demo' ? <ModeNotice /> : null}
          {!aiEndpoint() || !ai.session ? (
            <Card hero>
              <Label style={styles.section}>
                {aiEndpoint() ? 'Prijavi se za razgovor' : 'Poveži svog asistenta'}
              </Label>
              <Label muted>
                {aiEndpoint()
                  ? 'Koristi svoj privatni Supabase nalog. Lokalni dnevnik ostaje dostupan bez prijave.'
                  : 'Za AI je potrebno završiti serversko povezivanje. Tvoji lokalni unosi već rade.'}
              </Label>
              <Button compact title="Otvori AI podešavanja" onPress={() => router.push('/ai-settings')} />
            </Card>
          ) : null}
          {insight ? (
            <Card>
              <Label style={styles.title}>Uvid iz dnevnika</Label>
              <Label>{insight.text}</Label>
            </Card>
          ) : null}
          <View style={split}><Link icon="water-outline" to="/hydration">Tečnosti</Link><Link icon="trending-up-outline" to="/analysis">Analiza treninga</Link></View>
          {!turns.length ? (
            <View style={{ gap: 12, paddingVertical: 12 }}>
              <Label style={{ ...typography.section }}>Napiši šta si uneo.</Label>
              <Label muted>
                „Popio sam 500 ml vode.“{'\n'}„Jutros sam imao 92,4 kg.“{'\n'}„Koliko sam tečnosti danas uneo i koliko je od toga voda?“
              </Label>
              <Label muted style={{ fontSize: 12 }}>
                Pojedinačne dodatke upisujem uz Poništi. Brisanja, izmene, ciljeve i dugoročnu memoriju prvo
                potvrđuješ. Današnji zbir vode i tečnosti čitam direktno iz dnevnika. Za ostale poruke šaljem deo dnevnika, profil i skorašnji razgovor OpenAI-ju preko Supabasea.
              </Label>
            </View>
          ) : null}
          {turns.length > limit ? (
            <Button compact secondary title="Učitaj ranije poruke" onPress={() => setLimit((old) => old + 40)} />
          ) : null}
          {turns.slice(-limit).map((turn) => (
            <View key={turn.id} style={{ gap: 12 }}>
              <LinearGradient
                colors={colors.primary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0.6 }}
                style={{
                  alignSelf: 'flex-end',
                  maxWidth: '88%',
                  borderRadius: 21,
                  borderBottomRightRadius: 6,
                  padding: 15,
                }}
              >
                <Label selectable style={{ color: colors.white }}>
                  {turn.userText}
                </Label>
              </LinearGradient>
              {turn.response ? (
                <View style={{ gap: 12 }}>
                  <View
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: 21,
                      borderBottomLeftRadius: 6,
                      padding: 16,
                      alignSelf: 'flex-start',
                      maxWidth: '96%',
                      boxShadow: colors.smallShadow,
                    }}
                  >
                    <Label selectable style={{ lineHeight: 23 }}>
                      {turn.response.reply.message}
                    </Label>
                  </View>
                  {asksForHydration(turn.userText)?<Link icon="water-outline" to="/hydration">Otvori tečnosti</Link>:null}
                  {/trening|čuč|cucanj|benč|dizanje/i.test(turn.userText)?<Link icon="trending-up-outline" to="/analysis">Otvori analizu</Link>:null}
                  {turn.response.reply.clarification ? (
                    <Label style={{ fontWeight: '600' }}>{turn.response.reply.clarification.question}</Label>
                  ) : null}
                  {turn.receipts.map((receipt) => (
                    <ActionCard key={receipt.id} receipt={receipt} turnId={turn.id} />
                  ))}
                  {turn.response.reply.recommendation ? (
                    <View
                      style={{ backgroundColor: colors.subtle, borderRadius: radius.control, padding: 14, gap: 6 }}
                    >
                      <Label muted style={{ fontSize: 11 }}>
                        {basis[turn.response.reply.recommendation_basis]}
                      </Label>
                      <Label>{turn.response.reply.recommendation}</Label>
                    </View>
                  ) : null}
                  {turn.response.webUsed ? (
                    <Label muted style={{ fontSize: 11 }}>
                      Korišćena je veb pretraga
                    </Label>
                  ) : null}
                  {turn.response.sources.map((source) => (
                    <Label
                      key={source.url}
                      accessibilityRole="link"
                      onPress={() => {
                        if (/^https:\/\//.test(source.url)) void Linking.openURL(source.url);
                      }}
                      style={{ color: colors.accent, textDecorationLine: 'underline', fontSize: 12 }}
                    >
                      {source.title}
                    </Label>
                  ))}
                </View>
              ) : !ai.processing ? (
                <Card>
                  <Label>{turn.error ?? 'Odgovor nije završen. Pokušaj ponovo.'}</Label>
                  <Button
                    compact
                    secondary
                    title="Pokušaj ponovo"
                    onPress={() => void ai.send(turn.userText, turn.id)}
                  />
                </Card>
              ) : null}
            </View>
          ))}
          {ai.processing ? (
            <View
              accessibilityRole="text"
              accessibilityLabel="AI obrađuje poruku"
              style={[styles.row, { paddingVertical: 8 }]}
            >
              <ActivityIndicator color={colors.accent} />
              <Label muted>Čitam kontekst i pripremam odgovor…</Label>
            </View>
          ) : null}
          {mode==='personal' && ai.error && !turns.slice(-limit).some(turn => turn.status === 'failed' && turn.error === ai.error)
            ? <Notice>{ai.error}</Notice> : null}
        </ScrollView>
        <View
          style={{ paddingHorizontal: 16, paddingVertical: 12, width: '100%', maxWidth: 540, alignSelf: 'center' }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: 6,
              padding: 7,
              borderRadius: radius.dock,
              backgroundColor: colors.elevated,
              boxShadow: colors.dockShadow,
              borderWidth: 1,
              borderColor: focused ? colors.accent : colors.rim,
            }}
          >
            <TextInput
              accessibilityLabel="Poruka AI asistentu"
              numberOfLines={Platform.OS === 'web' && draft.length < 28 && !draft.includes('\n') ? 1 : undefined}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              value={mode==='personal'?draft:''}
              onChangeText={setDraft}
              editable={mode==='personal'&&!ai.processing}
              multiline
              maxLength={2000}
              placeholder="Obrok, napitak ili pitanje…"
              placeholderTextColor={colors.muted}
              selectionColor={colors.accent}
              style={{
                flex: 1,
                minWidth: 0,
                outlineWidth: 0,
                minHeight: 44,
                maxHeight: 120,
                borderRadius: 20,
                paddingHorizontal: 12,
                paddingVertical: 11,
                color: colors.text,
                fontSize: 16,
                lineHeight: 22,
              }}
            />
            {ai.processing ? (
              <IconButton label="Prekini zahtev" icon="stop" onPress={ai.cancel} />
            ) : (
              <IconButton
                filled
                label="Pošalji"
                icon="arrow-up"
                disabled={!draft.trim() || mode !== 'personal' || !aiEndpoint() || !ai.session}
                onPress={() => void send()}
              />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
