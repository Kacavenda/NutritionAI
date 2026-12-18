import { decimal } from './journal';
import { scaledIngredient, type Ingredient } from './meals';

// Weight lost or gained during cooking changes the yield, not the ingredients.
export function cookPortion(batch: Ingredient[], cooked: number, portion: number) {
  if (
    !batch.length ||
    !Number.isFinite(cooked) ||
    cooked <= 0 ||
    !Number.isFinite(portion) ||
    portion <= 0 ||
    portion > cooked
  )
    throw Error('Proveri ukupnu težinu i težinu porcije.');
  const share = portion / cooked;
  const before = batch.every((i) => i.unit === 'g')
    ? batch.reduce((sum, i) => sum + decimal(i.quantity, 'Težina', false)!, 0)
    : null;
  const items = batch.map((i) => scaledIngredient(i, share));
  if (items.some((i) => !(Number(i.quantity) > 0))) throw Error('Porcija je premala.');
  return { before, share, equivalent: before === null ? null : before * share, items };
}
export function positiveAmount(input: string) {
  try {
    return decimal(input, 'Količina', false) || 0;
  } catch {
    return 0;
  }
}
