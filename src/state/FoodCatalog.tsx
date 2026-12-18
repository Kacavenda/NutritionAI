import React, { createContext, useContext, useMemo, useState } from 'react';
import { buildCatalog, emptyCatalog, register, savedCatalog, type Product } from '../catalog/personal';
import { readDevice, writeDevice } from '../storage/device';
import { useApp } from './AppProvider';

type CatalogContextValue = ReturnType<typeof buildCatalog> & {
  products: Product[];
  saveProduct: (code: string, name: string, fresh?: Product) => string;
  error: string;
};
const Context = createContext<CatalogContextValue | null>(null);
const key = 'nutritionai-personal-foods-v1';
function load() {
  const raw = readDevice(key);
  return raw === null ? emptyCatalog : savedCatalog.parse(JSON.parse(raw));
}
const failure = 'Lični katalog nije učitan. Ponovo otvori aplikaciju. Sačuvani proizvodi nisu izmenjeni.';
export function FoodCatalogProvider({ children }: React.PropsWithChildren) {
  const { mode } = useApp();
  const [state, update] = useState(() => {
    try {
      return { data: load(), error: '' };
    } catch {
      return { data: emptyCatalog, error: failure };
    }
  });
  const value = useMemo(() => {
    const personal = mode === 'personal';
    const data = personal ? state.data : emptyCatalog;
    return {
      ...buildCatalog(data),
      products: data.products,
      error: personal ? state.error : '',
      saveProduct(code: string, name: string, fresh?: Product) {
        if (!personal) throw Error('Otvori svoj dnevnik za čuvanje proizvoda.');
        if (state.error) throw Error(failure);
        // Read again in case a different screen saved a product in the meantime.
        let latest;
        try {
          latest = load();
        } catch {
          throw Error(failure);
        }
        const { next, id } = register(latest, code, name, fresh);
        try {
          writeDevice(key, JSON.stringify(next));
        } catch {
          throw Error('Proizvod nije sačuvan. Proveri slobodan prostor.');
        }
        update({ data: next, error: '' });
        return id;
      },
    };
  }, [mode, state]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useFoodCatalog() {
  const ctx = useContext(Context);
  if (!ctx) throw Error('Nedostaje katalog proizvoda.');
  return ctx;
}
