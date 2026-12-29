export const decided = answer => ['yes', 'no'].includes(answer?.choice);
export function sideFor(item, row) {
  if (item.main) return ['a', 'b'].includes(row?.choice) ? row.choice : null;
  if (!decided(row)) return null;
  return row.choice === 'yes' ? item.side : item.side === 'a' ? 'b' : 'a';
}

export function evidenceSources(rows) {
  const substantive = rows.filter(row => !row.item.detail);
  return { substantive, pressureRows: substantive.length ? substantive : rows };
}

export function relationKind({ directional, opposed, sameContext }) {
  if (!directional || !opposed) return null;
  return sameContext ? 'difference' : 'parallel';
}

export function comparisonPair(rows) {
  let parallel;
  for (let i = 0; i < rows.length; i++) {
    const left = rows[i];
    for (let j = i + 1; j < rows.length; j++) {
      const right = rows[j];
      const start = relationKind({
        directional: Boolean(left.side && right.side),
        opposed: left.side !== right.side,
        sameContext: left.item.context === right.item.context,
      });
      if (!start) continue;
      if (start === 'difference') return { start, refs: [left.item.id, right.item.id] };
      if (!parallel) parallel = { start, refs: [left.item.id, right.item.id] };
    }
  }
  return parallel;
}

export const comparesAnswers = start => start === 'difference' || start === 'parallel';

export function comparableCases(left, right) {
  return left.topic === right.topic && !left.detail && !right.detail && left.context === right.context;
}
