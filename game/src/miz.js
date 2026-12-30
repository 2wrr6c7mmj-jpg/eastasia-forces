// まだ書いていない作戦の仮の中身（全部そろったら、このファイルを消す）
for (let i = 1; i <= 30; i++) if (!Battle.MS[i]) Story.add(i, K => ({ sky: 'noon', cpMax: 1, PH: { 1: { goal: () => '準備中', enter() { K.after(3, () => K.win(1)); }, step() { } } } }));
