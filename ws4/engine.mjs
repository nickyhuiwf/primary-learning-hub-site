export const modes = {
  A: ["flip", "match", "spell"],
  B: ["read", "blank", "puzzle", "spell"],
  C: ["choose", "recite", "puzzle", "spell"],
  D: ["sounds", "listen", "prefix", "spell"],
};
export const keys = Object.keys(modes);
export const shuffle = (list) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const prefix = (word) => (word.startsWith("str") ? "str" : "st");
export function normalize(text) {
  return text
    .normalize("NFKC")
    .replace(/’/g, "'")
    .replace(/[‘“”".,!?;:]/g, "")
    .replace(/(^|[^A-Za-z])'|'(?![A-Za-z])/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
export function correct(answer, typed) {
  return (
    normalize(answer.trim()) !== "" &&
    normalize(typed.trim()) === normalize(answer.trim())
  );
}
export function newState() {
  return {
    selected: ["C3", "C4"],
    bonus: [],
    stars: [],
    missed: [],
    rounds: {},
    best: null,
    last: null,
    active: null,
    visits: {},
  };
}
export function select(s, id, bonus = false) {
  const key = bonus ? "bonus" : "selected",
    other = bonus ? "selected" : "bonus";
  if (s[key].includes(id)) {
    s[key] = s[key].filter((x) => x !== id);
    return true;
  }
  if (s[key].length >= (bonus ? 3 : 2)) return false;
  s[key].push(id);
  s[other] = s[other].filter((x) => x !== id);
  return true;
}
export function makeRound(items, part, mode, s) {
  const qs = items.filter((q) => q.id.startsWith(part));
  const card = (q, m = mode, points = 0, extra = false) => ({
    id: q.id,
    mode: m,
    points,
    extra,
  });
  if (mode === "exam")
    return items.flatMap((q) => {
      const p = q.id[0];
      if (p === "C" && !s.selected.includes(q.id) && !s.bonus.includes(q.id))
        return [];
      return [
        card(
          q,
          "spell",
          { A: 5, B: 5, C: 5, D: 0.5 }[p],
          p === "D" || s.bonus.includes(q.id),
        ),
      ];
    });
  if (mode === "retry")
    return s.missed.map((x) => ({ ...x, points: 0, extra: false }));
  if (part === "C")
    return qs
      .filter((q) => [...s.selected, ...s.bonus].includes(q.id))
      .map((q) => card(q));
  return (part === "B" ? qs : shuffle(qs)).map((q) => card(q));
}
export function mark(s, round, ok) {
  const q = round.queue[round.results.length];
  if (!q) return;
  round.results.push(ok);
  const same = (x) => x.id === q.id && x.mode === q.mode;
  s.missed = s.missed.filter((x) => !same(x));
  if (!ok) s.missed.push({ id: q.id, mode: q.mode });
  if (ok && !s.stars.includes(q.id)) s.stars.push(q.id);
}
export function total(round) {
  return round.queue.reduce(
    (score, q, i) => {
      if (round.results[i]) score[q.extra ? "bonus" : "base"] += q.points;
      return score;
    },
    { base: 0, bonus: 0 },
  );
}
export function hint(sentence, level) {
  return level === 0
    ? sentence
    : sentence.replace(/[A-Za-z]+(?:’[a-z]+)?/g, (w) =>
        level === 1
          ? w[0] + "–".repeat(w.length - 1)
          : "▰".repeat(Math.min(5, w.length)),
      );
}
export function pieces(text) {
  const words = text.split(" ");
  const out = [];
  while (words.length)
    out.push(words.splice(0, words.length > 7 ? 2 : 1).join(" "));
  return out;
}
