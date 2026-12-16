// Match only questions about today's logged volume. Advice, named drinks,
// historical dates and requests that also contain a write go to the assistant.
export function asksForHydration(message: string): boolean {
  const query = message.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[?!.,]+$/g, '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  if (query.length > 140 || !query.startsWith('koliko ')) return false;
  const clauses = query.split(/ (?:i|a) koliko /);
  if (clauses.length > 2) return false;
  const main = clauses[0].slice('koliko '.length).split(' ');
  const words = new Set(['sam','danas','ukupno','do','sada','sad','dosad','uneo','unela','unio','popio','popila',
    'zabelezio','zabelezila','upisao','upisala','ml','litara','mililitara','obicne','vode','tecnosti']);
  if (!main.every(word => words.has(word)) || !main.some(word => word === 'vode' || word === 'tecnosti')) return false;
  if (!main.some(word => ['danas','sam','dosad','ukupno','sada','sad'].includes(word))) return false;
  return clauses.length === 1 || /^(?:je |je od toga |od toga je |od toga )?(?:obicna |obicne )?(?:voda|vode|tecnosti)$/.test(clauses[1]);
}
