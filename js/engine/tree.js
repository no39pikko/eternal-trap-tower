/*
 * Engine module: upgrade trees (bought once with a prestige currency, with prerequisites).
 * treeNode: { id, panel, tree, name, icon, desc, pos: { x, y }, cost: { currency, amount },
 *             requires: [ids] (all needed), effects, describe?, resetBy }
 * Effects use source 1 when owned.
 */
(function () {
  const ETT = globalThis.ETT, R = ETT.registry;

  ETT.registerKind('treeNodes', {
    singular: 'treeNode', defaults: { effects: [], requires: [], resetBy: [] }, slot: 'tree',
    fresh: () => 0, get: (d, S) => S.tree[d.id],
  });

  ETT.nodeOwned = (d) => !!ETT.S.tree[d.id];
  ETT.nodeAvailable = (d) => !ETT.nodeOwned(d) && d.requires.every((r) => ETT.S.tree[r]);
  ETT.canBuyNode = (d) => ETT.nodeAvailable(d) && ETT.S.res[d.cost.currency].gte(d.cost.amount);
  ETT.buyNode = function (id) {
    const d = ETT.def(id);
    if (!ETT.canBuyNode(d)) return false;
    ETT.S.res[d.cost.currency] = ETT.S.res[d.cost.currency].sub(d.cost.amount);
    ETT.S.tree[d.id] = 1;
    ETT.invalidate();
    ETT.emit('treeNode', d);
    return true;
  };
  ETT.treeNodes = (treeId) => R.treeNodes.filter((n) => n.tree === treeId);
})();
