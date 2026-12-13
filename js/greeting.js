(function (root) {
  const mod = typeof module !== 'undefined' && module.exports
    ? require('../shared/greeting.js')
    : root && root.LiruneGreetings;
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  if (root && mod) root.LiruneGreetings = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this);
