export type Routine = { id: string; name: string; time: string; notify: boolean; takenOn?: string };
export function reminderTime(input: string) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(input.trim());
  if (!match || +match[1] > 23 || +match[2] > 59) throw Error('Upiši vreme od 00:00 do 23:59.');
  return match[1].padStart(2, '0') + ':' + match[2];
}
export function routineList(current: Routine[], next: Routine) {
  const name = next.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 100) throw Error('Upiši naziv suplementa do 100 znakova.');
  const time = reminderTime(next.time);
  if (current.some((r) => r.id !== next.id && r.name.toLowerCase() === name.toLowerCase() && r.time === time))
    throw Error('Taj suplement već ima podsetnik u izabrano vreme.');
  return [...current.filter((r) => r.id !== next.id), { ...next, name, time }].sort((a, b) =>
    a.time.localeCompare(b.time),
  );
}
export function toggleTaken(list: Routine[], id: string, today: string) {
  return list.map((r) => (r.id === id ? { ...r, takenOn: r.takenOn === today ? undefined : today } : r));
}
export function reminderDetail(list: Routine[], today: string) {
  const taken = list.filter((r) => r.takenOn === today).length;
  if (!list.length) return 'Izaberi suplement i vreme';
  return (
    'Danas ' +
    taken +
    ' od ' +
    list.length +
    (taken === list.length ? ' · Sve označeno' : ' · ' + list.find((r) => r.takenOn !== today)?.time)
  );
}
