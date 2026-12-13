(function (root) {
  const mod = typeof module !== 'undefined' && module.exports
    ? require('../shared/autoScrollState.js')
    : root && root.LiruneAutoScrollState;
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  if (root && mod) root.LiruneAutoScrollState = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this);
