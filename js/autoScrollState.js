(function (root, factory) {
  const state = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = state;
  if (root) root.LiruneAutoScrollState = state;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function toggleAutoScrollStatus(status) {
    return status === 'running' ? 'paused' : 'running';
  }

  return Object.freeze({ toggleAutoScrollStatus });
});
