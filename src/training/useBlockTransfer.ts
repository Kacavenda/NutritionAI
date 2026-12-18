import { useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import Constants from 'expo-constants';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, randomUUID } from 'expo-crypto';
import { strFromU8 } from 'fflate';
import { useApp } from '../state/AppProvider';
import { useTraining } from './TrainingProvider';
import { readBlockBatch, receiveBlocks } from './receivedBlocks';

// Resolve the server from this running project, never from a URL supplied by the QR code.
function transferHost() {
  if (Platform.OS === 'web') {
    if (['127.0.0.1', 'localhost'].includes(window.location.hostname)) return window.location.origin;
    return;
  }
  const host = Constants.expoConfig?.hostUri;
  if (__DEV__ && host && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+:\d+$/.test(host))
    return 'http://' + host;
}

export function useBlockTransfer() {
  const { transfer } = useLocalSearchParams<{ transfer?: string }>();
  const { mode } = useApp();
  const { save } = useTraining();
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  }, [save]);
  useEffect(() => {
    if (typeof transfer !== 'string' || !/^[0-9a-f]{64}$/.test(transfer)) return;
    const host = transferHost();
    if (!host) return;
    if (mode !== 'personal') {
      Alert.alert('Otvori moj dnevnik', 'Pređi u lični dnevnik pa ponovo skeniraj kod za blokove.');
      return;
    }
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    async function receive(keyText: string) {
      try {
        const response = await fetch(host + '/__nutritionai/blocks-v1', {
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw Error('transfer');
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length < 29 || bytes.length > 40 * 1024 * 1024) throw Error('size');
        const key = await AESEncryptionKey.import(keyText, 'hex');
        const decrypted = await aesDecryptAsync(AESSealedData.fromCombined(bytes), key);
        if (!active) return;
        const batch = readBlockBatch(strFromU8(decrypted));
        let already = false;
        const saved = latest.current((current) => {
          if (current.receivedBlockBatch === batch.id) {
            already = true;
            return;
          }
          return receiveBlocks(current, batch, randomUUID);
        });
        if (saved || already) router.replace('/blocks');
      } catch {
        if (active)
          Alert.alert(
            'Prenos nije završen',
            'Proveri vezu sa računarom i ponovo skeniraj kod za blokove. Možeš i da nalepiš spisak u „Dodaj blokove“.',
          );
      } finally {
        clearTimeout(timeout);
      }
    }
    void receive(transfer);
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [transfer, mode]);
}
